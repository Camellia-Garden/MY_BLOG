// Shared by the local editor, asset tools and the Worker. No personal data.
const WIDTHS = [480, 960, 1600];
const VERSION = 'v1';
function imageWidth(value) { return WIDTHS.includes(Number(value)) ? Number(value) : 0; }
function variantKey(source, width) { return `optimized/${VERSION}/${source.replace(/^\//, '')}/${width}.webp`; }
function summary(data) {
  return {...data,
    posts:(data.posts || []).map(post => { const {body,...meta}=post; return {...meta,...(typeof body==='string'?{file:'/api/post/'+encodeURIComponent(post.slug)}:{})}; }),
    albums:(data.albums || []).map((album,index) => ({...album,images:(album.images || []).slice(0,1),imageCount:(album.images || []).length,_detail:'/api/album/'+index})),
    projects:(data.projects || []).map((project,index) => { const {details,instructions,files,...meta}=project;return {...meta,_detail:'/api/project/'+index}; })
  };
}
function animated(bytes, type) {
  if(type==='image/gif')return true;
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(type==='image/webp')for(let i=12;i+8<=bytes.length;){const tag=String.fromCharCode(...bytes.subarray(i,i+4));if(tag==='ANIM'||tag==='ANMF')return true;const length=view.getUint32(i+4,true);i+=8+length+(length%2);}
  if(type==='image/png')for(let i=8;i+12<=bytes.length;){const tag=String.fromCharCode(...bytes.subarray(i+4,i+8));if(tag==='acTL')return true;const length=view.getUint32(i);i+=12+length;}
  return false;
}
module.exports={WIDTHS,VERSION,imageWidth,variantKey,summary,animated};
