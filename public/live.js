// Turns LTA's live answers into what the page says. No page or network code in here.
{
const MIN=6e4,LOAD={SEA:'seats',SDA:'standing room',LSD:'nearly full'};
const label=l=>(l.vehicle==='BUS'?'Bus ':'')+l.line;
// When you could be at the stop for ride i: leaving now for the first ride, from the ride before it for the others.
const reach=(legs,i,now)=>{let t=now;for(let k=0;k<i;k++)t=legs[k].mode==='TRANSIT'?legs[k].arriveMs:t+legs[k].seconds*1000;return t};

// The rides LTA can say something about, as the server wants them. `leg` is the index in route.legs.
Trip.liveAsk=route=>route.legs.flatMap((l,leg)=>{
 if(l.mode!=='TRANSIT'||!l.line||!l.from)return[];
 if(l.vehicle==='TRAIN')return[{leg,ask:{kind:'train',line:l.line,name:l.from,at:l.departMs}}];
 if(l.vehicle==='BUS'&&l.fromPoint)return[{leg,ask:{kind:'bus',line:l.line,name:l.from,lat:l.fromPoint[0],lng:l.fromPoint[1],headsign:l.headsign}}];
 return[]});

// LTA asks for minutes to be rounded down, with "Arr" under one minute.
Trip.busTimes=(legs,i,bus,now)=>{
 if(!bus)return{state:'unknown',buses:[]};
 const at=reach(legs,i,now),first=!legs.slice(0,i).some(l=>l.mode==='TRANSIT');
 const buses=bus.next.filter(b=>b.at>now-30e3).map(b=>({...b,min:Math.max(0,Math.floor((b.at-now)/MIN)),text:LOAD[b.load]||'',ok:b.at>=at-30e3}));
 const pick=buses.find(b=>b.ok)||null;
 return{state:!buses.length?'none':pick?'ok':first?'missed':'early',buses,pick,mixed:bus.mixed};
};

// How crowded each ride should be. LTA first; usual peak times only where LTA has nothing.
Trip.crowd=(route,rides,now)=>{
 const usual=new Set(Trip.peak(route.legs).rides);
 const rows=route.legs.flatMap((l,i)=>{
  if(l.mode!=='TRANSIT')return[];
  const r=rides?.[i],row={name:label(l),place:l.from,busy:r?.busy?.length?r.busy:null,busyLevel:r?.busyLevel};
  if(l.vehicle==='BUS'){
   const load=r&&Trip.busTimes(route.legs,i,r,now).pick?.load;
   if(load)return[{...row,level:{SEA:'l',SDA:'m',LSD:'h'}[load],source:'live'}];
  }else if(r?.level)return[{...row,level:r.level,source:r.live?'live':'forecast'}];
  return[{...row,level:usual.has(l)?'h':null,source:'usual'}]});
 const real=rows.filter(r=>r.source!=='usual'),has=(list,v)=>list.some(r=>r.level===v);
 const level=has(real,'h')?'h':has(rows,'h')?'likely':has(real,'m')?'m':real.length&&real.length===rows.length?'l':real.length?'part':'off';
 return{level,rows,real:real.length};
};
}
