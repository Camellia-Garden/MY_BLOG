const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const {WIDTHS,VERSION,variantKey,animated}=require('./media-policy.cjs');
const pending=new Map();
async function makeVariants(bytes,{mask=false}={}) {
 const sharp=require('sharp');
 const meta=await sharp(bytes,{animated:true,limitInputPixels:100_000_000}).metadata();
 const type={gif:'image/gif',png:'image/png',webp:'image/webp'}[meta.format];
 if((meta.pages||1)>1||animated(bytes,type))return [];
 const variants=[];
 for(const width of WIDTHS){
  let output;
  const resized=sharp(bytes,{limitInputPixels:100_000_000}).rotate().resize({width,withoutEnlargement:true});
  if(mask){
    // CSS uses only alpha; the source mask's photographic RGB is irrelevant.
    const {data,info}=await resized.ensureAlpha().extractChannel('alpha').raw().toBuffer({resolveWithObject:true});
    output=await sharp({create:{width:info.width,height:info.height,channels:3,background:'#ffffff'}}).joinChannel(data,{raw:{width:info.width,height:info.height,channels:1}}).webp({lossless:true}).toBuffer();
  }else output=await resized.webp({quality:82,alphaQuality:100,effort:4}).toBuffer();
  variants.push({width,bytes:output});
 }
 return variants;
}
async function localVariant(source,cacheRoot,width){
 const key=source+'|'+cacheRoot;
 if(!pending.has(key))pending.set(key,(async()=>{
  const bytes=await fs.readFile(source),signature=crypto.createHash('sha256').update(bytes).digest('hex');
  const dir=path.join(cacheRoot,VERSION,signature);await fs.mkdir(dir,{recursive:true});
  const requested=path.join(dir,width+'.webp');
  try{await fs.access(requested);return dir;}catch{}
  const variants=await makeVariants(bytes,{mask:source.includes('character-mask')});
  for(const variant of variants)await fs.writeFile(path.join(dir,variant.width+'.webp'),variant.bytes,{flag:'wx'}).catch(e=>{if(e.code!=='EEXIST')throw e;});
  return variants.length?dir:null;
 })().finally(()=>pending.delete(key)));
 const dir=await pending.get(key);return dir?fs.readFile(path.join(dir,width+'.webp')):null;
}
module.exports={makeVariants,localVariant,variantKey,WIDTHS,animated};
