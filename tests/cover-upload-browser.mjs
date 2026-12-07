import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:net';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const dir=path.join(root,'.content-lab','cover-upload-'+Date.now());await mkdir(dir,{recursive:true});
const hash=async()=>readFile(path.join(root,'blog-data.js')).then(b=>createHash('sha256').update(b).digest('hex')).catch(()=>null),before=await hash();
const seed={profile:{},settings:{},activity:{},activityLog:[],moments:[],albums:[],projects:[],posts:[{slug:'cover-test',title:'封面状态测试',date:'2026-12-07',category:'测试',tags:[],excerpt:'',cover:'',section:'posts',body:'隔离测试正文。'}]};
await writeFile(path.join(dir,'blog-data.js'),'window.BLOG_DATA = '+JSON.stringify(seed)+';\n');
const probe=createServer().listen(0,'127.0.0.1');await new Promise(r=>probe.once('listening',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
const origin=`http://127.0.0.1:${port}`,server=spawn(process.execPath,['editor-server.cjs'],{cwd:root,env:{...process.env,BLOG_LOCAL_PORT:String(port),BLOG_LOCAL_DATA_DIR:dir},stdio:'pipe',windowsHide:true});
let serverLog='';server.stdout.on('data',x=>serverLog+=x);server.stderr.on('data',x=>serverLog+=x);
let browser,releaseUpload;const results=[],errors=[];
const file={name:'cover.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9e0AAAAASUVORK5CYII=','base64')};
try {
  let ready=false;
  for(let i=0;i<60;i++){try{if((await fetch(origin+'/api/capabilities')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}
  assert.ok(ready,serverLog);
  browser=await chromium.launch(process.env.BROWSER_EXECUTABLE?{headless:true,executablePath:process.env.BROWSER_EXECUTABLE}:{headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
  const context=await browser.newContext({viewport:{width:1280,height:900},hasTouch:true}),page=await context.newPage();
  await context.route('https://**/*',route=>route.abort());page.on('pageerror',e=>errors.push(e.message));page.on('dialog',dialog=>dialog.accept());
  let failUpload=false,uploadGate=null,uploads=0;
  await page.route('**/api/image',async route=>{uploads++;if(uploadGate)await uploadGate;if(failUpload)await route.fulfill({status:500,contentType:'application/json',body:JSON.stringify({error:'测试上传失败'})});else await route.continue();});
  const status=text=>page.waitForFunction(text=>document.getElementById('post-cover-status')?.textContent.includes(text),text,{timeout:3000});
  const preview=page.locator('#post-cover-preview img'),input=page.locator('#post-cover-file');
  const saved=async()=>((await (await fetch(origin+'/api/data')).json()).posts.find(p=>p.slug==='cover-test'));
  const submit=()=>page.locator('#post-form button[type=submit]').click();
  const savedState=()=>page.waitForFunction(()=>window.blogPostUnsaved===false);
  const hold=()=>{uploadGate=new Promise(resolve=>releaseUpload=resolve);};
  const release=()=>{releaseUpload();uploadGate=null;};
  async function check(name,fn){try{await fn();results.push({name,pass:true});console.log('PASS '+name);}catch(e){results.push({name,pass:false,error:e.stack});await page.screenshot({path:path.join(dir,'failure.png')});throw e;}}
  await page.goto(origin+'/editor');await page.locator('[data-panel=posts]').click();await page.locator('#post-form [name=selection]').selectOption('cover-test');
  await check('uploaded cover has an accurate visible status instead of the empty native filename',async()=>{
    await input.setInputFiles(file);await preview.waitFor();
    // The FileList is intentionally cleared so the same image can be selected again.
    assert.equal(await input.evaluate(el=>el.files.length),0);
    await status('已设置封面');
    assert.equal(await input.evaluate(el=>getComputedStyle(el).opacity),'0');
    await input.locator('..').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(dir,'desktop.png')});
  });
  await check('saving, reopening and switching articles restore the actual cover status',async()=>{
    await submit();await savedState();const url=await preview.getAttribute('src');assert.equal((await saved()).cover,url);
    await page.reload();await page.locator('[data-panel=posts]').click();await page.locator('#post-form [name=selection]').selectOption('cover-test');await status('已设置封面');assert.equal(await preview.getAttribute('src'),url);
    await page.locator('#post-form [name=selection]').selectOption('');await status('尚未设置封面');assert.equal(await preview.count(),0);
    await page.locator('#post-form [name=selection]').selectOption('cover-test');await status('已设置封面');
  });
  await check('keyboard chooser, cancellation and choosing the same file again',async()=>{
    const url=await preview.getAttribute('src'),count=uploads;
    await input.focus();const chooser=page.waitForEvent('filechooser');await page.keyboard.press('Enter');await (await chooser).setFiles([]);await input.dispatchEvent('cancel');
    await status('已设置封面');assert.equal(await preview.getAttribute('src'),url);assert.equal(uploads,count);
    await input.setInputFiles(file);await page.waitForFunction(url=>document.querySelector('#post-cover-preview img')?.getAttribute('src')!==url,url);await status('已设置封面');assert.equal(uploads,count+1);
  });
  await check('failed replacement preserves the current cover and retry recovers',async()=>{
    const url=await preview.getAttribute('src');failUpload=true;await input.setInputFiles(file);await status('上传失败');await status('当前封面已保留');assert.equal(await preview.getAttribute('src'),url);
    failUpload=false;await page.locator('#post-image-retry').click();await page.waitForFunction(url=>document.querySelector('#post-cover-preview img')?.getAttribute('src')!==url,url);await status('已设置封面');
  });
  await check('discarding a failed replacement and removing the cover clear stale status',async()=>{
    failUpload=true;await input.setInputFiles(file);await status('上传失败');await page.locator('#post-image-discard').click();await status('已设置封面');
    await page.locator('#remove-post-cover').click();await status('尚未设置封面');assert.equal(await preview.count(),0);
    await input.setInputFiles(file);await status('上传失败');await page.locator('#post-image-discard').click();await status('尚未设置封面');failUpload=false;
  });
  await check('saving during upload still automatically persists the completed cover',async()=>{
    hold();await input.setInputFiles(file);await status('正在上传封面');await submit();assert.equal((await saved()).cover,'');release();await status('已设置封面');await savedState();assert.equal((await saved()).cover,await preview.getAttribute('src'));
  });
  await check('both remove controls detach an uploading replacement so it cannot return',async()=>{
    for(const selector of ['#post-cover-preview button','#remove-post-cover']){
      hold();await input.setInputFiles(file);await status('正在上传封面');await page.locator(selector).click();await status('尚未设置封面');release();
      await page.waitForFunction(()=>document.getElementById('post-upload-progress').lastElementChild.textContent.includes('已上传'));assert.equal(await preview.count(),0);await status('尚未设置封面');
      await submit();await savedState();assert.equal((await saved()).cover,'');
      await input.setInputFiles(file);await status('已设置封面');
    }
  });
  await check('mobile touch chooser, long filenames, dark styling and text-only filename rendering',async()=>{
    await page.setViewportSize({width:390,height:844});await page.evaluate(()=>document.body.classList.add('night-mode'));
    const name='照片'.repeat(100)+'<img src=x onerror=alert(1)>.png';hold();const chooser=page.waitForEvent('filechooser');await input.tap();await (await chooser).setFiles({...file,name});await status(name);
    const layout=await page.locator('#post-cover-status').evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,right:el.getBoundingClientRect().right,children:el.childElementCount}));assert.ok(layout.scroll<=layout.width+1);assert.ok(layout.right<=390);assert.equal(layout.children,0);
    await input.locator('..').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(dir,'mobile.png')});release();await status('已设置封面');
  });
  assert.deepEqual(errors,[]);assert.equal(await hash(),before);console.log('PASS no browser errors; personal data unchanged');
} finally {
  releaseUpload?.();await browser?.close();server.kill();
  await writeFile(path.join(dir,'results.json'),JSON.stringify({results,errors,personalDataUnchanged:(await hash())===before,serverLog},null,2));console.log(dir);
}
