(() => {
  const byId = id => document.getElementById(id);
  const profile = byId('profile-form'), posts = byId('post-form'), moments = byId('moment-form'), projects = byId('project-form'), about = byId('about-form'), albums = byId('album-form');
  const notice = byId('notice'); let data, avatar = '', coverWallpaper = '', postCover = '', momentImages = [], albumImages = [], uploading = false;
  const params = new URLSearchParams(location.search);
  if (params.get('embedded') === '1') document.body.classList.add('embedded');
  const message = (text,error=false) => { notice.textContent = text; notice.classList.toggle('error',error); };
  const tags = value => value.split(/[,，]/).map(x => x.trim()).filter(Boolean);
  const preview = () => { const el = byId('avatar-preview'); el.replaceChildren(); if (avatar) { const img = document.createElement('img'); img.src = avatar; img.alt = '头像预览'; el.append(img); } else el.textContent = '✳'; };
  function option(select,value,label) { const item = document.createElement('option'); item.value = value; item.textContent = label; select.append(item); }
  function showSchedule(form, item) {
    const scheduled = item?.scheduledAt || '';
    form.elements.publishMode.value = scheduled ? 'scheduled' : 'now';
    form.elements.publishAt.value = scheduled ? new Date(Date.parse(scheduled) + 8 * 3600000).toISOString().slice(0,16) : '';
    form.querySelector('[data-schedule-time]').hidden = !scheduled;
  }
  function readSchedule(form) {
    if (form.elements.publishMode.value !== 'scheduled') return '';
    const value = form.elements.publishAt.value;
    if (!value || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)) throw new Error('请选择定时发布时间');
    const time = new Date(value + ':00+08:00');
    if (!Number.isFinite(time.getTime()) || time.getTime() <= Date.now() || time.getTime() > Date.now() + 7 * 86400000) throw new Error('请选择未来 7 天内的发布时间');
    return time.toISOString();
  }
  for (const form of [posts,moments,albums,projects]) form.elements.publishMode.addEventListener('change', () => { form.querySelector('[data-schedule-time]').hidden = form.elements.publishMode.value !== 'scheduled'; });
  function refreshLists() {
    const ps = posts.elements.selection, ms = moments.elements.selection, rs = projects.elements.selection, as = albums.elements.selection;
    const pv = ps.value, mv = ms.value, rv = rs.value, av = as.value; ps.replaceChildren(); ms.replaceChildren(); rs.replaceChildren(); as.replaceChildren();
    option(ps,'','＋ 新建文章'); data.posts.forEach(p => option(ps,p.slug,(p.private ? '🔒 ' : '') + (p.scheduledAt ? '⏰ 待发布 · ' : '') + p.title));
    option(ms,'-1','＋ 新建动态'); data.moments.forEach((m,i) => option(ms,String(i),`${m.private ? '🔒 ' : ''}${m.scheduledAt ? '⏰ 待发布 · ' : ''}${m.date} · ${m.text.slice(0,30)}`));
    option(rs,'-1','＋ 新建项目'); data.projects.forEach((p,i) => option(rs,String(i),(p.private ? '🔒 ' : '') + (p.scheduledAt ? '⏰ 待发布 · ' : '') + p.title));
    option(as,'-1','＋ 新建相册'); data.albums.forEach((a,i) => option(as,String(i),(a.private ? '🔒 ' : '') + (a.scheduledAt ? '⏰ 待发布 · ' : '') + a.title));
    for (const [select,value] of [[ps,pv],[ms,mv],[rs,rv],[as,av]]) if ([...select.options].some(o => o.value === value)) select.value = value;
  }
  function loadMoment() { const m = data.moments[Number(moments.elements.selection.value)]; moments.elements.text.value = m?.text || ''; moments.elements.mood.value = m?.mood || ''; moments.elements.tags.value = (m?.tags || []).join(', '); moments.elements.private.checked = !!m?.private; showSchedule(moments,m); momentImages = [...(m?.images || [])]; byId('delete-moment').hidden = !m; imagePreviews(); }
  let loadedPostSelection = '', postEditRevision = 0, postSavedRevision = null;
  function loadPost() { const p = data.posts.find(item => item.slug === posts.elements.selection.value); loadedPostSelection = posts.elements.selection.value; for (const key of ['slug','title','category','excerpt','body']) posts.elements[key].value = p?.[key] || ''; observedPostBody = posts.elements.body.value; posts.elements.contentFormat.value = p ? (p.contentFormat || 'legacy') : 'markdown-v2'; posts.elements.body.dispatchEvent(new Event('blog-content-loaded')); posts.elements.tags.value = (p?.tags || []).join(', '); posts.elements.section.value = p ? (p.section === 'talk' ? 'talk' : 'posts') : (params.get('section') === 'talk' ? 'talk' : 'posts'); posts.elements.slug.readOnly = !!p; posts.elements.private.checked = !!p?.private; showSchedule(posts,p); postCover = p?.cover || ''; byId('delete-post').hidden = !p; imagePreviews(); }
  let loadedAlbumSelection = '-1', loadedAlbumSnapshot = null;
  function loadAlbum() { loadedAlbumSelection = albums.elements.selection.value; const a = data.albums[Number(albums.elements.selection.value)]; loadedAlbumSnapshot = a ? JSON.parse(JSON.stringify(a)) : null; albums.elements.title.value = a?.title || ''; albums.elements.description.value = a?.description || ''; albums.elements.private.checked = !!a?.private; showSchedule(albums,a); albumCover = a?.cover || ''; albumImages = [...(a?.images || [])]; byId('delete-album').hidden = !a; imagePreviews(); }
  function imagePreviews() {
    for (const [id, paths] of [['post-cover-preview', postCover ? [postCover] : []], ['moment-image-preview', momentImages], ['album-image-preview', albumImages]]) {
      const root = byId(id); root.replaceChildren();
      const isAlbum = id === 'album-image-preview';
      paths.forEach((path,index) => {
        const item = document.createElement('div');
        item.className = 'image-preview';
        const img = document.createElement('img');
        img.alt = isAlbum ? `查看并旋转照片 ${index + 1}` : '图片预览';
        if (isAlbum) {
          img.loading = 'lazy';
          img.tabIndex = 0;
          img.setAttribute('role','button');
          img.addEventListener('click', () => openAlbumPhoto(index));
          img.addEventListener('keydown', e => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAlbumPhoto(index); }
          });
        }
        img.src = isAlbum && /^\/(personal\/uploads|private\/images|public\/images)\//.test(path) ? path + '?w=480' : path;
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = '移除';
        button.setAttribute('aria-label', `移除图片 ${index + 1}`);
        button.disabled = isAlbum && albums.elements.selection.disabled;
        button.addEventListener('click', () => {
          if (id === 'post-cover-preview') { byId('remove-post-cover').click(); return; }
          paths.splice(index,1);
          imagePreviews();
        });
        item.append(img,button);
        root.append(item);
      });
    }
    updateAlbumCount();
    updatePostCoverStatus();
  }
  async function upload(file) {
    if (!['image/png','image/jpeg','image/webp','image/gif'].includes(file.type) || file.size > 10 * 1024 * 1024) throw new Error('请选择不超过 10 MB 的 PNG、JPG、WebP 或 GIF 图片');
    if(window.BlogMediaUpload){const body=await window.BlogMediaUpload.form(file);const response=await fetch('/api/image',{method:'POST',headers:{'X-Blog-Editor':'1'},body});const result=await response.json();if(!response.ok)throw new Error(result.error||'图片上传失败');return result.url;}
    const image = await new Promise((resolve,reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error('图片读取失败')); reader.readAsDataURL(file); });
    const res = await fetch('/api/image',{method:'POST',headers:{'Content-Type':'application/json','X-Blog-Editor':'1'},body:JSON.stringify({image})}); const result = await res.json(); if (!res.ok) throw new Error(result.error || '图片上传失败'); return result.url;
  }
  const postUploadMarker = id => `<!-- blog-image-upload:${id} -->`;
  const stripPostUploadMarkers = body => body.replace(/<!-- blog-image-upload:[a-f0-9-]+ -->/g,'');
  let postImageJobs = [], postImageUploadPromise = null, postImageSaving = false, postSavedImageDraft = null;
  let observedPostBody = posts.elements.body.value;
  function updatePostCoverStatus() {
    // FileList is cleared after selection; the cover and upload job own this status.
    const job = postImageJobs.find(job => job.kind === 'cover' && job.attach && ['pending','uploading','failed'].includes(job.status));
    let text = postCover ? '已设置封面，可重新选择图片' : '尚未设置封面';
    if (job?.status === 'failed') text = `封面上传失败：${job.file.name}${postCover ? '；当前封面已保留' : ''}。请重试或放弃。`;
    else if (job) text = `正在上传封面：${job.file.name}${postCover ? '（当前封面暂时保留）' : ''}`;
    byId('post-cover-status').textContent = text;
  }
  function reconcilePostImageAnchors() {
    const next = posts.elements.body.value, previous = observedPostBody;
    if (next === previous) return;
    let prefix = 0; while (prefix < previous.length && prefix < next.length && previous[prefix] === next[prefix]) prefix++;
    let suffix = 0; while (suffix < previous.length - prefix && suffix < next.length - prefix && previous[previous.length - 1 - suffix] === next[next.length - 1 - suffix]) suffix++;
    const oldEnd = previous.length - suffix, delta = next.length - previous.length;
    for (const job of postImageJobs) if (job.kind === 'body' && job.attach && ['uploading','failed'].includes(job.status)) {
      if (oldEnd <= job.anchor && (prefix === oldEnd || prefix > job.anchor || oldEnd < job.anchor)) job.anchor += delta;
      else if (prefix <= job.anchor && job.anchor <= oldEnd) job.attach = false;
    }
    observedPostBody = next;
  }
  function postImageState(state,text) {
    window.blogPostUnsaved = state !== 'saved' && state !== 'cancelled';
    const failed = postImageJobs.some(job => job.status === 'failed');
    byId('post-image-retry').hidden = !failed; byId('post-image-discard').hidden = !failed;
    if (window.parent !== window) window.parent.postMessage({type:'blog-post-background',state,text},location.origin);
  }
  function setPostJobStatus(job,status,detail='') {
    job.status = status;
    if (job.row) job.row.textContent = `${job.file.name}：${detail || ({pending:'等待上传',uploading:'上传中…',done:'已上传',failed:'上传失败',discarded:'已放弃'}[status] || status)}`;
    if (job.kind === 'cover') updatePostCoverStatus();
  }
  function postJobsForSave() {
    return postImageJobs.filter(job => job.attach && ['uploading','failed'].includes(job.status) && (job.kind === 'cover' || Number.isInteger(job.anchor)));
  }
  function postSnapshot(post) {
    if (!post) return '';
    const clean = value => String(value ?? '').trim();
    return JSON.stringify({slug:post.slug,title:clean(post.title),category:clean(post.category)||'随笔',tags:(post.tags||[]).map(clean).filter(Boolean),excerpt:clean(post.excerpt),body:String(post.body ?? ''),contentFormat:post.contentFormat || 'legacy',cover:post.cover||'',section:post.section==='talk'?'talk':'posts',private:!!post.private,scheduledAt:post.scheduledAt||''});
  }
  function postBackgroundText() {
    const failed = postImageJobs.filter(job => job.status === 'failed').length;
    if (failed) return `${failed} 张图片上传失败，可重试或放弃`;
    const running = postImageJobs.filter(job => job.status === 'uploading' || job.status === 'pending').length;
    if (running) return `文章图片后台上传中 ${postImageJobs.filter(job => job.status === 'done').length}/${postImageJobs.length}`;
    return postSavedImageDraft ? '图片已上传，正在自动补存文章…' : '图片已上传，请保存文章';
  }
  async function persistSavedPostImages() {
    const draft = postSavedImageDraft;
    if (!draft || postImageSaving) return;
    const jobs = draft.jobIds.map(id => postImageJobs.find(job => job.id === id)).filter(Boolean);
    if (jobs.some(job => job.status === 'uploading' || job.status === 'pending' || job.status === 'failed')) return;
    postImageSaving = true; postImageState('saving','图片已上传，正在自动补存文章…');
    try {
      await load();
      const current = data.posts.find(post => post.slug === draft.payload.slug);
      if (!current || postSnapshot(current) !== draft.baseline) throw new Error('文章已在其他位置更新。图片已上传，请重新打开文章并保存。');
      let body = draft.body; let cover = draft.payload.cover;
      for (const job of jobs) {
        if (job.kind === 'cover') { if (job.status === 'done' && job.attach) cover = job.url; }
        else if (job.status === 'done' && job.attach) body = body.replace(job.marker,`\n![文章图片](${job.url})\n`);
        else body = body.replace(job.marker,'');
      }
      body = stripPostUploadMarkers(body);
      const payload = {...draft.payload,body,cover,skipContribution:draft.baseChanged};
      if (!body.trim() && cover) payload.backgroundImagePending = true; else delete payload.backgroundImagePending;
      await save(payload);
      postSavedImageDraft = null; postImageJobs = postImageJobs.filter(job => !['done','discarded'].includes(job.status));
      if (postEditRevision === draft.revision) { message('文章已保存，后台上传的图片也已补入。'); postImageState('saved','文章和图片已保存'); }
      else { message('图片已补入已保存文章；之后的编辑尚未保存，请再保存一次。'); postImageState('awaiting-save','图片已补入，另有编辑尚未保存'); }
    } catch(error) {
      if (error.saveSucceeded) { postSavedImageDraft = null; postImageJobs = postImageJobs.filter(job => !['done','discarded'].includes(job.status)); message(error.message,true); postImageState('saved','图片已保存，请刷新页面查看'); }
      else { message(error.message || '图片上传完成，但文章自动补存失败；请重新打开文章后保存。',true); postImageState('failed',error.message || '图片上传完成，但文章自动补存失败；请重新打开文章后保存。'); }
    } finally { postImageSaving = false; }
  }
  function startPostImageUploads(jobs) {
    if (!jobs.length || postImageUploadPromise) return;
    for (const job of jobs) setPostJobStatus(job,'uploading');
    postImageState('uploading',postBackgroundText());
    postImageUploadPromise = (async () => {
      let next = 0;
      async function runQueue() {
        while (next < jobs.length) {
          const job = jobs[next++];
          try {
            job.url = await upload(job.file); setPostJobStatus(job,'done');
            if (!job.attach) continue;
            if (job.kind === 'cover') { postCover = job.url; imagePreviews(); }
            else {
              const body = posts.elements.body, at = Math.max(0,Math.min(job.anchor,body.value.length));
              body.setRangeText(`\n![文章图片](${job.url})\n`,at,at,'end'); reconcilePostImageAnchors(); body.dispatchEvent(new Event('blog-content-loaded'));
            }
          } catch(error) { job.error = error.message || '上传失败'; setPostJobStatus(job,job.attach?'failed':'discarded',job.error); }
          postImageState('uploading',postBackgroundText());
        }
      }
      await Promise.all(Array.from({length:Math.min(2,jobs.length)},runQueue));
    })().finally(async () => {
      postImageUploadPromise = null;
      if (postImageJobs.some(job => job.status === 'failed')) postImageState('failed',postBackgroundText());
      else if (postSavedImageDraft) await persistSavedPostImages();
      else if (postImageJobs.some(job => job.status === 'done' && job.attach)) postImageState('awaiting-save',postBackgroundText());
      else { const unsaved=postSavedRevision===null||postEditRevision!==postSavedRevision; postImageJobs=[]; postImageState(unsaved?'awaiting-save':'saved',unsaved?'图片任务已结束，请保存文章':'后台图片任务已结束'); }
    });
  }
  function addPostImageFiles(files,kind,position=0) {
    if (!files.length) return;
    if (postImageUploadPromise || postImageSaving || postImageJobs.some(job => job.status === 'failed')) { message('请先等待当前图片上传完成，或先重试/放弃失败图片。',true); return; }
    const jobs = files.map(file => ({id:crypto.randomUUID(),file,kind,status:'pending',attach:true,row:null}));
    if (kind === 'body') for (const job of jobs) job.anchor = position;
    const progress = byId('post-upload-progress');
    for (const job of jobs) { job.row = document.createElement('div'); progress.append(job.row); setPostJobStatus(job,'pending'); }
    postImageJobs.push(...jobs);
    startPostImageUploads(jobs);
  }
  byId('post-image-retry').addEventListener('click',() => startPostImageUploads(postImageJobs.filter(job => job.status === 'failed')));
  byId('post-image-discard').addEventListener('click',() => {
    const failed = postImageJobs.filter(job => job.status === 'failed');
    for (const job of failed) {
      job.attach = false; setPostJobStatus(job,'discarded');
      if (job.kind === 'body' && postSavedImageDraft && job.marker) postSavedImageDraft.body = postSavedImageDraft.body.replace(job.marker,'');
    }
    if (postSavedImageDraft) {
      postSavedImageDraft.jobIds = postSavedImageDraft.jobIds.filter(id => !failed.some(job => job.id === id));
      if (postSavedImageDraft.jobIds.length || postSavedImageDraft.payload.body.trim() || postSavedImageDraft.payload.cover) persistSavedPostImages();
      else { postSavedImageDraft=null; postImageState('awaiting-save','图片已放弃，请补充正文后保存'); message('图片已放弃，请补充正文内容后保存文章。',true); }
    }
    else if (!postImageJobs.some(job => job.status === 'uploading' || job.status === 'pending')) postImageState('awaiting-save','已放弃失败图片，请保存文章');
    message('已放弃失败图片；其他图片会继续处理。');
  });
  window.addEventListener('beforeunload',event => { if (window.blogPostUnsaved) { event.preventDefault(); event.returnValue = ''; } });
  async function uploadFiles(input, callback) {
    if (uploading) return; uploading = true; const buttons = document.querySelectorAll('button[type=submit]'); buttons.forEach(button => button.disabled = true); message('正在添加图片…');
    try { for (const file of input.files) await callback(await upload(file)); message('图片已添加，请保存内容。'); } catch(error) { message(error.message,true); } finally { input.value = ''; uploading = false; buttons.forEach(button => button.disabled = button.form === moments && !byId('moment-service-warning').hidden); }
  }
  const postFormatTools = document.querySelector('.post-format-tools');
  postFormatTools.addEventListener('mousedown', event => { if (event.target.closest('button')) event.preventDefault(); });
  postFormatTools.addEventListener('click', event => {
    const button = event.target.closest('button[data-post-format]'); if (!button) return;
    const field = posts.elements.body, position = field.selectionStart;
    const start = position === 0 ? 0 : field.value.lastIndexOf('\n', position - 1) + 1;
    const endAt = field.value.indexOf('\n', position), end = endAt < 0 ? field.value.length : endAt;
    const line = field.value.slice(start, end).replace(/^#{1,3}\s+/, '');
    const level = Number(button.dataset.postFormat), prefix = level ? '#'.repeat(level) + ' ' : '';
    field.setRangeText(prefix + line, start, end, 'end'); field.dispatchEvent(new Event('input',{bubbles:true})); field.focus();
  });
  byId('post-cover-file').addEventListener('change', e => { const input=e.target, files=Array.from(input.files); input.value=''; if (files.length > 1) { message('封面一次只能选择一张图片。',true); return; } addPostImageFiles(files,'cover'); });
  byId('remove-post-cover').addEventListener('click', () => {
    if(postImageSaving){message('文章正在保存，请稍后再调整封面。',true);return;}
    postCover=''; postEditRevision++;
    const pending=postImageJobs.find(job=>job.kind==='cover'&&['uploading','failed'].includes(job.status));
    if(pending){pending.attach=false;if(pending.status==='failed')setPostJobStatus(pending,'discarded');if(postSavedImageDraft){const hasBody=postSavedImageDraft.payload.body.trim();postSavedImageDraft.jobIds=postSavedImageDraft.jobIds.filter(id=>id!==pending.id);if(!postSavedImageDraft.jobIds.length){postSavedImageDraft=null;if(!hasBody){message('封面已移除，请补充正文内容后保存文章。',true);postImageState('awaiting-save','封面已移除，请补充正文后保存');}}}}
    imagePreviews(); if(!postImageUploadPromise&&window.blogPostUnsaved)postImageState('awaiting-save','请保存文章以应用封面更改');
  });
  byId('post-image-file').addEventListener('change', e => { const input=e.target, files=Array.from(input.files), position=posts.elements.body.selectionStart; input.value=''; addPostImageFiles(files,'body',position); });
  byId('moment-image-file').addEventListener('change', e => { if (momentImages.length + e.target.files.length > 9) { message('一条动态最多添加 9 张图片',true); e.target.value = ''; return; } uploadFiles(e.target, async url => { momentImages.push(url); imagePreviews(); }); });
  const ALBUM_TARGET_BYTES = 2 * 1024 * 1024;
  function readPhoto(source) {
    return new Promise((resolve,reject) => { const image = new Image(); const temporary = source instanceof Blob ? URL.createObjectURL(source) : ''; image.onload = () => { if (temporary) URL.revokeObjectURL(temporary); resolve(image); }; image.onerror = () => { if (temporary) URL.revokeObjectURL(temporary); reject(new Error('无法读取这张图片，请换用 JPG、PNG 或 WebP')); }; image.src = temporary || source; });
  }
  function canvasBlob(canvas, type, quality) { return new Promise((resolve,reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('图片处理失败')),type,quality)); }
  async function encodePhoto(image, type, rotation = 0) {
    let width = image.naturalWidth, height = image.naturalHeight;
    if (!width || !height) throw new Error('无法读取图片尺寸');
    const maxPixels = navigator.maxTouchPoints ? 16000000 : 24000000, maxSide = 10000;
    let scale = Math.min(1, Math.sqrt(maxPixels / (width * height)), maxSide / Math.max(width,height));
    const preserveAlpha = type === 'image/png' || type === 'image/webp';
    const outputType = preserveAlpha ? 'image/webp' : 'image/jpeg';
    const turn = ((rotation % 360) + 360) % 360;
    for (let attempt = 0; attempt < 7; attempt++) {
      const w = Math.max(1,Math.round(width * scale)), h = Math.max(1,Math.round(height * scale));
      const canvas = document.createElement('canvas'); canvas.width = turn % 180 ? h : w; canvas.height = turn % 180 ? w : h;
      const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('设备无法处理这张图片');
      ctx.translate(canvas.width / 2,canvas.height / 2); ctx.rotate(turn * Math.PI / 180); ctx.drawImage(image,-w / 2,-h / 2,w,h);
      for (const quality of [.92,.85,.78,.7]) { const blob = await canvasBlob(canvas,outputType,quality); if (blob.size && blob.size <= ALBUM_TARGET_BYTES) { canvas.width = 1; canvas.height = 1; return blob; } if (blob.type === 'image/png') break; }
      canvas.width = 1; canvas.height = 1; scale *= .82;
    }
    throw new Error('图片过大，自动压缩失败，请换一张图片');
  }
  async function prepareAlbumPhoto(file) {
    if (!file.type || file.type === 'application/octet-stream') {
      const ext = file.name.split('.').pop().toLowerCase();
      const mime = {jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp'}[ext];
      if (typeof mime === 'string') file = new File([file],file.name,{type:mime});
    }
    const type = String(file.type || '').toLowerCase();
    if (file.size > ALBUM_TARGET_BYTES && await window.BlogMediaUpload.animated(file)) {
      return window.BlogMediaUpload.compressAnimation(file,ALBUM_TARGET_BYTES);
    }
    if (!type.startsWith('image/')) throw new Error('请选择图片文件');
    if (file.size <= ALBUM_TARGET_BYTES && ['image/png','image/jpeg','image/webp','image/gif'].includes(type)) return file;
    return encodePhoto(await readPhoto(file),type);
  }
  let albumUploadPromise = null, albumSavePending = false;
  // Keep selection order independent of network completion and retry order.
  let albumCover = '';
  const albumJobs = [];
  const coverPicker = byId('album-cover-file');
  const coverReset = byId('album-cover-reset');
  function updateAlbumCover(locked) {
    const job = albumJobs.find(job => job.cover);
    const source = job?.url || albumCover || albumImages[0];
    const preview = byId('album-cover-preview');
    preview.hidden = !source;
    if (source) {
      const url = source + '?w=480';
      if (preview.getAttribute('src') !== url) preview.src = url;
    } else preview.removeAttribute('src');
    byId('album-cover-state').textContent = job?.failed ? '封面上传失败，原设置已保留'
      : job && !job.url ? '正在上传独立封面…'
      : albumCover || job?.url ? '已使用独立封面' : '默认使用第一张照片';
    coverPicker.disabled = locked || !!job;
    coverReset.hidden = !albumCover || !!job;
    coverReset.disabled = locked;
  }
  function photoCount() {
    return albumImages.length + albumJobs.filter(job => !job.cover).length;
  }
  const albumPickers = [byId('album-image-file'),byId('album-files')];
  const albumProgress = byId('album-upload-progress');
  function updateAlbumCount() {
    const total = photoCount();
    const done = albumJobs.filter(job => job.url).length;
    const failed = albumJobs.filter(job => job.failed).length;
    const status = albumJobs.length ? ` · 已上传 ${done}/${albumJobs.length}${failed ? '，失败 ' + failed + ' 张' : ''}` : '';
    byId('album-count').textContent = `共 ${total} 张，还能添加 ${50 - total} 张${status}`;
    const locked = albumSavePending || (!albumUploadPromise && (albums.elements.selection.disabled || !!failed));
    for (const picker of albumPickers) picker.disabled = total >= 50 || locked;
    updateAlbumCover(locked);
  }
  function albumState(state, text) {
    window.blogAlbumUnsaved = state !== 'saved' && state !== 'cancelled';
    byId('album-cancel-pending').hidden = !window.blogAlbumUnsaved;
    if (window.parent !== window) window.parent.postMessage({type:'blog-album-background',state,text}, location.origin);
  }
  window.addEventListener('beforeunload', event => { if (window.blogAlbumUnsaved) { event.preventDefault(); event.returnValue = ''; } });
  function albumRecovery() {
    const failed = albumJobs.some(job => job.failed);
    byId('album-retry-failed').hidden = !failed;
    byId('album-discard-failed').hidden = !failed;
  }
  function albumBusy(busy) {
    uploading = busy; albums.elements.selection.disabled = busy;
    updateAlbumCount();
    albums.querySelectorAll('#album-image-preview button, #delete-album, .album-photo-actions button, .album-upload-recovery button').forEach(button => button.disabled = busy);
    document.querySelectorAll('button[type=submit]').forEach(button => button.disabled = (busy && !(button.form === albums && albumUploadPromise && !albumSavePending)) || (button.form === moments && !byId('moment-service-warning').hidden));
  }
  function finishAlbumBatch() {
    for (const job of albumJobs) {
      if (!job.url) continue;
      if (job.cover) albumCover = job.url;
      else albumImages.push(job.url);
    }
    albumJobs.length = 0;
    albumProgress.replaceChildren();
    albumRecovery();
    imagePreviews();
  }
  function runAlbumQueue() {
    let next = 0;
    function progress() {
      const done = albumJobs.filter(job => job.url || job.failed).length;
      const text = `照片上传中 ${done}/${albumJobs.length}${albumSavePending ? '，完成后自动保存' : ''}，请保持页面打开`;
      albumState(albumSavePending ? 'saving' : 'uploading',text);
      updateAlbumCount();
    }
    async function worker() {
      // New selections can extend this array while an upload is in flight.
      while (next < albumJobs.length) {
        const job = albumJobs[next++];
        if (job.url) continue;
        const {file,row} = job;
        try {
          row.textContent = `${file.name}：处理中…`;
          const prepared = await prepareAlbumPhoto(file);
          row.textContent = `${file.name}：上传中…`;
          job.url = await upload(prepared);
          if (!job.url) throw new Error('未收到照片地址');
          row.textContent = `${file.name}：已上传${prepared.size < file.size ? '（已压缩）' : ''}`;
          job.file = null;
        } catch(error) {
          job.failed = true;
          row.className = 'failed';
          row.textContent = `${file.name}：${error.message || '上传失败'}`;
        }
        progress();
      }
    }
    for (const job of albumJobs) {
      if (!job.failed) continue;
      job.failed = false;
      job.row.className = '';
      job.row.textContent = `${job.file.name}：等待重试`;
    }
    albumRecovery();
    progress();
    const mobile = navigator.maxTouchPoints > 1 || /Android|iPhone|iPad/i.test(navigator.userAgent);
    const parallel = mobile ? 1 : navigator.deviceMemory >= 4 ? 3 : 2;
    albumUploadPromise = (async () => {
      try {
        await Promise.all(Array.from({length:Math.min(parallel,albumJobs.length)},worker));
        const failed = albumJobs.filter(job => job.failed).length;
        if (failed) {
          albumRecovery();
          const text = `${failed} 张照片上传失败，成功的照片已保留。请重试或放弃失败照片。`;
          message(text,true); albumState('failed',text);
        } else {
          finishAlbumBatch();
          if (!albumSavePending) {
            message('照片上传完成，请保存相册。');
            albumState('awaiting-save','照片已上传，请返回编辑面板保存相册');
          }
        }
      } finally { albumUploadPromise = null; albumBusy(albumSavePending); }
    })();
    albumBusy(true);
  }
  function addAlbumFiles(files, cover = false) {
    if (!files.length || albumSavePending) return;
    if (uploading && !albumUploadPromise) { message('正在处理其他文件，请稍后添加照片。',true); return; }
    if (!albumUploadPromise && albumJobs.length) { message('请先重试或放弃之前上传失败的照片。',true); return; }
    if (cover && (files.length !== 1 || albumJobs.some(job => job.cover))) { message('请单独选择一张封面。',true); return; }
    const remaining = 50 - photoCount();
    if (!cover && files.length > remaining) { message(`每本相册最多 50 张，还能添加 ${remaining} 张。请重新选择。`,true); return; }
    for (const file of files) {
      const row = document.createElement('div');
      row.textContent = `${file.name}：等待上传`;
      albumProgress.append(row);
      albumJobs.push({file,row,cover});
    }
    message(cover ? '已选择独立封面，可在上传期间保存相册。' : `已添加 ${files.length} 张照片，可在上传期间保存相册。`);
    if (albumUploadPromise) updateAlbumCount();
    else runAlbumQueue();
  }
  for (const input of albumPickers) input.addEventListener('change', () => {
    const files = Array.from(input.files);
    input.value = '';
    addAlbumFiles(files);
  });
  coverPicker.addEventListener('change', () => {
    const files = Array.from(coverPicker.files);
    coverPicker.value = '';
    addAlbumFiles(files,true);
  });
  coverReset.addEventListener('click', () => {
    albumCover = '';
    updateAlbumCount();
    message('已恢复默认封面，请保存相册。');
    if (!albumUploadPromise) albumState('awaiting-save','请保存相册以应用默认封面');
  });
  const drop = byId('album-drop');
  drop.addEventListener('dragover', event => {
    event.preventDefault();
    if (!albumPickers[0].disabled) drop.classList.add('dragging');
  });
  drop.addEventListener('dragleave', event => { if (!drop.contains(event.relatedTarget)) drop.classList.remove('dragging'); });
  drop.addEventListener('drop', event => {
    event.preventDefault();
    drop.classList.remove('dragging');
    addAlbumFiles(Array.from(event.dataTransfer.files));
  });
  byId('album-retry-failed').addEventListener('click', () => {
    if (!uploading && albumJobs.some(job => job.failed)) runAlbumQueue();
  });
  byId('album-discard-failed').addEventListener('click', () => {
    finishAlbumBatch();
    message('已放弃失败照片，请保存相册。'); albumState('awaiting-save','请返回编辑面板保存相册');
  });
  byId('album-cancel-pending').addEventListener('click', () => {
    if (uploading || !confirm('确定放弃本次未保存的相册修改？已上传的文件不会删除。')) return;
    albumJobs.length = 0; albumProgress.replaceChildren(); albumRecovery(); loadAlbum();
    message('已放弃本次未保存的相册修改。'); albumState('cancelled','已放弃未保存的相册修改');
  });
  let albumPhotoIndex = -1, albumPhotoOriginal = '', albumPhotoRotation = 0;
  function openAlbumPhoto(index) { if (uploading || !albumImages[index]) return; albumPhotoIndex = index; albumPhotoOriginal = albumImages[index]; albumPhotoRotation = 0; byId('album-photo-error').hidden = true; byId('album-photo-error').textContent = ''; const image = byId('album-photo-large'); image.src = albumPhotoOriginal; image.style.transform = ''; byId('album-photo-editor').hidden = false; byId('album-rotate-left').focus(); }
  function closeAlbumPhoto() { byId('album-photo-editor').hidden = true; byId('album-photo-large').removeAttribute('src'); albumPhotoIndex = -1; }
  function rotateAlbumPhoto(delta) { albumPhotoRotation = (albumPhotoRotation + delta + 360) % 360; byId('album-photo-large').style.transform = `rotate(${albumPhotoRotation}deg)`; }
  byId('album-rotate-left').addEventListener('click', () => rotateAlbumPhoto(-90));
  byId('album-rotate-right').addEventListener('click', () => rotateAlbumPhoto(90));
  byId('album-rotate-cancel').addEventListener('click',closeAlbumPhoto);
  byId('album-rotate-save').addEventListener('click', async () => {
    if (!albumPhotoRotation) { closeAlbumPhoto(); return; }
    if (/\.gif(?:$|[?#])/i.test(albumPhotoOriginal)) { message('GIF 动图暂不支持旋转，以免丢失动画',true); closeAlbumPhoto(); return; }
    const index = albumPhotoIndex, original = albumPhotoOriginal, rotation = albumPhotoRotation; albumBusy(true); message('正在处理照片方向…');
    try { const response = await fetch(original); if (!response.ok) throw new Error('无法读取原照片'); const source = await response.blob(); if (await window.BlogMediaUpload.animated(source)) throw new Error('动图暂不支持旋转，以免丢失动画'); const result = await encodePhoto(await readPhoto(source),source.type,rotation); const url = await upload(result); if (albumImages[index] !== original) throw new Error('相册已变化，请重新操作'); albumImages[index] = url; closeAlbumPhoto(); imagePreviews(); message('照片已旋转，请保存相册。'); }
    catch(error) { const errorBox = byId('album-photo-error'); errorBox.textContent = error.message || '旋转失败'; errorBox.hidden = false; message(error.message || '旋转失败',true); }
    finally { albumBusy(false); }
  });
  let projectFiles = [];
  function showProjectFiles() { const root = byId('project-file-list'); root.replaceChildren(); projectFiles.forEach((file,index) => { const row = document.createElement('p'); const name = document.createElement('span'); name.textContent = file.name + ' '; const button = document.createElement('button'); button.type = 'button'; button.className = 'text-button'; button.textContent = '移除'; button.addEventListener('click',() => { projectFiles.splice(index,1); showProjectFiles(); }); row.append(name,button); root.append(row); }); }
  function loadProject() { const p = data.projects[Number(projects.elements.selection.value)]; for (const key of ['title','description','category','url','details','instructions']) projects.elements[key].value = p?.[key] || ''; projects.elements.private.checked = !!p?.private; showSchedule(projects,p); projectFiles = Array.isArray(p?.files) ? p.files.map(file => ({...file})) : []; showProjectFiles(); }
  byId('project-file').addEventListener('change',async event => { const input=event.target; if (uploading) return; if (projectFiles.length + input.files.length > 20) { message('每个项目最多添加 20 个文件',true); input.value=''; return; } uploading=true; const buttons=document.querySelectorAll('button[type=submit]'); buttons.forEach(button => button.disabled=true); message('正在上传项目文件…'); try { for (const file of input.files) { if (!file.size || file.size > 10*1024*1024) throw new Error('文件不能为空且不能超过 10 MB'); const response=await fetch('/api/project-file',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Blog-Editor':'1','X-File-Name':encodeURIComponent(file.name)},body:file}); const result=await response.json(); if (!response.ok) throw new Error(result.error || '上传失败'); projectFiles.push({name:result.name,url:result.url}); showProjectFiles(); } message('文件已上传，请保存项目。'); } catch(error) { message(error.message,true); } finally { input.value=''; uploading=false; buttons.forEach(button => button.disabled=button.form === moments && !byId('moment-service-warning').hidden); } });
  async function load() {
    const capability = await fetch('/api/capabilities').then(res => res.ok ? res.json() : null).catch(() => null);
    const moodReady = capability?.momentMood === true; byId('moment-service-warning').hidden = moodReady; moments.querySelector('button[type=submit]').disabled = !moodReady;
    const res = await fetch('/api/data'); if (!res.ok) throw new Error('无法读取博客数据'); data = await res.json();
    const p = data.profile || {}, settings = data.settings || {};
    profile.elements.name.value = p.name || ''; profile.elements.signature.value = p.signature || ''; profile.elements.tags.value = (p.tags || []).join(', '); avatar = p.avatar || ''; preview();
    profile.elements.title.value = settings.title || ''; profile.elements.description.value = settings.description || '';
    profile.elements.coverQuote.value = settings.coverQuote || ''; profile.elements.coverAuthor.value = settings.coverAuthor || ''; coverWallpaper = settings.coverWallpaper || '';
    about.elements.about.value = settings.about || ''; about.elements.github.value = settings.github || ''; about.elements.interests.value = (settings.interests || []).join(', ');
    about.elements.timeline.value = (settings.timeline || []).map(x => `${x.date} | ${x.title} | ${x.text}`).join('\n'); refreshLists();
  }
  async function save(payload) { const res = await fetch('/api/save',{method:'POST',headers:{'Content-Type':'application/json','X-Blog-Editor':'1'},body:JSON.stringify(payload)}); const result = await res.json(); if (!res.ok) throw new Error(result.error || '保存失败'); if (window.parent !== window) window.parent.postMessage({type:'blog-editor-saved'}, location.origin); try { await load(); } catch { const error = new Error('内容已保存，但读取最新数据失败，请刷新页面查看。'); error.saveSucceeded = true; throw error; } message('已保存，关闭面板后页面会更新。'); }
  function selectPanel(panel) { document.querySelectorAll('.editor-nav button').forEach(b => b.classList.toggle('selected',b.dataset.panel === panel)); document.querySelectorAll('.editor-panel').forEach(p => p.hidden = p.id !== panel); message(''); }
  document.querySelector('.editor-nav').addEventListener('click', e => { const button = e.target.closest('button'); if (button) selectPanel(button.dataset.panel); });
  byId('avatar-file').addEventListener('change', e => { const file = e.target.files[0]; if (!file) return; if (file.size > 1024*1024 || !['image/png','image/jpeg','image/webp','image/gif'].includes(file.type)) { message('请选择不超过 1 MB 的 PNG、JPG、WebP 或 GIF 图片。',true); e.target.value = ''; return; } const reader = new FileReader(); reader.onload = () => { avatar = reader.result; preview(); }; reader.readAsDataURL(file); });
  byId('remove-avatar').addEventListener('click',() => { avatar = ''; byId('avatar-file').value = ''; preview(); });
  byId('cover-file').addEventListener('change', e => { const file=e.target.files[0]; if (!file) return; if(file.size>3*1024*1024 || !['image/png','image/jpeg','image/webp','image/gif'].includes(file.type)){message('请选择不超过 3 MB 的 PNG、JPG、WebP 或 GIF 图片。',true);e.target.value='';return} const reader=new FileReader(); reader.onload=()=>{coverWallpaper=reader.result}; reader.readAsDataURL(file); });
  byId('remove-cover').addEventListener('click',()=>{coverWallpaper='';byId('cover-file').value='';message('已选择默认壁纸，保存后生效。');});
  profile.addEventListener('submit',async e => { e.preventDefault(); try { await save({kind:'profile',name:profile.elements.name.value,signature:profile.elements.signature.value,tags:tags(profile.elements.tags.value),title:profile.elements.title.value,description:profile.elements.description.value,coverQuote:profile.elements.coverQuote.value,coverAuthor:profile.elements.coverAuthor.value,coverWallpaper,avatar}); } catch(error) { message(error.message,true); } });
  posts.elements.selection.addEventListener('change',() => { if (window.blogPostUnsaved) { posts.elements.selection.value = loadedPostSelection; message('文章图片仍在后台处理，请完成保存或重试后再切换文章。',true); return; } loadPost(); }); moments.elements.selection.addEventListener('change',loadMoment); projects.elements.selection.addEventListener('change',loadProject); albums.elements.selection.addEventListener('change',() => { if (window.blogAlbumUnsaved) { albums.elements.selection.value = loadedAlbumSelection; message('请先完成当前相册的上传和保存，再切换相册。',true); return; } loadAlbum(); });
  posts.addEventListener('input',event => { if(event.target===posts.elements.body){reconcilePostImageAnchors();postEditRevision++;} }); posts.addEventListener('change',() => { postEditRevision++; });
  posts.addEventListener('submit',async e => {
    e.preventDefault(); if (postImageSaving) return;
    let scheduledAt; try { scheduledAt = readSchedule(posts); } catch(error) { message(error.message,true); return; }
    const rawBody = posts.elements.body.value, trackedJobs = postJobsForSave();
    const payload = {kind:'post'}; for (const key of ['slug','title','category','excerpt','section']) payload[key] = posts.elements[key].value;
    if (posts.elements.contentFormat && (posts.elements.contentFormat.value !== 'legacy' || data.posts.find(post => post.slug === payload.slug)?.contentFormat)) payload.contentFormat = posts.elements.contentFormat.value;
    payload.body = stripPostUploadMarkers(rawBody); payload.tags = tags(posts.elements.tags.value); payload.cover = postCover; payload.private = posts.elements.private.checked; payload.scheduledAt = scheduledAt;
    if (!payload.body.trim() && trackedJobs.length) payload.backgroundImagePending = true;
    const draftBody = [...trackedJobs].filter(job=>job.kind==='body'&&job.attach).sort((a,b)=>b.anchor-a.anchor).reduce((body,job)=>{job.marker=postUploadMarker(job.id);return body.slice(0,job.anchor)+`\n${job.marker}\n`+body.slice(job.anchor);},rawBody);
    const savedBefore = data.posts.find(post=>post.slug===payload.slug), baseChanged = !savedBefore || postSnapshot(savedBefore)!==postSnapshot(payload);
    postImageSaving = true; posts.querySelector('button[type="submit"]').disabled = true;
    const submittedRevision = postEditRevision;
    let accepted = false, needsBackgroundSave = false, savedWarning = '';
    try {
      try { await save(payload); accepted = true; }
      catch(error) { if (!error.saveSucceeded) throw error; accepted = true; savedWarning = error.message; await load().catch(() => {}); }
      postSavedRevision = submittedRevision;
      posts.elements.selection.value = payload.slug; loadedPostSelection = payload.slug;
      if (trackedJobs.length) {
        const savedPost = data.posts.find(post => post.slug === payload.slug);
        postSavedImageDraft = {payload:{...payload},body:draftBody,jobIds:trackedJobs.map(job => job.id),baseline:postSnapshot(savedPost),revision:submittedRevision,baseChanged};
        needsBackgroundSave = true; postImageState(trackedJobs.some(job => job.status === 'failed') ? 'failed' : 'saving',trackedJobs.some(job => job.status === 'failed') ? postBackgroundText() : '文章已保存；图片上传完成后会自动补入。');
        message(savedWarning || '文章已保存；图片上传完成后会自动补入。',!!savedWarning);
      } else {
        postSavedImageDraft = null;
        if (postImageJobs.length || window.blogPostUnsaved) { postImageJobs = []; postImageState(postEditRevision === submittedRevision ? 'saved' : 'awaiting-save',postEditRevision === submittedRevision ? '文章已保存' : '保存后还有未提交的编辑'); }
        message(savedWarning || '已保存，关闭面板后页面会更新。',!!savedWarning);
      }
    } catch(error) { message(error.message,true); }
    finally { postImageSaving = false; posts.querySelector('button[type="submit"]').disabled = false; }
    if (accepted && needsBackgroundSave) await persistSavedPostImages();
  });
  moments.addEventListener('submit',async e => { e.preventDefault(); if (!byId('moment-service-warning').hidden) { message('请先重新启动博客编辑器。',true); return; } try { const index = Number(moments.elements.selection.value); await save({kind:'moment',index,text:moments.elements.text.value,mood:moments.elements.mood.value,tags:tags(moments.elements.tags.value),images:momentImages,private:moments.elements.private.checked,scheduledAt:readSchedule(moments)}); moments.elements.selection.value = String(index < 0 ? 0 : index); loadMoment(); } catch(error) { message(error.message,true); } });
  byId('delete-post').addEventListener('click',async () => { if (window.blogPostUnsaved) { message('文章图片仍在后台处理，请完成保存或重试后再删除。',true); return; } const p = data.posts.find(item => item.slug === posts.elements.selection.value); if (!p || !confirm(`确定删除文章“${p.title}”？删除后无法从编辑器恢复。`)) return; try { await save({kind:'delete-post',slug:p.slug}); posts.elements.selection.value = ''; loadPost(); message('文章已删除，上传的图片文件保留在本机。'); } catch(error) { message(error.message,true); } });
  byId('delete-moment').addEventListener('click',async () => { const index = Number(moments.elements.selection.value), m = data.moments[index]; if (!m || !confirm('确定删除这条动态？删除后无法从编辑器恢复。')) return; try { await save({kind:'delete-moment',index,date:m.date,text:m.text}); moments.elements.selection.value = '-1'; loadMoment(); message('动态已删除，上传的图片文件保留在本机。'); } catch(error) { message(error.message,true); } });
  byId('delete-album').addEventListener('click',async () => { if (window.blogAlbumUnsaved) { message('请先完成当前相册的上传和保存。',true); return; } const index = Number(albums.elements.selection.value), album = data.albums[index]; if (!album || !confirm(`确定删除相册“${album.title}”？删除后无法从编辑器恢复。`)) return; try { await save({kind:'delete-album',index,album}); albums.elements.selection.value = '-1'; loadAlbum(); message('相册已删除，上传的图片文件保留在本机。'); } catch(error) { message(error.message,true); } });
  albums.addEventListener('submit',async e => {
    e.preventDefault(); if (albumSavePending) return;
    const index = Number(albums.elements.selection.value), title = albums.elements.title.value, description = albums.elements.description.value, isPrivate = albums.elements.private.checked;
    let scheduledAt; try { scheduledAt = readSchedule(albums); } catch(error) { message(error.message,true); return; }
    const expectedAlbum = index < 0 ? undefined : loadedAlbumSnapshot;
    if (!title.trim()) { message('请填写相册名称',true); return; }
    albumSavePending = true; const pendingUpload = albumUploadPromise;
    albums.elements.title.readOnly = true; albums.elements.description.readOnly = true; albums.elements.private.disabled = true; albums.elements.publishMode.disabled = true; albums.elements.publishAt.disabled = true; albumBusy(true);
    try {
      if (pendingUpload) { message('照片正在上传，完成后会自动保存，请保持页面打开。'); albumState('saving','照片正在上传，完成后自动保存，请保持页面打开'); await pendingUpload; }
      if (albumJobs.length) throw new Error('有照片上传失败，请先重试或放弃失败照片');
      albumState('saving','照片上传完成，正在保存相册…');
      await save({kind:'album',index,title,description,images:[...albumImages],cover:albumCover,expectedAlbum,private:isPrivate,scheduledAt});
      albums.elements.selection.value = String(index < 0 ? 0 : index); loadAlbum();
      albumState('saved','相册保存完成');
    } catch(error) { if (error.saveSucceeded) { message(error.message,true); albumState('saved','相册已保存，请刷新页面查看'); } else { message(error.message,true); albumState('failed',error.message || '保存失败，请返回编辑面板检查'); } }
    finally { albumSavePending = false; albums.elements.title.readOnly = false; albums.elements.description.readOnly = false; albums.elements.private.disabled = false; albums.elements.publishMode.disabled = false; albums.elements.publishAt.disabled = false; albumBusy(false); }
  });
  projects.addEventListener('submit',async e => { e.preventDefault(); try { const index = Number(projects.elements.selection.value), payload = {kind:'project',index}; for (const key of ['title','description','category','url','details','instructions']) payload[key] = projects.elements[key].value; payload.files = projectFiles; payload.private = projects.elements.private.checked; payload.scheduledAt = readSchedule(projects); await save(payload); projects.elements.selection.value = String(index < 0 ? 0 : index); loadProject(); } catch(error) { message(error.message,true); } });
  about.addEventListener('submit',async e => { e.preventDefault(); try { const timeline = about.elements.timeline.value.split('\n').filter(line => line.trim()).map(line => { const [date='',title='',...rest] = line.split('|'); return {date,title,text:rest.join('|')}; }); await save({kind:'about',about:about.elements.about.value,github:about.elements.github.value,interests:tags(about.elements.interests.value),timeline}); } catch(error) { message(error.message,true); } });
  load().then(() => { if (params.get('slug')) posts.elements.selection.value = params.get('slug'); loadPost(); loadMoment(); loadProject(); loadAlbum(); if (['profile','posts','moments','albums','projects','about'].includes(params.get('panel'))) selectPanel(params.get('panel')); }).catch(error => message(error.message,true));
})();
