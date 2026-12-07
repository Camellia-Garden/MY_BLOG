/* The only path that executes article JavaScript. Never grant same-origin. */
(() => {
  'use strict';
  const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; media-src 'none'; connect-src 'none'; frame-src 'none'; child-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
  const escape = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const json = value => JSON.stringify(value).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
  function instrument(source, parse, guard, isModule=false) {
    const ast=parse(source,{ecmaVersion:'latest',sourceType:isModule?'module':'script',allowReturnOutsideFunction:!isModule});
    const edits=[];
    function visit(node) {
      if(!node || typeof node!=='object')return;
      if(['WhileStatement','DoWhileStatement','ForStatement','ForInStatement','ForOfStatement'].includes(node.type)) {
        if(node.body.type==='BlockStatement')edits.push([node.body.start+1,`${guard}();`]);
        else {edits.push([node.body.start,`{${guard}();`]);edits.push([node.body.end,'}']);}
      }
      if(['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(node.type)) {
        if(node.body.type==='BlockStatement') {
          let point=node.body.start+1;
          for(const statement of node.body.body){if(statement.type==='ExpressionStatement'&&statement.directive)point=statement.end;else break;}
          edits.push([point,`;${guard}();`]);
        } else {edits.push([node.body.start,`(${guard}(),`]);edits.push([node.body.end,')']);}
      }
      for(const [key,value] of Object.entries(node)) if(key!=='start'&&key!=='end') {if(Array.isArray(value))value.forEach(visit);else if(value&&typeof value==='object')visit(value);}
    }
    visit(ast);
    // Insert after the directive prologue so "use strict" keeps its semantics.
    let first=source.startsWith('#!')?source.indexOf('\n')+1:0;
    for(const statement of ast.body){if(statement.type==='ExpressionStatement'&&statement.directive)first=statement.end;else break;}
    edits.push([first,`;${guard}();\n`]);
    for(const [at,value] of edits.sort((a,b)=>b[0]-a[0]))source=source.slice(0,at)+value+source.slice(at);
    return source;
  }
  function prepare(source, parser, channel, theme) {
    if(source.length>100000)throw new Error('单个交互组件限 100,000 字符');
    const template=document.createElement('template');
    // parse5 has no browser DOM or network access. Keep full-document attributes
    // and parse head/body separately into inert templates, never active nodes.
    const parsed=parser.parseHTML(source), html=parsed.childNodes.find(n=>n.tagName==='html'), head=html.childNodes.find(n=>n.tagName==='head'), body=html.childNodes.find(n=>n.tagName==='body');
    template.innerHTML=parser.serialize(head)+parser.serialize(body);
    const guard='__blogBudget'+channel.replaceAll('-','');
    const attributes=node=>(node.attrs||[]).filter(a=>/^(?:class|id|style|lang|dir|data-[\w-]+|onload)$/.test(a.name)).map(a=>[a.name,a.name==='onload'?instrument(a.value,parser.parse,guard):a.value]);
    const htmlAttributes=attributes(html).filter(([key])=>key!=='data-theme').map(([k,v])=>` ${k}="${escape(v)}"`).join('');
    const bodyAttributes=attributes(body).map(([k,v])=>` ${k}="${escape(v)}"`).join('');
    for(const node of template.content.querySelectorAll('*')) {
      if(['IFRAME','FRAME','FRAMESET','OBJECT','EMBED','BASE','META','LINK','PORTAL'].includes(node.tagName)) {node.remove();continue;}
      if(node.tagName==='SCRIPT') {
        if(node.hasAttribute('src'))throw new Error('组件请使用自包含代码；不支持外部脚本');
        const type=(node.getAttribute('type')||'').toLowerCase();
        if(type && !['text/javascript','application/javascript','application/json','module'].includes(type))throw new Error('组件脚本类型不受支持');
        if(type!=='application/json')node.textContent=instrument(node.textContent,parser.parse,guard,type==='module');
      }
      for(const attribute of [...node.attributes]) {
        const key=attribute.name.toLowerCase(),value=attribute.value;
        if(key.startsWith('on'))node.setAttribute(key,instrument(value,parser.parse,guard));
        if(['srcdoc','nonce','integrity','action','formaction','target','ping','download','srcset'].includes(key))node.removeAttribute(key);
        if(['src','href','xlink:href','poster','data'].includes(key) && !value.startsWith('#') && !/^data:image\/(?:png|jpeg|webp|gif|svg\+xml)[;,]/i.test(value))node.removeAttribute(key);
      }
    }
    const bridge=`(() => {
      const channel=${json(channel)}, send=parent.postMessage.bind(parent), now=performance.now.bind(performance), tick=setInterval.bind(window), later=setTimeout.bind(window);
      let start=now(), count=0, stopped=false, active=false;
      const emit=(type,value)=>send({channel,type,value},'*');
      const check=()=>{if(stopped)throw new Error('组件已停止');if(!active){active=true;start=now();count=0;later(()=>{active=false;},0);}if(++count%64===0 && (now()-start>160 || count>400000)) {stopped=true;emit('error','运行预算已用尽，已中止循环。可修改源码后重试。');throw new Error('组件运行预算已用尽');}};
      Object.defineProperty(window,${json(guard)},{value:check,writable:false,configurable:false});
      tick(()=>{if(!stopped)emit('heartbeat',0);},500);
      addEventListener('error',event=>emit('error',String(event.message||'组件执行失败').slice(0,200)));
      addEventListener('unhandledrejection',event=>emit('error',String(event.reason?.message||'异步执行失败').slice(0,200)));
      addEventListener('message',event=>{const data=event.data;if(event.source!==parent||event.origin!=='null'||!data||data.channel!==channel||data.type!=='theme'||!['light','dark'].includes(data.value))return;document.documentElement.dataset.theme=data.value;document.documentElement.style.colorScheme=data.value;dispatchEvent(new CustomEvent('blog-theme',{detail:{theme:data.value}}));});
      let previous=0,last=-Infinity;
      const height=()=>{const value=Math.min(1200,Math.max(120,Math.ceil(document.body?.scrollHeight||0)));if(value!==previous&&now()-last>120){previous=value;last=now();emit('height',value);}};
      addEventListener('DOMContentLoaded',()=>{height();new ResizeObserver(height).observe(document.body);tick(height,600);emit('ready',0);});
    })();`;
    const baseStyle=':root{color-scheme:light dark;font-family:system-ui,sans-serif;background:#f8fafb;color:#34464c}html[data-theme=dark]{background:#202c3e;color:#e3eaf2}body{margin:0;padding:12px;box-sizing:border-box;min-width:0;overflow-wrap:anywhere}*,*:before,*:after{box-sizing:border-box}svg,canvas,img{max-width:100%}input,select,button{font:inherit}button,input,select{max-width:100%}button,input[type=range],select{touch-action:manipulation}@media(prefers-reduced-motion:reduce){*,*:before,*:after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition:none!important}}';
    return `<!doctype html><html${htmlAttributes} data-theme="${theme}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${escape(CSP)}"><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${baseStyle}</style><script>${bridge}<\/script></head><body${bodyAttributes}>${template.innerHTML}</body></html>`;
  }
  function outerDocument(inner,channel,height) {
    // frame-src none on this trusted outer document blocks the inner frame's
    // self-navigation. about:srcdoc is allowed without granting any URL origin.
    return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${escape(CSP)}"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}iframe{display:block;border:0;width:100%;height:100%}</style></head><body><script>(()=>{const channel=${json(channel)},inner=document.createElement('iframe');inner.title='组件运行区';inner.setAttribute('sandbox','allow-scripts');inner.setAttribute('referrerpolicy','no-referrer');inner.setAttribute('allow',"camera 'none'; microphone 'none'; geolocation 'none'; clipboard-read 'none'; clipboard-write 'none'; fullscreen 'none'; payment 'none'; usb 'none'");inner.srcdoc=${json(inner)};let last=-Infinity;addEventListener('message',event=>{const d=event.data;if(!d||typeof d!=='object'||d.channel!==channel)return;if(event.origin==='null'&&event.source===inner.contentWindow&&['height','error','heartbeat','ready'].includes(d.type)){if(d.type==='height'&&(!Number.isFinite(d.value)||d.value<120||d.value>1200))return;if(d.type==='error'&&typeof d.value!=='string')return;if(['ready','heartbeat'].includes(d.type)&&d.value!==0)return;const time=performance.now();if(d.type==='height'&&time-last<100)return;if(d.type==='height')last=time;parent.postMessage({channel,type:d.type,value:d.type==='error'?d.value.slice(0,200):d.value},'*');}else if(event.source===parent&&event.origin===${json(location.origin)}&&d.type==='theme'&&['light','dark'].includes(d.value))inner.contentWindow.postMessage({channel,type:'theme',value:d.value},'*');});document.body.append(inner);})();<\/script></body></html>`;
  }
  function mount(host,source,settings,{parser,onStatus=()=>{}}={}) {
    let frame=null,channel='',alive=0,watch=null,started=0;
    const theme=()=>document.body.classList.contains('night-mode')?'dark':'light';
    function stop(reason='已停止') {clearInterval(watch);watch=null;if(frame){frame.srcdoc='';frame.remove();frame=null;}onStatus(reason);}
    function run() {
      stop('准备运行…');channel=crypto.randomUUID();
      try {
        const inner=prepare(source,parser,channel,theme());
        frame=document.createElement('iframe');frame.className='interactive-frame';frame.title='隔离交互组件';frame.setAttribute('sandbox','allow-scripts');frame.referrerPolicy='no-referrer';
        frame.setAttribute('allow',"camera 'none'; microphone 'none'; geolocation 'none'; clipboard-read 'none'; clipboard-write 'none'; fullscreen 'none'; payment 'none'; usb 'none'");
        frame.style.height=`${settings.height}px`;frame.srcdoc=outerDocument(inner,channel,settings.height);host.replaceChildren(frame);alive=started=Date.now();onStatus('运行中');
        watch=setInterval(()=>{if(!host.isConnected){stop();return;}if(!document.hidden&&Date.now()-alive>8000&&Date.now()-started>10000)stop('组件无响应，已卸载；可重新运行');},2000);
      } catch(error) {stop(error.message||'组件源码无效');}
    }
    function message(event) {
      const d=event.data;if(!frame||event.source!==frame.contentWindow||event.origin!=='null'||!d||typeof d!=='object'||d.channel!==channel)return;
      if(d.type==='height'&&settings.autoheight&&Number.isFinite(d.value)&&d.value>=120&&d.value<=1200)frame.style.height=`${Math.round(d.value)}px`;
      if((d.type==='ready'||d.type==='heartbeat')&&d.value===0)alive=Date.now();
      if(d.type==='error'&&typeof d.value==='string')stop('组件错误：'+d.value.slice(0,200));
    }
    function syncTheme(){frame?.contentWindow?.postMessage({channel,type:'theme',value:theme()},'*');}
    window.addEventListener('message',message);
    const observer=new MutationObserver(syncTheme);observer.observe(document.body,{attributes:true,attributeFilter:['class']});
    return {run,stop,get running(){return !!frame;},destroy(){stop();observer.disconnect();window.removeEventListener('message',message);}};
  }
  window.BlogSandbox={mount,instrument,policy:CSP};
})();
