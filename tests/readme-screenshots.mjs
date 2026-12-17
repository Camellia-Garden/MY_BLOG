import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdir, writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import path from 'node:path';

// Build public showcase images from fictional content against an isolated data directory.
const root=path.resolve(import.meta.dirname,'..');
const dataDir=path.resolve(process.argv[2]||path.join(root,'.content-lab','readme-preview'));
const output=path.join(root,'docs','images');
if(!dataDir.startsWith(path.resolve(root,'.content-lab')+path.sep))throw Error('Use an isolated data directory under .content-lab.');
await mkdir(dataDir,{recursive:true});await mkdir(output,{recursive:true});
const seed={profile:{name:'Camellia'},settings:{coverQuote:'留住生活的\n微光',coverAuthor:'一个收藏好奇与日常的小天地'},activity:{},activityLog:[],moments:[],albums:[],projects:[],posts:[
  {slug:'readme-sample',title:'从一个小实验开始',date:'2026-12-17',category:'学习手记',tags:['数学'],reading:'2 分钟阅读',excerpt:'把一次推导和一点发现留在这里。',cover:'',section:'posts',body:'这是项目介绍演示用的示例文章。'}
]};
await writeFile(path.join(dataDir,'blog-data.js'),'window.BLOG_DATA = '+JSON.stringify(seed)+';\n');

const listener=createServer().listen(0,'127.0.0.1');await new Promise(resolve=>listener.once('listening',resolve));const port=listener.address().port;await new Promise(resolve=>listener.close(resolve));
const origin=`http://127.0.0.1:${port}`;
const server=spawn(process.execPath,['editor-server.cjs'],{cwd:root,env:{...process.env,BLOG_LOCAL_PORT:String(port),BLOG_LOCAL_DATA_DIR:dataDir},stdio:'ignore',windowsHide:true});
let browser,context;
try{
  for(let i=0;i<80;i++){try{if((await fetch(origin+'/api/capabilities')).ok)break;}catch{}await new Promise(resolve=>setTimeout(resolve,100));}
  browser=await chromium.launch({headless:true,channel:'msedge'});
  context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,colorScheme:'light',timezoneId:'Asia/Shanghai',reducedMotion:'reduce'});
  // Use only the local sample data; skip the optional remote reading companion.
  await context.route('https://**/*',route=>route.abort());
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin+'/#home',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('.cover-center');
  const settle=async()=>{await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.querySelectorAll('img')].filter(img=>img.getBoundingClientRect().bottom>0&&img.getBoundingClientRect().top<innerHeight).map(img=>img.decode().catch(()=>{})));});};
  for(const [name,theme,scroll] of [['home-day','day',0],['home-night','night',900]]){
    if(theme==='night'){await page.goto(origin+'/#home',{waitUntil:'domcontentloaded'});await page.locator('[data-theme-toggle]').click();}
    await page.waitForFunction(theme=>document.body.classList.contains('night-mode')===(theme==='night'),theme);
    await page.waitForTimeout(350);if(scroll)await page.evaluate(y=>scrollTo(0,y),scroll);await settle();
    await page.screenshot({path:path.join(output,name+'.webp'),type:'webp',quality:94,animations:'disabled'});
  }
  if(errors.length)throw Error(errors.join('\n'));
  console.log('README screenshots captured:',output);
}finally{await context?.close();await browser?.close();if(server.exitCode===null){server.kill();await new Promise(resolve=>server.once('exit',resolve));}}
