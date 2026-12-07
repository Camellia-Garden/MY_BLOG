import test from 'node:test';
import assert from 'node:assert/strict';
import MarkdownIt from 'markdown-it';
import createParser from '../content-parser.js';
import {showcase,fence,whitespace} from './fixtures.mjs';
import {applyMutation} from '../cloud/mutate-blog.mjs';
const parser=createParser(MarkdownIt);
test('Markdown structures, task lists, six heading levels, raw HTML and safe links',()=>{
  const result=parser.parse(showcase);
  for(const tag of ['h1','h2','h3','h4','h5','h6','strong','em','s','blockquote','table','ul','ol'])assert.match(result.html,new RegExp('<'+tag+'(?: |>)'));
  assert.match(result.html,/type="checkbox" disabled checked/);assert.match(result.html,/&lt;script&gt;/);assert.doesNotMatch(result.html,/<script>/);
  assert.doesNotMatch(result.html,/href="javascript:/);assert.ok(result.headings.length>15);
});
test('copy source keeps tabs, CRLF, trailing spaces and terminal newline exactly',()=>{
  const result=parser.parse('```javascript\r\n'+whitespace+'```\r\n');assert.equal(result.blocks[0].code,whitespace);
  assert.equal(parser.parse('```text\n  first\n\nlast').blocks[0].code,'  first\n\nlast');
  const nested=parser.parse(fence('markdown','```html\n<b>source</b>\n```'));assert.equal(nested.blocks.length,1);assert.match(nested.blocks[0].code,/```html/);
});
test('math never parses inside code and malformed math cannot eat the following section',()=>{
  const result=parser.parse('inline `\\(code\\)` and \\(x^2\\)\n\n'+fence('python','$notmath$\n\\[code\\]')+'\n$$\n\\frac{1}{2}\n$$\n\n# After');
  assert.equal(result.blocks.filter(x=>x.kind==='math').length,2);assert.equal(result.blocks.filter(x=>x.kind==='code').length,1);assert.equal(result.headings.at(-1).title,'After');
  assert.equal(parser.parse('$10 and $20').blocks.length,0);assert.equal(parser.parse('\\[ unclosed\n\n# End').headings.at(-1).title,'End');
});
test('only explicit interactive, mermaid and svg fences create renderable blocks',()=>{
  const result=parser.parse(fence('html','<script>alert(1)</script>')+fence('interactive height=9999','<button>run</button>')+fence('svg','<svg/>'));
  assert.deepEqual(result.blocks.map(x=>x.kind),['code','interactive','svg']);assert.equal(result.blocks[1].height,1200);assert.equal(parser.options('interactive height=auto').autoheight,true);
});
test('legacy soft line breaks remain visible and standard Markdown joins soft lines',()=>{
  assert.match(parser.parse('first\nsecond',{legacy:true}).html,/legacy-line/);assert.doesNotMatch(parser.parse('first\nsecond').html,/<br/);
});
test('task-list syntax does not capture an unrelated following paragraph',()=>{assert.equal((parser.parse('- item\n\n[x] plain paragraph').html.match(/type="checkbox"/g)||[]).length,0);});
test('saving raw content is lossless and old posts are unchanged by repeated saves',()=>{
  const payload={kind:'post',slug:'exact',title:'Exact',category:'test',tags:[],excerpt:'',body:' \n'+showcase+'\n\t ',cover:'',section:'posts',contentFormat:'markdown-v2'};
  const data={posts:[],moments:[],albums:[],projects:[],activity:{},activityLog:[]};const saved=applyMutation(data,payload);
  assert.equal(saved.posts[0].body,payload.body);assert.equal(saved.posts[0].contentFormat,'markdown-v2');
  const repeated=applyMutation(saved,payload);assert.deepEqual(repeated,saved);
  const legacy={...saved,posts:[{...saved.posts[0]}]};delete legacy.posts[0].contentFormat;const oldPayload={...payload};delete oldPayload.contentFormat;
  assert.deepEqual(applyMutation(legacy,oldPayload),legacy);assert.throws(()=>applyMutation(data,{...payload,contentFormat:'evil'}),/格式/);
});
