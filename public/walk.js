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

// Where I am on the route's walking parts. `place` is straight to where the walk ends, whatever is in between; `bearing` is along Google's path, or back to it.
Trip.guide=(route,me,to)=>{
 const o=M(me);let best=null;
 route.legs.forEach((leg,i)=>{
  if(leg.mode!=='WALK'||leg.points.length<2||Trip.insideWalk?.(route.legs,i))return;
  const q=leg.points.map(M),cum=[0];for(let j=1;j<q.length;j++)cum.push(cum[j-1]+Math.hypot(q[j][0]-q[j-1][0],q[j][1]-q[j-1][1]));
  for(let j=1;j<q.length;j++){const[x,y]=q[j-1],dx=q[j][0]-x,dy=q[j][1]-y,len=dx*dx+dy*dy,t=len?Math.max(0,Math.min(1,((o[0]-x)*dx+(o[1]-y)*dy)/len)):0,off=Math.hypot(x+t*dx-o[0],y+t*dy-o[1]);
   if(!best||off<best.off-.01)best={leg,i,off,cum,along:cum[j-1]+t*(cum[j]-cum[j-1])}}});
 if(!best)return null;
 const{leg,cum,along,off}=best,total=cum.at(-1),left=total-along,name=route.legs[best.i+1]?.from||to,goal=route.legs[best.i+1]?.fromPoint??leg.points.at(-1),g=M(goal),direct=Math.hypot(g[0]-o[0],g[1]-o[1]),base={name,left,direct,goal,place:Trip.bearing(me,goal)};
 const at=d=>{d=Math.min(total,d);let j=1;while(j<cum.length-1&&cum[j]<d)j++;const f=cum[j]-cum[j-1]?(d-cum[j-1])/(cum[j]-cum[j-1]):0,a=leg.points[j-1],b=leg.points[j];return[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]};
 if(off>300&&direct>300)return{state:'far',off,name};
 if(direct<20||off<=40&&left<20)return{state:'there',name};
 if(off>40)return{...base,state:'off',off,bearing:Trip.bearing(me,at(along))};
 const next=(leg.turns||[]).map(t=>({text:t.text,in:cum[Math.min(t.at,cum.length-1)]-along})).find(t=>t.in>8);
 return{...base,state:'on',next:next||null,bearing:Trip.bearing(me,at(along+25))};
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
 // A route's line can stop short of an interchange's stop, so it is carried on to both ends of the ride.
 const far=(p,q)=>apart(M(p),M(q))>30,path=[...(far(leg.fromPoint,leg.points[0])?[leg.fromPoint]:[]),...leg.points,...(far(leg.toPoint,leg.points.at(-1))?[leg.toPoint]:[])];
 const T=track(path),by=new Map(stops.map(([code,name,road,lat,lng])=>[code,{code,name,road,at:[lat,lng]}]));
 // Where a stop may be at one end of the ride: those with Google's name, else only the nearest.
 const ends=(list,at,name)=>{const near=list.map((s,i)=>({i,s,d:s?apart(M(s.at),M(at)):1/0})).filter(x=>x.d<=60).sort((a,b)=>a.d-b.d),named=near.filter(x=>plain(x.s.name)===plain(name));
  return(named.length?named:near.filter(x=>x.s.code===near[0].s.code)).map(x=>x.i)};
 const found=[];
 for(const codes of routes[no]){
  const all=codes.map(c=>by.get(c)),starts=ends(all,leg.fromPoint,leg.from),finishes=ends(all,leg.toPoint,leg.to);
  for(const i of starts)for(const j of finishes){
   const n=j-i,diff=leg.stops?Math.abs(n-leg.stops):0;if(n<1||diff>2)continue;
   const part=all.slice(i,j+1);if(part.some(s=>!s))continue;
   // Google sometimes draws a bus along a road it doesn't take. When both ends and the count agree with Google, a few stops may be off that line.
   const spots=part.map((s,k)=>k===n?[]:T.places(M(s.at),60,true)),lone=spots.map((x,k)=>k>0&&k<n&&!x.length),sameEnds=plain(part[0].name)===plain(leg.from)&&plain(part[n].name)===plain(leg.to);
   if(lone.some(Boolean)){if(!sameEnds||!leg.stops||diff||lone.filter(Boolean).length>Math.max(1,(n-1)/3))continue;
    lone.forEach((x,k)=>{if(x)spots[k]=T.places(M(part[k].at),300,true)})}
   // Each stop must lie on the path, in order. Yours is the last time the path goes by it.
   const last=T.places(M(part[n].at),60).at(-1);if(!last)continue;
   // A road can pass near a stop on the way out and serve it on the way back, so take the set of places, in order, that fits the stops best overall:
   // close by, and on the left, where buses drive. Many roads are one line on the map for both directions, so distance alone can't tell them apart.
   let rows=[{cost:0,along:-1/0,up:null}];
   for(let k=0;k<=n&&rows.length;k++){const again=k&&part[k].code===part[k-1].code;
    rows=(k===n?[last]:spots[k]).filter(x=>x.along<=last.along+30).flatMap(x=>{
     const up=rows.filter(r=>x.along>=r.along-(again?-50:30)).reduce((a,r)=>!a||r.cost<a.cost?r:a,null);return up?[{cost:up.cost+x.d*x.d+(x.right&&x.d>2?900:0),along:x.along,up}]:[]})}
   const list=[];let r=rows.reduce((a,x)=>!a||x.cost<a.cost?x:a,null);
   for(let k=n;r?.up;k--,r=r.up)list.unshift({...part[k],along:r.along,...(lone[k]&&{astray:true})});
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
 let at=null,sure=false,hyps=null,prev=0,passed=0,seen=null,since=now,ok=null,last=now,off=0,beyond=0,missed=false,here=false,bell=false,back=false,stale=false,straight=null,detour=false;
 const unsure=()=>{sure=false;hyps=null};
 const takes=leg.arriveMs>leg.departMs?(leg.arriveMs-leg.departMs)/1000:leg.seconds||0;
 // moving: when and where this bus was first seen under way. reach: when it should get to your stop.
 let moving=null,reach=null;
 // The planned time for the road left, leaning towards this bus's own pace the further it has gone. Small changes are held back so the time doesn't flicker.
 const pace=t=>{
  if(!takes||!(destAlong>0)||at===null||at<=60)return;
  moving??={t,at};const plan=takes/destAlong,gone=at-moving.at,own=gone>0?Math.min(3*plan,Math.max(plan/2,(t-moving.t)/1000/gone)):plan,w=Math.min(.7,gone/3000);
  const next=t+Math.max(0,destAlong-at)*(plan*(1-w)+own*w)*1000;if(reach===null||Math.abs(next-reach)>4e4)reach=next};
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
  matched:!!match,takes,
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
   detour=list.some(s=>s.astray&&apart(o,M(s.at))<=600);const off100=!T.near(o).some(x=>x.d<=100);off=off100?off+1:0;
   if(off>=3)unsure();
   if(off100)return;
   if(!sure){locate(o,t);if(sure)pace(t);return}
   const places=T.places(o,60),ahead=places.filter(c=>c.along>=at-60&&c.along<=at+25*dt+100);
   if(ahead.length){const min=Math.min(...ahead.map(c=>c.d)),c=ahead.find(c=>c.d<=min+25);ok=t;move(c.along,prev,o,t);prev=c.along;pace(t)}
   else if(places.some(c=>c.along<at&&c.along>=at-300))ok=t;
  },
  // What is known for certain, for when the phone shuts the app. Afterwards it looks again, as after a lock.
  save:()=>({at,passed,seen,bell,here,missed,moving}),
  back(s,t){({at,passed,seen,bell,here,missed,moving=null}=s);reach=null;if(passed>=D)passed=Math.max(0,D-1);prev=at??0;this.resume(t)},
  // A tap on "Which stop did you just pass?".
  pick(along){const h=hyps?.reduce((a,b)=>Math.abs(b.along-along)<Math.abs(a.along-along)?b:a);if(!h)return;sure=true;stale=false;hyps=null;prev=at=Math.max(at??0,h.along);passed=Math.max(passed,lastAt(h.along+30))},
  view(t){
   const base={stop:D>0?list[D].name:leg.to,seen};
   if(missed)return{...base,state:'passed'};
   // "Get off here" has no number to go wrong, so it stays until you end the ride or pass the stop.
   if(here&&!stale)return{...base,state:'here'};
   // Before the ride has begun, being off the route only means you aren't at the stop yet.
   if(off>=3&&!detour)return{...base,state:at===null&&!back?'away':'off'};
   if(t-(ok??since)>(sure?QUIET:30)*1000){unsure();return{...base,state:'lost'}}
   if(!T){if(straight===null)return{...base,state:'finding'};return{...base,state:here?'here':bell?'soon':'far',metres:straight}}
   if(!sure){
    if(hyps?.length>1&&t-hyps[0].born>=8000)return{...base,state:'unsure',choices:D>0?hyps.map(h=>{const k=lastAt(h.along+30);return{along:h.along,stop:list[k].name,number:k}}):[]};
    return{...base,state:'finding'}}
   if(at<=60&&!passed)return{...base,state:'waiting'};
   if(D<1)return{...base,state:bell?'soon':'far',metres:Math.max(0,destAlong-at),reach};
   const left=bell?1:D-passed;
   return{...base,state:left<=1?'bell':left===2?'ready':'riding',left,next:list[passed+1].name,reach};
  }};
};

