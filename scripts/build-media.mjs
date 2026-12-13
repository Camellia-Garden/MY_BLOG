import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
const root=path.resolve(import.meta.dirname,'..'),dir=path.join(root,'assets/media');
await fs.mkdir(dir,{recursive:true});
const assets={},files=[];
for(const name of ['wallpaper','wallpaper-night','uptime-mascot']){
  assets[name]={};
  for(const width of [480,960,1600]){
    const bytes=await sharp(path.join(root,'assets',name+'.png')).resize({width,withoutEnlargement:true}).webp({quality:82,alphaQuality:100}).toBuffer();
    const sha256=crypto.createHash('sha256').update(bytes).digest('hex'),file=`${name}-${width}-${sha256.slice(0,12)}.webp`;
    await fs.writeFile(path.join(dir,file),bytes);assets[name][width]='/assets/media/'+file;files.push({file,sha256,bytes:bytes.length});
  }
  if(name.startsWith('wallpaper')){
    const bytes=await sharp(path.join(root,'assets',name+'.png')).webp({quality:82,alphaQuality:100}).toBuffer();
    const sha256=crypto.createHash('sha256').update(bytes).digest('hex'),file=`${name}-full-${sha256.slice(0,12)}.webp`;
    await fs.writeFile(path.join(dir,file),bytes);assets[name].full='/assets/media/'+file;files.push({file,sha256,bytes:bytes.length});
  }
}
await fs.writeFile(path.join(dir,'manifest.json'),JSON.stringify({assets,files},null,2)+'\n');
await fs.writeFile(path.join(root,'media-assets.js'),'window.BLOG_MEDIA_ASSETS = '+JSON.stringify(assets)+';\n');
console.log('Built '+files.length+' public example display images; originals retained.');
