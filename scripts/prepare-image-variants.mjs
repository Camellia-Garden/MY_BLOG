// Build display copies from an explicit local manifest. Never overwrites sources.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import processing from '../image-processing.cjs';
const manifestFile=process.argv[2],output=process.argv[3];
if(!manifestFile||!output)throw Error('Usage: node scripts/prepare-image-variants.mjs sources.json output-directory');
const inputs=JSON.parse(await fs.readFile(manifestFile,'utf8')),dir=path.resolve(output),report=[];
await fs.mkdir(dir,{recursive:true});
const valid=/^\/(?:personal\/(?:uploads\/[a-f0-9-]{36}\.(?:png|jpg|webp|gif)|wallpapers\/wallpaper-\d{2}\.png|character(?:-mask)?\.png)|(?:public|private)\/images\/[a-f0-9-]{36}\.(?:png|jpg|webp|gif))$/;
for(const input of inputs){
  if(!valid.test(input.source))throw Error('Unsupported image source');
  const bytes=await fs.readFile(input.file),sourceSha=crypto.createHash('sha256').update(bytes).digest('hex');
  if(input.sha256&&sourceSha!==input.sha256)throw Error('Source hash mismatch');
  const variants=await processing.makeVariants(bytes,{mask:input.source.endsWith('character-mask.png')});
  const files=[];
  for(const variant of variants){
    const key=processing.variantKey(input.source,variant.width),file=path.join(dir,key);await fs.mkdir(path.dirname(file),{recursive:true});
    await fs.writeFile(file,variant.bytes);files.push({key,file,width:variant.width,bytes:variant.bytes.length,sha256:crypto.createHash('sha256').update(variant.bytes).digest('hex')});
  }
  report.push({source:input.source,sourceSha,originalBytes:bytes.length,animated:!variants.length,files});
}
await fs.writeFile(path.join(dir,'manifest.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({images:report.length,displayFiles:report.reduce((n,r)=>n+r.files.length,0),originalBytes:report.reduce((n,r)=>n+r.originalBytes,0),displayBytes:report.reduce((n,r)=>n+r.files.reduce((s,f)=>s+f.bytes,0),0)}));
