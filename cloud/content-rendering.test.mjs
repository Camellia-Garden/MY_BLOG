import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';
import {issueSession} from './admin-session.mjs';
import {initializeState,readState} from './d1-state.mjs';
import {createTestDatabase} from './test-db.mjs';
import {showcase,oldArticle} from '../tests/fixtures.mjs';
const origin='https://content.example',secret='content-test-only-abcdefghijklmnopqrstuvwxyz-0123456789';
async function setup(){const env={PUBLIC_ORIGIN:origin,ADMIN_GITHUB_ID:'321',SESSION_SECRET:secret,DB:createTestDatabase(),ASSETS:{fetch:async()=>new Response('shell')},IMAGES:{get:async()=>null,put:async()=>{throw Error('unexpected upload');}}};await initializeState(env.DB,{posts:[oldArticle],moments:[],albums:[],projects:[],activity:{},activityLog:[]});return {env,cookie:`__Host-camellia-session=${await issueSession(secret,'321')}`};}
test('rich article round-trips through authenticated Worker and D1 without changing legacy posts',async()=>{
  const {env,cookie}=await setup();const read=await worker.fetch(new Request(origin+'/api/data',{headers:{Cookie:cookie}}),env);
  const body='\n\t'+showcase+'\n  ';
  const payload={kind:'post',slug:'content-check',title:'Content',body,category:'test',tags:[],excerpt:'',cover:'',section:'posts',contentFormat:'markdown-v2',private:true};
  const headers={Cookie:cookie,Origin:origin,'X-Blog-Editor':'1','If-Match':read.headers.get('ETag'),'Content-Type':'application/json'};
  const response=await worker.fetch(new Request(origin+'/api/save',{method:'POST',headers,body:JSON.stringify(payload)}),env);assert.equal(response.status,200,await response.text());
  const state=await readState(env.DB);assert.equal(state.data.posts[0].body,body);assert.equal(state.data.posts[0].contentFormat,'markdown-v2');assert.deepEqual(state.data.posts[1],oldArticle);
  const publicScript=await worker.fetch(new Request(origin+'/blog-data.js'),env);assert.doesNotMatch(await publicScript.text(),/content-check/);
  assert.equal((await worker.fetch(new Request(origin+'/api/data'),env)).status,401);
  assert.equal((await worker.fetch(new Request(origin+'/api/save',{method:'POST',headers:{...headers,Origin:'null'},body:JSON.stringify(payload)}),env)).status,403);
  assert.equal((await worker.fetch(new Request(origin+'/api/save',{method:'POST',headers,body:JSON.stringify(payload)}),env)).status,409);
});
