(() => {
  const source=document.currentScript?.dataset.widgetSrc;
  if(!source)return;
  let started=false;
  const start=()=>{if(started||document.getElementById('camellia-fox'))return;started=true;const script=document.createElement('script');script.async=true;script.src=source;document.body.append(script);};
  const schedule=()=>{if('requestIdleCallback'in window)requestIdleCallback(start,{timeout:1800});else setTimeout(start,500);};
  const afterPaint=()=>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(schedule,700)));
  if(document.readyState==='loading')window.addEventListener('DOMContentLoaded',afterPaint,{once:true});else afterPaint();
})();
