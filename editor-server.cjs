const {materializeDue} = require('./schedule-core.cjs');
const {summary,imageWidth,variantKey,WIDTHS,animated}=require('./media-policy.cjs');
const {localVariant}=require('./image-processing.cjs');
// 仅在本机运行的博客编辑器；无需第三方依赖。
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const root = __dirname;
const port = Number(process.env.BLOG_LOCAL_PORT || 4173);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('本地端口无效');
const origin = `http://127.0.0.1:${port}`;
// An explicit separate directory lets acceptance tests save without touching
// the author's content. Ordinary launches continue using the existing file.
const dataRoot = process.env.BLOG_LOCAL_DATA_DIR ? path.resolve(process.env.BLOG_LOCAL_DATA_DIR) : root;
fs.mkdirSync(dataRoot,{recursive:true});
const dataPath = path.join(dataRoot, 'blog-data.js');
if (!fs.existsSync(dataPath)) fs.copyFileSync(path.join(root, 'blog-data.example.js'), dataPath, fs.constants.COPYFILE_EXCL);
const initialContext = {window:{}};
vm.runInNewContext(fs.readFileSync(path.join(root, 'config.js'), 'utf8'), initialContext, {timeout:1000});
const initial = JSON.parse(JSON.stringify(initialContext.window.BLOG));
function readData() {
  const content = fs.readFileSync(dataPath,'utf8');
  const match = content.match(/^window\.BLOG_DATA\s*=\s*([\s\S]*);\s*$/);
  if (!match) throw new Error('数据文件格式无效，请检查 blog-data.js');
  return JSON.parse(match[1]);
}
function writeData(data) {
  const temp = dataPath + '.tmp';
  fs.writeFileSync(temp, `window.BLOG_DATA = ${JSON.stringify(data, null, 2)};\n`, 'utf8');
  fs.renameSync(temp, dataPath);
}
function fullData() {
  const data = readData();
  if (!Array.isArray(data.posts)) data.posts = initial.posts;
  if (!Array.isArray(data.moments)) data.moments = initial.moments;
  if (!Array.isArray(data.projects)) data.projects = initial.projects;
  if (!Array.isArray(data.albums)) data.albums = [];
  data.settings = {...Object.fromEntries(['title','description','about','interests','timeline','github'].map(key => [key,initial[key]])), ...(data.settings || {})};
  return data;
}
function today() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
function nowMinute() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`; }
function recordUpdate(data, entry) {
  if (data.activityLog == null) data.activityLog = [];
  if (!Array.isArray(data.activityLog)) throw new Error('更新日志格式无效，请先检查本地数据');
  data.activityLog.unshift({id:crypto.randomUUID(),at:nowMinute(),...entry});
}
function inputType(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}
function checkedText(value, max, field) {
  const invalid = '输入内容无效或过长';
  if (typeof value !== 'string') throw new Error(field ? `${field}类型错误：应为字符串，实际类型为 ${inputType(value)}` : invalid);
  if (value.length > max) throw new Error(field ? `${field}过长：实际长度 ${value.length}，最多允许 ${max}` : invalid);
  return value;
}
function text(value, max = 5000, field) { return checkedText(value, max, field).trim(); }
function list(value, field) {
  const invalid = '标签格式无效';
  if (!Array.isArray(value)) throw new Error(field ? `${field}类型错误：应为数组，实际类型为 ${inputType(value)}` : invalid);
  if (value.length > 30) throw new Error(field ? `${field}数量超限：实际 ${value.length} 项，最多允许 30 项` : invalid);
  return value.map((entry, index) => text(entry, 40, field && `${field}第 ${index + 1} 项`)).filter(Boolean);
}
function imagePath(value) { if (typeof value !== 'string' || (value && !/^\/(?:personal\/uploads|private\/images|public\/images)\/[a-f0-9-]{36}\.(png|jpg|webp|gif)$/.test(value))) throw new Error('图片路径无效'); return value; }
function postBody(post) {
  if (typeof post.body === 'string') return post.body;
  if (!/^posts\/[a-zA-Z0-9_-]+\.md$/.test(post.file || '')) throw new Error('文章路径无效');
  return fs.readFileSync(path.join(root,post.file),'utf8');
}
function reply(res, status, body, type = 'application/json; charset=utf-8') { res.writeHead(status, {'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); }
const files = {'/':'index.html','/index.html':'index.html','/style.css':'style.css','/home.css':'home.css','/app.js':'app.js','/emoji.js':'emoji.js','/emoji-picker.js':'emoji-picker.js','/config.js':'config.js','/blog-data.js':'blog-data.js','/editor':'editor.html','/editor.html':'editor.html','/editor.js':'editor.js','/editor.css':'editor.css','/assets/wallpaper.png':'assets/wallpaper.png','/assets/wallpaper-night.png':'assets/wallpaper-night.png','/assets/uptime-mascot.png':'assets/uptime-mascot.png','/personal/character.png':'personal/character.png','/personal/character-mask.png':'personal/character-mask.png'};
http.createServer(async (req,res) => {
  try {
    const requestUrl=new URL(req.url,origin),pathname=requestUrl.pathname;
    if(req.method==='GET'&&pathname==='/blog-data.js'&&requestUrl.searchParams.get('view')==='summary')return reply(res,200,`window.BLOG_DATA = ${JSON.stringify(summary(fullData()))};`,'application/javascript; charset=utf-8');
    if(req.method==='GET'&&/^\/api\/(post|album|project)\//.test(pathname)){
      const [,kind,key]=/^\/api\/(post|album|project)\/(.*)$/.exec(pathname),data=fullData();
      const item=kind==='post'?data.posts.find(p=>p.slug===decodeURIComponent(key)):/^\d+$/.test(key)?data[kind==='album'?'albums':'projects'][Number(key)]:null;
      if(!item)return reply(res,404,'Not found','text/plain');
      const body=kind==='post'?postBody(item):JSON.stringify(item),tag='"'+crypto.createHash('sha256').update(body).digest('hex')+'"';
      res.writeHead(req.headers['if-none-match']===tag?304:200,{'Content-Type':kind==='post'?'text/plain; charset=utf-8':'application/json; charset=utf-8','Cache-Control':'private, no-cache','ETag':tag});return res.end(req.headers['if-none-match']===tag?undefined:body);
    }
    if (req.method === 'GET' && pathname === '/api/time') return reply(res,200,{now:Date.now()});
    if (req.method === 'GET' && pathname === '/api/capabilities') return reply(res,200,{momentMood:true});
    if (req.method === 'GET' && pathname === '/api/data') { const data = fullData(); data.posts = data.posts.map(p => ({...p,body:postBody(p)})); return reply(res,200,data); }
    if (req.method === 'POST' && pathname === '/api/image') {
      if(String(req.headers['content-type']).startsWith('multipart/form-data')){
        if(req.headers.origin!==origin||req.headers['x-blog-editor']!=='1')return reply(res,403,{error:'请求来源无效'});
        let size=0,chunks=[],tooLarge=false;
        req.on('data',chunk=>{size+=chunk.length;if(size>13*1024*1024){tooLarge=true;chunks=[];}else if(!tooLarge)chunks.push(chunk);});
        req.on('end',async()=>{try{
          if(tooLarge)return reply(res,413,{error:'图片上传数据过大'});
          const form=await new Response(Buffer.concat(chunks),{headers:{'Content-Type':req.headers['content-type']}}).formData(),file=form.get('original');
          const types={'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/gif':'gif'};
          if(!(file instanceof Blob)||!types[file.type]||!file.size||file.size>10*1024*1024)throw Error('请选择不超过 10 MB 的图片');
          const bytes=Buffer.from(await file.arrayBuffer());
          const good= file.type==='image/png'?bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a':file.type==='image/jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:file.type==='image/gif'?/^GIF8[79]a$/.test(bytes.subarray(0,6).toString()):bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP';
          if(!good)throw Error('图片文件内容与格式不符');
          const variants=[];
          for(const [key,part] of form){if(key==='original')continue;if(!WIDTHS.includes(Number(key))||!(part instanceof Blob)||part.type!=='image/webp'||part.size>1024*1024||animated(bytes,file.type))throw Error('展示图片无效');const data=Buffer.from(await part.arrayBuffer());if(data.subarray(0,4).toString()!=='RIFF'||data.subarray(8,12).toString()!=='WEBP')throw Error('展示图片格式错误');variants.push({width:Number(key),bytes:data});}
          const name=crypto.randomUUID()+'.'+types[file.type],url='/personal/uploads/'+name,dir=path.join(dataRoot,'personal/uploads');await fs.promises.mkdir(dir,{recursive:true});await fs.promises.writeFile(path.join(dir,name),bytes,{flag:'wx'});
          for(const variant of variants){const target=path.join(dataRoot,'.media-cache',variantKey(url,variant.width));await fs.promises.mkdir(path.dirname(target),{recursive:true});await fs.promises.writeFile(target,variant.bytes,{flag:'wx'});}
          reply(res,200,{url});
        }catch(error){reply(res,400,{error:error.message});}});return;
      }
      if (req.headers.origin !== origin || req.headers['x-blog-editor'] !== '1' || !String(req.headers['content-type']).startsWith('application/json')) return reply(res,403,{error:'请求来源无效'});
      let body = ''; req.setEncoding('utf8');
      req.on('data', chunk => { body += chunk; if (body.length > 14500000) req.destroy(); });
      req.on('end', () => { try {
        const match = JSON.parse(body).image?.match(/^data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/=]+)$/);
        if (!match) throw new Error('请选择 PNG、JPG、WebP 或 GIF 图片');
        const bytes = Buffer.from(match[2], 'base64');
        if (!bytes.length || bytes.length > 10 * 1024 * 1024) throw new Error('图片不能超过 10 MB');
        const signatures = {png: () => bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')), jpeg: () => bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255, gif: () => /^GIF8[79]a$/.test(bytes.subarray(0,6).toString('ascii')), webp: () => bytes.subarray(0,4).toString('ascii') === 'RIFF' && bytes.subarray(8,12).toString('ascii') === 'WEBP'};
        if (!signatures[match[1]]()) throw new Error('图片文件内容与格式不符');
        const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
        const name = `${crypto.randomUUID()}.${ext}`;
        const dir = path.join(dataRoot, 'personal', 'uploads'); fs.mkdirSync(dir, {recursive:true});
        fs.writeFileSync(path.join(dir,name),bytes,{flag:'wx'});
        reply(res,200,{url:`/personal/uploads/${name}`});
      } catch(error) { reply(res,400,{error:error.message}); } });
      return;
    }
    if (req.method === 'POST' && pathname === '/api/project-file') {
      if (req.headers.origin !== origin || req.headers['x-blog-editor'] !== '1') return reply(res,403,{error:'请求来源无效'});
      let name; try { name = decodeURIComponent(String(req.headers['x-file-name'] || '')).replace(/[\/\\\x00-\x1f\x7f]/g,'').trim(); } catch { return reply(res,400,{error:'文件名无效'}); }
      if (!name || name.length > 150) return reply(res,400,{error:'文件名无效或过长'});
      let size = 0, chunks = [], tooLarge = false;
      req.on('data',chunk => { size += chunk.length; if (size > 10 * 1024 * 1024) { tooLarge = true; chunks = []; } else if (!tooLarge) chunks.push(chunk); });
      req.on('end',() => { try { if (tooLarge || !size) return reply(res,400,{error:'文件不能为空且不能超过 10 MB'}); const id = crypto.randomUUID(), dir = path.join(dataRoot,'personal','project-files'); fs.mkdirSync(dir,{recursive:true}); fs.writeFileSync(path.join(dir,id),Buffer.concat(chunks),{flag:'wx'}); reply(res,200,{url:`/personal/project-files/${id}`,name}); } catch { reply(res,500,{error:'文件上传失败'}); } }); return;
    }
    if (req.method === 'GET' && /^\/(?:personal\/project-files|private\/files|public\/files)\/[a-f0-9-]{36}$/.test(pathname)) {
      const file = path.join(dataRoot,pathname.slice(1)); if (!fs.existsSync(file)) return reply(res,404,'Not found','text/plain; charset=utf-8');
      res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':'attachment','X-Content-Type-Options':'nosniff'}); return fs.createReadStream(file).pipe(res);
    }
    if (req.method === 'POST' && pathname === '/api/save') {
      if (req.headers.origin !== origin || req.headers['x-blog-editor'] !== '1' || !String(req.headers['content-type']).startsWith('application/json')) return reply(res,403,{error:'请求来源无效'});
      let body = ''; req.setEncoding('utf8');
      req.on('data',chunk => { body += chunk; if (body.length > 8000000) req.destroy(); });
      req.on('end',() => { try {
        const payload = JSON.parse(body), data = materializeDue(readData());
        data.activity ||= {};
        if (payload.private !== undefined && typeof payload.private !== 'boolean') throw new Error('隐私设置无效');
        const privateValue = old => payload.private === undefined ? !!old?.private : payload.private;
        const scheduleValue = old => {
          if (payload.scheduledAt === undefined) return old?.scheduledAt ? {scheduledAt:old.scheduledAt,scheduledId:old.scheduledId} : {};
          if (payload.scheduledAt === '' || payload.scheduledAt === null) return {};
          if (typeof payload.scheduledAt !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(payload.scheduledAt)) throw new Error('定时发布时间格式无效');
          const when = Date.parse(payload.scheduledAt), now = Date.now();
          if (!Number.isFinite(when) || when <= now || when > now + 7 * 86400000) throw new Error('请选择未来 7 天内的发布时间');
          if (old && !old.scheduledAt) throw new Error('已发布的内容不能改为定时发布，请新建内容');
          return {scheduledAt:new Date(when).toISOString(),scheduledId:old?.scheduledId || crypto.randomUUID()};
        };
        const setHistoryPrivacy = (kind, key, hidden, fallback = '', unambiguous = true) => {
          if ((!key && !fallback) || !Array.isArray(data.activityLog)) return;
          for (const entry of data.activityLog) {
            const match = entry?.type === kind && (kind === 'post' ? entry.slug === key : kind === 'moment' ? ((key && (entry.momentId === key || entry.privacyOwner === key)) || (!entry.momentId && fallback && entry.title === fallback)) : entry[kind + 'Id'] === key);
            if (!match) continue;
            const day = String(entry.at || '').slice(0,10), counted = ['create','update'].includes(entry.action) && /^\d{4}-\d{2}-\d{2}$/.test(day);
            if (hidden && !entry.privacyHidden) {
              if (counted && unambiguous && Number(data.activity[day]) > 0) { data.activity[day] = Math.max(0,Number(data.activity[day]) - 1); entry.privacyContributionRemoved = true; }
              entry.privacyHidden = true; if (kind === 'moment' && key) entry.privacyOwner = key;
            } else if (!hidden && entry.privacyHidden) {
              if (counted && entry.privacyContributionRemoved) data.activity[day] = (Number(data.activity[day]) || 0) + 1;
              delete entry.privacyHidden; delete entry.privacyContributionRemoved; delete entry.privacyOwner;
            }
          }
        };
        if (payload.kind === 'profile') {
          const avatar = payload.avatar || '';
          if (typeof avatar !== 'string' || avatar.length > 1400000 || (avatar && !/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(avatar))) throw new Error('头像格式无效或图片过大');
          data.profile = {name:text(payload.name,80),signature:text(payload.signature,300),tags:list(payload.tags),avatar};
          if (typeof payload.title === 'string' && typeof payload.description === 'string') { data.settings ||= {}; data.settings.title = text(payload.title,120); data.settings.description = text(payload.description,500); }
          if (typeof payload.coverQuote === 'string' && typeof payload.coverAuthor === 'string') { data.settings ||= {}; data.settings.coverQuote = text(payload.coverQuote,120); data.settings.coverAuthor = text(payload.coverAuthor,120); }
          if (typeof payload.coverWallpaper === 'string') { const wall = payload.coverWallpaper; if (wall.length > 4200000 || (wall && !/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(wall))) throw new Error('壁纸格式无效或图片过大'); data.settings ||= {}; data.settings.coverWallpaper = wall; }
        } else if (payload.kind === 'post') {
          if (!Array.isArray(data.posts)) data.posts = initial.posts;
          const slug = text(payload.slug,80,'文章标识'); if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error('文章标识只能包含小写字母、数字和连字符');
          const title = text(payload.title,150,'文章标题');
          const content = checkedText(payload.body,200000,'文章正文');
          if (!title || (!content.trim() && payload.backgroundImagePending !== true)) throw new Error('请填写标题和文章内容');
          const index = data.posts.findIndex(p => p.slug === slug), old = data.posts[index];
          const contentFormat = payload.contentFormat === undefined ? old?.contentFormat : payload.contentFormat;
          if (contentFormat !== undefined && !['legacy','markdown-v2'].includes(contentFormat)) throw new Error('文章格式无效');
          const cover = imagePath(payload.cover || '');
          const section = payload.section === undefined ? (old?.section === 'talk' ? 'talk' : 'posts') : payload.section;
          if (!['posts','talk'].includes(section)) throw new Error('文章栏目无效');
          const isPrivate = privateValue(old);
          const next = {...scheduleValue(old),private:isPrivate,slug,title,date:old?.date || nowMinute(),category:text(payload.category,40,'文章分类') || '随笔',tags:list(payload.tags,'文章标签'),excerpt:text(payload.excerpt,300,'文章摘要'),reading:old?.reading || '阅读文章',body:content,cover,section};
          const comparable = old && {...(old.scheduledAt ? {scheduledAt:old.scheduledAt,scheduledId:old.scheduledId} : {}),private:!!old.private,slug:old.slug,title:old.title,date:old.date,category:old.category,tags:old.tags || [],excerpt:old.excerpt,reading:old.reading || '阅读文章',body:postBody(old),cover:old.cover || '',section:old.section === 'talk' ? 'talk' : 'posts'};
          if (contentFormat) next.contentFormat = contentFormat;
          if (comparable && old.contentFormat) comparable.contentFormat = old.contentFormat;
          if (isPrivate) setHistoryPrivacy('post',slug,true); else if (old?.private) setHistoryPrivacy('post',slug,false);
          if (JSON.stringify(next) !== JSON.stringify(comparable)) { if (index < 0) data.posts.unshift(next); else data.posts[index] = next; if (!isPrivate && !next.scheduledAt && payload.skipContribution !== true) { data.activity[today()] = (data.activity[today()] || 0) + 1; recordUpdate(data,{type:'post',action:index < 0 || old?.scheduledAt ? 'create' : 'update',slug,title,section}); } }
        } else if (payload.kind === 'moment') {
          if (!Array.isArray(data.moments)) data.moments = initial.moments;
          const content = text(payload.text,5000); if (!content) throw new Error('请填写动态内容');
          const index = Number(payload.index); if (!Number.isInteger(index) || index < -1 || index >= data.moments.length) throw new Error('动态不存在');
          const old = index < 0 ? null : data.moments[index]; const images = payload.images || []; if (!Array.isArray(images) || images.length > 9) throw new Error('一条动态最多添加 9 张图片'); const isPrivate = privateValue(old); const next = {...scheduleValue(old),private:isPrivate,date:old?.date || nowMinute(),text:content,tags:list(payload.tags),images:images.map(imagePath)};
          const mood = payload.mood === undefined ? (old?.mood || '') : text(payload.mood,40);
          if (mood) next.mood = mood;
          const comparable = old && {...(old.scheduledAt ? {scheduledAt:old.scheduledAt,scheduledId:old.scheduledId} : {}),private:!!old.private,date:old.date,text:old.text,tags:old.tags || [],images:old.images || [],...(old.mood ? {mood:old.mood} : {})};
          const momentId = old?.id || crypto.randomUUID(), fallback = old?.id ? '' : String(old?.text || '').slice(0,100);
          const uniqueFallback = !fallback || data.moments.filter(m => String(m?.text || '').slice(0,100) === fallback).length <= 1;
          if (isPrivate) setHistoryPrivacy('moment',momentId,true,fallback,uniqueFallback); else if (old?.private) setHistoryPrivacy('moment',momentId,false);
          if (JSON.stringify(next) !== JSON.stringify(comparable)) { next.id = momentId; if (index < 0) data.moments.unshift(next); else data.moments[index] = next; if (!isPrivate && !next.scheduledAt) { data.activity[today()] = (data.activity[today()] || 0) + 1; recordUpdate(data,{type:'moment',action:index < 0 || old?.scheduledAt ? 'create' : 'update',momentId:next.id,title:content.slice(0,100)}); } }
        } else if (payload.kind === 'delete-post') {
          if (!Array.isArray(data.posts)) data.posts = initial.posts;
          const slug = text(payload.slug,80), index = data.posts.findIndex(p => p.slug === slug);
          if (index < 0) throw new Error('文章不存在，请刷新后重试');
          const removed = data.posts[index]; data.posts.splice(index,1);
          if (!removed.private && !removed.scheduledAt) recordUpdate(data,{type:'post',action:'delete',slug,title:removed.title,section:removed.section === 'talk' ? 'talk' : 'posts'}); else setHistoryPrivacy('post',slug,true);
        } else if (payload.kind === 'delete-moment') {
          if (!Array.isArray(data.moments)) data.moments = initial.moments;
          const index = Number(payload.index), old = data.moments[index];
          if (!Number.isInteger(index) || index < 0 || !old || old.date !== payload.date || old.text !== payload.text) throw new Error('动态已变化或不存在，请刷新后重试');
          data.moments.splice(index,1);
          if (!old.private && !old.scheduledAt) recordUpdate(data,{type:'moment',action:'delete',momentId:old.id || '',title:String(old.text || '').slice(0,100)}); else setHistoryPrivacy('moment',old.id,true,String(old.text || '').slice(0,100));
        } else if (payload.kind === 'delete-album') {
          if (!Array.isArray(data.albums)) data.albums = [];
          const index = Number(payload.index), old = data.albums[index];
          if (!Number.isInteger(index) || index < 0 || !old || JSON.stringify(old) !== JSON.stringify(payload.album)) throw new Error('相册已变化或不存在，请刷新后重试');
          data.albums.splice(index,1);
        } else if (payload.kind === 'album') {
          if (!Array.isArray(data.albums)) data.albums = [];
          const index = Number(payload.index);
          if (!Number.isInteger(index) || index < -1 || index >= data.albums.length) throw new Error('相册不存在');
          const title = text(payload.title,120), description = text(payload.description || '',500), images = payload.images;
          if (!title) throw new Error('请填写相册名称');
          if (!Array.isArray(images) || images.length > 50) throw new Error('相册最多添加 50 张照片');
          const checked = images.map(imagePath); if (checked.some(x => !x)) throw new Error('照片路径无效');
          const old = index < 0 ? null : data.albums[index];
          if (index >= 0 && payload.expectedAlbum !== undefined && JSON.stringify(old) !== JSON.stringify(payload.expectedAlbum)) throw new Error('相册已在其他位置更新，请刷新后重试');
          const scheduling = scheduleValue(old);
          // Older clients omit cover. Only an explicit empty value resets it.
          const cover = imagePath(payload.cover === undefined ? (old?.cover || '') : payload.cover);
          const next = {...(old?.id || scheduling.scheduledAt ? {id:old?.id || crypto.randomUUID()} : {}),...scheduling,title,description,date:old?.date || today(),images:checked,...(cover ? {cover} : {}),private:privateValue(old)};
          if (next.id && (next.private || old?.private)) setHistoryPrivacy('album',next.id,next.private);
          if (index < 0) data.albums.unshift(next); else data.albums[index] = next;
        } else if (payload.kind === 'home') {
          data.settings ||= {};
          data.settings.title = text(payload.title,120);
          data.settings.description = text(payload.description,500);
        } else if (payload.kind === 'about') {
          data.settings ||= {};
          data.settings.about = text(payload.about,5000);
          const github = text(payload.github,1000); if (github && !/^https?:\/\//i.test(github)) throw new Error('链接须以 http:// 或 https:// 开头'); data.settings.github = github;
          data.settings.interests = list(payload.interests);
          if (!Array.isArray(payload.timeline) || payload.timeline.length > 50) throw new Error('经历格式无效');
          data.settings.timeline = payload.timeline.map(row => ({date:text(row.date,80),title:text(row.title,150),text:text(row.text,1000)}));
        } else if (payload.kind === 'project') {
          if (!Array.isArray(data.projects)) data.projects = initial.projects;
  if (!Array.isArray(data.albums)) data.albums = [];
          const index = Number(payload.index); if (!Number.isInteger(index) || index < -1 || index >= data.projects.length) throw new Error('项目不存在');
          const title = text(payload.title,150), url = text(payload.url,1000); if (!title) throw new Error('请填写项目名称');
          if (url && !/^https?:\/\//i.test(url)) throw new Error('链接须以 http:// 或 https:// 开头');
          const old = index < 0 ? null : data.projects[index];
          const files = payload.files === undefined ? (old?.files || []) : payload.files;
          if (!Array.isArray(files) || files.length > 20) throw new Error('每个项目最多添加 20 个文件');
          const checkedFiles = files.map(file => { const name = text(file.name,150), link = text(file.url,1000); if (!name || !/^\/(?:personal\/project-files|private\/files|public\/files)\/[a-f0-9-]{36}$/.test(link)) throw new Error('项目文件无效'); return {name,url:link}; });
          const next = {...old,id:old?.id || crypto.randomUUID(),private:privateValue(old),title,description:text(payload.description,1000),category:text(payload.category,40) || '收藏',url,details:text(payload.details === undefined ? (old?.details || '') : payload.details,10000),instructions:text(payload.instructions === undefined ? (old?.instructions || '') : payload.instructions,10000),files:checkedFiles};
          delete next.scheduledAt; delete next.scheduledId; Object.assign(next,scheduleValue(old));
          if (next.private || old?.private) setHistoryPrivacy('project',next.id,next.private);
          if (index < 0) data.projects.unshift(next); else data.projects[index] = next;
        } else throw new Error('未知的保存类型');
        writeData(data); reply(res,200,{ok:true});
      } catch(error) { reply(res,400,{error:error.message}); } });
      return;
    }
    if (req.method !== 'GET') return reply(res,405,'Method not allowed','text/plain; charset=utf-8');
    if(/^\/(?:personal\/(?:character(?:-mask)?\.png|wallpapers\/wallpaper-[0-9]{2}\.png|uploads\/[a-f0-9-]{36}\.(?:png|jpg|webp|gif))|(?:public|private)\/images\/[a-f0-9-]{36}\.(?:png|jpg|webp|gif))$/.test(pathname)){
      const width=imageWidth(requestUrl.searchParams.get('w')),sourceRoot=/^\/(?:personal\/uploads|public\/images|private\/images)\//.test(pathname)?dataRoot:root,source=path.join(sourceRoot,pathname.slice(1));
      if(!fs.existsSync(source))return reply(res,404,'Not found','text/plain');
      const prepared=path.join(dataRoot,'.media-cache',variantKey(pathname,width));
      let bytes,type='image/webp';
      if(width)try{bytes=fs.existsSync(prepared)?await fs.promises.readFile(prepared):await localVariant(source,path.join(dataRoot,'.media-cache/generated'),width);}catch{}
      if(!bytes){bytes=await fs.promises.readFile(source);type={'.png':'image/png','.jpg':'image/jpeg','.gif':'image/gif','.webp':'image/webp'}[path.extname(source)];}
      const tag='"'+crypto.createHash('sha256').update(bytes).digest('hex')+'"';res.writeHead(req.headers['if-none-match']===tag?304:200,{'Content-Type':type,'Cache-Control':'private, no-cache','ETag':tag});return res.end(req.headers['if-none-match']===tag?undefined:bytes);
    }
    let file = files[pathname]; if (!file && /^\/posts\/[a-zA-Z0-9_-]+\.md$/.test(pathname)) file = pathname.slice(1);
    if (!file && /^\/assets\/emoji\/[a-f0-9-]+\.svg$/.test(pathname)) file = pathname.slice(1);
    if (!file && /^\/(?:content-parser|content-renderer|content-sandbox|content-editor)\.js$/.test(pathname)) file = pathname.slice(1);
    if (!file && pathname === '/content.css') file = 'content.css';
    if(!file&&/^\/(?:media|media-upload|media-assets)\.js$/.test(pathname))file=pathname.slice(1);
    if(!file&&pathname==='/companion-loader.js')file='companion-loader.js';
    if(!file&&/^\/assets\/media\/[a-z0-9-]+\.webp$/.test(pathname))file=pathname.slice(1);
    if(!file&&/^\/assets\/fonts\/[a-zA-Z0-9-]+\.(?:woff2|txt|md)$/.test(pathname))file=pathname.slice(1);
    if (!file && !pathname.includes('..') && /^\/assets\/content\/(?:[a-zA-Z0-9_.-]+\.(?:js|css|json|txt)|(?:chunks|fonts)\/[a-zA-Z0-9_.-]+\.(?:js|woff2?|ttf))$/.test(pathname)) file = pathname.slice(1);
    if (!file && /^\/personal\/wallpapers\/wallpaper-[0-9]{2}\.png$/.test(pathname)) file = pathname.slice(1);
    if (!file && /^\/personal\/uploads\/[a-f0-9-]{36}\.(png|jpg|webp|gif)$/.test(pathname)) file = pathname.slice(1);
    if (!file) return reply(res,404,'Not found','text/plain; charset=utf-8');
    const ext = path.extname(file); const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.md':'text/plain; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.gif':'image/gif','.webp':'image/webp','.svg':'image/svg+xml; charset=utf-8'};
    Object.assign(types,{'.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.json':'application/json; charset=utf-8'});
    const fileRoot = file === 'blog-data.js' || file.startsWith('personal/uploads/') ? dataRoot : root;
    if (!fs.existsSync(path.join(fileRoot,file))) return reply(res,404,'Not found','text/plain; charset=utf-8');
    reply(res,200,fs.readFileSync(path.join(fileRoot,file)),types[ext] || 'text/plain; charset=utf-8');
  } catch(error) { reply(res,500,{error:error.message}); }
}).listen(port,'127.0.0.1',() => console.log(`博客编辑器：${origin}/editor\n博客预览：${origin}/`));
