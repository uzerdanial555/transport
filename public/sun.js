// Where the sun is, and which side of a bus or train it shines on. Worked out on the phone, no network.
{
const D=Math.PI/180,mod=(a,n)=>((a%n)+n)%n;
// Sun direction (degrees clockwise from north) and height above the horizon, good to well under a degree.
Trip.sunAt=(ms,[lat,lng])=>{
 const d=ms/864e5-10957.5,g=(357.529+.98560028*d)*D,q=280.459+.98564736*d,L=(q+1.915*Math.sin(g)+.02*Math.sin(2*g))*D,e=(23.439-3.6e-7*d)*D;
 const ra=Math.atan2(Math.cos(e)*Math.sin(L),Math.cos(L)),dec=Math.asin(Math.sin(e)*Math.sin(L)),h=mod(18.697374558+24.06570982441908*d,24)*15*D+lng*D-ra,f=lat*D;
 return{height:Math.asin(Math.sin(f)*Math.sin(dec)+Math.cos(f)*Math.cos(dec)*Math.cos(h))/D,
  from:mod(Math.atan2(-Math.sin(h),Math.tan(dec)*Math.cos(f)-Math.sin(f)*Math.cos(h))/D,360)};
};
// Underground: all of these lines, and the city stretch of the two older ones.
const under=(l,[lat,lng])=>{const c=String(l.line).slice(0,2).toUpperCase();
 return l.vehicle==='TRAIN'&&(['NE','CC','CE','DT','TE'].includes(c)||c==='EW'&&lng>103.823&&lng<103.867||c==='NS'&&lng>103.82&&lat<1.347)};
// {side:'left'|'right'|'both', low} for someone facing forward, or null when the sun won't matter.
Trip.sunSide=l=>{
 if(l.mode!=='TRANSIT'||l.points.length<2)return null;
 const K=Math.cos(1.35*D),parts=[];let total=0;
 for(let i=1;i<l.points.length;i++){const a=l.points[i-1],b=l.points[i],x=(b[1]-a[1])*K,y=b[0]-a[0],len=Math.hypot(x,y);if(len){parts.push([a,Math.atan2(x,y)/D,len,total]);total+=len}}
 let left=0,right=0,open=0,low=0;
 for(const[p,way,len,done]of parts){
  if(under(l,p))continue;const s=Trip.sunAt(l.departMs+(l.arriveMs-l.departMs)*(done+len/2)/total,p);if(s.height<4)continue;
  open+=len;if(s.height<35)low+=len;
  // Strongest when low and square to the window; almost nothing when overhead or straight ahead.
  const hit=Math.sin((s.from-way)*D)*Math.cos(s.height*D)*len;if(hit>0)right+=hit;else left-=hit}
 const sum=left+right;if(!open||open<total*.15||sum<open*.2)return null;
 return{side:left>sum*.65?'left':right>sum*.65?'right':'both',low:low>open/2};
};
// What to tell someone, given the WMO weather code around that time (undefined when unknown).
Trip.sunTip=(l,code)=>{
 if(code>=3)return'';const s=Trip.sunSide(l);if(!s)return'';
 const other=s.side==='left'?'right':'left',put=t=>code===undefined?'If it’s sunny, '+t:'☀️ '+t[0].toUpperCase()+t.slice(1);
 if(s.side==='both')return put('the sun switches sides on this ride, so neither side stays shady.');
 return l.vehicle==='BUS'?put(`sit on the ${other} for shade, facing forward.`)
  :put(`the sun comes through the ${s.side} windows, facing forward. `+(s.low?`On the ${s.side} bench it’s behind you; on the ${other} bench it’s in your face.`:`The ${other} side is likely cooler.`));
};
}
