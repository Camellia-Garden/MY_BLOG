import {mkdir,writeFile,access} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {showcase,oldArticle} from '../tests/fixtures.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const dir=path.join(root,'.content-lab','demo');
await mkdir(dir,{recursive:true});
const file=path.join(dir,'blog-data.js');
try{await access(file);}catch{
  const data={profile:{name:'Camellia · 内容验收',signature:'独立测试数据'},settings:{},activity:{},activityLog:[],moments:[],albums:[],projects:[],posts:[{slug:'content-showcase',title:'内容渲染与交互综合验收',date:'2026-12-07',category:'本地测试',tags:['Markdown','公式','交互'],excerpt:'多语言代码、数学、图形、交互与安全隔离。',body:showcase,contentFormat:'markdown-v2',cover:'',section:'posts'},oldArticle]};
  await writeFile(file,'window.BLOG_DATA = '+JSON.stringify(data,null,2)+';\n',{flag:'wx'});
  await writeFile(path.join(dir,'综合测试文章.md'),showcase,{flag:'wx'});
}
if(!process.argv.includes('--prepare')){
  const port=process.env.BLOG_DEMO_PORT||'4175';
  console.log(`综合文章 http://127.0.0.1:${port}/#post/content-showcase\n编辑预览 http://127.0.0.1:${port}/editor?panel=posts&slug=content-showcase\n独立数据：${dir}`);
  const child=spawn(process.execPath,[path.join(root,'editor-server.cjs')],{cwd:root,env:{...process.env,BLOG_LOCAL_PORT:port,BLOG_LOCAL_DATA_DIR:dir},stdio:'inherit',windowsHide:true});
  process.on('SIGINT',()=>child.kill());process.on('SIGTERM',()=>child.kill());child.on('exit',code=>process.exitCode=code||0);
}
