import {build} from 'esbuild';
import {mkdir,readFile,writeFile,copyFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root,'assets','content');
await mkdir(output,{recursive:true});
const common = {absWorkingDir:root,bundle:true,minify:true,target:'es2020',legalComments:'eof',logLevel:'warning',metafile:true};
const packages=new Set(),emitted=new Set();
function track(result){for(const file of Object.keys(result.metafile.inputs)){const match=file.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//);if(match)packages.add(match[1]);}for(const file of Object.keys(result.metafile.outputs))emitted.add(path.relative(output,path.resolve(root,file)).replaceAll('\\','/'));}
for (const name of ['core','highlight','math','acorn']) track(await build({...common,entryPoints:[`content/vendor-${name}.mjs`],outfile:`assets/content/${name}.js`,format:'iife'}));
track(await build({...common,entryPoints:{mermaid:'content/vendor-mermaid.mjs'},outdir:'assets/content',format:'esm',splitting:true,chunkNames:'chunks/[name]-[hash]'}));
await copyFile(path.join(root,'node_modules/katex/dist/katex.min.css'),path.join(output,'katex.min.css'));
await mkdir(path.join(output,'fonts'),{recursive:true});
// KaTeX's CSS lists woff2, woff and ttf fallbacks; preserve all references.
for (const name of await readdir(path.join(root,'node_modules/katex/dist/fonts'))) {await copyFile(path.join(root,'node_modules/katex/dist/fonts',name),path.join(output,'fonts',name));emitted.add('fonts/'+name);}
const dependencies = JSON.parse(await readFile(path.join(root,'package.json'),'utf8')).devDependencies;
const licenses = [];
for (const pkg of [...packages].sort()) {
  const dir = path.join(root,pkg), meta=JSON.parse(await readFile(path.join(dir,'package.json'),'utf8'));
  const files = await readdir(dir);
  const license = files.find(x => /^licen[cs]e(?:\.txt|\.md)?$/i.test(x));
  if (license) licenses.push(`## ${meta.name} ${meta.version}\n\n${await readFile(path.join(dir,license),'utf8')}`);
  else licenses.push(`## ${meta.name} ${meta.version}\n\nLicense: ${meta.license}; ${JSON.stringify(meta.repository||'')}`);
}
await writeFile(path.join(output,'LICENSES.txt'), licenses.join('\n\n'));
const files = [];
emitted.add('katex.min.css');emitted.add('LICENSES.txt');
for(const name of emitted){const bytes=await readFile(path.join(output,name));files.push({path:name,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});}
await writeFile(path.join(output,'manifest.json'),JSON.stringify({dependencies,files:files.sort((a,b)=>a.path.localeCompare(b.path))},null,2)+'\n');
console.log(JSON.stringify({files:files.length,bytes:files.reduce((sum,f)=>sum+f.bytes,0),entryPoints:files.filter(f=>!f.path.includes('/')).map(f=>({path:f.path,bytes:f.bytes}))},null,2));
