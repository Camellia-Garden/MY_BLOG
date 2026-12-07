import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:net';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const dir=path.join(root,'.content-lab','navigation-'+Date.now());await mkdir(dir,{recursive:true});
const hash=async()=>readFile(path.join(root,'blog-data.js')).then(b=>createHash('sha256').update(b).digest('hex')).catch(()=>null),before=await hash();
const paragraph='正文段落用于验证标题定位，点击目录后应保留文章路由和阅读宽度。\n\n'.repeat(12);
const levels=[1,2,3,4,5,6,2,4,1,2];
const body=levels.map((level,i)=>'#'.repeat(level)+' '+(i===1||i===6?'重复标题':'章节 '+(i+1))+'\n\n'+paragraph).join('\n')+'\n```markdown\n# 代码中的标题不进目录\n```\n';
const post=(slug,body,contentFormat)=>({slug,title:slug,date:'2026-12-07',category:'测试',tags:[],excerpt:'',cover:'',section:'posts',body,...(contentFormat?{contentFormat}:{})});
const seed={profile:{},settings:{},activity:{},activityLog:[],moments:[],albums:[],projects:[],posts:[post('navigation',body,'markdown-v2'),post('no-headings','只有普通正文。'),post('legacy-navigation','## 旧文标题\n\n'+paragraph+'### 旧文子标题\n\n'+paragraph),post('long-navigation',Array.from({length:70},(_,i)=>'## 很长的标题 '+i+' '+('层级内容'.repeat(8))+'\n\n段落。').join('\n'))]};
await writeFile(path.join(dir,'blog-data.js'),'window.BLOG_DATA = '+JSON.stringify(seed)+';\n');
const probe=createServer().listen(0,'127.0.0.1');await new Promise(r=>probe.once('listening',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
const origin=`http://127.0.0.1:${port}`,server=spawn(process.execPath,['editor-server.cjs'],{cwd:root,env:{...process.env,BLOG_LOCAL_PORT:String(port),BLOG_LOCAL_DATA_DIR:dir},stdio:'pipe',windowsHide:true});
let serverLog='';server.stdout.on('data',x=>serverLog+=x);server.stderr.on('data',x=>serverLog+=x);
for(let i=0;i<60;i++){try{if((await fetch(origin+'/api/capabilities')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
const browser=await chromium.launch(process.env.BROWSER_EXECUTABLE?{headless:true,executablePath:process.env.BROWSER_EXECUTABLE}:{headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
const context=await browser.newContext({viewport:{width:1280,height:900},hasTouch:true}),page=await context.newPage(),results=[],errors=[];
await context.route('https://**/*',route=>route.abort());page.on('pageerror',e=>errors.push(e.message));
const wait=()=>page.waitForFunction(()=>document.querySelector('.article-toc:not([hidden]) .toc-link'));
async function check(name,fn){try{await fn();results.push({name,pass:true});console.log('PASS '+name);}catch(e){results.push({name,pass:false,error:e.stack});console.error('FAIL '+name+' '+e.message);await page.screenshot({path:path.join(dir,'failure-'+results.length+'.png')});}}
async function aligned(id){await page.waitForFunction(id=>{const e=document.getElementById(id);return e&&Math.abs(e.getBoundingClientRect().top-24)<3;},id);}
try {
  await page.goto(origin+'/#post/navigation');await wait();
  await check('H1-H6 tree, skipped levels, duplicate titles and code exclusion',async()=>{
    assert.equal(await page.locator('.article-toc .toc-link').count(),10);
    assert.deepEqual(await page.locator('.article-toc .toc-link').evaluateAll(els=>els.map(el=>Number(el.className.match(/toc-level-(\d)/)[1]))),levels);
    assert.equal(await page.locator('.article-toc > .toc-outline > .toc-tree > li').count(),2);
    assert.equal(await page.locator('.article-toc button[data-id="section-8"]').evaluate(el=>el.closest('ul').parentElement.querySelector(':scope > .toc-row > .toc-link').dataset.id),'section-7');
    assert.equal(await page.locator('.article-toc .toc-link').filter({hasText:'重复标题'}).count(),2);
    assert.equal(await page.locator('.article-toc .toc-link').filter({hasText:'代码中的标题'}).count(),0);
    assert.equal(await page.locator('.article-side-stack').evaluate(el=>el.firstElementChild.classList.contains('article-toc')),true);
  });
  await check('collapse branches, keyboard jump, focus and unchanged route',async()=>{
    const branch=page.locator('.article-toc [data-branch="section-2"]');await branch.click();
    assert.equal(await branch.getAttribute('aria-expanded'),'false');assert.equal(await page.locator('.article-toc [data-id="section-3"]').isVisible(),false);
    await branch.click();const link=page.locator('.article-toc [data-id="section-6"]');await link.focus();await page.keyboard.press('Enter');await aligned('section-6');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'section-6');assert.equal(await page.evaluate(()=>location.hash),'#post/navigation');
    assert.equal(await link.getAttribute('aria-current'),'location');
  });
  await check('desktop sticky navigation and scroll tracking',async()=>{
    await page.evaluate(()=>window.scrollTo({top:document.getElementById('section-7').getBoundingClientRect().top+scrollY-24,behavior:'instant'}));await aligned('section-7');
    await page.waitForFunction(()=>document.querySelector('.article-toc [data-id="section-7"]').getAttribute('aria-current')==='location');
    const sticky=await page.locator('.article-side-stack').boundingBox();assert.ok(sticky.y>=15&&sticky.y<=22,JSON.stringify(sticky));
    await page.locator('.article-toc [data-id="section-2"]').click();await aligned('section-2');
    await page.screenshot({path:path.join(dir,'desktop-outline.png')});
  });
  await check('mobile touch entry, hierarchy, close on jump and Escape',async()=>{
    await page.setViewportSize({width:390,height:844});await page.evaluate(()=>window.scrollTo({top:document.getElementById('section-5').offsetTop,behavior:'instant'}));
    const summary=page.locator('.article-mobile-toc summary');const box=await summary.boundingBox();assert.ok(box.y>=0&&box.y+box.height<=844);
    await summary.tap();assert.equal(await page.locator('.article-mobile-toc').getAttribute('open'),'');
    await page.locator('.article-mobile-toc [data-id="section-8"]').tap();await aligned('section-8');assert.equal(await page.locator('.article-mobile-toc').getAttribute('open'),null);
    await summary.tap();await page.keyboard.press('Escape');assert.equal(await page.locator('.article-mobile-toc').getAttribute('open'),null);assert.equal(await summary.evaluate(el=>el===document.activeElement),true);
    await summary.tap();await page.locator('.article-header h1').tap();assert.equal(await page.locator('.article-mobile-toc').getAttribute('open'),null);
    await summary.tap();await page.evaluate(()=>document.body.classList.add('night-mode'));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:path.join(dir,'mobile-outline-dark.png')});
  });
  await check('long outline scrolls internally and survives small landscape layout',async()=>{
    await page.goto(origin+'/#post/long-navigation');await wait();await page.setViewportSize({width:667,height:375});await page.locator('.article-mobile-toc summary').tap();
    const panel=page.locator('.article-mobile-toc .toc-outline');assert.ok(await panel.evaluate(el=>el.scrollHeight>el.clientHeight&&el.clientHeight<=innerHeight*.61));
    const last=page.locator('.article-mobile-toc [data-id="section-70"]');await last.tap();assert.equal(await last.getAttribute('aria-current'),'location');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'section-70');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  });
  await check('legacy, headingless article and route cleanup',async()=>{
    await page.goto(origin+'/#post/legacy-navigation');await wait();assert.equal(await page.locator('.article-mobile-toc .toc-link').count(),2);
    await page.locator('.article-mobile-toc summary').tap();await page.locator('.article-mobile-toc [data-id="section-2"]').tap();await aligned('section-2');
    await page.goto(origin+'/#post/no-headings');await page.waitForFunction(()=>document.querySelector('.article-body')?.textContent.includes('只有普通正文'));
    assert.equal(await page.locator('.article-mobile-toc').isVisible(),false);assert.equal(await page.locator('.article-toc').isVisible(),false);
    await page.goto(origin+'/#posts');await page.locator('.post-timeline').waitFor();assert.equal(await page.locator('.article-mobile-toc').count(),0);
    await page.goto(origin+'/#post/navigation');await wait();assert.equal(await page.locator('.article-mobile-toc').count(),1);assert.deepEqual(errors,[]);
  });
} finally {
  results.push({name:'real personal data unchanged',pass:before===await hash()});
  await writeFile(path.join(dir,'results.json'),JSON.stringify({results,errors,serverLog},null,2));console.log(JSON.stringify({report:dir,passed:results.filter(x=>x.pass).length,total:results.length,errors}));
  await browser.close();server.kill();if(results.some(x=>!x.pass))process.exitCode=1;
}
