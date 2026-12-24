// Walking help: which way the phone faces, and which way to go next. No network, nothing stored.
{
const D=Math.PI/180,K=Math.cos(1.35*D),M=([a,b])=>[b*K*111320,a*110574],norm=d=>((d%360)+540)%360-180;

// Compass heading from a phone's tilt angles. Adds the directions of the phone's top edge and its back,
// so it stays steady whether the phone lies flat or is held upright.
Trip.heading=(alpha,beta,gamma,screen=0)=>{
 const a=alpha*D,b=beta*D,g=gamma*D;
 const e=-Math.cos(b)*Math.sin(a)-(Math.cos(a)*Math.sin(g)+Math.cos(g)*Math.sin(a)*Math.sin(b));
 const n=Math.cos(b)*Math.cos(a)-(Math.sin(a)*Math.sin(g)-Math.cos(a)*Math.cos(g)*Math.sin(b));
 return(Math.atan2(e,n)/D+screen+360)%360;
};
Trip.bearing=(p,q)=>{const a=M(p),b=M(q);return(Math.atan2(b[0]-a[0],b[1]-a[1])/D+360)%360};
Trip.turnWord=d=>{const t=norm(d),s=t<0?'left':'right',x=Math.abs(t);return x<25?'Straight ahead':x<65?'Ahead, slightly '+s:x<120?'To your '+s:x<155?'Behind you, to the '+s:'Turn around'};
Trip.compassWord=d=>['north','north-east','east','south-east','south','south-west','west','north-west'][Math.round(((d%360)+360)%360/45)%8];

// Where I am on the route's walking parts: which way to go and what comes next.
Trip.guide=(route,me,to)=>{
 const o=M(me);let best=null;
 route.legs.forEach((leg,i)=>{
  if(leg.mode!=='WALK'||leg.points.length<2)return;
  const q=leg.points.map(M),cum=[0];for(let j=1;j<q.length;j++)cum.push(cum[j-1]+Math.hypot(q[j][0]-q[j-1][0],q[j][1]-q[j-1][1]));
  for(let j=1;j<q.length;j++){const[x,y]=q[j-1],dx=q[j][0]-x,dy=q[j][1]-y,len=dx*dx+dy*dy,t=len?Math.max(0,Math.min(1,((o[0]-x)*dx+(o[1]-y)*dy)/len)):0,off=Math.hypot(x+t*dx-o[0],y+t*dy-o[1]);
   if(!best||off<best.off-.01)best={leg,i,off,cum,along:cum[j-1]+t*(cum[j]-cum[j-1])}}});
 if(!best)return null;
 const{leg,cum,along,off}=best,total=cum.at(-1),left=total-along,name=route.legs[best.i+1]?.from||to;
 const at=d=>{d=Math.min(total,d);let j=1;while(j<cum.length-1&&cum[j]<d)j++;const f=cum[j]-cum[j-1]?(d-cum[j-1])/(cum[j]-cum[j-1]):0,a=leg.points[j-1],b=leg.points[j];return[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]};
 if(off>300)return{state:'far',off,name};
 if(off>40)return{state:'off',off,name,bearing:Trip.bearing(me,at(along))};
 if(left<20)return{state:'there',name};
 const next=(leg.turns||[]).map(t=>({text:t.text,in:cum[Math.min(t.at,cum.length-1)]-along})).find(t=>t.in>8);
 return{state:'on',left,name,next:next||null,bearing:Trip.bearing(me,at(along+25))};
};

// Live compass. iPhones ask for permission, which must happen inside a tap.
Trip.compass=onHeading=>{
 let smooth=null,seen=false;
 const hear=e=>{
  const angle=screen.orientation?.angle??window.orientation??0;
  const h=typeof e.webkitCompassHeading==='number'&&e.webkitCompassHeading>=0?e.webkitCompassHeading+angle:(e.absolute||e.type==='deviceorientationabsolute')&&typeof e.alpha==='number'?Trip.heading(e.alpha,e.beta||0,e.gamma||0,angle):null;
  if(h===null)return;
  // Ease towards each new reading, so the map turns smoothly and doesn't shake.
  seen=true;smooth=smooth===null?h:(smooth+norm(h-smooth)*.25+360)%360;
  onHeading(smooth,typeof e.webkitCompassAccuracy==='number'&&(e.webkitCompassAccuracy<0||e.webkitCompassAccuracy>30));
 };
 const kinds=['deviceorientationabsolute','deviceorientation'];
 return{
  async start(){try{if(typeof DeviceOrientationEvent!=='undefined'&&DeviceOrientationEvent.requestPermission&&await DeviceOrientationEvent.requestPermission()!=='granted')return false}catch{return false}
   kinds.forEach(k=>addEventListener(k,hear));return true},
  stop(){kinds.forEach(k=>removeEventListener(k,hear));smooth=null;seen=false},
  get works(){return seen}};
};

// ---- Ride mode. Where the bus is = how far along the ride's path line. A number is given only when there is one answer.
const apart=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),plain=s=>String(s??'').toLowerCase().replace(/[^a-z0-9]/g,'');
const track=points=>{
 const q=points.map(M),cum=[0];for(let j=1;j<q.length;j++)cum.push(cum[j-1]+apart(q[j],q[j-1]));
 const near=o=>q.slice(1).map((b,i)=>{const[x,y]=q[i],dx=b[0]-x,dy=b[1]-y,len=dx*dx+dy*dy,t=len?Math.max(0,Math.min(1,((o[0]-x)*dx+(o[1]-y)*dy)/len)):0;
  return{d:Math.hypot(x+t*dx-o[0],y+t*dy-o[1]),right:dx*(o[1]-y)<dy*(o[0]-x),along:cum[i]+t*(cum[i+1]-cum[i])}});
 // Every separate place on the path within `max` metres, in ride order. A path that comes back gives more than one.
 const places=(o,max,sides)=>{const all=near(o),out=[];
  for(const x of all.filter((x,i)=>x.d<=max&&![all[i-1],all[i+1]].some(y=>y?.d<x.d&&Math.abs(y.along-x.along)<=120)).sort((a,b)=>a.d-b.d))if(!out.some(y=>Math.abs(y.along-x.along)<=120&&(!sides||y.right===x.right)))out.push(x);
  return out.sort((a,b)=>a.along-b.along)};
 let end=q.length-1;while(end>0&&apart(q[end],q[end-1])<1)end--;
 const way=end>0?[q[end][0]-q[end-1][0],q[end][1]-q[end-1][1]]:[0,0];
 return{q,total:cum.at(-1),near,places,way};
};

