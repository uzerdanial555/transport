// The MRT and LRT map: drag, pinch, + and −, or search. Tapping a station offers to start or end a trip there.
{
const{$,el}=Page,NS='http://www.w3.org/2000/svg',box=$('mrtbox'),NAME={NS:'North-South Line',EW:'East-West Line',NE:'North East Line',CC:'Circle Line',DT:'Downtown Line',TE:'Thomson-East Coast Line',BP:'Bukit Panjang LRT',SK:'Sengkang LRT',PG:'Punggol LRT'};
const FULL={x:0,y:0,w:1400,h:1000},stations=Trip.stations(Date.now());let svg,ring,v={x:600,y:480,w:520},moved=0;
const ratio=()=>box.clientHeight/box.clientWidth||1;
const put=()=>{
 v.w=Math.max(170,Math.min(v.w,Math.max(FULL.w,FULL.h/ratio())));const h=v.w*ratio();
 // Some of the map always stays in view.
 v.x=Math.max(-v.w/2,Math.min(FULL.w-v.w/2,v.x));v.y=Math.max(-h/2,Math.min(FULL.h-h/2,v.y));
 svg.setAttribute('viewBox',[v.x,v.y,v.w,h].map(n=>n.toFixed(1)).join(' '))};
const zoom=(f,cx=box.clientWidth/2,cy=box.clientHeight/2)=>{const k=v.w/box.clientWidth,x=v.x+cx*k,y=v.y+cy*k;v.w*=f;put();const k2=v.w/box.clientWidth;v.x=x-cx*k2;v.y=y-cy*k2;put()};
const whole=()=>{v={x:0,y:0,w:Math.max(FULL.w,FULL.h/ratio())};v.x=(FULL.w-v.w)/2;v.y=(FULL.h-v.w*ratio())/2;put()};
const dot=name=>svg.querySelector(`[data-s="${CSS.escape(name)}"] circle`);
const spot=name=>{const c=dot(name);return[+c.getAttribute('cx'),+c.getAttribute('cy')]};

function choose(s,go){
 const[x,y]=spot(s.name);ring.setAttribute('cx',x);ring.setAttribute('cy',y);ring.removeAttribute('display');
 if(go){v.w=Math.min(v.w,box.clientWidth<600?330:640);v.x=x-v.w/2;v.y=y-v.w*ratio()*.42;put()}
 $('sname').textContent=s.label;$('slines').replaceChildren(...s.lines.map(l=>el('span',{},el('i',{className:'l-'+l,textContent:l}),' '+NAME[l])));
 $('start').onclick=()=>Page.plan('from',s.label);$('go2').onclick=()=>Page.plan('to',s.label);$('card').hidden=false;
}
const drop=()=>{$('card').hidden=true;ring.setAttribute('display','none')};
$('shut').onclick=()=>{drop();$('q').focus()};

// ---- Search
const found=()=>{const q=$('q').value.trim();return q?Trip.suggest(q,[],Date.now(),6):[]};
const list=()=>{const f=found(),q=$('q').value.trim();$('hits').hidden=!q;
 $('hits').replaceChildren(...(f.length?f.map(s=>el('li',{},el('button',{type:'button',onclick:()=>take(s)},el('span',{textContent:s.label}),el('span',{className:'lines'},...s.lines.map(l=>el('i',{className:'l-'+l,textContent:l})))))):q?[el('li',{className:'empty',textContent:'No station matches “'+q+'”'})]:[]))};
const take=s=>{$('q').value='';list();if(!svg)return;choose(s,true);$('sname').focus({preventScroll:true})};
$('q').addEventListener('input',list);
$('find').onsubmit=e=>{e.preventDefault();const f=found();if(f.length)take(f[0])};
$('q').addEventListener('keydown',e=>{if(e.key==='Escape'){$('q').value='';list()}});

// ---- Fingers and mouse
const at=new Map(),pos=e=>{const r=box.getBoundingClientRect();return[e.clientX-r.left-box.clientLeft,e.clientY-r.top-box.clientTop]};
function gestures(){
 svg.addEventListener('pointerdown',e=>{if(!at.size)moved=0;at.set(e.pointerId,pos(e));svg.setPointerCapture(e.pointerId)});
 svg.addEventListener('pointermove',e=>{
  const old=at.get(e.pointerId);if(!old)return;const p=pos(e),k=v.w/box.clientWidth;moved+=Math.hypot(p[0]-old[0],p[1]-old[1]);
  if(at.size===1){at.set(e.pointerId,p);if(moved>6){v.x-=(p[0]-old[0])*k;v.y-=(p[1]-old[1])*k;put()}return}
  const other=[...at].find(([id])=>id!==e.pointerId)[1],mid=q=>[(q[0]+other[0])/2,(q[1]+other[1])/2],gap=q=>Math.hypot(q[0]-other[0],q[1]-other[1])||1,a=mid(old),b=mid(p);
  v.x-=(b[0]-a[0])*k;v.y-=(b[1]-a[1])*k;zoom(gap(old)/gap(p),...b);at.set(e.pointerId,p)});
 const up=e=>{const p=at.get(e.pointerId);at.delete(e.pointerId);if(e.type==='pointerup'&&p&&!at.size&&moved<=6)tap(p)};
 svg.addEventListener('pointerup',up);svg.addEventListener('pointercancel',up);
 svg.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(Math.max(-60,Math.min(60,e.deltaY))/300),...pos(e))},{passive:false});
}
// The station whose dot or name is closest to the finger, within about a fingertip.
function tap([px,py]){
 const r=box.getBoundingClientRect(),X=r.left+box.clientLeft+px,Y=r.top+box.clientTop+py;let best=null,d=22;
 for(const s of stations)for(const e of svg.querySelector(`[data-s="${CSS.escape(s.name)}"]`).children){const b=e.getBoundingClientRect(),m=Math.hypot(Math.max(b.left-X,0,X-b.right),Math.max(b.top-Y,0,Y-b.bottom));if(m<d){d=m;best=s}}
 best?choose(best):drop();
}
$('zin').onclick=()=>zoom(.65);$('zout').onclick=()=>zoom(1/.65);$('zall').onclick=whole;

(async()=>{
 try{
  const r=await Shell.fetch('/mrt.svg');if(!r.ok)throw 0;
  svg=document.importNode(new DOMParser().parseFromString(await r.text(),'image/svg+xml').documentElement,true);
  // Stations that haven't opened yet are taken off until their day.
  if(!stations.some(s=>s.name==='Xilin'))for(const e of svg.querySelectorAll('.soon'))e.remove();
  svg.setAttribute('role','img');svg.setAttribute('aria-label','Map of Singapore’s MRT and LRT lines. Use the search box to find a station.');svg.setAttribute('preserveAspectRatio','xMidYMid slice');
  ring=document.createElementNS(NS,'circle');ring.setAttribute('class','ring');ring.setAttribute('r','13');ring.setAttribute('display','none');svg.append(ring);
  box.replaceChildren(svg);if(box.clientWidth>=600)whole();else{v={x:0,y:0,w:400};v.x=790-v.w/2;v.y=690-v.w*ratio()/2;put()}
  gestures();new ResizeObserver(put).observe(box);
 }catch{box.replaceChildren(el('p',{className:'empty',textContent:'The map couldn’t load. Check your connection, then open this page again.'}))}
})();
}
