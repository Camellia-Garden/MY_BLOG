(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.BlogContentParser = factory;
})(typeof window === 'object' ? window : globalThis, function createParser(MarkdownIt) {
  'use strict';
  const escape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function options(info) {
    const pieces = String(info || '').trim().split(/\s+/);
    const language = (pieces.shift() || 'text').toLowerCase();
    const result = {language,lines:true,collapse:true,height:360,autoheight:false,title:''};
    for (const piece of pieces) {
      if (piece === 'nolines' || piece === 'lines=false') result.lines=false;
      if (piece === 'expanded' || piece === 'collapse=false') result.collapse=false;
      if (piece === 'autoheight' || piece === 'height=auto') result.autoheight=true;
      if (/^height=\d{2,4}$/.test(piece)) result.height=Math.max(120,Math.min(1200,Number(piece.slice(7))));
    }
    return result;
  }
  function mathPlugin(md) {
    md.inline.ruler.before('escape','blog_math', (state,silent) => {
      const start=state.pos, source=state.src;
      const slash=source.startsWith('\\(',start), dollar=source[start]==='$' && source[start+1]!=='$';
      if (!slash && !dollar) return false;
      const open=slash?'\\(':'$', close=slash?'\\)':'$', from=start+open.length;
      if (dollar && (/\s/.test(source[from]||' ') || /\\/.test(source[start-1]||''))) return false;
      let end=from;
      while ((end=source.indexOf(close,end))>=0) { let backslashes=0; for(let p=end-1;p>=0&&source[p]==='\\';p--)backslashes++; if(backslashes%2===0)break; end+=close.length; }
      if (end<0 || source.slice(from,end).includes('\n') || (dollar && (/\s/.test(source[end-1]||' ') || /\d/.test(source[end+1]||'')))) return false;
      if (!silent) { const token=state.push('blog_math','',0); token.content=source.slice(from,end); token.meta={display:false}; }
      state.pos=end+close.length; return true;
    });
    md.block.ruler.before('fence','blog_math_block',(state,startLine,endLine,silent)=>{
      const first=state.bMarks[startLine]+state.tShift[startLine], line=state.src.slice(first,state.eMarks[startLine]);
      const open=line.startsWith('$$')?'$$':line.startsWith('\\[')?'\\[':'';
      if(!open || state.sCount[startLine]-state.blkIndent>=4)return false;
      const close=open==='$$'?'$$':'\\]', rest=line.slice(open.length);
      let last=startLine, content='', closed=false;
      const inlineEnd=rest.indexOf(close);
      if(inlineEnd>=0 && !rest.slice(inlineEnd+close.length).trim()) {content=rest.slice(0,inlineEnd);closed=true;}
      else {
        content=rest+'\n';
        for(last=startLine+1;last<endLine;last++) {
          const value=state.src.slice(state.bMarks[last]+state.tShift[last],state.eMarks[last]);
          const at=value.indexOf(close);
          if(at>=0 && !value.slice(at+close.length).trim()) {content+=value.slice(0,at);closed=true;break;}
          content+=value+'\n';
        }
      }
      if(!closed)return false;
      if(silent)return true;
      const token=state.push('blog_math','',0);token.block=true;token.content=content;token.map=[startLine,last+1];token.meta={display:true};state.line=last+1;return true;
    },{alt:['paragraph','reference','blockquote','list']});
  }
  function parse(source, {legacy=false}={}) {
    source=String(source ?? '');
    if(source.length>200000)throw new Error('文章正文超过 200,000 字符');
    const md=new MarkdownIt({html:false,breaks:legacy,linkify:false,typographer:false,maxNesting:32});
    md.use(mathPlugin);
    const blocks=[], headings=[], lines=source.match(/[^\n]*\n|[^\n]+$/g)||[];
    const env={};
    const stash=(kind,code,meta={})=>{ const index=blocks.length;blocks.push({kind,code,...meta});return `<${meta.inline?'span':'div'} class="content-slot" data-content-slot="${index}"></${meta.inline?'span':'div'}>`; };
    md.renderer.rules.fence=(tokens,index)=>{
      const token=tokens[index], settings=options(token.info), map=token.map;
      let code=token.content;
      // Markdown-it normalizes line endings. Top-level fences retain the exact
      // original inner bytes for copy; nested fences use CommonMark de-indenting.
      if(map && /^ {0,3}(`{3,}|~{3,})/.test(lines[map[0]]||'')) {
        const marker=token.markup[0], close=new RegExp('^ {0,3}'+(marker==='`'?'`':'~')+'{'+token.markup.length+',}[ \\t]*(?:\\r?\\n)?$');
        const stop=close.test(lines[map[1]-1]||'')?map[1]-1:map[1];
        code=lines.slice(map[0]+1,stop).join('');
      }
      const kind=['interactive','mermaid','svg'].includes(settings.language)?settings.language:'code';
      return stash(kind,code,{...settings,map});
    };
    md.renderer.rules.code_block=(tokens,index)=>stash('code',tokens[index].content,{...options('text'),map:tokens[index].map});
    md.renderer.rules.blog_math=(tokens,index)=>stash('math',tokens[index].content,{inline:!tokens[index].meta.display});
    const linkOpen=md.renderer.rules.link_open || ((t,i,o,e,r)=>r.renderToken(t,i,o));
    md.renderer.rules.link_open=(tokens,index,opts,environment,renderer)=>{
      const token=tokens[index], href=token.attrGet('href')||'';
      if(!/^(?:https?:\/\/|mailto:|#)/i.test(href))token.attrSet('href','#');
      if(/^https?:/i.test(href))token.attrSet('target','_blank');
      token.attrSet('rel','noopener noreferrer');return linkOpen(tokens,index,opts,environment,renderer);
    };
    md.renderer.rules.image=(tokens,index)=>{
      const token=tokens[index], src=token.attrGet('src')||'';
      // Reuse existing local/private/public images, safe repository assets, or
      // explicit HTTPS image URLs. No data SVG, credentials or API URLs.
      const local=/^\/(?:personal\/uploads|private\/images|public\/images)\/[a-f0-9-]{36}\.(?:png|jpg|webp|gif)$/.test(src);
      const asset=/^\/?assets\/[a-zA-Z0-9_./-]+\.(?:png|jpg|jpeg|webp|gif)$/.test(src)&&!src.includes('..');
      let remote=false;try{const url=new URL(src);remote=url.protocol==='https:'&&!url.username&&!url.password;}catch{}
      if(local&&typeof window!=='undefined'&&window.BlogMedia)return window.BlogMedia.image(src,token.content);
      return local||asset||remote?`<img src="${escape(src)}" alt="${escape(token.content)}" loading="lazy" referrerpolicy="no-referrer">`:escape(token.content||'[图片地址不受支持]');
    };
    const tokens=md.parse(source,env);
    function walk(list) {
      let itemDepth=0;
      for(let i=0;i<list.length;i++) {
        const token=list[i];
        if(token.type==='list_item_open')itemDepth++;
        if(token.type==='list_item_close')itemDepth--;
        if(token.type==='heading_open') { const title=list[i+1]?.children?.map(t=>t.type==='text'||t.type==='code_inline'?t.content:'').join('')||list[i+1]?.content||'';const id=`section-${headings.length+1}`;token.attrSet('id',id);headings.push({id,title,level:Number(token.tag.slice(1))}); }
        if(token.type==='inline' && itemDepth>0 && list[i-1]?.type==='paragraph_open' && /^\[[ xX]\] /.test(token.content)) {
          const first=token.children?.[0];if(first?.type==='text'&&/^\[[ xX]\] /.test(first.content)){const checked=/^\[[xX]\]/.test(first.content);first.content=first.content.slice(4);const checkbox=new stateToken('html_inline','',0);checkbox.content=`<input type="checkbox" disabled${checked?' checked':''} aria-label="${checked?'已完成':'未完成'}"> `;token.children.unshift(checkbox);}
        }
      }
    }
    const stateToken=tokens[0]?.constructor;
    if(stateToken)walk(tokens);
    let html=md.renderer.render(tokens,md.options,env);
    // Legacy documents historically put each soft line into its own paragraph.
    // Preserve that readable separation while retaining nested block parsing.
    if(legacy)html=html.replace(/<br>\n/g,'<br class="legacy-line">\n');
    return {html,blocks,headings};
  }
  return {parse,options,escape};
});
