(() => {
  'use strict';
  async function animated(file) {
    if(file.type==='image/gif')return true;
    if(file.type!=='image/webp'&&file.type!=='image/png')return false;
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
  // Canvas encodes a single frame. Build an animated WebP from the decoder's
  // composited frames, preserving each duration and the source loop count.
  function littleEndian(value,length) {
    return Uint8Array.from({length},(_,i)=>(value >>> (i*8)) & 255);
  }
  function chunk(tag,parts) {
    const data=new Blob(parts);
    return new Blob([tag,littleEndian(data.size,4),data,new Uint8Array(data.size%2)]);
  }
  async function frameChunks(canvas,quality) {
    const webp=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality));
    if(webp?.type!=='image/webp')throw Error('当前浏览器无法编码 WebP 动图');
    const view=new DataView(await webp.arrayBuffer()),parts=[];
    for(let i=12;i+8<=view.byteLength;){
      const tag=String.fromCharCode(...new Uint8Array(view.buffer,i,4));
      const size=view.getUint32(i+4,true),end=i+8+size+(size%2);
      if(tag==='ALPH'||tag==='VP8 '||tag==='VP8L')parts.push(webp.slice(i,end));
      i=end;
    }
    if(!parts.length)throw Error('动图帧编码失败');
    return parts;
  }
  async function compressAnimation(file,limit) {
    if(!window.ImageDecoder || !await ImageDecoder.isTypeSupported(file.type))
      throw Error('当前浏览器无法压缩这种动图，请选择 2 MB 以内的动图');
    const decoder=new ImageDecoder({data:await file.arrayBuffer(),type:file.type,preferAnimation:true});
    const canvas=document.createElement('canvas');
    try {
      await decoder.tracks.ready;
      await decoder.completed;
      const track=decoder.tracks.selectedTrack;
      const loops=Number.isFinite(track.repetitionCount)?Math.min(65535,track.repetitionCount+1):0;
      const ctx=canvas.getContext('2d');
      for(let attempt=0;attempt<8;attempt++){
        const frames=[];
        let size=44;
        for(let i=0;i<track.frameCount;i++){
          const {image}=await decoder.decode({frameIndex:i});
          let ms;
          try {
            if(!i){
              const scale=Math.min(1,1920/Math.max(image.displayWidth,image.displayHeight))*.74**attempt;
              canvas.width=Math.max(1,Math.round(image.displayWidth*scale));
              canvas.height=Math.max(1,Math.round(image.displayHeight*scale));
            }
            ms=Math.min(0xffffff,Math.max(1,Math.round((image.duration??100000)/1000)));
            ctx.clearRect(0,0,canvas.width,canvas.height);
            ctx.drawImage(image,0,0,canvas.width,canvas.height);
          } finally { image.close(); }
          const dims=[littleEndian(canvas.width-1,3),littleEndian(canvas.height-1,3)];
          if(!i)frames.push(chunk('VP8X',[littleEndian(0x12,4),...dims]),chunk('ANIM',[new Uint8Array(4),littleEndian(loops,2)]));
          const frame=chunk('ANMF',[new Uint8Array(6),...dims,littleEndian(ms,3),Uint8Array.of(2),...await frameChunks(canvas,.84-attempt*.04)]);
          size+=frame.size;
          if(size>limit)break;
          frames.push(frame);
          if(i===track.frameCount-1)return new Blob(['RIFF',littleEndian(size-8,4),'WEBP',...frames],{type:'image/webp'});
        }
      }
      throw Error('无法在保留动画的同时压缩到 2 MB，请缩短动图');
    } finally { decoder.close();canvas.width=canvas.height=1; }
  }
  window.BlogMediaUpload={form,animated,compressAnimation};
})();
