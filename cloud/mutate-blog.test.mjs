import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMutation } from './mutate-blog.mjs';

function empty() { return {profile:{}, posts:[], moments:[], albums:[], projects:[], settings:{}, activity:{}, activityLog:[]}; }
test('post create, update and stale deletion preserve other content', () => {
  const payload = {kind:'post',slug:'my-post',title:'示例',body:'正文',category:'随笔',tags:['测试'],excerpt:'',cover:'',section:'posts'};
  const source = empty();
  const created = applyMutation(source, payload);
  assert.equal(source.posts.length, 0);
  assert.equal(created.posts[0].body, '正文');
  assert.equal(created.activityLog[0].action, 'create');
  const updated = applyMutation(created, {...payload, body:'修改后'});
  assert.equal(updated.posts[0].body, '修改后');
  assert.equal(updated.activityLog[0].action, 'update');
  assert.throws(() => applyMutation(updated, {kind:'delete-post',slug:'missing'}), /不存在/);
});
test('study article validation reports the field, actual type or length, and existing limit', () => {
  const payload = {kind:'post', slug:'study-notes', title:'研习笔记', body:'正文', category:'随笔', tags:[], excerpt:'', section:'posts'};
  for (const [field, label, limit] of [
    ['slug','文章标识',80], ['title','文章标题',150], ['body','文章正文',200000],
    ['category','文章分类',40], ['excerpt','文章摘要',300],
  ]) {
    assert.doesNotThrow(() => applyMutation(empty(), {...payload, [field]:'a'.repeat(limit)}));
    assert.throws(() => applyMutation(empty(), {...payload, [field]:'a'.repeat(limit) + ' '}), {
      message:`${label}过长：实际长度 ${limit + 1}，最多允许 ${limit}`,
    });
  }
  for (const [body, type] of [[undefined,'undefined'], [null,'null'], [12,'number'], [[], 'array'], [{},'object']]) {
    assert.throws(() => applyMutation(empty(), {...payload, body}), {
      message:`文章正文类型错误：应为字符串，实际类型为 ${type}`,
    });
  }
  assert.throws(() => applyMutation(empty(), {...payload, tags:'放大电路'}), {
    message:'文章标签类型错误：应为数组，实际类型为 string',
  });
  assert.throws(() => applyMutation(empty(), {...payload, tags:Array(31).fill('放大电路')}), {
    message:'文章标签数量超限：实际 31 项，最多允许 30 项',
  });
  assert.throws(() => applyMutation(empty(), {...payload, tags:['放大电路',false]}), {
    message:'文章标签第 2 项类型错误：应为字符串，实际类型为 boolean',
  });
  assert.throws(() => applyMutation(empty(), {...payload, tags:['放大电路','放'.repeat(41)]}), {
    message:'文章标签第 2 项过长：实际长度 41，最多允许 40',
  });
  const body = ' \n   研习录正文  \n ';
  const tags = Array(30).fill('放'.repeat(40));
  const [saved] = applyMutation(empty(), {...payload, body, tags}).posts;
  assert.equal(saved.body, body);
  assert.deepEqual(saved.tags, tags);
  assert.throws(() => applyMutation(empty(), {...payload, slug:'无效'}), /文章标识只能包含/);
});
test('pending inline images allow a temporary empty body without persisting upload metadata', () => {
  const payload = {kind:'post',slug:'image-only',title:'图片文章',body:'',category:'随笔',tags:[],excerpt:'',cover:'',section:'posts',backgroundImagePending:true};
  const created = applyMutation(empty(),payload);
  assert.equal(created.posts[0].body,'');
  assert.equal(Object.hasOwn(created.posts[0],'backgroundImagePending'),false);
  assert.throws(() => applyMutation(empty(),{...payload,backgroundImagePending:false}),/标题和文章内容/);
  const coverOnly = applyMutation(empty(),{...payload,cover:'/personal/uploads/12345678-1234-1234-1234-123456789abc.png'});
  assert.equal(coverOnly.posts[0].cover,'/personal/uploads/12345678-1234-1234-1234-123456789abc.png');
  assert.equal(Object.hasOwn(coverOnly.posts[0],'backgroundImagePending'),false);
});
test('background image attachment does not count twice after the article text was saved', () => {
  const initial = {kind:'post',slug:'image-patch',title:'图片文章',body:'正文已修改',category:'随笔',tags:[],excerpt:'',cover:'',section:'posts'};
  const saved = applyMutation(empty(),initial);
  const updated = applyMutation(saved,{...initial,body:'正文已修改\n\n![文章图片](/personal/uploads/12345678-1234-1234-1234-123456789abc.png)',skipContribution:true});
  assert.equal(updated.activityLog.length,1);
  assert.equal(Object.hasOwn(updated.posts[0],'skipContribution'),false);
});
test('album cover is independent, validated and preserved for older clients', () => {
  const cover='/personal/uploads/11111111-1111-4111-8111-111111111111.jpg';
  const album={kind:'album',index:-1,title:'album',description:'',images:[]};
  const created=applyMutation(empty(),{...album,cover});
  assert.deepEqual(created.albums[0].images,[]);
  assert.equal(created.albums[0].cover,cover);
  const update={...album,index:0,expectedAlbum:created.albums[0]};
  assert.equal(applyMutation(created,update).albums[0].cover,cover);
  assert.equal(applyMutation(created,{...update,cover:''}).albums[0].cover,undefined);
  for (const invalid of [null,[],42,'https://invalid.example/p.jpg','/private/files/secret'])
    assert.throws(()=>applyMutation(created,{...update,cover:invalid}),/路径无效/);
});

