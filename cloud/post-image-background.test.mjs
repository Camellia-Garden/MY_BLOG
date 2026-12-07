import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

function harness() {
  const source = readFileSync(new URL('../editor.js',import.meta.url),'utf8');
  const start = source.indexOf('  const postUploadMarker');
  const end = source.indexOf('  async function uploadFiles',start);
  const inputStart = source.indexOf("  posts.addEventListener('input'",end);
  const submitStart = source.indexOf("  posts.addEventListener('submit'",end);
  const submitEnd = source.indexOf("  moments.addEventListener('submit'",submitStart);
  assert.ok(start >= 0 && end > start && inputStart > end && submitStart > inputStart && submitEnd > submitStart);
  function node() { return {hidden:false,disabled:false,textContent:'',children:[],listeners:{},addEventListener(name,fn){this.listeners[name]=fn},dispatchEvent(event){this.listeners[event.type]?.(event)},replaceChildren(){this.children=[]},append(child){this.children.push(child)},setRangeText(text,start,end){this.value=this.value.slice(0,start)+text+this.value.slice(end);this.selectionStart=start+text.length}}; }
  const ids = Object.fromEntries(['post-image-retry','post-image-discard','post-upload-progress','post-cover-status'].map(id=>[id,node()]));
  const submitButton = {disabled:false};
  const posts = {elements:{selection:{value:'example'},slug:{value:'example'},title:{value:'测试文章'},category:{value:'随笔'},excerpt:{value:''},section:{value:'posts'},body:Object.assign(node(),{value:'正文',selectionStart:2}),tags:{value:'测试'},private:{checked:false}},listeners:{},addEventListener(name,fn){this.listeners[name]=fn},querySelector(){return submitButton}};
  let id=0;
  const pendingUploads=[], saves=[], events=[], messages=[];
  const context={
    Event,
    window:{parent:{postMessage(data){events.push(data)}},addEventListener(){}},
    location:{origin:'https://example.test'},
    document:{createElement:node},
    crypto:{randomUUID(){return `00000000-0000-4000-8000-${String(++id).padStart(12,'0')}`}},
    navigator:{},
    posts,
    byId:key=>ids[key],
    postEditRevision:0,
    loadedPostSelection:'example',
    data:{posts:[{slug:'example',title:'测试文章',category:'随笔',tags:['测试'],excerpt:'',body:'正文',cover:'',section:'posts',private:false}]},
    postCover:'',
    imagePreviews(){},
    message(text,error=false){messages.push({text,error})},
    readSchedule(){return ''},
    tags(value){return value.split(/[,，]/).map(x=>x.trim()).filter(Boolean)},
    upload(file){return new Promise((resolve,reject)=>pendingUploads.push({file,resolve,reject}))},
    async load(){},
    async save(payload){
      saves.push(structuredClone(payload));
      const index=context.data.posts.findIndex(post=>post.slug===payload.slug);
      const next={...context.data.posts[index],slug:payload.slug,title:payload.title.trim(),category:payload.category.trim()||'随笔',tags:payload.tags,excerpt:payload.excerpt.trim(),body:payload.body,cover:payload.cover||'',section:payload.section,private:!!payload.private};
      if(payload.scheduledAt)next.scheduledAt=payload.scheduledAt;else delete next.scheduledAt;
      context.data.posts[index]=next;
    }
  };
  vm.createContext(context);
  vm.runInContext(source.slice(start,end)+'\n'+source.slice(inputStart,submitEnd),context);
  return {context,posts,ids,pendingUploads,saves,events,messages,submitButton};
}

test('the article editor does not block saving while its body image is pending',()=>{
  const html=readFileSync(new URL('../editor.html',import.meta.url),'utf8');
  const bodyInput=html.match(/<textarea id="post-body"[^>]*>/)?.[0];
  assert.ok(bodyInput);
  assert.doesNotMatch(bodyInput, /\srequired(?:\s|>)/);
  assert.match(html,/id="post-upload-progress"/);
});

test('saving an article is immediate while an inline image uploads, then the image is auto-saved',async()=>{
  const h=harness();
  h.context.addPostImageFiles([{name:'inline.png',type:'image/png',size:10}],'body',2);
  const uploadPromise=vm.runInContext('postImageUploadPromise',h.context);
  assert.equal(h.submitButton.disabled,false);
  assert.equal(h.posts.elements.body.value,'正文');
  assert.doesNotMatch(h.posts.elements.body.value,/blog-image-upload/);
  h.posts.elements.body.value='新加正文';
  h.posts.listeners.input({target:h.posts.elements.body});
  await h.posts.listeners.submit({preventDefault(){}});
  assert.equal(h.saves.length,1);
  assert.equal(h.saves[0].body,'新加正文');
  assert.doesNotMatch(h.saves[0].body,/blog-image-upload/);
  h.pendingUploads[0].resolve('/personal/uploads/00000000-0000-4000-8000-000000000001.png');
  await uploadPromise;
  assert.equal(h.saves.length,2);
  assert.match(h.saves[1].body,/新加正文\n\n!\[文章图片\]\(\/personal\/uploads\//);
  assert.doesNotMatch(h.saves[1].body,/blog-image-upload/);
  assert.equal(h.events.at(-1).state,'saved');
});

test('cover uploads do not block save; failed inline images can be retried before auto-save',async()=>{
  const h=harness();
  h.context.addPostImageFiles([{name:'cover.png',type:'image/png',size:10}],'cover');
  const coverUpload=vm.runInContext('postImageUploadPromise',h.context);
  await h.posts.listeners.submit({preventDefault(){}});
  assert.equal(h.saves[0].cover,'');
  h.pendingUploads[0].resolve('/personal/uploads/cover.png');
  await coverUpload;
  assert.equal(h.saves[1].cover,'/personal/uploads/cover.png');

  const second=harness();
  second.context.addPostImageFiles([{name:'retry.png',type:'image/png',size:10}],'body',2);
  const firstUpload=vm.runInContext('postImageUploadPromise',second.context);
  await second.posts.listeners.submit({preventDefault(){}});
  second.pendingUploads[0].reject(new Error('网络中断'));
  await firstUpload;
  assert.equal(second.ids['post-image-retry'].hidden,false);
  second.ids['post-image-retry'].listeners.click();
  const retryUpload=vm.runInContext('postImageUploadPromise',second.context);
  await new Promise(resolve=>setImmediate(resolve));
  second.pendingUploads[1].resolve('/personal/uploads/retry.png');
  await retryUpload;
  assert.equal(second.saves.length,2);
  assert.match(second.saves[1].body,/!\[文章图片\]\(\/personal\/uploads\/retry\.png\)/);
  assert.equal(second.events.at(-1).state,'saved');
});

test('an image-only article can save while its cover is pending and complete after upload',async()=>{
  const h=harness(); h.posts.elements.body.value=''; h.context.data.posts[0].body='';
  h.context.addPostImageFiles([{name:'cover.png',type:'image/png',size:10}],'cover');
  const uploadPromise=vm.runInContext('postImageUploadPromise',h.context);
  await h.posts.listeners.submit({preventDefault(){}});
  assert.equal(h.saves[0].body,''); assert.equal(h.saves[0].backgroundImagePending,true);
  h.pendingUploads[0].resolve('/personal/uploads/cover-only.png');
  await uploadPromise;
  assert.equal(h.saves[1].body,''); assert.equal(h.saves[1].cover,'/personal/uploads/cover-only.png');
  assert.equal(h.saves[1].backgroundImagePending,true);
});
