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
}