// Google's ride matched to LTA's stops: {list: boarding stop to yours, each with `along`; differs} or null when it isn't certain.
Trip.busStops=(leg,routes,stops)=>{
 if(!routes||!stops||!leg.fromPoint||!leg.toPoint||!(leg.points?.length>1))return null;
 const no=Object.keys(routes).find(k=>plain(k)===plain(leg.line));if(!no)return null;
 const T=track(leg.points),by=new Map(stops.map(([code,name,road,lat,lng])=>[code,{code,name,road,at:[lat,lng]}]));
 // Where a stop may be at one end of the ride: those with Google's name, else only the nearest.
 const ends=(list,at,name)=>{const near=list.map((s,i)=>({i,s,d:s?apart(M(s.at),M(at)):1/0})).filter(x=>x.d<=60).sort((a,b)=>a.d-b.d),named=near.filter(x=>plain(x.s.name)===plain(name));
  return(named.length?named:near.filter(x=>x.s.code===near[0].s.code)).map(x=>x.i)};
 const found=[];
 for(const codes of routes[no]){
  const all=codes.map(c=>by.get(c)),starts=ends(all,leg.fromPoint,leg.from),finishes=ends(all,leg.toPoint,leg.to);
  for(const i of starts)for(const j of finishes){
   const n=j-i,diff=leg.stops?Math.abs(n-leg.stops):0;if(n<1||diff>2)continue;
   const part=all.slice(i,j+1);if(part.some(s=>!s))continue;
   // Each stop must lie on the path, in order. Yours is the last time the path goes by it.
   const last=T.places(M(part[n].at),60).at(-1);if(!last)continue;
   // A road can pass near a stop on the way out and serve it on the way back, so take the set of places, in order, that fits the stops best overall:
   // close by, and on the left, where buses drive. Many roads are one line on the map for both directions, so distance alone can't tell them apart.
   let rows=[{cost:0,along:-1/0,up:null}];
   for(let k=0;k<=n&&rows.length;k++){const again=k&&part[k].code===part[k-1].code;
    rows=(k===n?[last]:T.places(M(part[k].at),60,true)).filter(x=>x.along<=last.along+30).flatMap(x=>{
     const up=rows.filter(r=>x.along>=r.along-(again?-50:30)).reduce((a,r)=>!a||r.cost<a.cost?r:a,null);return up?[{cost:up.cost+x.d*x.d+(x.right&&x.d>2?900:0),along:x.along,up}]:[]})}
   const list=[];let r=rows.reduce((a,x)=>!a||x.cost<a.cost?x:a,null);
   for(let k=n;r?.up;k--,r=r.up)list.unshift({...part[k],along:r.along});
   let done=0;for(const x of list)done=x.along=Math.max(done,x.along);
   if(list.length===n+1)found.push({list,diff,differs:!!leg.stops&&n!==leg.stops,key:list.map(s=>s.code).join()});
  }
 }
 const best=found.filter(f=>f.diff===Math.min(...found.map(x=>x.diff)));
 return best.length&&best.every(f=>f.key===best[0].key)?{list:best[0].list,differs:best[0].differs}:null;
};

