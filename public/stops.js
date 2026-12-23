// Bus stops: the whole list is fetched once and searched on the phone, so typing and location are never sent anywhere. Only a full postal code is looked up online.
{
globalThis.Trip??={};
const SHORT={station:'stn',mrt:'stn',interchange:'int',terminal:'ter',block:'blk',opposite:'opp',before:'bef',after:'aft',road:'rd',avenue:'ave',street:'st',drive:'dr',crescent:'cres',central:'ctrl',school:'sch',hospital:'hosp'};
const words=s=>String(s).toLowerCase().replace(/['’]/g,'').split(/[^a-z0-9]+/).filter(Boolean);
const obj=([code,name,road,lat,lng])=>({code,name,road,at:[lat,lng]});
Trip.stopLabel=s=>`${s.name} (${s.code})`;
// "53239" and "Bishan Stn (53239)" both mean that stop.
Trip.stopCode=t=>String(t).trim().match(/^(?:.*\()?(\d{5})\)?$/)?.[1]??null;
// "238801", "S238801" and "Singapore 238801" are postal codes.
Trip.postalCode=t=>String(t).trim().match(/^(?:s|singapore)?\s*\(?(\d{6})\)?$/i)?.[1]??null;
Trip.stopBy=(stops,code)=>{const s=stops.find(x=>x[0]===code);return s?obj(s):null};
Trip.findStops=(stops,typed,most=20)=>{
 const t=typed.trim();if(/^\d{2,5}$/.test(t)){const hit=stops.filter(s=>s[0].startsWith(t));if(hit.length)return hit.slice(0,most).map(obj)}
 const q=words(t);if(!q.length||q.join('').length<2)return[];
 const hits=(q,ws)=>ws.some(w=>w.startsWith(q)||w===SHORT[q]);
 return stops.map((s,i)=>{const n=words(s[1]),r=words(s[2]),inName=q.filter(x=>hits(x,n)).length;
   if(!q.every(x=>hits(x,n)||hits(x,r)))return null;
   return{s,i,rank:(q.length-inName)*4+(n[0]?.startsWith(q[0])?0:1)+n.length/20}})
  .filter(Boolean).sort((a,b)=>a.rank-b.rank||a.i-b.i).slice(0,most).map(x=>obj(x.s));
};
Trip.nearStops=(stops,at,most=12,within=1000)=>{
 const k=Math.cos(at[0]*Math.PI/180);
 return stops.map(s=>({...obj(s),m:Math.hypot(s[3]-at[0],(s[4]-at[1])*k)*111195})).filter(s=>s.m<=within).sort((a,b)=>a.m-b.m).slice(0,most);
};
// The buses still to come at a stop, in whole minutes rounded down. One due within the last half minute may still be there.
Trip.comingBuses=(next,now)=>next.filter(b=>b.at>now-3e4).map(b=>({...b,min:Math.max(0,Math.floor((b.at-now)/6e4))}));
Trip.loadWord={SEA:'Seats',SDA:'Standing',LSD:'Nearly full'};
let list=null;
Trip.loadStops=()=>list??=Shell.fetch('/api/stops').then(async r=>{const d=await r.json().catch(()=>({}));if(!r.ok||!Array.isArray(d.stops))throw{code:d.error||'lta_down'};return d.stops},()=>{throw{code:'offline'}}).catch(e=>{list=null;throw e});
}
