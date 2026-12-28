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

// The first bus you can catch and the ones after it, for a route that starts with a bus. Null where that can't be said: a train or another bus comes first, LTA has nothing, or
// the stop has buses in both directions and the next one may not be yours.
// `going`: a trip is under way, so the walk may be partly done. Then it's the next bus due, whether or not you'll make it.
Trip.nextBus=(route,rides,now,going)=>{
 const i=route.legs.findIndex(l=>l.mode==='TRANSIT'),l=route.legs[i];if(l?.vehicle!=='BUS')return null;
 const{pick,mixed,buses}=going?Trip.busTimes(route.legs.slice(i),0,rides?.[i],now):Trip.busTimes(route.legs,i,rides?.[i],now);
 return pick&&!mixed?{line:l.line,min:pick.min,tracked:!!pick.tracked,later:buses.slice(buses.indexOf(pick)+1).map(b=>({min:b.min,tracked:!!b.tracked}))}:null;
};

// Where walking the whole way goes: first (0) if you'd be there no more than 5 minutes after the best ride, counting the wait for a bus, else second (1).
// Second too when the top ride has no live time to compare with. `rides` is LTA's answer for each route's first bus, by its place in `list`. Rain doesn't move it.
Trip.walkPlace=(walk,list,rides,now)=>{
 const times=list.map((r,k)=>{
  const i=r.legs.findIndex(l=>l.mode==='TRANSIT'),l=r.legs[i];if(l.vehicle!=='BUS')return r.arriveMs;
  const{pick,mixed}=Trip.busTimes(r.legs,i,rides?.[k],now);
  return pick&&!mixed?r.arriveMs+pick.at-l.departMs:null});
 if(times[0]===null)return{at:1,sooner:false};
 const best=Math.min(...times.map((t,k)=>t??list[k].arriveMs));
 return{at:walk.arriveMs<=best+5*MIN?0:1,sooner:walk.arriveMs<=best-3*MIN};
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

// ---- Disruptions and late buses
const LINES={EWL:'East-West Line',NSL:'North-South Line',NEL:'North East Line',CCL:'Circle Line',DTL:'Downtown Line',TEL:'Thomson-East Coast Line',BPL:'Bukit Panjang LRT',STL:'Sengkang LRT',PTL:'Punggol LRT'};
const FEED={EW:'EWL',CG:'EWL',NS:'NSL',NE:'NEL',CC:'CCL',CE:'CCL',DT:'DTL',TE:'TEL',BP:'BPL',SE:'STL',SW:'STL',SK:'STL',PE:'PTL',PW:'PTL',PG:'PTL'};
const feedOf=l=>/sengkang/i.test(l.line+l.lineName)?'STL':/punggol/i.test(l.line+l.lineName)?'PTL':FEED[String(l.line).slice(0,2).toUpperCase()];

// LTA's answer -> what to show. `mine` means the chosen trip uses that line; it may not pass the affected stations.
Trip.trainAlerts=(d,route)=>{
 const used=new Set((route?.legs||[]).filter(l=>l.mode==='TRANSIT'&&l.vehicle==='TRAIN').map(feedOf));
 const said=t=>Object.keys(LINES).filter(k=>new RegExp('\\b'+k+'\\b|'+LINES[k].replace(/[- ]/g,'[- ]?'),'i').test(t));
 const items=d.lines.map(x=>({kind:'stop',key:['stop',x.line,x.towards,x.stations.join()].join('|'),mine:used.has(x.line),title:(LINES[x.line]||x.line||'Train')+' disrupted',
  text:[x.stations.length?(x.stations.length>1?`${x.stations[0]} to ${x.stations.at(-1)}`:x.stations[0]):'',x.towards&&(/^both$/i.test(x.towards)?'both directions':'towards '+x.towards)].filter(Boolean).join(', ')+'.'+(x.freeBus?' Free buses are running.':'')+(x.shuttle?' Free shuttle buses are running.':'')}));
 if(d.disrupted&&!items.length)items.push({kind:'stop',key:'stop|unknown',mine:false,title:'Train service disrupted',text:'LTA hasn’t said which line yet.'});
 const notes=d.messages.map(m=>({kind:'note',key:'note|'+m.text,mine:said(m.text).some(k=>used.has(k)),title:'LTA notice',text:m.text}));
 return[...items,...notes].sort((a,b)=>b.mine-a.mine);
};

// LTA has no bus delay feed. A bus counts as late when the first one you can catch, tracked live, comes 5 or more minutes after the plan.
Trip.lateBuses=(route,rides,now)=>route.legs.flatMap((l,i)=>{
 if(l.vehicle!=='BUS'||!rides?.[i])return[];
 const{pick}=Trip.busTimes(route.legs,i,rides[i],now),min=pick?.tracked?Math.floor((pick.at-l.departMs)/MIN):0;
 return min>=5?[{leg:i,min,kind:'bus',key:['bus',l.line,l.from,l.departMs].join('|'),mine:true,title:`Bus ${l.line} is late`,text:`About ${min} min later than planned at ${l.from}.`}]:[]});
}
