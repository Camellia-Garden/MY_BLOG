import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import processing from '../image-processing.cjs';
test('GIF and animated WebP retain their original animation instead of static variants',async()=>{
 const raw=Buffer.from([255,0,0,0,255,0,0,0,255,255,255,0]);
 for(const format of ['gif','webp']){
  const source=await sharp(raw,{raw:{width:2,height:2,channels:3,pageHeight:1}})[format]({loop:0,delay:[200,300]}).toBuffer();
  assert.equal((await sharp(source,{animated:true}).metadata()).pages,2);
  assert.deepEqual(await processing.makeVariants(source),[]);
 }
});
test('mask display copies preserve exact resized alpha while discarding irrelevant RGB',async()=>{
 const source=await sharp({create:{width:60,height:90,channels:4,background:{r:210,g:45,b:85,alpha:.37}}}).png().toBuffer();
 for(const variant of await processing.makeVariants(source,{mask:true})){
  const actual=await sharp(variant.bytes).extractChannel('alpha').raw().toBuffer();
  const expected=await sharp(source).resize({width:variant.width,withoutEnlargement:true}).extractChannel('alpha').raw().toBuffer();
  assert.deepEqual(actual,expected);
 }
});