// Seconds without a usable fix before the number goes. A bus can pass a stop in less than 30.
const QUIET=15;
// Follows one ride. Feed it each location fix, then ask view(now) what may be shown. Times are in milliseconds.
Trip.ride=(leg,match,now)=>{
 const T=leg.points?.length>1?track(leg.points):null,list=match?.list??[],D=list.length-1;
 const dest=D>0?M(list[D].at):leg.toPoint?M(leg.toPoint):T?.q.at(-1),destAlong=D>0?list[D].along:T?.total??0,short=D>0&&destAlong-list[D-1].along<200;
 // at: metres along, or null before the first certain position. since: when looking started, for "can't find you".
 let at=null,sure=false,hyps=null,prev=0,passed=0,seen=null,since=now,ok=null,last=now,off=0,beyond=0,missed=false,here=false,bell=false,back=false,stale=false,straight=null;
 const unsure=()=>{sure=false;hyps=null};
 // The last stop passed for someone this far along.
 const lastAt=a=>{let k=0;while(k<D-1&&list[k+1].along<a-30)k++;return k};
 const move=(a,was,o,t)=>{
  at=Math.max(at??0,a);
  // Two fixes in a row past a stop, so one stray fix can't count it. It never goes back.
  const k=lastAt(Math.min(a,was));if(k>passed){passed=k;seen={name:list[k].name,at:t}}
  if(D>0?at>list[D-1].along+30||short&&at>=list[D-1].along-30:destAlong-at<=400)bell=bell||at>60;
  if(at>=destAlong-80&&(apart(o,dest)<=50||destAlong-a<=40))here=true;
 };
 function locate(o,t){
  const cands=T.places(o,100).filter(c=>at===null||c.along>=at-60);
  if(!cands.some(c=>c.d<=60))return;
  ok=t;
  const first=cands[0];
  // Just starting, at the boarding stop: the first time the path comes here.
  if(!back&&first.d<=60&&first.along<=80&&apart(o,T.q[0])<=80){sure=true;stale=false;hyps=null;prev=first.along;move(first.along,first.along,o,t);return}
  // Otherwise follow each place it could be. Going the wrong way along the path rules a place out.
  const next=[];
  for(const h of hyps??[]){const c=cands.find(c=>c.along>=h.max-40&&c.along<=h.along+25*(t-h.t)/1000+100);
   if(c&&!next.some(x=>x.along===c.along))next.push({along:c.along,was:h.along,max:Math.max(h.max,c.along),t,n:h.n+1,born:h.born,from:h.from,many:h.many})}
  if(!next.length){hyps=cands.map(c=>({along:c.along,was:c.along,max:c.along,t,n:1,born:t,from:o,many:cands.length>1}));return}
  hyps=next;const h=next[0];
  // Where there was a choice, only real movement settles it.
  if(next.length===1&&(!h.many||apart(o,h.from)>=80)){sure=true;stale=false;hyps=null;move(h.along,h.was,o,t);prev=h.along}
 }
 return{
  // The app was out of sight: forget what was on screen and look again.
  resume(t){unsure();back=true;stale=true;ok=null;since=t;off=0;beyond=0;straight=null},
  fix(me,accuracy,t){
   if(t<since||t<=last&&ok!==null||missed)return;
   const dt=(t-(ok??last))/1000;last=t;
   if(!(accuracy<=50))return;
   const o=M(me);
   if(!T){if(dest){ok=t;stale=false;straight=apart(o,dest);if(straight<=400)bell=true;if(straight<=50)here=true}return}
   if(ok!==null&&dt>QUIET)unsure();
   // Past your stop, going the way the ride was going. The road can bend that way before the stop too, so the end of the path must be the closest part of it.
   if(at!==null&&at>60&&(beyond||destAlong-at<=25*dt+150)&&apart(o,dest)>100&&T.near(o).reduce((a,b)=>b.d<a.d?b:a).along>=destAlong-30&&(o[0]-dest[0])*T.way[0]+(o[1]-dest[1])*T.way[1]>0){if(++beyond>=2)missed=true;return}
   beyond=0;
   const off100=!T.near(o).some(x=>x.d<=100);off=off100?off+1:0;
   if(off>=3)unsure();
   if(off100)return;
   if(!sure)return locate(o,t);
   const places=T.places(o,60),ahead=places.filter(c=>c.along>=at-60&&c.along<=at+25*dt+100);
   if(ahead.length){const min=Math.min(...ahead.map(c=>c.d)),c=ahead.find(c=>c.d<=min+25);ok=t;move(c.along,prev,o,t);prev=c.along}
   else if(places.some(c=>c.along<at&&c.along>=at-300))ok=t;
  },
  // A tap on "Which stop did you just pass?".
  pick(along){const h=hyps?.reduce((a,b)=>Math.abs(b.along-along)<Math.abs(a.along-along)?b:a);if(!h)return;sure=true;stale=false;hyps=null;prev=at=Math.max(at??0,h.along);passed=Math.max(passed,lastAt(h.along+30))},
  view(t){
   const base={stop:D>0?list[D].name:leg.to,seen};
   if(missed)return{...base,state:'passed'};
   // "Get off here" has no number to go wrong, so it stays until you end the ride or pass the stop.
   if(here&&!stale)return{...base,state:'here'};
   // Before the ride has begun, being off the route only means you aren't at the stop yet.
   if(off>=3)return{...base,state:at===null&&!back?'away':'off'};
   if(t-(ok??since)>(sure?QUIET:30)*1000){unsure();return{...base,state:'lost'}}
   if(!T){if(straight===null)return{...base,state:'finding'};return{...base,state:here?'here':bell?'soon':'far',metres:straight}}
   if(!sure){
    if(hyps?.length>1&&t-hyps[0].born>=8000)return{...base,state:'unsure',choices:D>0?hyps.map(h=>{const k=lastAt(h.along+30);return{along:h.along,stop:list[k].name,number:k}}):[]};
    return{...base,state:'finding'}}
   if(at<=60&&!passed)return{...base,state:'waiting'};
   if(D<1)return{...base,state:bell?'soon':'far',metres:Math.max(0,destAlong-at)};
   const left=bell?1:D-passed;
   return{...base,state:left<=1?'bell':left===2?'ready':'riding',left,next:list[passed+1].name};
  }};
};
}
