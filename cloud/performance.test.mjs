import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';
import {initializeState,readState} from './d1-state.mjs';
import {createTestDatabase} from './test-db.mjs';
import {issueSession} from './admin-session.mjs';
const origin='https://performance.example',secret='performance-test-secret-abcdefghijklmnopqrstuvwxyz';
const png=Uint8Array.from([137,80,78,71,13,10,26,10,0,0]);
const webp=new TextEncoder().encode('RIFF1234WEBPtest');
async function setup(){
 const db=createTestDatabase(),bucket=new Map();
 const env={PUBLIC_ORIGIN:origin,ADMIN_GITHUB_ID:'123',SESSION_SECRET:secret,DB:db,ASSETS:{fetch:async()=>new Response('asset')},IMAGES:{
  async put(key,body,options){bucket.set(key,{bytes:new Uint8Array(await new Response(body).arrayBuffer()),options});},
  async get(key){const item=bucket.get(key);return item&&{body:item.bytes,customMetadata:item.options?.customMetadata,httpEtag:'"'+key+'"',writeHttpMetadata(h){h.set('Content-Type',item.options?.httpMetadata?.contentType||'image/png');}};}
 }};
 await initializeState(db,{profile:{},settings:{},activity:{},activityLog:[],posts:[{slug:'public',title:'public',body:'# Heading\n\nlarge-body',cover:'',date:'2026-12-14'},{slug:'secret',title:'secret',body:'private-body',private:true}],moments:[],albums:[{title:'album',images:['/personal/uploads/11111111-1111-4111-8111-111111111111.png','/personal/uploads/22222222-2222-4222-8222-222222222222.png']}],projects:[]});
 return {env,bucket,cookie:'__Host-camellia-session='+await issueSession(secret,'123')};
}
function req(path,opts){return new Request(origin+path,opts);}
test('summary bootstrap excludes article bodies and album image inventories; full editor data remains exact',async()=>{
 const {env,cookie}=await setup();
 const text=await (await worker.fetch(req('/blog-data.js?view=summary'),env)).text();
 assert(!text.includes('large-body'));assert(!text.includes('private-body'));assert(!text.includes('22222222'));
 assert(text.includes('/api/post/public'));assert(text.includes('imageCount'));
 const full=await (await worker.fetch(req('/api/data',{headers:{Cookie:cookie}}),env)).json();assert.equal(full.posts[0].body,'# Heading\n\nlarge-body');
});
test('single article and album reads revalidate and always check visibility before returning 304',async()=>{
 const {env,cookie}=await setup();
 const first=await worker.fetch(req('/api/post/public'),env);assert.equal(first.status,200);assert.equal(await first.text(),'# Heading\n\nlarge-body');assert(first.headers.get('ETag'));
 const headers={'If-None-Match':first.headers.get('ETag')};assert.equal((await worker.fetch(req('/api/post/public',{headers}),env)).status,304);
 assert.equal((await worker.fetch(req('/api/post/secret'),env)).status,404);assert.equal((await worker.fetch(req('/api/post/secret',{headers:{Cookie:cookie}}),env)).status,200);
 const album=await worker.fetch(req('/api/album/0'),env);assert.equal((await album.json()).images.length,2);
});
test('multipart uploads preserve originals and copy display variants through public/private transitions',async()=>{
 const {env,cookie,bucket}=await setup(),form=new FormData();
 form.set('original',new Blob([png],{type:'image/png'}),'original.png');form.set('480',new Blob([webp],{type:'image/webp'}),'480.webp');
 const uploaded=await worker.fetch(req('/api/image',{method:'POST',headers:{Origin:origin,Cookie:cookie,'X-Blog-Editor':'1'},body:form}),env);assert.equal(uploaded.status,200);const {url}=await uploaded.json();
 const save=async payload=>{const state=await readState(env.DB);return worker.fetch(req('/api/save',{method:'POST',headers:{Origin:origin,Cookie:cookie,'X-Blog-Editor':'1','Content-Type':'application/json','If-Match':'"'+state.revision+'"'},body:JSON.stringify(payload)}),env);};
 const post={kind:'post',slug:'image',title:'image',body:'body',category:'',tags:[],cover:url,excerpt:'',section:'posts',private:false};assert.equal((await save(post)).status,200);
 const publicUrl=(await readState(env.DB)).data.posts.find(p=>p.slug==='image').cover;
 const image=await worker.fetch(req(publicUrl+'?w=480'),env);assert.equal(image.status,200);assert.equal(image.headers.get('Content-Type'),'image/webp');assert.deepEqual(new Uint8Array(await image.arrayBuffer()),webp);
 const tag=image.headers.get('ETag');assert(tag);assert.equal((await worker.fetch(req(publicUrl+'?w=480',{headers:{'If-None-Match':tag}}),env)).status,304);
 assert.equal((await save({...post,cover:publicUrl,private:true})).status,200);
 assert.equal((await worker.fetch(req(publicUrl+'?w=480',{headers:{'If-None-Match':tag}}),env)).status,404);
 assert.equal((await worker.fetch(req('/optimized/v1/'+publicUrl.slice(1)+'/480.webp'),env)).status,404);
 assert(bucket.has(url.slice(1))); // original retained
});

test('warm internal edge cache still denies revoked images and cannot be addressed as a public route',async()=>{
 const previous=globalThis.caches,store=new Map();globalThis.caches={default:{match:async request=>store.get(request.url)?.clone(),put:async(request,response)=>{store.set(request.url,response.clone());}}};
 try{
  const {env,cookie}=await setup();const path='/public/images/33333333-3333-4333-8333-333333333333.png';
  const state=await readState(env.DB);state.data.posts[0].cover=path;
  const {writeState}=await import('./d1-state.mjs');await writeState(env.DB,state.revision,state.data);
  await env.IMAGES.put(path.slice(1),png,{httpMetadata:{contentType:'image/png'}});
  assert.equal((await worker.fetch(req(path,{headers:{'If-None-Match':'"'+path.slice(1)+'"'}}),env)).status,304);assert.equal(store.size,0);
  const cold=await worker.fetch(req(path),env);assert.equal(cold.status,200);assert.equal(cold.headers.get('X-Blog-Cache'),'MISS');assert.equal(store.size,1);
  assert.equal((await worker.fetch(req(path),env)).headers.get('X-Blog-Cache'),'HIT');
  const updated=await readState(env.DB);updated.data.posts[0].private=true;await writeState(env.DB,updated.revision,updated.data);
  assert.equal((await worker.fetch(req(path),env)).status,404);assert.equal((await worker.fetch(req('/__media-cache/v1'+path+'?w=0'),env)).status,404);
  assert.equal((await worker.fetch(req(path,{headers:{Cookie:cookie}}),env)).status,200);
 }finally{if(previous===undefined)delete globalThis.caches;else globalThis.caches=previous;}
});
