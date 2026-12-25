// Singapore's official OneMap tiles, over a simpler street map kept on the phone for when they can't load.
// The simple map is drawn from streets-main.json and streets-small.json (OpenStreetMap, packed as [class, name, polyline]).
// Classes: a motorway/trunk, b primary, c secondary, d tertiary, e small street, l slip road, r rail, w water, p park, s coast.
{
const K=Math.cos(1.35*Math.PI/180),P=([a,b])=>[b*K,-a],NS='http://www.w3.org/2000/svg';
Trip.streetMap=(box,svg,canvas,onStatus,onDrag,onTap)=>{
 const roads={main:null,small:null};let view=null,route=null,mine=null,near=0,facing=null,path=null,aim=null,own=false,follow=false,moved=false,queued=false,W=0,H=0;
 const load=async(k,file)=>{try{const r=await Shell.fetch(file,{},30000);if(!r.ok)throw 0;const rows=await r.json();
   roads[k]=rows.map(([c,name,line])=>{const q=Trip.decodePolyline(line).map(P);let x0=1/0,x1=-1/0,y0=1/0,y1=-1/0;
    for(const[x,y]of q){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}return{c,name,q,x0,x1,y0,y1}});redraw()}
  catch{onStatus('Streets could not load, so this shows the route shape only.')}};
 // Only wanted when OneMap's tiles are missing or slow, because unpacking them is a lot of work for a phone.
 let started=false,due=0,saved=false;const start=()=>{if(started)return;started=true;load('main','streets-main.json').then(()=>load('small','streets-small.json'))};
 const slow=()=>{if(!started&&!due)due=setTimeout(()=>{due=0;if(route&&view&&W&&!tiles(null,Math.min(devicePixelRatio||1,2),true))start()},2500)};
 // Once things are quiet, puts them away on the phone unopened, for a day with no signal.
 const putAway=()=>{if(saved||!navigator.serviceWorker?.controller)return;saved=true;setTimeout(async()=>{for(const f of['/streets-main.json','/streets-small.json'])try{if(!started&&!await caches.match(f))await(await fetch(f)).blob()}catch{}},12000)};
 const redraw=()=>{if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;paint()})}};
 // view.r is the compass direction at the top of the map, in radians. Following keeps you below the middle, to show more of what is ahead.
 const cy=()=>follow?H*.66:H/2;
 const X=([x,y])=>{const a=(x-view.x)*view.z,b=(y-view.y)*view.z,c=Math.cos(view.r),s=Math.sin(view.r);return[W/2+a*c+b*s,cy()-a*s+b*c]};
 const back=(a,b)=>{const c=Math.cos(view.r),s=Math.sin(view.r);return[a*c-b*s,a*s+b*c]};
 const limit=()=>{view.z=Math.max(700,Math.min(700000,view.z))};
 function fit(){moved=false;const q=route.legs.flatMap(l=>l.points).map(P);if(!q.length){view=null;return}
  const xs=q.map(p=>p[0]),ys=q.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),pad=40;
  view={r:0,x:(x0+x1)/2,y:(y0+y1)/2,z:Math.min((W-2*pad)/(x1-x0||1e-6),(H-2*pad)/(y1-y0||1e-6),60000)};limit()}
 const zoom=(f,px=W/2,py=cy())=>{if(!view)return;const old=view.z;view.z*=f;limit();const g=1/old-1/view.z,[a,b]=back(px-W/2,py-cy());view.x+=a*g;view.y+=b*g;moved=true;redraw()};
 const css=n=>{canvas.style.color=`var(${n})`;return getComputedStyle(canvas).color};
 function paint(){
  W=svg.clientWidth;H=svg.clientHeight;if(!route||!W)return;if(!view||!moved)fit();
  const d=Math.min(devicePixelRatio||1,2);canvas.width=W*d;canvas.height=H*d;const c=canvas.getContext('2d');c.scale(d,d);c.clearRect(0,0,W,H);
  if(view){if(!tiles(c,d,true)){streets(c);slow()}tiles(c,d)}lines();dot()}
 // ---- OneMap tiles. Each is placed by its own corners, so it lines up with the route exactly.
 const kept=new Map(),dark=()=>{const t=document.documentElement.dataset.theme;return t?t==='dark':matchMedia('(prefers-color-scheme:dark)').matches};
 function tile(key){
  let t=kept.get(key);if(t&&!(t.bad&&Date.now()-t.bad>3e4)){kept.delete(key);kept.set(key,t);return t}
  const img=new Image();t={img,ok:false,bad:0};kept.set(key,t);img.referrerPolicy='no-referrer';
  img.onload=()=>{t.ok=true;redraw()};img.onerror=()=>{t.bad=Date.now();start()};img.src=`https://www.onemap.gov.sg/maps/tiles/${key}.png`;
  if(kept.size>240)kept.delete(kept.keys().next().value);return t}
 // With `test`, only says whether every tile in view is ready.
 function tiles(c,d,test){
  const tz=Math.max(11,Math.min(19,Math.round(Math.log2(360*K*view.z/256)+(d>1?.9:0)))),n=2**tz,style=dark()?'Night_HD':'Default_HD';
  const far=Math.hypot(W/2,Math.max(cy(),H-cy())),lng=view.x/K,lat=-view.y,dl=far/view.z,row=a=>(1-Math.asinh(Math.tan(a*Math.PI/180))/Math.PI)/2*n,top=j=>Math.atan(Math.sinh(Math.PI*(1-2*j/n)))*180/Math.PI;
  let all=true;if(!test){c.save();c.translate(W/2,cy());c.rotate(-view.r)}
  for(let i=Math.floor((lng-dl/K+180)/360*n);i<=Math.floor((lng+dl/K+180)/360*n);i++)for(let j=Math.floor(row(lat+dl));j<=Math.floor(row(lat-dl));j++){
   const x=((i/n*360-180)*K-view.x)*view.z,y=(-top(j)-view.y)*view.z,w=360/n*K*view.z,h=(top(j)-top(j+1))*view.z;
   if(Math.hypot(Math.max(x,Math.min(0,x+w)),Math.max(y,Math.min(0,y+h)))>far)continue;
   const t=tile(`${style}/${tz}/${i}/${j}`);if(!t.ok)all=false;else if(!test)c.drawImage(t.img,x,y,w+.6,h+.6)}
  if(!test)c.restore();return all}
 function streets(c){
  const z=view.z,hw=Math.hypot(W,H)/z,hh=hw,all=[...(roads.main||[]),...(z>7000&&roads.small||[])].filter(r=>r.x1>view.x-hw&&r.x0<view.x+hw&&r.y1>view.y-hh&&r.y0<view.y+hh);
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
  for(const[i,l]of route.legs.entries()){if(l.points.length<2||Trip.insideWalk(route.legs,i))continue;const points=l.points.map(p=>X(P(p)).map(n=>n.toFixed(1)).join()).join(' ');
   if(l.mode==='WALK'){S('polyline',{points,...o,style:'stroke:var(--bg)','stroke-width':7});S('polyline',{points,...o,style:'stroke:var(--ink)','stroke-width':4,'stroke-dasharray':'1 7'})}
   else{S('polyline',{points,...o,style:'stroke:var(--ink)','stroke-width':9});S('polyline',{points,...o,stroke:l.color||'#5b5f66','stroke-width':6})}}
  const used=[],named=new Set(),inside=(x,y)=>x>=0&&x<=W&&y>=0&&y<=H;
  // A bus ride's stops in between: small dots, named only once zoomed in enough to keep them apart.
  const between=(route.dots||[]).map(([p,name])=>[...X(P(p)),name]).filter(([x,y])=>inside(x,y));
  for(const[x,y]of between)S('circle',{cx:x,cy:y,r:3.5,class:'halt',style:'fill:var(--card);stroke:var(--ink);stroke-width:1.5'});
  route.marks.forEach(([p,name],i)=>{const[x,y]=X(P(p));S('circle',{cx:x,cy:y,r:i<2?7:5,style:`fill:var(${i<2?'--red':'--bg'});stroke:var(--ink);stroke-width:2`});
   if(named.has(name)||x<0||x>W||y<0||y>H)return;named.add(name);const s=name.length>24?name.slice(0,23)+'…':name,w=s.length*7.6;
   for(const dy of[-13,25]){const left=Math.max(6,Math.min(W-w-6,x-w/2)),top=y+dy-13,b=[left,top,left+w,top+17];
    if(top>0&&top+17<H&&!used.some(u=>b[0]<u[2]&&b[2]>u[0]&&b[1]<u[3]&&b[3]>u[1])){used.push(b);S('text',{x:left,y:y+dy},s);break}}});
  if(view.z>60000)for(const[x,y,name]of between){const s=name.length>24?name.slice(0,23)+'…':name,w=s.length*7.6,b=[x+8,y-9,x+8+w,y+8];
   if(b[2]<W&&!used.some(u=>b[0]<u[2]&&b[2]>u[0]&&b[1]<u[3]&&b[3]>u[1])){used.push(b);S('text',{x:x+8,y:y+4},s)}}}
 // You: a dot, how unsure the location is, a blue pointer for the way the phone faces, and a brown arrow for the way the path goes.
 // On foot, two lines: the walking route in brown, and blue dashes straight to the place, in the colours of the arrows that follow them.
 function dot(){
  if(!mine||!view)return;const[x,y]=X(P(mine)),S=(t,a)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);svg.append(e)},r=near/111320*view.z;
  if(aim){const o={fill:'none','stroke-linecap':'round','stroke-linejoin':'round'},points=aim.points.map(p=>X(P(p)).map(n=>n.toFixed(1)).join()).join(' '),[gx,gy]=X(P(aim.goal)),line={x1:x,y1:y,x2:gx,y2:gy,'stroke-linecap':'round'};
   S('polyline',{points,...o,stroke:'#fff','stroke-width':10});S('polyline',{points,...o,stroke:'#7a4526','stroke-width':6,class:'route-line'});
   S('line',{...line,stroke:'#fff','stroke-width':7});S('line',{...line,stroke:'#1b75d0','stroke-width':4,'stroke-dasharray':'9 9',class:'straight-line'});
   S('circle',{cx:gx,cy:gy,r:9,fill:'#c0271c',stroke:'#fff','stroke-width':3})}
  if(r>12&&r<Math.max(W,H))S('circle',{cx:x,cy:y,r,fill:'#1b75d0','fill-opacity':.13,stroke:'#1b75d0','stroke-opacity':.4});
  if(facing!==null)S('path',{d:'M0 -30 L13 -9 Q0 -17 -13 -9 Z',transform:`translate(${x} ${y}) rotate(${facing-view.r*180/Math.PI})`,fill:'#1b75d0',stroke:'#fff','stroke-width':2.5,'stroke-linejoin':'round',class:'facing'});
  if(path!==null)S('path',{d:'M0 -58 L13 -36 L0 -42 L-13 -36 Z',transform:`translate(${x} ${y}) rotate(${path-view.r*180/Math.PI})`,fill:'#3e2718',stroke:'#fff','stroke-width':2.5,'stroke-linejoin':'round',class:'path-way'});
  S('circle',{cx:x,cy:y,r:9,fill:'#1b75d0',stroke:'#fff','stroke-width':3,class:'me'})}
 const centre=()=>{if(!follow||!mine||!view)return;
  // On foot the map shows you and the place together, and closes in as you get near. Your own zoom is left alone.
  if(aim&&!own){const a=P(mine),b=P(aim.goal);view.z=Math.max(70000,Math.min(260000,W*.42/Math.max(1e-9,Math.hypot(a[0]-b[0],a[1]-b[1]))))}
  [view.x,view.y]=P(mine);view.r=facing===null?0:facing*Math.PI/180;moved=true};
 // On the page a finger always scrolls, so a swipe is never caught by the map, and a tap opens it full screen.
 // Full screen, or with a mouse: one finger or the mouse drags, two fingers zoom. Plain wheel still scrolls the page; Ctrl or Cmd with wheel zooms.
 const loose=()=>{if(!follow)return;const[x,y]=back(0,H/2-cy());follow=false;view.x+=x/view.z;view.y+=y/view.z;onDrag?.()};
 const pan=(dx,dy)=>{if(!view)return;loose();const[x,y]=back(dx,dy);view.x-=x/view.z;view.y-=y/view.z;moved=true;redraw()};
 const fingers=new Map();let full=false,touch=false;
 svg.addEventListener('click',()=>{if(touch&&!full)onTap?.()});
 svg.addEventListener('pointerdown',e=>{touch=e.pointerType!=='mouse';if(!view||touch&&!full)return;fingers.set(e.pointerId,[e.clientX,e.clientY]);try{svg.setPointerCapture(e.pointerId)}catch{}});
 svg.addEventListener('pointermove',e=>{const a=fingers.get(e.pointerId);if(!a||!view)return;const b=[e.clientX,e.clientY];
  if(fingers.size===1)pan(b[0]-a[0],b[1]-a[1]);
  else{const o=[...fingers].find(([i])=>i!==e.pointerId)[1],r=svg.getBoundingClientRect(),was=Math.hypot(a[0]-o[0],a[1]-o[1]),is=Math.hypot(b[0]-o[0],b[1]-o[1]);if(was>5&&is>5)own=true,zoom(is/was,(b[0]+o[0])/2-r.left,(b[1]+o[1])/2-r.top)}
  fingers.set(e.pointerId,b)});
 for(const t of['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(t,e=>fingers.delete(e.pointerId));
 svg.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();own=true;const r=svg.getBoundingClientRect();zoom(Math.exp(-e.deltaY/200),e.clientX-r.left,e.clientY-r.top)},{passive:false});
 const size=new ResizeObserver(redraw);size.observe(svg);matchMedia('(prefers-color-scheme:dark)').addEventListener('change',redraw);
 const theme=new MutationObserver(redraw);theme.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
 return{pan,dots(list){if(route){route.dots=list;redraw()}},full(on){full=on;fingers.clear();redraw()},show(r){route=r;view=null;moved=false;putAway();redraw()},zoom(...a){own=true;zoom(...a)},me(p,accuracy=0){mine=p;near=accuracy;centre();redraw()},face(deg){facing=deg;centre();redraw()},path(deg){if(path!==deg){path=deg;redraw()}},aim(a){if(aim?.goal!==a?.goal||aim?.points!==a?.points){const other=aim?.goal!==a?.goal;aim=a;if(other){own=false;if(follow&&!a&&view)view.z=260000}centre();redraw()}},
  follow(on){follow=on;own=false;if(on&&view){if(view.z<200000)view.z=260000;centre()}else if(view)view.r=0;redraw()},fit(){moved=false;redraw()},info:()=>({z:view?.z,r:view?.r,follow,tiles:[...kept.values()].filter(t=>t.ok).length,main:roads.main?.length,small:roads.small?.length})};
};
}
