// Loaded first on every page: the fonts, time limits for requests, app updates and Vercel's bot check.
globalThis.Shell={
 // fetch with a time limit, so a stuck connection ends in a message instead of waiting for good.
 async fetch(path,options={},ms=15000){
  const r=await fetch(path,{...options,signal:AbortSignal.timeout(ms)});
  if(r.headers.get('x-vercel-mitigated')==='challenge')Shell.check();
  return r;
 },
 // Vercel sometimes wants to check that this is a real browser. Only a page load that reaches the site can do that, and pages open from the saved copy.
 // It is done at once if the app has just been opened, at most every 10 minutes. Otherwise a button offers it, so nothing on screen is taken away and it can't loop.
 check(){
  if(document.getElementById('check'))return;
  const go=()=>{const u=new URL(location);u.searchParams.set('check','1');location.replace(u)};
  const typing=document.activeElement?.matches('input,textarea,select');
  try{const last=+localStorage.getItem('trip.check')||0;
   if(performance.now()<10000&&!document.hidden&&!typing&&Date.now()-last>6e5){localStorage.setItem('trip.check',Date.now());return go()}}catch{}
  const bar=document.createElement('div'),b=document.createElement('button');bar.id='check';bar.setAttribute('role','status');
  b.type='button';b.textContent='Run check';b.onclick=go;bar.append('Live information needs a quick security check.',b);document.body.prepend(bar);
 },
};
{
 const u=new URL(location);if(u.searchParams.has('check')){u.searchParams.delete('check');history.replaceState(history.state,'',u)}
 // Added by script so that a slow font server can't keep the page blank.
 const l=document.createElement('link');l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family=Barlow:wght@400;600;700;800&family=Fredoka:wght@600;700&display=swap';document.head.append(l);
 // By now every script on this page has run, so a new version can take over. It shows on the next page opened.
 if('serviceWorker'in navigator)addEventListener('DOMContentLoaded',async()=>{
  try{
   const reg=await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}),swap=()=>reg.waiting?.postMessage('swap');swap();
   const watch=()=>reg.installing?.addEventListener('statechange',swap);watch();reg.addEventListener('updatefound',watch);
   // iPhones bring the app back without loading a page, so look for a new version then too. If that fails, find out whether the bot check is why.
   let at=Date.now();document.addEventListener('visibilitychange',()=>{if(document.hidden||Date.now()-at<6e5)return;at=Date.now();reg.update().catch(probe)});
  }catch{probe()}
 });
 const probe=()=>Shell.fetch('/sw.js',{method:'HEAD',cache:'no-store'}).catch(()=>{});
}
