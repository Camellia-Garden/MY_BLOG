(() => {
  'use strict';
  const assets=window.BLOG_MEDIA_ASSETS||{};
  const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const local=src=>/^\/(?:personal\/(?:uploads\/[a-f0-9-]{36}\.(?:png|jpg|webp|gif)|wallpapers\/wallpaper-\d{2}\.png|character(?:-mask)?\.png)|(?:public|private)\/images\/[a-f0-9-]{36}\.(?:png|jpg|webp|gif))$/.test(src);
  function url(src,width=960){return local(src)&&!src.endsWith('.gif')?src+'?w='+width:src;}
  function asset(name,width){if(width===undefined&&assets[name]?.full)return assets[name].full;return assets[name]?.[width??(innerWidth<=660?960:1600)]||'/assets/'+name+'.png';}
  function image(src,alt='',{className='',sizes='(max-width: 660px) calc(100vw - 36px), 680px',eager=false,theme='',onload='',onerror=''}={}){
    // Pick a bounded viewport size without inventing srcset widths for small originals.
    const width=sizes==='88px'?480:innerWidth<=660?960:1600;
    const enabled=!theme||(theme==='night')===document.body.classList.contains('night-mode');
    const attr=eager&&enabled?'src':'data-media-src';
    return `<img class="${escape(className+(eager?'':' media-loading'))}" alt="${escape(alt)}" ${enabled?`${attr}="${escape(url(src,width))}"`:''} decoding="async" ${eager?'fetchpriority="high"':''} ${theme?`data-media-theme="${theme}" data-theme-source="${escape(src)}"`:''} ${onload?`onload="${escape(onload)}"`:''} ${onerror?`onerror="${escape(onerror)}"`:''}>`;
  }
  let observer;
  function watch(root=document){
    if(!observer)observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){const img=entry.target;observer.unobserve(img);activate(img);}},{rootMargin:'220px'});
    for(const img of root.querySelectorAll?.('img[data-media-src]')||[])observer.observe(img);
  }
  function activate(img){const done=()=>img.classList.remove('media-loading');img.addEventListener('load',done,{once:true});img.addEventListener('error',done,{once:true});if(img.dataset.mediaSrcset){img.srcset=img.dataset.mediaSrcset;delete img.dataset.mediaSrcset;}if(img.dataset.mediaSrc){img.src=img.dataset.mediaSrc;delete img.dataset.mediaSrc;}}
  function syncTheme(){
    const night=document.body.classList.contains('night-mode');
    for(const img of document.querySelectorAll('img[data-media-theme]')){
      if((img.dataset.mediaTheme==='night')!==night||img.getAttribute('src')||img.dataset.mediaSrc)continue;
      const src=img.dataset.themeSource;img.dataset.mediaSrc=url(src,innerWidth<=660?960:1600);
    }
    watch();
  }
  function start(){
    const props=document.documentElement.style;props.setProperty('--cover-day',`url("${asset('wallpaper')}")`);props.setProperty('--cover-night',`url("${asset('wallpaper-night')}")`);
    const changes=new MutationObserver(records=>{if(records.some(r=>r.type==='childList')){for(const record of records)for(const node of record.removedNodes){if(node.nodeType===1){if(node.matches?.('img'))observer?.unobserve(node);for(const img of node.querySelectorAll?.('img')||[])observer?.unobserve(img);}}syncTheme();}});changes.observe(document.body,{childList:true,subtree:true});
    new MutationObserver(syncTheme).observe(document.body,{attributes:true,attributeFilter:['class']});syncTheme();
  }
  function mask(img){const source=url('/personal/character-mask.png',innerWidth<=660?960:1600),probe=new Image();img.style.visibility='hidden';const ready=()=>{if(img.isConnected){img.style.removeProperty('visibility');img.parentElement.classList.add('day-ready');}};probe.onload=()=>{if(img.isConnected){img.style.maskImage=`url("${source}")`;img.classList.add('has-mask');}ready();};probe.onerror=ready;probe.src=source;}
  window.BlogMedia={url,asset,image,watch,syncTheme,mask};
  if(document.body)start();else document.addEventListener('DOMContentLoaded',start,{once:true});
})();
