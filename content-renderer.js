(() => {
  'use strict';
  const loads=new Map(), sessions=new WeakMap();
  const aliases={html:'xml',htm:'xml',js:'javascript',ts:'typescript',py:'python',sh:'bash',shell:'bash',ps1:'powershell',ps:'powershell','c++':'cpp',yml:'yaml',md:'markdown',assembly:'x86asm',asm:'x86asm',arm:'armasm',sv:'verilog'};
  const names={text:'纯文本',c:'C',cpp:'C++',python:'Python',javascript:'JavaScript',typescript:'TypeScript',xml:'HTML / XML',css:'CSS',json:'JSON',yaml:'YAML',bash:'Bash / Shell',powershell:'PowerShell',sql:'SQL',markdown:'Markdown',x86asm:'Assembly',armasm:'ARM Assembly',verilog:'Verilog'};
  function load(name) {
    if(!loads.has(name))loads.set(name,new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=`/assets/content/${name}.js`;script.onload=resolve;script.onerror=()=>{loads.delete(name);script.remove();reject(new Error('渲染资源加载失败，可刷新重试'));};document.head.append(script);}));
    return loads.get(name);
  }
  function mathStyles() {if(document.getElementById('content-math-style'))return;const link=document.createElement('link');link.id='content-math-style';link.rel='stylesheet';link.href='/assets/content/katex.min.css';document.head.append(link);}
  function element(tag,className,text) {const el=document.createElement(tag);if(className)el.className=className;if(text!==undefined)el.textContent=text;return el;}
  function button(text,fn){const el=element('button','content-button',text);el.type='button';el.addEventListener('click',fn);return el;}
  async function copy(text,button) {
    try {
      try{await navigator.clipboard.writeText(text);}catch{const field=element('textarea');field.value=text;field.style.cssText='position:fixed;left:-9999px';document.body.append(field);field.select();const copied=document.execCommand('copy');field.remove();if(!copied)throw new Error('复制失败');}
      const previous=button.textContent;button.textContent='已复制 ✓';button.setAttribute('aria-label','代码已复制');setTimeout(()=>{if(button.isConnected){button.textContent=previous;button.removeAttribute('aria-label');}},1800);
    }catch{button.textContent='复制失败，请选择源码复制';}
  }
  function codeBlock(block,purify) {
    const box=element('section','code-block'),bar=element('div','content-bar'),label=element('span','code-language'),tools=element('div','content-actions');
    const language=aliases[block.language]||block.language;label.textContent=names[language]||`${block.language} · 纯文本`;
    const pre=element('pre'),code=element('code');pre.tabIndex=0;pre.setAttribute('aria-label','可横向滚动的代码');pre.append(code);
    const gutter=element('span','code-gutter');gutter.setAttribute('aria-hidden','true');
    const raw=block.code,visual=raw.replace(/\r\n?/g,'\n');gutter.textContent=Array.from({length:Math.max(1,visual.replace(/\n$/,'').split('\n').length)},(_,i)=>i+1).join('\n');
    code.textContent=raw;pre.prepend(gutter);box.classList.toggle('no-line-numbers',!block.lines);
    const lines=button('行号',()=>{const hidden=box.classList.toggle('no-line-numbers');lines.setAttribute('aria-pressed',String(!hidden));});lines.setAttribute('aria-pressed',String(block.lines));
    const copier=button('复制',()=>copy(raw,copier));tools.append(lines,copier);bar.append(label,tools);box.append(bar,pre);
    if(visual.split('\n').length>24){box.classList.toggle('is-collapsed',block.collapse);const expand=button(block.collapse?'展开全部代码':'收起代码',()=>{const folded=box.classList.toggle('is-collapsed');expand.textContent=folded?'展开全部代码':'收起代码';expand.setAttribute('aria-expanded',String(!folded));});expand.classList.add('code-expand');expand.setAttribute('aria-expanded',String(!block.collapse));box.append(expand);}
    if(language!=='text'&&raw.length<=50000)load('highlight').then(()=>{if(!code.isConnected)return;const hl=window.BlogHighlight;if(hl.getLanguage(language)){code.innerHTML=purify.sanitize(hl.highlight(raw,{language,ignoreIllegals:true}).value,{ALLOWED_TAGS:['span'],ALLOWED_ATTR:['class']});}}).catch(()=>{});
    return box;
  }
  function svgImage(source,purify,{mermaid=false}={}) {
    const clean=purify.sanitize(source,{USE_PROFILES:{svg:true,svgFilters:true},FORBID_TAGS:['script','foreignObject','iframe','object','embed','a','animate','animateMotion','animateTransform','set',...(mermaid?[]:['style'])],FORBID_ATTR:['onload','onclick']});
    const parsed=new DOMParser().parseFromString(clean,'image/svg+xml');
    const svg=parsed.documentElement;if(svg.nodeName!=='svg'||parsed.querySelector('parsererror'))throw new Error('SVG 格式不正确');
    for(const node of svg.querySelectorAll('*'))for(const attr of [...node.attributes]) {
      if(attr.name.startsWith('on') || (['href','xlink:href'].includes(attr.name)&&!attr.value.startsWith('#')) || (/url\s*\(/i.test(attr.value)&&!/^(?:[^u]|u(?!rl))*url\(\s*['"]?#[\w-]+['"]?\s*\)[^;]*$/i.test(attr.value)))node.removeAttribute(attr.name);
      if(!mermaid&&attr.name==='style')node.removeAttribute(attr.name);
    }
    for(const style of svg.querySelectorAll('style'))if(/@import|https?:|\/\/|url\s*\(\s*[^#'"\s]/i.test(style.textContent))style.remove();
    if(!svg.getAttribute('viewBox')){const w=parseFloat(svg.getAttribute('width')),h=parseFloat(svg.getAttribute('height'));if(w>0&&h>0)svg.setAttribute('viewBox',`0 0 ${w} ${h}`);}
    svg.setAttribute('xmlns','http://www.w3.org/2000/svg');
    const img=element('img','content-diagram');img.alt=mermaid?'Mermaid 图形':'SVG 矢量图';img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));return img;
  }
  let diagramQueue=Promise.resolve();
  function diagram(block,host,purify,session) {
    const status=element('p','content-status','图形加载中…');host.append(status);
    const paint=()=>{
      diagramQueue=diagramQueue.catch(()=>{}).then(async()=>{
        if(session.dead||!host.isConnected)return;
        try{
          if(block.code.length>20000)throw new Error('图形源码限 20,000 字符');
          if(block.kind==='svg'){host.replaceChildren(svgImage(block.code,purify));return;}
          if(/%%\s*\{|^\s*---/m.test(block.code))throw new Error('图形不接受内嵌配置，请使用纯 Mermaid 图形语法');
          const {default:mermaid}=await import('/assets/content/mermaid.js');
          if(session.dead)return;
          mermaid.initialize({startOnLoad:false,securityLevel:'strict',theme:document.body.classList.contains('night-mode')?'dark':'default',maxTextSize:20000,maxEdges:300,suppressErrorRendering:true,flowchart:{htmlLabels:false},htmlLabels:false,deterministicIds:false});
          const scratch=element('div','mermaid-scratch');scratch.style.cssText='position:fixed;left:-100000px;top:0;width:900px;visibility:hidden';document.body.append(scratch);
          try {const result=await mermaid.render('diagram'+crypto.randomUUID().replaceAll('-',''),block.code,scratch);if(!session.dead&&host.isConnected)host.replaceChildren(svgImage(result.svg,purify,{mermaid:true}));} finally{scratch.remove();}
        }catch(error){if(!session.dead){host.replaceChildren(element('p','content-error','图形未能渲染：'+error.message),codeBlock({...block,kind:'code',language:'text',lines:false},purify));}}
      });
    };
    const observer=new MutationObserver(paint);observer.observe(document.body,{attributes:true,attributeFilter:['class']});session.cleanup.push(()=>observer.disconnect());paint();
  }
  async function render(host,source,{legacy=false,interactive=true,onEdit=null,onParsed=null}={}) {
    dispose(host);
    const session={dead:false,cleanup:[],controllers:[],observer:null};sessions.set(host,session);
    await load('core');if(session.dead)return {headings:[],blocks:[]};
    const {MarkdownIt,DOMPurify}=window.BlogContentVendor, parser=window.BlogContentParser(MarkdownIt);
    const parsed=parser.parse(source,{legacy});host.classList.add('rich-content');
    host.innerHTML=DOMPurify.sanitize(parsed.html,{ALLOWED_TAGS:['p','br','h1','h2','h3','h4','h5','h6','strong','em','s','del','ul','ol','li','blockquote','hr','a','table','thead','tbody','tr','th','td','code','pre','img','span','div','input'],ALLOWED_ATTR:['href','src','srcset','sizes','data-media-src','data-media-srcset','decoding','fetchpriority','alt','title','loading','referrerpolicy','target','rel','class','id','data-content-slot','start','type','disabled','checked','aria-label','style'],FORBID_ATTR:['name']});
    for(const table of host.querySelectorAll('table')) {const scroll=element('div','content-table-scroll');scroll.tabIndex=0;scroll.setAttribute('aria-label','可横向滚动的表格');table.before(scroll);scroll.append(table);}
    for(const img of host.querySelectorAll('img[data-media-src]'))if(!img.closest('a')){const url=new URL(img.dataset.mediaSrc,location.href);if(url.origin===location.origin){const link=element('a');link.href=url.pathname;link.target='_blank';link.rel='noopener noreferrer';link.title='查看原图';img.before(link);link.append(img);}}
    const jobs=[];
    for(const [index,block] of parsed.blocks.entries()) {
      const slot=host.querySelector(`[data-content-slot="${index}"]`);if(!slot)continue;
      if(block.kind==='code'){slot.replaceWith(codeBlock(block,DOMPurify));continue;}
      if(block.kind==='math') {
        slot.className=block.inline?'math-inline':'math-display';slot.textContent=block.code;mathStyles();
        jobs.push(load('math').then(()=>{if(session.dead||!slot.isConnected)return;try{const html=window.BlogMath.renderToString(block.code,{displayMode:!block.inline,throwOnError:false,trust:false,strict:'warn',maxExpand:500,maxSize:20,output:'htmlAndMathml'});slot.innerHTML=DOMPurify.sanitize(html,{USE_PROFILES:{html:true,mathMl:true,svg:true},ADD_ATTR:['xmlns','aria-hidden']});}catch{slot.classList.add('content-error');slot.textContent='公式语法错误：'+block.code;}}).catch(()=>{slot.classList.add('content-error');}));continue;
      }
      if(block.kind==='svg'||block.kind==='mermaid'){slot.className='diagram-block';diagram(block,slot,DOMPurify,session);continue;}
      const box=element('section','interactive-block'),bar=element('div','content-bar'),tools=element('div','content-actions'),stage=element('div','interactive-stage'),status=element('p','content-status','接近阅读位置时运行');status.setAttribute('role','status');
      bar.append(element('span','code-language','交互组件'),tools);box.append(bar,stage,status);slot.replaceWith(box);
      const sourceDetails=element('details','component-source'),summary=element('summary','','查看源码');sourceDetails.append(summary,codeBlock({...block,language:'html',lines:true,collapse:true},DOMPurify));box.append(sourceDetails);
      if(onEdit){tools.append(button('编辑源码',()=>onEdit(block,index)));}
      let controller=null,loading=false,stopped=false;
      const start=async()=>{
        if(loading||session.dead)return;loading=true;stopped=false;
        try{await load('acorn');if(session.dead||stopped)return;if(!controller?.running&&session.controllers.filter(c=>c.running).length>=8){status.textContent='已同时运行 8 个组件，请先停止一个';return;}if(!controller){controller=window.BlogSandbox.mount(stage,block.code,block,{parser:window.BlogScriptParser,onStatus:text=>{status.textContent=text;}});session.controllers.push(controller);}controller.run();}
        catch(error){status.textContent=error.message;}finally{loading=false;}
      };
      tools.append(button('运行 / 重置',start),button('停止',()=>{stopped=true;controller?.stop();status.textContent='已停止，可重新运行';}));
      stage.style.minHeight=`${Math.min(block.height,200)}px`;
      if(interactive) {
        if(!session.observer)session.observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){session.observer.unobserve(entry.target);entry.target.__start?.();}},{rootMargin:'160px'});
        box.__start=()=>{if(!stopped)start();};session.observer.observe(box);
      }else status.textContent='点击运行查看交互效果';
    }
    window.BlogMedia?.watch(host);onParsed?.(parsed);
    await Promise.allSettled(jobs);return parsed;
  }
  function dispose(host){const session=sessions.get(host);if(!session)return;session.dead=true;session.observer?.disconnect();session.controllers.forEach(c=>c.destroy());session.cleanup.forEach(fn=>fn());sessions.delete(host);}
  window.BlogContent={render,dispose,load,copy};
})();