// ---- On a train. GPS rarely works underground, so the count is an estimate from the trip's own times: it starts when you say the train is leaving,
// and is put right whenever you tap the station you're at, or the phone does find itself at one.
Trip.rail=(leg,list,now)=>{
 const n=list.length-1,took=Math.max(60*n,(leg.arriveMs-leg.departMs)/1000||120*n),dwell=Math.min(30,took/(3*n)),drive=took-dwell*(n-1),total=list[n].along||1;
 // Seconds from leaving the first station until the train stops at each one.
 const arrive=list.map((s,k)=>k?drive*s.along/total+dwell*(k-1):0);
 let start=null,known=0,near=null,self=false,signs=[];
 const at=(k,t)=>{start=t-arrive[k]*1000;known=k;self=false;signs=[]};
 let past=null;
 // Which stretch a position is on, clear of both its stations: {k, part} where part is how far along, or null.
 const stretch=o=>{for(let k=known;k<n;k++){const a=M(list[k].at),b=M(list[k+1].at),v=[b[0]-a[0],b[1]-a[1]],part=((o[0]-a[0])*v[0]+(o[1]-a[1])*v[1])/(v[0]*v[0]+v[1]*v[1]||1);
  if(part>0&&part<1&&apart([a[0]+v[0]*part,a[1]+v[1]*part],o)<=150&&apart(a,o)>200&&apart(b,o)>200)return{k,part}}return null};
 return{
  list,at,
  // Seconds from the doors closing until the train stops where you get off.
  takes:arrive[n],
  // Not on the train after all: back to waiting.
  wait(){start=null;known=0;near=null;self=false;signs=[]},
  save:()=>({start,known,self}),back(s){start=s.start;known=s.known;self=!!s.self},
  fix(me,accuracy,t){
   if(!(accuracy<=100))return;const o=M(me),k=list.findIndex((s,i)=>i>known&&apart(M(s.at),o)<=200);
   // For a forgotten tap, the count can start by itself, but underground a phone can wrongly say you're stations away while you're still in the queue.
   // So it takes two later stations, one after the other, or a sharp location at one for 15 seconds. Being back where you board starts it over.
   if(start===null){
    if(apart(M(list[0].at),o)<=200)signs=[];
    if(k<1)return;
    signs=[...signs.filter(s=>s.k<=k&&t-s.t<=6e5),{k,t,sharp:accuracy<=50}];
    const here=signs.filter(s=>s.k===k&&s.sharp);
    if(signs[0].k<k&&t-signs[0].t>=2e4||here.length>2&&t-here[0].t>=15e3){at(k,t);self=true}
    return}
   // Two fixes in a row at the same station, so one stray fix can't move the count.
   if(k>0&&near===k){at(k,t);near=null}else near=k>0?k:null;
   // Above ground the phone often places you between two stations. Twice in a row, sharply, moves a count that has fallen behind.
   const s=accuracy<=50&&k<0?stretch(o):null;
   if(s&&past===s.k&&this.view(t).at<s.k){start=t-(arrive[s.k]+s.part*(arrive[s.k+1]-arrive[s.k]))*1000;known=s.k;self=false}
   past=s?s.k:null;
  },
  view(t){
   if(start===null)return{state:'board',stop:list[n].name,left:n,at:0};
   let k=known;while(k<n&&(t-start)/1000>=arrive[k+1])k++;
   return{state:k===n?'here':k===n-1?'ready':'riding',stop:list[n].name,left:n-k,at:k,next:list[k+1]?.name,self,reach:start+arrive[n]*1000}}};
};

