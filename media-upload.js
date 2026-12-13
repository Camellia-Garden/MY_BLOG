(() => {
  'use strict';
  async function animated(file) {
    if(file.type==='image/gif')return true;
    const bytes=new Uint8Array(await file.arrayBuffer()),view=new DataView(bytes.buffer);
    if(file.type==='image/webp')for(let i=12;i+8<=bytes.length;){const tag=String.fromCharCode(...bytes.subarray(i,i+4));if(tag==='ANIM'||tag==='ANMF')return true;const n=view.getUint32(i+4,true);i+=8+n+(n%2);}
    if(file.type==='image/png')for(let i=8;i+12<=bytes.length;){if(String.fromCharCode(...bytes.subarray(i+4,i+8))==='acTL')return true;i+=12+view.getUint32(i);}
    return false;
  }
  async function form(file) {
    const body=new FormData();body.set('original',file,file.name||'original');
    if(await animated(file))return body;
    let bitmap;
    try {
      bitmap=await createImageBitmap(file);
      if(bitmap.width*bitmap.height>60_000_000)return body;
      for(const width of [480,960,1600]){
        const scale=Math.min(1,width/bitmap.width),canvas=document.createElement('canvas');
        canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
        const ctx=canvas.getContext('2d');if(!ctx)break;ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.82));canvas.width=canvas.height=1;
        if(blob?.type==='image/webp'&&blob.size<=1024*1024)body.set(String(width),blob,width+'.webp');
      }
    }catch{ /* Unsupported encoders fall back to the intact original. */ }
    finally{bitmap?.close();}
    return body;
  }
  window.BlogMediaUpload={form};
})();
