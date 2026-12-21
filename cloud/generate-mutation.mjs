// Prepare an isolated cloud adapter from the existing, locally maintained
// validation and editing rules. Does not alter the user's project or data.
import { readFile, writeFile } from 'node:fs/promises';
const source = await readFile(new URL('../editor-server.cjs', import.meta.url), 'utf8');
const validationStart = source.indexOf('function inputType(value) {');
const validationEnd = source.indexOf('function imagePath(value) {', validationStart);
if (validationStart < 0 || validationEnd < 0) throw new Error('The input validators moved; inspect them before adapting.');
const validators = source.slice(validationStart, validationEnd);
const start = source.indexOf('        data.activity ||= {};');
const end = source.indexOf('        writeData(data); reply(res,200,{ok:true});', start);
if (start < 0 || end < 0) throw new Error('The local editor structure changed; inspect it before adapting.');
const rules = source.slice(start, end);
const prefix = String.raw`
// Generated from the local editor's validated mutation rules.
import schedule from '../schedule-core.cjs';
const {materializeDue} = schedule;
const initial = {posts: [], moments: [], projects: []};
function timestamp() {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23'}).formatToParts(new Date());
  const p = Object.fromEntries(parts.map(x => [x.type, x.value]));
  return {day: p.year + '-' + p.month + '-' + p.day, minute: p.year + '-' + p.month + '-' + p.day + ' ' + p.hour + ':' + p.minute};
}
function today() { return timestamp().day; }
function nowMinute() { return timestamp().minute; }
function recordUpdate(data, entry) {
  if (data.activityLog == null) data.activityLog = [];
  if (!Array.isArray(data.activityLog)) throw new Error('更新日志格式无效');
  data.activityLog.unshift({id:crypto.randomUUID(), at:nowMinute(), ...entry});
}
${validators}function imagePath(value) { if (typeof value !== 'string' || (value && !/^\/(?:personal\/uploads|private\/images|public\/images)\/[a-f0-9-]{36}\.(png|jpg|webp|gif)$/.test(value))) throw new Error('图片路径无效'); return value; }
function postBody(post) { if (typeof post.body !== 'string') throw new Error('文章正文尚未迁移'); return post.body; }
export function applyMutation(original, payload) {
  if (!original || typeof original !== 'object' || !payload || typeof payload !== 'object') throw new Error('请求数据无效');
  const data = materializeDue(structuredClone(original));
`;
const suffix = '\n  return data;\n}\n';
await writeFile(new URL('./mutate-blog.mjs', import.meta.url), prefix + rules + suffix, 'utf8');
console.log('Generated isolated mutation adapter from the current editor rules.');