test('album mutations reject stale deletes and invalid image paths', () => {
  const album = {kind:'album',index:-1,title:'相册',description:'',images:[]};
  const created = applyMutation(empty(), album);
  assert.throws(() => applyMutation(created, {...album,index:0,expectedAlbum:{title:'older'}}), /其他位置更新/);
  assert.equal(applyMutation(created, {...album,index:0,expectedAlbum:created.albums[0]}).albums.length, 1);
  assert.throws(() => applyMutation(created, {kind:'delete-album',index:0,album:{title:'different'}}), /已变化/);
  assert.throws(() => applyMutation(empty(), {...album, images:['https://invalid.example/image.png']}), /路径无效/);
  const removed = applyMutation(created, {kind:'delete-album',index:0,album:created.albums[0]});
  assert.equal(removed.albums.length, 0);
});
test('profile, moments and project edits keep their existing validation', () => {
  let data = applyMutation(empty(), {kind:'profile',name:'name',signature:'sig',tags:['tag'],avatar:''});
  data = applyMutation(data, {kind:'moment',index:-1,text:'moment',tags:[],images:[],mood:'☀ 开心'});
  data = applyMutation(data, {kind:'project',index:-1,title:'project',description:'',category:'',url:'https://example.com'});
  assert.equal(data.profile.name, 'name');
  assert.equal(data.moments[0].text, 'moment');
  assert.equal(data.projects[0].title, 'project');
  assert.throws(() => applyMutation(data, {kind:'project',index:-1,title:'bad',description:'',category:'',url:'javascript:alert(1)'}), /链接须以/);
});
test('project edits retain legacy fields and validate uploaded file paths', () => {
  const original = {projects:[{title:'旧项目',description:'旧简介',category:'收藏',url:'https://example.com',extra:'keep'}]};
  const file = {name:'项目.zip',url:'/personal/project-files/12345678-1234-1234-1234-123456789abc'};
  const updated = applyMutation(original,{kind:'project',index:0,title:'旧项目',description:'旧简介',category:'收藏',url:'https://example.com',details:'介绍',instructions:'使用方法',files:[file]});
  assert.equal(updated.projects[0].extra,'keep'); assert.equal(updated.projects[0].details,'介绍'); assert.deepEqual(updated.projects[0].files,[file]); assert.ok(updated.projects[0].id);
  const oldClient = applyMutation(updated,{kind:'project',index:0,title:'旧项目',description:'旧简介',category:'收藏',url:'https://example.com'});
  assert.equal(oldClient.projects[0].instructions,'使用方法'); assert.deepEqual(oldClient.projects[0].files,[file]);
  assert.throws(() => applyMutation(original,{kind:'project',index:0,title:'a',description:'',category:'',url:'',files:[{name:'x',url:'https://evil.example/'}]}),/项目文件无效/);
});