// ---- A whole trip: which part you're on, so the right panel shows without a tap. Speed comes from several fixes, never one.
Trip.follow=(route,start)=>{
 const legs=route.legs,walk=i=>legs[i]?.mode==='WALK',bus=i=>legs[i]?.vehicle==='BUS';
 const lines=legs.map(l=>track(l.points?.length>1?l.points:[l.fromPoint,l.toPoint].filter(Boolean)));
 const off=(j,o)=>lines[j].near(o).reduce((a,x)=>Math.min(a,x.d),1/0),gap=(p,o)=>p?apart(M(p),o):1/0;
 let leg=0;
 // fixes: the last minute of good ones. n: how many in a row have met each rule.
 let ride=null,rail=null,auto=false,aboard=false,saidHere=false,near=1/0,gapped=false,heard=start.now,fixes=[],n={},first=0,hold=null,left=null,missed=false,kept=null;
 const hit=(k,yes)=>n[k]=yes?(n[k]||0)+1:0;
 // Where you were around a time: the average of a few seconds of fixes, to take the jitter out.
 const spot=end=>{const some=fixes.filter(f=>f.t<=end&&f.t>end-12000);return some.length?{o:[0,1].map(k=>some.reduce((a,f)=>a+f.o[k],0)/some.length),t:some.reduce((a,f)=>a+f.t,0)/some.length,count:some.length}:null};
 const moved=(t,seconds)=>{const last=fixes.findLast(f=>f.t<=t-seconds*1000);if(!last||t-last.t>60000)return null;const a=spot(last.t),b=spot(t);return b&&{a:a.o,b:b.o,speed:apart(a.o,b.o)/Math.max(1,(b.t-a.t)/1000)}};
 const kind=j=>walk(j)?'walk':bus(j)?'bus':'train';
 const enter=(j,t,self,feed=[])=>{
  // Between two platforms of one station there is nothing to follow outdoors, so the next train's panel shows straight away.
  if(Trip.insideWalk?.(legs,j))j++;
  leg=j;n={};first=0;kept=null;near=1/0;saidHere=false;gapped=false;missed=false;auto=self;aboard=!self;ride=null;const list=kind(j)==='train'?Trip.railStops?.(legs[j]):null;rail=list?Trip.rail(legs[j],list,t):null;
  if(bus(j)){ride=Trip.ride(legs[j],start.match?.(j)??null,feed[0]?.t??t);for(const f of feed)ride.fix(f.me,f.accuracy,f.t)}
 };
 const end=()=>ride&&(start.match?.(leg)?.list.at(-1).at??legs[leg].toPoint);
 function switches(o,t){
  const l=legs[leg],next=legs[leg+1],two=fixes.slice(-2);
  // Just off the bus, but now going faster than anyone walks: still aboard, and past your stop.
  if(left){if(t-left.t>90000)left=null;else{const m=moved(t,15);if(hit('aboard',m&&m.speed>5&&apart(m.b,left.stop)>apart(m.a,left.stop))>=2){leg=left.leg;ride=left.ride;left=null;n={};missed=true;auto=false;aboard=true;return}}}
  if(first){first--;
   const only=legs.map((_,j)=>j).filter(j=>j!==leg&&off(j,o)<=40);
   if(hit('start'+only[0],only.length===1&&off(leg,o)>150)>=2)return enter(only[0],t,true,two);
  }
  if(walk(leg)){
   if(next&&!walk(leg+1)&&hit('board',gap(next.fromPoint,o)<=(bus(leg+1)?40:60))>=2)return enter(leg+1,t,true,two);
  }else if(ride){
   const v=ride.view(t).state,stop=end(),now=spot(t);
   saidHere||=v==='here';aboard||=hit('fast',moved(t,20)?.speed>4)>=3;
   // Got on by mistake: walked away from the stop and never went along the ride.
   if(auto&&!aboard&&walk(leg-1)&&hit('back',gap(l.fromPoint,o)>100&&off(leg,o)>60&&!['riding','ready','bell','here','passed'].includes(v))>=3)return enter(leg-1,t,true);
   if(stop&&now){
    const away=apart(now.o,M(stop)),on=lines[leg].near(now.o).reduce((a,x)=>!a||x.d<a.d?x:a,null),short=on?.d<45&&on.along<lines[leg].total-20;
    if(now.count>1)near=Math.min(near,away);
    const m=moved(t,20);
    // On the bus road short of the stop could still be the bus coming in, so there it takes 120 m.
    if(hit('got',saidHere&&!(short&&away<120)&&!missed&&walk(leg+1)&&!['ready','bell','passed'].includes(v)&&m&&m.speed>=.5&&m.speed<=2.2&&away>=40&&away-near>=25)>=3){
     const was={leg,ride,t,stop:M(stop)};enter(leg+1,t,true);left=was;return}
   }
   // The bell and "passed" are never swapped for another panel, unless the phone was locked or silent and you're no longer riding.
   if((v==='bell'||v==='passed'||missed)&&!(gapped&&!(moved(t,20)?.speed>4)))return;
  }else if(next&&walk(leg+1)){
   const there=gap(l.toPoint,o),path=off(leg+1,o),back=gap(l.fromPoint,o);
   // Not while the train is still moving: "get off" must stay up until it stops.
   if(hit('train',(there<=150&&there<back||path<=60&&path<back)&&!(rail&&moved(t,10)?.speed>3))>=2)return enter(leg+1,t,true);
  }
  // Catching up after a lock or a missed switch: far from this part, and on exactly one later one.
  const later=legs.map((_,j)=>j).filter(j=>j>leg&&off(j,o)<=40),only=off(leg,o)>150&&later.length===1?later[0]:null,
   // On foot, a shortcut can run beside the bus's road, so being on a later ride takes more than walking speed.
   to=only!==null&&walk(leg)&&!(walk(only)&&gapped)&&!(moved(t,20)?.speed>2.5)?null:only;
  for(const k in n)if(k.startsWith('to')&&k!=='to'+to)n[k]=0;
  if(to!==null&&hit('to'+to,true)>=3){left=null;enter(to,t,true,fixes.slice(-3))}
 }
 enter(leg,start.now,true);first=3;
 // Carrying on with a trip after the phone shut the app: the same part, and nothing already passed is forgotten.
 const was=start.back;
 if(was&&legs[was.leg]){
  enter(was.leg,start.now,was.auto);aboard=was.aboard;missed=was.missed;gapped=true;
  if(was.rail)rail?.back(was.rail);if(was.ride&&ride){ride.back(was.ride,start.now);kept=was.ride}
 }
 return{
  save:()=>({leg,auto,aboard,missed,rail:rail?.save()??null,ride:ride?(kept?{...kept,...ride.save(),passed:Math.max(kept.passed,ride.save().passed)}:ride.save()):null}),
  get leg(){return leg},get ride(){return ride},get rail(){return rail},
  fix(me,accuracy,t){
   const before=leg;ride?.fix(me,accuracy,t);rail?.fix(me,accuracy,t);left?.ride.fix(me,accuracy,t);
   if(!(accuracy<=50)||t<=fixes.at(-1)?.t)return;
   const o=M(me);gapped||=t-heard>60000;heard=t;fixes=[...fixes.filter(f=>t-f.t<60000),{me,accuracy,t,o}];
   // After a tap, the rider is believed until they've gone 100 m.
   if(hold){hold.o??=o;if(apart(o,hold.o)<100)return;hold=null;n={}}
   switches(o,t);
   if(leg!==before)ride?.view(t);
  },
  resume(t){gapped||=t-heard>60000;ride?.resume(t);left?.ride.resume(t);fixes=[];n={}},
  // The correction button.
  tap(t){
   const b=this.view(t).button;if(!b)return;
   if(b.kind==='still'){leg=left.leg;ride=left.ride;left=null;missed=true;auto=false;aboard=true;n={}}
   else if(b.kind==='board')aboard=true;
   // Being at the stop isn't being on the bus yet.
   else{left=null;enter(b.leg,t,false);aboard=false}
   hold={o:fixes.at(-1)&&t-fixes.at(-1).t<15000?fixes.at(-1).o:null};
  },
  // LTA's stops can arrive after the ride has begun.
  matched(t){if(ride&&!ride.matched&&start.match?.(leg)){const keep=[auto,aboard,missed],had=kept;enter(leg,t,auto);[auto,aboard,missed]=keep;if(had)ride.back(had,t)}},
  view(t){
   let v=ride?.view(t)??null;
   if(v?.state==='here')saidHere=true;
   if(missed)v={...v,state:'passed'};
   // Until the phone has moved faster than walking, it may just be someone walking along the bus road, so no count.
   else if(v&&!aboard&&(v.state==='riding'||v.state==='ready'))v={state:'boarding',stop:v.stop};
   else if(v&&aboard&&(v.state==='waiting'||v.state==='away'))v={state:'aboard',stop:v.stop};
   // Still waiting: you can't get off yet, so the button says you're on. A train has its own button for that.
   const train=rail?.view(t)??null,waiting=bus(leg)&&!aboard&&(!v||['finding','away','waiting','boarding','lost'].includes(v.state));
   const on=legs.findIndex((l,j)=>j>leg&&l.mode!=='WALK');
   const button=waiting?{kind:'board',leg}:train?.state==='board'?null:!walk(leg)?(legs[leg+1]?{kind:'off',leg:leg+1}:null):left&&t-left.t<=90000?{kind:'still',leg:left.leg}:on>=0?{kind:'at',leg:on}:null;
   return{leg,kind:kind(leg),ride:v,rail:train,waiting,change:Trip.changeTo?.(legs,leg)??null,button};
  }};
};
}
