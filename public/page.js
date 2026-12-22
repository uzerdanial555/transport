// Small helpers shared by the Bus and MRT map pages.
const Page={
 $:i=>document.getElementById(i),
 el:(tag,props={},...kids)=>{const e=Object.assign(document.createElement(tag),props);e.append(...kids);return e},
 store:{get(k,d){try{return JSON.parse(localStorage.getItem('trip.'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('trip.'+k,JSON.stringify(v));return true}catch{return false}}},
 async ask(path,body){
  let r;try{r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-App-Passcode':encodeURIComponent(Page.store.get('pass',''))},body:JSON.stringify(body)})}catch{throw{code:'offline'}}
  let d={};try{d=await r.json()}catch{}
  if(!r.ok)throw{code:d.error||'lta_down'};
  return d;
 },
 // Hands a place to the route planner.
 plan(which,place){location.href='/#'+new URLSearchParams({[which]:place})},
};
for(const b of document.querySelectorAll('.clear')){const input=Page.$(b.dataset.for);b.addEventListener('pointerdown',e=>e.preventDefault());b.onclick=()=>{input.value='';input.dispatchEvent(new Event('input'));input.focus()}}
if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
