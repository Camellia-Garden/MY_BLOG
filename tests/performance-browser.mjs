import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
const root=path.resolve(import.meta.dirname,'..'),dir=path.join(root,'.content-lab','performance-'+Date.now());await fs.mkdir(path.join(dir,'personal/uploads'),{recursive:true});
const hash=b=>crypto.createHash('sha256').update(b).digest('hex'),privateBefore=hash(await fs.readFile(path.join(root,'blog-data.js')));
const cover='/personal/uploads/44444444-4444-4444-8444-444444444444.png',original=await fs.readFile(path.join(root,'assets/wallpaper.png'));
await fs.writeFile(path.join(dir,cover.slice(1)),original);
const albumCover='/personal/uploads/55555555-5555-4555-8555-555555555555.png';
await fs.writeFile(path.join(dir,albumCover.slice(1)),await fs.readFile(path.join(root,'assets/uptime-mascot.png')));
const posts=Array.from({length:200},(_,i)=>({slug:'article-'+i,title:'article '+i,date:'2026-12-14',category:'test',tags:['performance'],section:'posts',cover,excerpt:'summary',body:'## Section '+i+'\n\n'+('$x^2$\n\n')+'content '.repeat(1000),contentFormat:'markdown-v2'}));
const seed={profile:{},settings:{},activity:{},activityLog:[],posts,moments:[],projects:[],albums:[{title:'test album',cover:albumCover,images:Array(30).fill(cover)},{title:'default',images:[cover]}]};await fs.writeFile(path.join(dir,'blog-data.js'),'window.BLOG_DATA = '+JSON.stringify(seed)+';\n');
const probe=createServer().listen(0,'127.0.0.1');await new Promise(r=>probe.once('listening',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
const origin='http://127.0.0.1:'+port,server=spawn(process.execPath,['editor-server.cjs'],{cwd:root,env:{...process.env,BLOG_LOCAL_PORT:String(port),BLOG_LOCAL_DATA_DIR:dir},stdio:'pipe',windowsHide:true});
for(let i=0;i<60;i++){try{if((await fetch(origin+'/api/capabilities')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
const browser=await chromium.launch({channel:'msedge',headless:true}),page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true}),errors=[],requests=[],results=[];
page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(new URL(r.url(),origin).pathname+new URL(r.url(),origin).search));
const cdp=await page.context().newCDPSession(page);await cdp.send('Network.enable');await cdp.send('Network.setBlockedURLs',{urls:['*cdn.jsdelivr.net/*','*fonts.googleapis.com/*','*fonts.gstatic.com/*']});
async function check(name,fn){try{await fn();results.push({name,passed:true});console.log('PASS '+name);}catch(e){results.push({name,passed:false,error:e.stack});console.error('FAIL '+name+' '+e.message);await page.screenshot({path:path.join(dir,'failure-'+results.length+'.png')});}}
try{
 await page.goto(origin,{waitUntil:'domcontentloaded'});await page.waitForSelector('.cover-center');
 await check('summary excludes all article bodies and full album inventory',async()=>{const summary=await (await fetch(origin+'/blog-data.js?view=summary')).text();assert(summary.length<JSON.stringify(seed).length/10);assert(!summary.includes('content content'));const data=await page.evaluate(()=>window.BLOG_DATA);assert.equal(data.posts.length,200);assert(!('body'in data.posts[0]));assert.equal(data.albums[0].images.length,1);assert.equal(data.albums[0].imageCount,30);});
 await check('home loads compressed current cover without offscreen, night or ambience downloads',async()=>{await page.waitForTimeout(500);assert(!requests.some(u=>/^\/api\/post\//.test(u)));assert(!requests.some(u=>u.includes('/personal/wallpapers/')));assert(!requests.includes('/assets/wallpaper.png'));assert(!requests.some(u=>/wallpaper-night.*webp/.test(u)));assert(!requests.some(u=>u.includes('965dc668')));assert(requests.some(u=>u.includes('/assets/media/wallpaper-full-')));});
 await check('home and album list prefer an independent cover without changing the photo count',async()=>{
  const source=locator=>locator.evaluate(img=>img.dataset.mediaSrc||img.getAttribute('src'));
  assert((await source(page.locator('.home-window--albums img'))).startsWith(albumCover+'?'));
  await page.evaluate(()=>location.hash='albums');await page.waitForSelector('.album-card');
  const cards=page.locator('.album-card');
  assert((await source(cards.first().locator('img'))).startsWith(albumCover+'?'));
  assert((await source(cards.last().locator('img'))).startsWith(cover+'?'));
  assert.match(await cards.first().innerText(),/30 张照片/);
  assert(!requests.includes('/api/album/0'));
 });
 await page.evaluate(()=>location.hash='posts');await page.waitForSelector('.post-timeline-card');
 await check('large article list renders twelve cards per batch and keeps filtering',async()=>{assert.equal(await page.locator('.post-timeline-card').count(),12);await page.locator('.browse-more').click();assert.equal(await page.locator('.post-timeline-card').count(),24);await page.locator('.search input').fill('article 199');assert.equal(await page.locator('.post-timeline-card').count(),1);});
 await check('display images are smaller WebP; repeat reads validate with 304',async()=>{const r=await fetch(origin+cover+'?w=480');assert.equal(r.headers.get('Content-Type'),'image/webp');const bytes=await r.arrayBuffer();assert(bytes.byteLength<original.length/8);const again=await fetch(origin+cover+'?w=480',{headers:{'If-None-Match':r.headers.get('ETag')}});assert.equal(again.status,304);assert.equal((await again.arrayBuffer()).byteLength,0);});
 await check('directory appears before delayed formula library; only selected article is fetched',async()=>{let release;const gate=new Promise(r=>release=r);await page.route('**/assets/content/math.js',async route=>{await gate;await route.continue();});try{await page.locator('.post-timeline-card').click();await page.waitForSelector('.article-toc:not([hidden]) .toc-link',{state:'attached'});assert(await page.locator('.article-mobile-toc summary').isVisible());assert(requests.includes('/api/post/article-199'));assert(!requests.includes('/api/post/article-198'));assert.equal(await page.locator('.article-body h2').count(),1);}finally{release();}await page.waitForSelector('.katex');await page.unroute('**/assets/content/math.js');});
 await page.evaluate(()=>location.hash='album/0');await page.waitForSelector('.album-photos img');
 await check('album inventory is fetched only on entry and photos are batched',async()=>{assert(requests.includes('/api/album/0'));assert.equal(await page.locator('.album-photos a').first().getAttribute('href'),cover);assert.equal(await page.locator('.album-photos a[href="'+albumCover+'"]').count(),0);assert.equal(await page.locator('.album-photos img').count(),12);await page.locator('.browse-more').click();assert.equal(await page.locator('.album-photos img').count(),24);});
 await page.goto(origin+'/editor');await page.waitForFunction(()=>window.BlogMediaUpload);
 await check('new upload preserves the exact original and creates display versions',async()=>{const result=await page.evaluate(async cover=>{const file=new File([await(await fetch(cover)).blob()],'test.png',{type:'image/png'});const body=await window.BlogMediaUpload.form(file);const response=await fetch('/api/image',{method:'POST',headers:{'X-Blog-Editor':'1'},body});return {status:response.status,...await response.json()};},cover);assert.equal(result.status,200);const stored=await fs.readFile(path.join(dir,result.url.slice(1)));assert.equal(hash(stored),hash(original));const display=await fetch(origin+result.url+'?w=480');assert.equal(display.headers.get('Content-Type'),'image/webp');assert((await display.arrayBuffer()).byteLength<stored.length/8);});
 await check('GIF upload keeps animated-format bytes and generates no static replacement',async()=>{const result=await page.evaluate(async()=>{const bytes=Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'),c=>c.charCodeAt(0));const body=await window.BlogMediaUpload.form(new File([bytes],'test.gif',{type:'image/gif'}));const keys=[...body.keys()];const r=await fetch('/api/image',{method:'POST',headers:{'X-Blog-Editor':'1'},body});return {keys,...await r.json()};});assert.deepEqual(result.keys,['original']);const r=await fetch(origin+result.url+'?w=480');assert.equal(r.headers.get('Content-Type'),'image/gif');const raw=await r.arrayBuffer();assert.equal(Buffer.from(raw).toString('base64'),'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7');});
 assert.deepEqual(errors,[]);assert.equal(hash(await fs.readFile(path.join(root,'blog-data.js'))),privateBefore);
}finally{await browser.close();server.kill();await fs.writeFile(path.join(dir,'results.json'),JSON.stringify({results,errors},null,2));}
console.log(JSON.stringify({passed:results.filter(x=>x.passed).length,total:results.length,dir}));if(results.some(x=>!x.passed))process.exitCode=1;
