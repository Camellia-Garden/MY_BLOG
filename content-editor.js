(() => {
  'use strict';
  const field=document.getElementById('post-body'), form=document.getElementById('post-form');
  if(!field||!window.BlogContent)return;
  const make=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;};
  const btn=(label,callback)=>{const b=make('button','content-button',label);b.type='button';b.addEventListener('click',callback);return b;};
  const toolbar=document.querySelector('.post-format-tools'), workspace=make('div','content-workspace'),preview=make('div','article-body content-preview');
  const modebar=make('div','content-modebar'), hint=make('span','content-editor-status');hint.setAttribute('role','status');
  field.before(modebar,workspace);workspace.append(field,preview);preview.hidden=true;preview.setAttribute('aria-label','文章渲染预览');
  field.spellcheck=false;field.setAttribute('aria-label','文章 Markdown 源码');
  let mode='source',timer=0,modalTimer=0,modalGeneration=0;
  const modeButtons={};
  async function updatePreview() {
    if(mode==='source')return;
    hint.textContent='预览中…';
    try {await window.BlogContent.render(preview,field.value,{legacy:form.elements.contentFormat.value==='legacy',onEdit:block=>openBlock(block)});hint.textContent='预览已更新';}
    catch(error){hint.textContent=error.message;}
  }
  function setMode(next) {
    mode=next;workspace.dataset.mode=mode;field.hidden=mode==='preview';preview.hidden=mode==='source';
    for(const [name,b] of Object.entries(modeButtons))b.setAttribute('aria-pressed',String(name===mode));
    if(mode==='source'){window.BlogContent.dispose(preview);hint.textContent='';}else updatePreview();
  }
  for(const [name,label] of [['source','源码'],['preview','预览'],['split','对照']]){modeButtons[name]=btn(label,()=>setMode(name));modebar.append(modeButtons[name]);}
  modeButtons.source.setAttribute('aria-pressed','true');modebar.append(hint);
  const insert=(text,selectionStart=0,selectionLength=0)=>{
    const start=field.selectionStart;field.setRangeText(text,start,field.selectionEnd,'end');
    field.dispatchEvent(new Event('input',{bubbles:true}));setMode(mode==='preview'?'split':mode);field.focus();
    if(selectionLength)field.setSelectionRange(start+selectionStart,start+selectionStart+selectionLength);
  };
  function surround(prefix,suffix,placeholder){const selection=field.value.slice(field.selectionStart,field.selectionEnd)||placeholder;insert(prefix+selection+suffix,prefix.length,selection.length);}
  for(const [label,callback] of [
    ['粗体',()=>surround('**','**','粗体文字')],['斜体',()=>surround('*','*','斜体文字')],['删除线',()=>surround('~~','~~','删除文字')],
    ['无序列表',()=>surround('\n- ','\n','列表内容')],['有序列表',()=>surround('\n1. ','\n','列表内容')],['任务列表',()=>surround('\n- [ ] ','\n','待办事项')],
    ['引用',()=>surround('\n> ','\n','引用文字')],['表格',()=>insert('\n\n| 项目 | 说明 |\n| --- | --- |\n| 内容 | 内容 |\n\n')],
    ['链接',()=>surround('[','](https://example.com)','链接文字')],['图片',()=>document.getElementById('post-image-file').click()],
    ['行内代码',()=>surround('`','`','code')],['代码块',()=>openAtCursor('javascript')],
    ['行内公式',()=>surround('\\(','\\)','a^2+b^2=c^2')],['公式块',()=>surround('\n\n\\[\n','\n\\]\n\n','\\int_0^1 x^2\\,dx = \\frac{1}{3}')],
    ['Mermaid',()=>openAtCursor('mermaid')],['SVG',()=>openAtCursor('svg')],['交互 HTML',()=>openAtCursor('interactive')],['编辑当前块',()=>openAtCursor()]
  ])toolbar.append(btn(label,callback));
  const headingSelect=make('select');headingSelect.setAttribute('aria-label','更多标题级别');headingSelect.append(new Option('更多标题',''));
  for(let level=4;level<=6;level++)headingSelect.append(new Option(`H${level}`,level));
  headingSelect.addEventListener('change',()=>{if(!headingSelect.value)return;const start=field.value.lastIndexOf('\n',Math.max(0,field.selectionStart-1))+1,end=field.value.indexOf('\n',field.selectionStart),finish=end<0?field.value.length:end;field.setRangeText('#'.repeat(Number(headingSelect.value))+' '+field.value.slice(start,finish).replace(/^#{1,6}\s+/,''),start,finish,'end');field.dispatchEvent(new Event('input',{bubbles:true}));headingSelect.value='';field.focus();});toolbar.append(headingSelect);
  const help=make('small','content-help','代码块只展示源码；交互 HTML 才会运行。粘贴自包含 HTML 后，在块编辑面板中预览并应用到正文。');toolbar.after(help);
  const dialog=make('dialog','content-block-dialog'), title=make('h2','','编辑内容块'), controls=make('div','content-block-controls'), source=make('textarea','content-block-source'),demo=make('div','article-body content-block-preview'),actions=make('div','content-block-actions'),error=make('p','content-error');
  source.rows=16;source.spellcheck=false;source.setAttribute('aria-label','内容块源码');error.setAttribute('role','status');demo.setAttribute('aria-label','内容块实时预览');
  const lang=make('select');lang.setAttribute('aria-label','代码语言或内容类型');
  for(const [value,label] of [['text','纯文本'],['c','C'],['cpp','C++'],['python','Python'],['javascript','JavaScript'],['typescript','TypeScript'],['html','HTML 源码'],['css','CSS'],['json','JSON'],['yaml','YAML'],['bash','Bash / Shell'],['powershell','PowerShell'],['sql','SQL'],['markdown','Markdown'],['assembly','Assembly'],['verilog','Verilog'],['mermaid','Mermaid'],['svg','静态 SVG'],['interactive','交互 HTML']])lang.append(new Option(label,value));
  const height=make('input');height.type='number';height.min='120';height.max='1200';height.step='20';height.value='360';height.setAttribute('aria-label','组件高度');
  const auto=make('input');auto.type='checkbox';const autoLabel=make('label');autoLabel.append(auto,document.createTextNode('自动高度（120–1200 px）'));
  const lineNumbers=make('input');lineNumbers.type='checkbox';lineNumbers.checked=true;const linesLabel=make('label');linesLabel.append(lineNumbers,document.createTextNode('显示行号'));
  controls.append(lang,height,autoLabel,linesLabel);
  let range=null,original='',originalSettings=null,openedBody='';
  function fenced(){const code=source.value, runs=code.match(/`+/g)||[],fence='`'.repeat(Math.max(3,...runs.map(run=>run.length+1)));const info=lang.value==='interactive'?`interactive height=${auto.checked?'auto':Math.max(120,Math.min(1200,Number(height.value)||360))}`:`${lang.value}${lineNumbers.checked?'':' nolines'}`;return `${fence}${info}\n${code}${code.endsWith('\n')?'':'\n'}${fence}\n`;}
  function updateControls(){const isInteractive=lang.value==='interactive';height.hidden=autoLabel.hidden=!isInteractive;linesLabel.hidden=isInteractive||['svg','mermaid'].includes(lang.value);}
  async function refreshBlock(){const generation=++modalGeneration;error.textContent='';try{await window.BlogContent.render(demo,fenced(),{interactive:true});if(generation!==modalGeneration) return;}catch(e){error.textContent=e.message;}}
  function removeBlock(){if(!range)return;if(field.value!==openedBody){error.textContent='正文已变化，请关闭并重新选择此块。';return;}field.setRangeText('',range[0],range[1],'end');field.dispatchEvent(new Event('input',{bubbles:true}));dialog.close();}
  const remove=btn('删除此块',removeBlock), apply=btn('应用到正文',()=>{
    if(field.value!==openedBody){error.textContent='正文已变化（例如图片已上传），请关闭并重新打开此块后应用。';return;}
    const start=range?range[0]:field.selectionStart,end=range?range[1]:field.selectionEnd;
    let value=fenced();if(!range)value='\n\n'+value+'\n';field.setRangeText(value,start,end,'end');field.dispatchEvent(new Event('input',{bubbles:true}));dialog.close();
  });
  actions.append(btn('重新运行',refreshBlock),btn('停止预览',()=>{window.BlogContent.dispose(demo);error.textContent='预览已停止';}),btn('恢复打开时源码',()=>{source.value=original;if(originalSettings){lang.value=originalSettings.language;height.value=originalSettings.height;auto.checked=originalSettings.autoheight;lineNumbers.checked=originalSettings.lines;}updateControls();refreshBlock();}),remove,btn('取消',()=>dialog.close()),apply);
  dialog.append(title,controls,source,actions,error,demo);document.body.append(dialog);
  dialog.addEventListener('close',()=>{clearTimeout(modalTimer);modalGeneration++;window.BlogContent.dispose(demo);field.focus();});
  for(const el of [source,lang,height,auto,lineNumbers])el.addEventListener('input',()=>{updateControls();clearTimeout(modalTimer);modalTimer=setTimeout(refreshBlock,650);});
  const samples={
    interactive:'<!doctype html>\n<meta charset="utf-8">\n<style>button { padding: 12px; border: 0; border-radius: 8px; background: #dbeae8; }</style>\n<button id="count">点击计数：0</button>\n<script>\nlet count = 0;\ndocument.getElementById("count").addEventListener("click", event => {\n  event.target.textContent = "点击计数：" + ++count;\n});\n<\/script>\n',
    mermaid:'flowchart LR\n  A[开始] --> B{准备好了？}\n  B -->|是| C[写下想法]\n  B -->|否| D[再想一想]\n  D --> B\n',
    svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 120">\n  <rect x="10" y="10" width="380" height="100" rx="18" fill="#dbeae8"/>\n  <text x="200" y="70" text-anchor="middle" fill="#34535c" font-size="24">Camellia Garden</text>\n</svg>\n',
    javascript:'// 在这里粘贴代码\nconsole.log("Hello, Camellia Garden");\n'
  };
  function openBlock(block,type='javascript') {
    range=null;openedBody=field.value;
    if(block?.map){const lines=field.value.match(/[^\n]*\n|[^\n]+$/g)||[];range=[lines.slice(0,block.map[0]).join('').length,lines.slice(0,block.map[1]).join('').length];}
    const language=block?.language||type;
    if(![...lang.options].some(option=>option.value===language))lang.append(new Option(language,language));
    lang.value=language;source.value=block?.code??(field.value.slice(field.selectionStart,field.selectionEnd)||samples[language]||'');height.value=block?.height||360;auto.checked=!!block?.autoheight;lineNumbers.checked=block?.lines!==false;
    original=source.value;originalSettings={language,height:height.value,autoheight:auto.checked,lines:lineNumbers.checked};remove.hidden=!range;updateControls();dialog.showModal();source.focus();refreshBlock();
  }
  async function openAtCursor(type) {
    try{await window.BlogContent.load('core');const parser=window.BlogContentParser(window.BlogContentVendor.MarkdownIt), parsed=parser.parse(field.value);const line=field.value.slice(0,field.selectionStart).split('\n').length-1;const block=parsed.blocks.find(block=>block.kind!=='math'&&block.map&&line>=block.map[0]&&line<block.map[1]);openBlock(block,type||'text');}catch(e){hint.textContent=e.message;}
  }
  field.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(updatePreview,450);});field.addEventListener('blog-content-loaded',()=>{clearTimeout(timer);timer=setTimeout(updatePreview,0);});form.elements.contentFormat.addEventListener('change',updatePreview);
  document.querySelector('.editor-nav').addEventListener('click',event=>{const panel=event.target.closest('[data-panel]')?.dataset.panel;if(!panel)return;if(panel==='posts')updatePreview();else{clearTimeout(timer);window.BlogContent.dispose(preview);}});
  field.addEventListener('keydown',event=>{if(event.key==='Tab'){event.preventDefault();insert('\t');}});source.addEventListener('keydown',event=>{if(event.key==='Tab'){event.preventDefault();source.setRangeText('\t',source.selectionStart,source.selectionEnd,'end');source.dispatchEvent(new Event('input'));}});
  function syncTheme(){let night;try{night=window.parent!==window?window.parent.document.body.classList.contains('night-mode'):localStorage.getItem('blog-theme')==='night';}catch{night=false;}document.body.classList.toggle('night-mode',night);}
  syncTheme();window.addEventListener('storage',event=>{if(event.key==='blog-theme')syncTheme();});
  if(window.parent!==window){try{new MutationObserver(syncTheme).observe(window.parent.document.body,{attributes:true,attributeFilter:['class']});}catch{}}
})();
