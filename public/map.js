// Street map drawn from streets-main.json and streets-small.json (OpenStreetMap, packed as [class, name, polyline]).
// Classes: a motorway/trunk, b primary, c secondary, d tertiary, e small street, l slip road, r rail, w water, p park, s coast.
{
const K=Math.cos(1.35*Math.PI/180),P=([a,b])=>[b*K,-a],NS='http://www.w3.org/2000/svg';
Trip.streetMap=(box,svg,canvas,onStatus)=>{
 const roads={main:null,small:null};let view=null,route=null,mine=null,moved=false,queued=false,W=0,H=0;
 const load=async(k,file)=>{try{const r=await fetch(file);if(!r.ok)throw 0;const rows=await r.json();
   roads[k]=rows.map(([c,name,line])=>{const q=Trip.decodePolyline(line).map(P);let x0=1/0,x1=-1/0,y0=1/0,y1=-1/0;
    for(const[x,y]of q){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}return{c,name,q,x0,x1,y0,y1}});redraw()}
  catch{onStatus('Streets could not load, so this shows the route shape only.')}};
 let started=false;const start=()=>{if(started)return;started=true;load('main','streets-main.json').then(()=>load('small','streets-small.json'))};
 const redraw=()=>{if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;paint()})}};
 const X=([x,y])=>[W/2+(x-view.x)*view.z,H/2+(y-view.y)*view.z];
 const limit=()=>{view.z=Math.max(700,Math.min(400000,view.z))};
 function fit(){moved=false;const q=route.legs.flatMap(l=>l.points).map(P);if(!q.length){view=null;return}
  const xs=q.map(p=>p[0]),ys=q.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),pad=40;
  view={x:(x0+x1)/2,y:(y0+y1)/2,z:Math.min((W-2*pad)/(x1-x0||1e-6),(H-2*pad)/(y1-y0||1e-6),60000)};limit()}
 const zoom=(f,px=W/2,py=H/2)=>{if(!view)return;const old=view.z;view.z*=f;limit();const g=1/old-1/view.z;view.x+=(px-W/2)*g;view.y+=(py-H/2)*g;moved=true;redraw()};
 const css=n=>{canvas.style.color=`var(${n})`;return getComputedStyle(canvas).color};
 function paint(){
  W=svg.clientWidth;H=svg.clientHeight;if(!route||!W)return;if(!view||!moved)fit();
  const d=Math.min(devicePixelRatio||1,2);canvas.width=W*d;canvas.height=H*d;const c=canvas.getContext('2d');c.scale(d,d);c.clearRect(0,0,W,H);
  if(view)streets(c);lines();dot()}
 function streets(c){
  const z=view.z,hw=W/2/z,hh=H/2/z,all=[...(roads.main||[]),...(z>7000&&roads.small||[])].filter(r=>r.x1>view.x-hw&&r.x0<view.x+hw&&r.y1>view.y-hh&&r.y0<view.y+hh);
  const by={};for(const r of all)(by[r.c]??=[]).push(r);
  const path=r=>r.q.forEach((p,i)=>{const[x,y]=X(p);i?c.lineTo(x,y):c.moveTo(x,y)});
  for(const[k,v]of[['p','--park'],['w','--water']]){c.fillStyle=css(v);for(const r of by[k]||[]){c.beginPath();path(r);c.fill()}}
  c.lineJoin=c.lineCap='round';const g=Math.max(.55,Math.min(3.2,z/16000));
  for(const[k,v,w,min]of[['s','--coast',1.5,0],['e','--road',1.3,7000],['d','--road',1.8,2500],['l','--road',1.5,5000],['c','--road',2.4,0],['b','--road',3,0],['a','--road2',3.6,0],['r','--railway',1.2,2500]]){
   if(z<min||!by[k])continue;c.strokeStyle=css(v);c.lineWidth=k==='s'||k==='r'?w:Math.max(.8,w*g);c.setLineDash(k==='r'?[5,4]:[]);c.beginPath();by[k].forEach(path);c.stroke()}
  c.setLineDash([]);names(c,all,z)}
 function names(c,all,z){
  const used=[],seen={};c.font='600 12px Barlow,system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.lineWidth=3;c.strokeStyle=css('--bg');c.fillStyle=css('--dim');
  const min={a:3000,b:7000,c:11000,d:18000,e:42000};
  for(const k of'abcde')for(const r of all){if(r.c!==k||!r.name||z<min[k]||used.length>45)continue;
   const w=c.measureText(r.name).width;let best=null,len=0;
   for(let i=1;i<r.q.length;i++){const a=X(r.q[i-1]),b=X(r.q[i]),l=Math.hypot(b[0]-a[0],b[1]-a[1]),x=(a[0]+b[0])/2,y=(a[1]+b[1])/2;if(l>len&&x>30&&x<W-30&&y>12&&y<H-12){len=l;best=[x,y,Math.atan2(b[1]-a[1],b[0]-a[0])]}}
   if(!best||len<w*.6)continue;let[x,y,t]=best;if(t>Math.PI/2)t-=Math.PI;if(t<-Math.PI/2)t+=Math.PI;
   const bw=Math.abs(Math.cos(t))*w/2+9,bh=Math.abs(Math.sin(t))*w/2+9,b=[x-bw,y-bh,x+bw,y+bh];
   if(used.some(u=>b[0]<u[2]&&b[2]>u[0]&&b[1]<u[3]&&b[3]>u[1])||(seen[r.name]||[]).some(s=>Math.hypot(s[0]-x,s[1]-y)<260))continue;
   used.push(b);(seen[r.name]??=[]).push([x,y]);c.save();c.translate(x,y);c.rotate(t);c.strokeText(r.name,0,0);c.fillText(r.name,0,0);c.restore()}}
 function lines(){
  svg.replaceChildren();const S=(t,a,txt)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);if(txt)e.textContent=txt;svg.append(e)};
  if(!view){S('text',{x:16,y:32},'No map for this route');return}
  const o={fill:'none','stroke-linecap':'round','stroke-linejoin':'round'};
  for(const l of route.legs){if(l.points.length<2)continue;const points=l.points.map(p=>X(P(p)).map(n=>n.toFixed(1)).join()).join(' ');
   if(l.mode==='WALK'){S('polyline',{points,...o,style:'stroke:var(--bg)','stroke-width':7});S('polyline',{points,...o,style:'stroke:var(--ink)','stroke-width':4,'stroke-dasharray':'1 7'})}
   else{S('polyline',{points,...o,style:'stroke:var(--ink)','stroke-width':9});S('polyline',{points,...o,stroke:l.color||'#5b5f66','stroke-width':6})}}
  const used=[],named=new Set();
  route.marks.forEach(([p,name],i)=>{const[x,y]=X(P(p));S('circle',{cx:x,cy:y,r:i<2?7:5,style:`fill:var(${i<2?'--red':'--bg'});stroke:var(--ink);stroke-width:2`});
   if(named.has(name)||x<0||x>W||y<0||y>H)return;named.add(name);const s=name.length>24?name.slice(0,23)+'…':name,w=s.length*7.6;
   for(const dy of[-13,25]){const left=Math.max(6,Math.min(W-w-6,x-w/2)),top=y+dy-13,b=[left,top,left+w,top+17];
    if(top>0&&top+17<H&&!used.some(u=>b[0]<u[2]&&b[2]>u[0]&&b[1]<u[3]&&b[3]>u[1])){used.push(b);S('text',{x:left,y:y+dy},s);break}}})}
 function dot(){if(!mine||!view)return;const[x,y]=X(P(mine)),e=document.createElementNS(NS,'circle');for(const[k,v]of Object.entries({cx:x,cy:y,r:8,fill:'#1b75d0',stroke:'#fff','stroke-width':3,class:'me'}))e.setAttribute(k,v);svg.append(e)}
 // One finger or mouse drags, two fingers zoom. Plain wheel still scrolls the page; Ctrl or Cmd with wheel zooms.
 const fingers=new Map();
 svg.addEventListener('pointerdown',e=>{if(!view)return;fingers.set(e.pointerId,[e.clientX,e.clientY]);try{svg.setPointerCapture(e.pointerId)}catch{}});
 svg.addEventListener('pointermove',e=>{const a=fingers.get(e.pointerId);if(!a||!view)return;const b=[e.clientX,e.clientY];
  if(fingers.size===1){view.x-=(b[0]-a[0])/view.z;view.y-=(b[1]-a[1])/view.z;moved=true;redraw()}
  else{const o=[...fingers].find(([i])=>i!==e.pointerId)[1],r=svg.getBoundingClientRect(),was=Math.hypot(a[0]-o[0],a[1]-o[1]),is=Math.hypot(b[0]-o[0],b[1]-o[1]);if(was>5&&is>5)zoom(is/was,(b[0]+o[0])/2-r.left,(b[1]+o[1])/2-r.top)}
  fingers.set(e.pointerId,b)});
 for(const t of['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(t,e=>fingers.delete(e.pointerId));
 svg.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();const r=svg.getBoundingClientRect();zoom(Math.exp(-e.deltaY/200),e.clientX-r.left,e.clientY-r.top)},{passive:false});
 const size=new ResizeObserver(redraw);size.observe(svg);matchMedia('(prefers-color-scheme:dark)').addEventListener('change',redraw);
 const theme=new MutationObserver(redraw);theme.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
 return{show(r){route=r;view=null;moved=false;start();redraw()},zoom,me(p){mine=p;redraw()},fit(){moved=false;redraw()},info:()=>({z:view?.z,main:roads.main?.length,small:roads.small?.length})};
};
}
