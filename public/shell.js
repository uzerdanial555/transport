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
 lang:'en',
 // Puts English into the chosen language. public/icons/words.js, loaded only when it is needed, replaces it.
 t:s=>s,
};
// ---- Language: asked once with a row of buttons that never blocks the page, then remembered on this device. A button at the bottom changes it later.
{
 const LANGS={en:['English','en'],zh:['中文','zh-Hans'],ms:['Melayu','ms'],ta:['தமிழ்','ta']},el=(tag,props)=>Object.assign(document.createElement(tag),props);
 let chosen=null;try{chosen=localStorage.getItem('trip.lang')}catch{}
 if(!Object.hasOwn(LANGS,chosen??''))chosen=null;
 const use=l=>{Shell.lang=l;document.documentElement.lang=LANGS[l][1]};
 // Loaded once only: a second copy would take the words already swapped for the original English.
 let coming=null;const load=()=>{if(coming)return;coming=el('script',{src:'/icons/words.js'});coming.onerror=()=>{coming.remove();coming=null;use('en')};document.head.append(coming)};
 const change=l=>{try{localStorage.setItem('trip.lang',l)}catch{}use(l);if(Shell.translate)Shell.translate();else if(l!=='en')load()};
 // Every language is written in its own letters, and is never translated itself.
 const row=after=>{const g=el('div',{className:'langs',translate:false});g.setAttribute('role','group');g.setAttribute('aria-label','Language, 语言, Bahasa, மொழி');
  g.append(...Object.entries(LANGS).map(([l,[name,code]])=>{const b=el('button',{type:'button',textContent:name,lang:code,onclick:()=>{change(l);after(g)}});if(chosen||Shell.lang!=='en')b.setAttribute('aria-pressed',l===Shell.lang);return b}));return g};
 const later=el('button',{type:'button',id:'language',translate:false,textContent:'Language · 语言 · Bahasa · மொழி'});
 later.onclick=()=>{const g=row(()=>{g.replaceWith(later);later.focus()});later.replaceWith(g);g.querySelector('[aria-pressed=true]')?.focus()};
 const coffee=document.getElementById('coffee');coffee?coffee.before(later):document.querySelector('main').append(later);
 if(chosen)use(chosen);
 else{const first=row(()=>{chosen=Shell.lang;first.remove();document.querySelector('.tabs a')?.focus({preventScroll:true})});first.id='firstlang';document.querySelector('header').before(first);
  // The bottom button does the same job, so using it also puts the row away.
  later.addEventListener('click',()=>{first.remove();chosen??=Shell.lang})}
 // Written into the page, not added, so the words are ready before the other scripts write anything.
 if(Shell.lang!=='en')document.write('<script src="/icons/words.js"><\/script>');
}
{
 const u=new URL(location);if(u.searchParams.has('check')){u.searchParams.delete('check');history.replaceState(history.state,'',u)}
 // Added by script so that a slow font server can't keep the page blank.
 const l=document.createElement('link');l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family=Barlow:wght@400;600;700;800&family=Fredoka:wght@600;700&display=swap';document.head.append(l);
 // A new version has taken over, but this page is still the old one, and iPhones can keep a page for days. If the app has just been opened or brought back
 // and nothing is under way, load it again now. Otherwise offer a button, so nothing on screen is taken away.
 let seen=Date.now(),touched=false;const touch=()=>{touched=true};
 for(const t of['pointerdown','keydown'])addEventListener(t,touch,{passive:true,capture:true});
 const busy=()=>touched||Date.now()-seen>15000||document.querySelector('dialog[open]')||document.querySelector('#out:not([hidden])')||document.getElementById('q')?.value||document.activeElement?.matches('input,textarea,select');
 const renew=()=>{
  if(!busy())return location.reload();
  if(document.getElementById('renew'))return;
  const bar=document.createElement('div'),b=document.createElement('button');bar.id='renew';bar.setAttribute('role','status');
  b.type='button';b.textContent='Update';b.onclick=()=>location.reload();bar.append('A new version of Da Map is ready.',b);document.body.prepend(bar);
 };
 if('serviceWorker'in navigator){let had=!!navigator.serviceWorker.controller;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had)renew();had=true})}
 // By now every script on this page has run, so a new version can take over.
 if('serviceWorker'in navigator)addEventListener('DOMContentLoaded',async()=>{
  try{
   const reg=await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}),swap=()=>reg.waiting?.postMessage('swap');swap();
   const watch=()=>reg.installing?.addEventListener('statechange',swap);watch();reg.addEventListener('updatefound',watch);
   // Opening the app looks for a new version too, but the browser keeps quiet if that is blocked. Asking again here shows it, so the check can run.
   if(navigator.serviceWorker.controller)reg.update().catch(probe);
   // iPhones bring the app back without loading a page, so look for a new version then too. If that fails, find out whether the bot check is why.
   let at=Date.now();document.addEventListener('visibilitychange',()=>{if(document.hidden)return;seen=Date.now();touched=false;if(Date.now()-at<12e4)return;at=Date.now();reg.update().catch(probe)});
  }catch{probe()}
 });
 const probe=()=>Shell.fetch('/sw.js',{method:'HEAD',cache:'no-store'}).catch(()=>{});
}
