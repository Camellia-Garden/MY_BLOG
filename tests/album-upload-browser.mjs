import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {chromium,devices} from 'playwright';
import sharp from 'sharp';
import worker from '../cloud/worker.mjs';
import {issueSession} from '../cloud/admin-session.mjs';
import {initializeState,readState} from '../cloud/d1-state.mjs';
import {createTestDatabase} from '../cloud/test-db.mjs';

// Exercise the staged editor and Worker entirely in memory, including revision checks and image publication.
const origin='https://album.example';
const dir=new URL('../.content-lab/album-'+Date.now()+'/',import.meta.url);
await mkdir(dir,{recursive:true});
const files=await Promise.all(['red','green','blue','pink','gold'].map(async (background,i)=>({
  name:'照片-'+i+'.png', mimeType:'image/png',
  buffer:await sharp({create:{width:48,height:32,channels:3,background}}).png().toBuffer()
})));
const browser=await chromium.launch(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:process.platform==='win32'?{channel:'msedge'}:{});
const results=[];
try {
  for (const mobile of [false,true]) {
    const name=mobile?'mobile':'desktop';
    const page=await browser.newPage(mobile?devices['Pixel 7']:{viewport:{width:1280,height:900}});
    page.setDefaultTimeout(7000);
    const errors=[],bucket=new Map();
    page.on('pageerror',e=>errors.push(e.message));
    const env={PUBLIC_ORIGIN:origin,DB:createTestDatabase(),SESSION_SECRET:randomUUID(),ADMIN_GITHUB_ID:'123',
      ASSETS:{async fetch(request){
        const path=new URL(request.url).pathname;
        const file=path==='/editor'?'editor.html':path.slice(1);
        const type={js:'text/javascript',css:'text/css',html:'text/html'}[file.split('.').pop()];
        if(!type||!/^[-a-z.]+$/.test(file))return new Response(null,{status:404});
        return new Response(await readFile(new URL('../cloud/public/'+file,import.meta.url)),{headers:{'Content-Type':type+'; charset=utf-8'}});
      }},
      IMAGES:{
        async put(key,body,options){bucket.set(key,{body:Buffer.from(await new Response(body).arrayBuffer()),...options});},
        async get(key){const item=bucket.get(key);return item&&{...item,writeHttpMetadata(h){h.set('Content-Type',item.httpMetadata.contentType);}};}
      }};
    await initializeState(env.DB,{profile:{},settings:{},activity:{},activityLog:[],posts:[],moments:[],projects:[],albums:[]});
    const cookie='__Host-camellia-session='+await issueSession(env.SESSION_SECRET,'123');
    const saved=async()=> (await readState(env.DB)).data.albums;
    let release,gate=new Promise(resolve=>release=resolve),uploads=0;
    await page.route('**/*', async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin!==origin)return route.abort();
      if(url.pathname==='/api/image'){uploads++;await gate;}
      const request=new Request(url,{method:req.method(),headers:{...req.headers(),cookie},body:req.postDataBuffer()});
      const response=await worker.fetch(request,env);
      await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
    });
    const picker=page.locator('#album-image-file'),other=page.locator('#album-files');
    const previews=page.locator('#album-image-preview img'),submit=page.locator('#album-form button[type=submit]');
    async function select(input,items){
      const event=page.waitForEvent('filechooser');
      if(mobile)await input.tap();else await input.click();
      const chooser=await event;
      assert(chooser.isMultiple());
      await chooser.setFiles(items);
    }
    async function check(label,fn){
      await fn();assert.deepEqual(errors,[]);
      results.push(name+' '+label);console.log('PASS',results.at(-1));
    }
    async function waitCount(count){
      await page.waitForFunction(n=>document.querySelectorAll('#album-image-preview img').length===n,count);
    }
    await page.goto(origin+'/editor?panel=albums&embedded=1');
    await page.locator('#album-form input[name=title]').fill('批量选图测试');
    await check('multi-select, append using file browser and cancel without losing pending files',async()=>{
      await select(picker,files.slice(0,2));
      await select(other,files.slice(2,4));
      await select(picker,[]);
      assert.equal(await page.locator('#album-upload-progress div').count(),4);
      assert.match(await page.locator('#album-count').innerText(),/共 4 张/);
      assert.equal(await other.getAttribute('accept'),null);
      if(mobile)assert(await page.locator('.album-touch-tip').isVisible());
      else assert(await page.locator('.album-desktop-tip').isVisible());
      await page.locator('#album-drop').scrollIntoViewIfNeeded();
      await page.screenshot({path:fileURLToPath(new URL(name+'.png',dir)),scale:'css'});
    });
    await check('early save waits, persists order and serves smaller previews',async()=>{
      await submit.click();assert(await picker.isDisabled());assert(await other.isDisabled());
      assert.equal((await saved()).length,0);release();
      await page.waitForFunction(()=>window.blogAlbumUnsaved===false);
      const album=(await saved())[0];
      assert.equal(album.images.length,4);assert.equal(uploads,4);
      for(const [i,url] of album.images.entries()){
        assert.deepEqual(bucket.get(url.slice(1)).body,files[i].buffer);
        assert.equal(await previews.nth(i).getAttribute('src'),url+'?w=480');
        const thumb=await worker.fetch(new Request(origin+url+'?w=480'),env);
        assert.equal(thumb.headers.get('X-Blog-Image'),'display');
      }
      await page.reload();
      await page.locator('#album-form select[name=selection]').selectOption('0');
      await waitCount(4);
      await previews.first().click();
      assert.equal(await page.locator('#album-photo-large').getAttribute('src'),album.images[0]);
      await page.locator('#album-rotate-cancel').click();
    });
    await check('drop or touch, untyped PNG, failed file, discard and re-save',async()=>{
      const invalid={name:'非图片'.repeat(40)+'.txt',mimeType:'text/plain',buffer:Buffer.from('invalid')};
      const items=[invalid,{...files[4],mimeType:'application/octet-stream'}];
      if(mobile)await select(other,items);
      else await page.locator('#album-drop').evaluate((el,items)=>{
        const dt=new DataTransfer();
        for(const f of items)dt.items.add(new File([new Uint8Array(f.bytes)],f.name,{type:f.mimeType}));
        el.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));
      },items.map(f=>({...f,bytes:[...f.buffer]})));
      await page.locator('#album-discard-failed').waitFor();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      await submit.click();
      assert.equal((await saved())[0].images.length,4);
      await page.locator('#album-discard-failed').click();await waitCount(5);
      await submit.click();await page.waitForFunction(()=>window.blogAlbumUnsaved===false);
      const album=(await saved())[0];
      assert.equal(album.images.length,5);assert.deepEqual(bucket.get(album.images[4].slice(1)).body,files[4].buffer);
    });
    await check('reject overflow, support 50 photos, remove and reselect',async()=>{
      const batch=Array(46).fill(files[0]);
      await picker.setInputFiles(batch);
      assert.match(await page.locator('#notice').innerText(),/还能添加 45 张/);
      assert.equal(uploads,5);
      await picker.setInputFiles(batch.slice(1));await waitCount(50);
      assert(await picker.isDisabled());assert(await other.isDisabled());
      await page.locator('#album-image-preview button').last().click();
      assert(await picker.isEnabled());
      await picker.setInputFiles(files[0]);await waitCount(50);
      await submit.click();await page.waitForFunction(()=>window.blogAlbumUnsaved===false);
      assert.equal((await saved())[0].images.length,50);
    });
    const custom=page.locator('#album-cover-file'),reset=page.locator('#album-cover-reset');
    const preview=page.locator('#album-cover-preview');
    const limit=2*1024*1024;
    const big={name:'large.png',mimeType:'image/png',buffer:await readFile(new URL('../assets/wallpaper.png',import.meta.url))};
    assert(big.buffer.length>limit);
    const saveAlbum=async()=>{await submit.click();await page.waitForFunction(()=>window.blogAlbumUnsaved===false);return (await saved())[0];};
    await check('custom cover works at 50 photos, compresses and reopens without entering the album',async()=>{
      const before=(await saved())[0];
      assert(await custom.isEnabled());assert.equal(await preview.getAttribute('src'),before.images[0]+'?w=480');
      const chooser=page.waitForEvent('filechooser');
      if(mobile)await custom.tap();else await custom.click();
      const dialog=await chooser;assert(!dialog.isMultiple());await dialog.setFiles(big);
      const after=await saveAlbum();
      assert.deepEqual(after.images,before.images);assert(after.cover&&!after.images.includes(after.cover));
      const bytes=bucket.get(after.cover.slice(1)).body;assert(bytes.length<=limit);assert.equal((await sharp(bytes).metadata()).width,1983);
      await page.reload();await page.locator('#album-form select[name=selection]').selectOption('0');
      await reset.waitFor();assert.equal(await preview.getAttribute('src'),after.cover+'?w=480');
      await page.locator('.album-cover-setting').evaluate(el=>el.scrollIntoView({block:'center'}));
      await page.screenshot({path:fileURLToPath(new URL(name+'-cover.png',dir)),scale:'css'});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    });
    await check('failed cover replacement retains prior cover and reset returns to the first photo',async()=>{
      const before=(await saved())[0];
      await custom.setInputFiles({name:'broken.png',mimeType:'image/png',buffer:Buffer.from('broken')});
      await page.locator('#album-discard-failed').click();
      assert.equal(await preview.getAttribute('src'),before.cover+'?w=480');
      assert.equal((await saveAlbum()).cover,before.cover);
      await reset.click();assert.equal(await preview.getAttribute('src'),before.images[0]+'?w=480');
      const after=await saveAlbum();assert(!after.cover);assert.deepEqual(after.images,before.images);
    });
    await check('mixed pending cover and photos, 2 MiB boundary and animation timing',async()=>{
      await page.locator('#album-form select[name=selection]').selectOption('-1');
      await page.locator('#album-form input[name=title]').fill('boundary');
      const fixed={...files[2],buffer:Buffer.concat([files[2].buffer,Buffer.alloc(limit-files[2].buffer.length)])};
      const gif=await sharp(Buffer.from([255,0,0,0,255,0,0,0,255,255,255,0]),{raw:{width:2,height:2,channels:3,pageHeight:1}}).gif({loop:0,delay:[200,300]}).toBuffer();
      gate=new Promise(resolve=>release=resolve);
      await custom.setInputFiles(files[0]);
      await picker.setInputFiles([fixed,big,{name:'motion.gif',mimeType:'image/gif',buffer:Buffer.concat([gif,Buffer.alloc(limit)])}]);
      assert.match(await page.locator('#album-count').innerText(),/共 3 张/);
      await submit.click();release();
      await page.waitForFunction(()=>window.blogAlbumUnsaved===false || !document.querySelector('#album-retry-failed').hidden);
      assert(await page.locator('#album-retry-failed').isHidden(),await page.locator('#album-upload-progress').innerText());
      const album=(await saved())[0],bytes=album.images.map(url=>bucket.get(url.slice(1)).body);
      assert.equal(bytes.length,3);assert.deepEqual(bytes[0],fixed.buffer);
      assert(bytes[1].length<=limit&&bytes[2].length<=limit);
      const meta=await sharp(bytes[2],{animated:true}).metadata();
      assert.equal(meta.pages,2);assert.deepEqual(meta.delay,[200,300]);assert.equal(meta.loop,0);
      assert.deepEqual(bucket.get(album.cover.slice(1)).body,files[0].buffer);
    });
    await page.close();
  }
  await writeFile(new URL('results.json',dir),JSON.stringify({passed:true,results},null,2));
  console.log(dir.href);
} finally {await browser.close();}
