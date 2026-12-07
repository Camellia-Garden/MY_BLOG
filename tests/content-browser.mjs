import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:net';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {showcase,oldArticle,fence,sine,logic,triangle,safety,pwm,animation,longCode,whitespace} from './fixtures.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'), dir=path.join(root,'.content-lab','browser-'+Date.now());
await mkdir(dir,{recursive:true});
const privateHash=await readFile(path.join(root,'blog-data.js')).then(bytes=>createHash('sha256').update(bytes).digest('hex')).catch(()=>null);
const seed={profile:{},settings:{},activity:{},activityLog:[],moments:[],albums:[],projects:[],posts:[oldArticle,{slug:'content-showcase',title:'内容能力验收',date:'2026-12-07',category:'测试',tags:[],excerpt:'',body:showcase,contentFormat:'markdown-v2',cover:'',section:'posts'}]};
await writeFile(path.join(dir,'blog-data.js'),'window.BLOG_DATA = '+JSON.stringify(seed)+';\n');
const probe=createServer().listen(0,'127.0.0.1');await new Promise(resolve=>probe.once('listening',resolve));const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
const origin=`http://127.0.0.1:${port}`;
const server=spawn(process.execPath,['editor-server.cjs'],{cwd:root,env:{...process.env,BLOG_LOCAL_PORT:String(port),BLOG_LOCAL_DATA_DIR:dir},stdio:['ignore','pipe','pipe'],windowsHide:true});
let serverLog='';server.stdout.on('data',v=>serverLog+=v);server.stderr.on('data',v=>serverLog+=v);
for(let i=0;i<60;i++){try{if((await fetch(origin+'/api/capabilities')).ok)break;}catch{}await new Promise(resolve=>setTimeout(resolve,100));}
const browser=await chromium.launch(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE,headless:true}:{...(process.platform==='win32'?{channel:'msedge'}:{}),headless:true});
const context=await browser.newContext({viewport:{width:1440,height:1000},permissions:['clipboard-read','clipboard-write']});
await context.addInitScript(()=>{if(!navigator.clipboard)return;const write=navigator.clipboard.writeText.bind(navigator.clipboard);navigator.clipboard.writeText=text=>{window.__copiedText=text;return write(text);};});
const page=await context.newPage(), results=[],errors=[],external=[],failedRequests=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('requestfailed',r=>failedRequests.push({url:r.url(),error:r.failure()?.errorText}));
await context.route('https://**/*',route=>{external.push(route.request().url());route.abort();});
async function check(name,fn){try{await fn();results.push({name,pass:true});console.log('PASS '+name);}catch(error){results.push({name,pass:false,error:error.stack});console.error('FAIL '+name+' '+error.message);console.log(await page.evaluate(()=>({status:[...document.querySelectorAll('.content-status')].map(el=>el.textContent),heights:[...document.querySelectorAll('.interactive-frame')].map(el=>el.style.height)})).catch(()=>({})));await page.screenshot({path:path.join(dir,'failure-'+results.length+'.png'),fullPage:false}).catch(()=>{});}}
async function render(source,options={}){await page.evaluate(async({source,options})=>{let host=document.getElementById('test-content');if(!host){host=document.createElement('div');host.id='test-content';host.className='article-body';host.style.cssText='max-width:850px;padding:16px;margin:auto';document.querySelector('#app').replaceChildren(host);}await window.BlogContent.render(host,source,options);},{source,options});}
async function innerAt(index){const outer=page.locator('.interactive-stage > iframe').nth(index);await outer.waitFor({timeout:12000});return outer.contentFrame().locator('iframe').contentFrame();}
try {
  await page.goto(origin+'/#post/content-showcase');
  await check('Markdown, KaTeX, 5 Mermaid diagrams and SVG render locally',async()=>{
    await page.locator('.katex').first().waitFor();await page.waitForFunction(()=>document.querySelectorAll('.diagram-block img').length===7,{},{timeout:30000});
    assert.equal(await page.locator('.article-body table').count(),1);assert.equal(await page.locator('.article-body input[type=checkbox]').count(),2);assert.ok(await page.locator('.article-body .code-block').count()>=17);assert.ok(await page.locator('.hljs-keyword').count()>0);
    assert.equal(await page.evaluate(()=>!!window.xss||!!window.ordinaryCodeExecuted),false);
    const escape=await page.locator('.article-body').innerText();assert.ok(escape.includes('末尾仍然正常'));
    assert.equal(await page.locator('.diagram-block .content-error').count(),0);
  });
  await check('copy button preserves all raw whitespace and excludes UI labels',async()=>{
    const blocks=page.locator('.article-body > .code-block');const block=blocks.nth(3);await block.getByRole('button',{name:'复制',exact:true}).click();
    assert.equal(await page.evaluate(()=>window.__copiedText),whitespace+'\n');
    assert.equal((await page.evaluate(()=>navigator.clipboard.readText())).replaceAll('\r\n','\n'),(whitespace+'\n').replaceAll('\r\n','\n'));
    assert.equal(await block.getByRole('button',{name:'代码已复制'}).count(),1);
    await block.getByRole('button',{name:'行号',exact:true}).click();assert.match(await block.getAttribute('class'),/no-line-numbers/);
    const long=blocks.nth(16);await long.getByRole('button',{name:'展开全部代码'}).click();assert.doesNotMatch(await long.getAttribute('class'),/is-collapsed/);
    await long.getByRole('button',{name:'复制',exact:true}).click();assert.equal(await page.evaluate(()=>window.__copiedText),longCode+'\n');
  });
  await check('editor preview, toolbar, block edit, save and reload are lossless',async()=>{
    await page.goto(origin+'/editor?panel=posts');await page.waitForFunction(()=>document.querySelector('#post-form select[name=selection]').options.length===3);
    await page.locator('#post-form [name=slug]').fill('saved-content');await page.locator('#post-form [name=title]').fill('保存与重新打开');
    const source='# Saved\n\n'+fence('javascript','\tconst value = 42;  ')+fence('interactive height=280',logic);
    await page.locator('#post-body').fill(source);await page.getByRole('button',{name:'对照',exact:true}).click();await page.locator('.content-preview .code-block').first().waitFor();
    await page.locator('#post-form button[type=submit]').click();await page.waitForFunction(()=>document.getElementById('notice').textContent.includes('已保存'));
    await page.reload();await page.waitForFunction(()=>document.querySelector('#post-form select[name=selection]').options.length===4);await page.locator('#post-form [name=selection]').selectOption('saved-content');
    assert.equal(await page.locator('#post-body').inputValue(),source);assert.equal(await page.locator('#post-form [name=contentFormat]').inputValue(),'markdown-v2');
    await page.locator('#post-body').evaluate(el=>{el.focus();const pos=el.value.indexOf('const');el.setSelectionRange(pos,pos);});await page.getByRole('button',{name:'编辑当前块',exact:true}).click();
    await page.locator('.content-block-dialog[open]').waitFor();await page.getByLabel('内容块源码',{exact:true}).fill('\tconst value = 43;  \n');await page.getByRole('button',{name:'应用到正文'}).click();assert.ok((await page.locator('#post-body').inputValue()).includes('43;  '));
    await page.locator('#post-form button[type=submit]').click();await page.waitForFunction(()=>document.getElementById('notice').textContent.includes('已保存'));
    const saved=await (await fetch(origin+'/api/data')).json();assert.match(saved.posts.find(p=>p.slug==='saved-content').body,/43;  /);assert.deepEqual(saved.posts.find(p=>p.slug==='legacy-check'),oldArticle);
    await page.locator('#post-body').evaluate(el=>{el.focus();el.setSelectionRange(el.value.length,el.value.length);});await page.getByRole('button',{name:'交互 HTML',exact:true}).click();
    const sample=page.locator('.content-block-dialog .interactive-frame').contentFrame().locator('iframe').contentFrame();await sample.locator('#count').click();assert.equal(await sample.locator('#count').textContent(),'点击计数：1');await page.getByRole('button',{name:'取消',exact:true}).click();
    await page.goto(origin+'/#post/saved-content');await page.locator('.interactive-frame').first().waitFor();
  });
  await check('multiple live components, sliders, logic, pointer drag and autoheight',async()=>{
    await render(fence('interactive height=380',sine)+fence('interactive height=auto',logic)+fence('interactive height=380',triangle)+fence('interactive height=260',safety));
    const first=await innerAt(0);await first.locator('#amp').fill('1.7');assert.match(await first.locator('#value').textContent(),/A=1.7/);
    const second=await innerAt(1);await second.locator('#a').check();await second.locator('#b').check();assert.equal(await second.locator('#logic-result').textContent(),'1');
    await second.locator('#gate').selectOption('XOR');assert.equal(await second.locator('#logic-result').textContent(),'0');
    await page.locator('.interactive-block').nth(2).scrollIntoViewIfNeeded();const third=await innerAt(2);const circle=third.locator('circle').first(), bounds=await circle.boundingBox();const before=await third.locator('#points').textContent();await page.mouse.move(bounds.x+10,bounds.y+10);await page.mouse.down();await page.mouse.move(bounds.x+45,bounds.y-25,{steps:5});await page.mouse.up();assert.notEqual(await third.locator('#points').textContent(),before);
    await page.locator('.interactive-block').nth(3).scrollIntoViewIfNeeded();const fourth=await innerAt(3);await fourth.locator('#isolation').filter({hasText:'fetch'}).waitFor();const isolation=JSON.parse(await fourth.locator('#isolation').textContent());assert.deepEqual(Object.values(isolation),Array(5).fill('blocked'));
    await page.waitForFunction(()=>Number.parseFloat(document.querySelectorAll('.interactive-frame')[1]?.style.height)<360);
  });
  await check('theme sync, stop, reset, runtime exceptions and ordinary infinite loop recovery',async()=>{
    await page.evaluate(()=>document.body.classList.add('night-mode'));const first=await innerAt(0);await first.locator('html[data-theme=dark]').waitFor();
    await page.locator('.interactive-block').first().getByRole('button',{name:'停止',exact:true}).click();assert.equal(await page.locator('.interactive-block').first().locator('.interactive-frame').count(),0);
    await page.locator('.interactive-block').first().getByRole('button',{name:'运行 / 重置',exact:true}).click();const reset=await innerAt(0);assert.equal(await reset.locator('#amp').inputValue(),'1');
    await render(fence('interactive','<script>while(true){}</script>')+fence('interactive','<script>throw new Error("isolated")</script>')+'\n# Survived');
    await page.waitForFunction(()=>[...document.querySelectorAll('#test-content .content-status')].every(el=>el.textContent.startsWith('组件错误：')),{},{timeout:12000});assert.equal(await page.locator('#test-content h1').textContent(),'Survived');assert.equal(await page.locator('.interactive-frame').count(),0);
  });
  await check('PWM, animation and repeated calculations keep running after idle',async()=>{
    await render(fence('interactive height=300',pwm)+fence('interactive height=220',animation)+fence('interactive height=360',sine));
    const first=await innerAt(0);await first.locator('#duty').fill('70');assert.equal(await first.locator('#duty-value').textContent(),'70%');
    const second=await innerAt(1);const before=Number(await second.locator('#ticks').textContent());await page.waitForTimeout(500);assert.ok(Number(await second.locator('#ticks').textContent())>before);
    await page.locator('.interactive-block').nth(2).scrollIntoViewIfNeeded();const third=await innerAt(2);
    for(const value of ['1.2','1.4','1.6','1.8']){await page.waitForTimeout(180);await third.locator('#amp').fill(value);assert.match(await third.locator('#value').textContent(),new RegExp('A='+value));}
  });
  await check('full HTML attributes, inline modules, forms and same-origin navigation isolation',async()=>{
    const requests=[];const listener=request=>{if(request.url().includes('/api/data')||request.url().includes('/api/save'))requests.push(request.url());};page.on('request',listener);
    try{
      const source='<!doctype html><html lang="zh-CN"><head><style>body.component{padding:17px}</style></head><body class="component" onload="document.body.dataset.loaded=\'yes\'"><output id="module">pending</output><script type="module">const answer = await Promise.resolve(42);document.getElementById("module").textContent=String(answer);</script><form action="/api/save" method="post"><button id="submit">提交</button></form><button id="nav" onclick="try{parent.location=\'/api/data\'}catch{}">导航</button></body></html>';
      await render(fence('interactive height=auto',source));const inner=await innerAt(0);await inner.locator('body.component[data-loaded=yes]').waitFor();assert.equal(await inner.locator('#module').textContent(),'42');await inner.locator('#submit').click();await inner.locator('#nav').click();await page.waitForTimeout(200);assert.equal(requests.length,0);
      await render(fence('interactive','<script>location.href="'+origin+'/api/data"</script>'));await page.waitForTimeout(500);assert.equal(requests.length,0);
    }finally{page.off('request',listener);}
  });
  await check('XSS, SVG, opaque storage, network, popup, top navigation and fake messages',async()=>{
    const start=external.length;
    const bad=`<button id="attack">attack</button><script>addEventListener('message',()=>{});document.getElementById('attack').onclick=()=>{try{top.location='https://attacker.invalid/top'}catch{}try{window.open('https://attacker.invalid/popup')}catch{}try{fetch('https://attacker.invalid/fetch').catch(()=>{})}catch{}try{const i=new Image();i.src='https://attacker.invalid/image'}catch{}try{parent.postMessage({type:'blog-editor-saved'},'*')}catch{}document.body.dataset.done='yes';};</script>`;
    await render('[bad](javascript:alert(1))\n\n<img src=x onerror="window.XSS=1">\n\n'+fence('svg','<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 40" onload="top.XSS=1"><script>top.XSS=1</script><text x="1" y="30">OK</text></svg>')+fence('interactive',bad));
    const iframe=await innerAt(0);await iframe.locator('#attack').click();await page.waitForTimeout(400);assert.equal(await page.evaluate(()=>!!window.XSS),false);assert.equal(page.url(),origin+'/#post/saved-content');assert.equal(context.pages().length,1);
    assert.ok(!external.slice(start).some(url=>url.includes('attacker.invalid')));
    const original=await page.locator('.interactive-frame').evaluate(el=>el.style.height);await page.evaluate(()=>window.postMessage({channel:'fake',type:'height',value:999999},'*'));await page.waitForTimeout(100);assert.equal(await page.locator('.interactive-frame').evaluate(el=>el.style.height),original);
    await render(fence('interactive','<script>location.href="https://attacker.invalid/self"</script>'));await page.waitForTimeout(600);assert.ok(!external.slice(start).some(url=>url.includes('attacker.invalid')));
  });
  await check('mobile width, touch drag, copy, diagram and dark reading style',async()=>{
    await page.setViewportSize({width:390,height:844});
    await render('# 手机阅读\n\n'+fence('javascript',longCode)+'\n| A | B |\n|---|---|\n| '+('x'.repeat(100))+' | 内容 |\n\n\\[\\int_0^1 x^2 dx\\]\n'+fence('interactive height=320',triangle));
    await page.locator('.interactive-block').scrollIntoViewIfNeeded();const inner=await innerAt(0);const before=await inner.locator('#points').textContent();
    const svg=inner.locator('#triangle'),point=inner.locator('circle').first();await point.dispatchEvent('pointerdown',{pointerId:1,pointerType:'touch',bubbles:true});await svg.dispatchEvent('pointermove',{pointerId:1,pointerType:'touch',clientX:210,clientY:120,bubbles:true});await svg.dispatchEvent('pointerup',{pointerId:1,pointerType:'touch',bubbles:true});assert.notEqual(await inner.locator('#points').textContent(),before);
    const width=await page.evaluate(()=>({doc:document.documentElement.scrollWidth,view:innerWidth}));assert.ok(width.doc<=width.view+1,JSON.stringify(width));
    const code=page.locator('#test-content > .code-block');await code.getByRole('button',{name:'复制',exact:true}).click();assert.equal(await page.evaluate(()=>window.__copiedText),longCode+'\n');
    await page.screenshot({path:path.join(dir,'mobile-dark.png'),fullPage:false});
  });
  await check('old article, lazy mount and route disposal remain usable',async()=>{
    await page.setViewportSize({width:1280,height:900});await page.goto(origin+'/#post/legacy-check');await page.locator('.legacy-line').waitFor({state:'attached'});assert.match(await page.locator('.article-body').innerText(),/第一行/);
    await page.goto(origin+'/#post/content-showcase');await page.locator('.katex').first().waitFor();assert.equal(await page.locator('.interactive-frame').count(),0);
    await page.locator('.interactive-block').first().scrollIntoViewIfNeeded();await page.locator('.interactive-frame').first().waitFor();await page.evaluate(()=>location.hash='#posts');await page.locator('.post-timeline').waitFor();assert.equal(await page.locator('.interactive-frame').count(),0);
    await page.goto(origin+'/#post/content-showcase');await page.locator('.code-block').first().waitFor();await page.evaluate(()=>document.body.classList.remove('night-mode'));await page.locator('.code-block').first().scrollIntoViewIfNeeded();await page.screenshot({path:path.join(dir,'desktop-light.png'),fullPage:false});
  });
} finally {
  const finalHash=await readFile(path.join(root,'blog-data.js')).then(bytes=>createHash('sha256').update(bytes).digest('hex')).catch(()=>null);results.push({name:'real personal data unchanged',pass:privateHash===finalHash});
  await writeFile(path.join(dir,'results.json'),JSON.stringify({results,errors,external,failedRequests,serverLog},null,2));
  console.log(JSON.stringify({report:dir,passed:results.filter(r=>r.pass).length,total:results.length,errors},null,2));
  await browser.close();server.kill();
  if(results.some(r=>!r.pass))process.exitCode=1;
}
