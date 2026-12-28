// Station names for the suggestions under the search boxes. Names from LTA's station list (January 2025), plus the stations opened since.
{
const LIST='Admiralty:NS|Aljunied:EW|Ang Mo Kio:NS|Bakau:SK|Bangkit:BP|Bartley:CC|Bayfront:CC DT|Bayshore:TE|Beauty World:DT|Bedok:EW|Bedok North:DT|Bedok Reservoir:DT|Bencoolen:DT|Bendemeer:DT|Bishan:NS CC|Boon Keng:NE|Boon Lay:EW|Botanic Gardens:CC DT|Braddell:NS|Bras Basah:CC|Bright Hill:TE|Buangkok:NE|Bugis:EW DT|Bukit Batok:NS|Bukit Gombak:NS|Bukit Panjang:DT BP|Buona Vista:EW CC|Caldecott:CC TE|Canberra:NS|Cantonment:CC|Cashew:DT|Changi Airport:EW|Cheng Lim:SK|Chinatown:NE DT|Chinese Garden:EW|Choa Chu Kang:NS BP|City Hall:NS EW|Clarke Quay:NE|Clementi:EW|Commonwealth:EW|Compassvale:SK|Coral Edge:PG|Cove:PG|Dakota:CC|Damai:PG|Dhoby Ghaut:NS NE CC|Dover:EW|Downtown:DT|Esplanade:CC|Eunos:EW|Expo:EW DT|Fajar:BP|Farmway:SK|Farrer Park:NE|Farrer Road:CC|Fernvale:SK|Fort Canning:DT|Gardens by the Bay:TE|Geylang Bahru:DT|Great World:TE|Gul Circle:EW|HarbourFront:NE CC|Havelock:TE|Haw Par Villa:CC|Hillview:DT|Holland Village:CC|Hougang:NE|Hume:DT|Jalan Besar:DT|Jelapang:BP|Joo Koon:EW|Jurong East:NS EW|Kadaloor:PG|Kaki Bukit:DT|Kallang:EW|Kangkar:SK|Katong Park:TE|Keat Hong:BP|Kembangan:EW|Kent Ridge:CC|Keppel:CC|Khatib:NS|King Albert Park:DT|Kovan:NE|Kranji:NS|Kupang:SK|Labrador Park:CC|Lakeside:EW|Lavender:EW|Layar:SK|Lentor:TE|Little India:NE DT|Lorong Chuan:CC|MacPherson:CC DT|Marina Bay:NS CC TE|Marina South Pier:NS|Marine Parade:TE|Marine Terrace:TE|Marsiling:NS|Marymount:CC|Mattar:DT|Maxwell:TE|Mayflower:TE|Meridian:PG|Mountbatten:CC|Napier:TE|Newton:NS DT|Nibong:PG|Nicoll Highway:CC|Novena:NS|Oasis:PG|one-north:CC|Orchard:NS TE|Orchard Boulevard:TE|Outram Park:EW NE TE|Pasir Panjang:CC|Pasir Ris:EW|Paya Lebar:EW CC|Pending:BP|Petir:BP|Phoenix:BP|Pioneer:EW|Potong Pasir:NE|Prince Edward Road:CC|Promenade:CC DT|Punggol:NE PG|Punggol Coast:NE|Punggol Point:PG|Queenstown:EW|Raffles Place:NS EW|Ranggung:SK|Redhill:EW|Renjong:SK|Riviera:PG|Rochor:DT|Rumbia:SK|Sam Kee:PG|Samudera:PG|Segar:BP|Sembawang:NS|Sengkang:NE SK|Senja:BP|Serangoon:NE CC|Shenton Way:TE|Siglap:TE|Simei:EW|Sixth Avenue:DT|Somerset:NS|Soo Teck:PG|South View:BP|Springleaf:TE|Stadium:CC|Stevens:DT TE|Sumang:PG|Tai Seng:CC|Tampines:EW DT|Tampines East:DT|Tampines West:DT|Tan Kah Kee:DT|Tanah Merah:EW|Tanjong Katong:TE|Tanjong Pagar:EW|Tanjong Rhu:TE|Teck Lee:PG|Teck Whye:BP|Telok Ayer:DT|Telok Blangah:CC|Thanggam:SK|Tiong Bahru:EW|Toa Payoh:NS|Tongkang:SK|Tuas Crescent:EW|Tuas Link:EW|Tuas West Road:EW|Ubi:DT|Upper Changi:DT|Upper Thomson:TE|Woodlands:NS TE|Woodlands North:TE|Woodlands South:TE|Woodleigh:NE|Yew Tee:NS|Yio Chu Kang:NS|Yishun:NS';
// Announced by LTA for 26 December 2026. They appear from that day.
const SOON='Bedok South:TE|Sungei Bedok:DT TE|Xilin:DT',OPENS=Date.parse('2026-12-26T00:00:00+08:00');
const LRT=['BP','SK','PG'],read=s=>s.split('|').map(x=>{const[name,l]=x.split(':'),lines=l.split(' ');return{label:name+(lines.every(k=>LRT.includes(k))?' LRT':' MRT'),name,lines}});
const now_=read(LIST),soon=read(SOON);
Trip.stations=now=>now>=OPENS?[...now_,...soon]:now_;
// Where each station is, in the order of LIST then SOON, as steps of 0.0001 degrees from 1.2, 103.6. Positions © OpenStreetMap contributors, ODbL.
const AT='2406,2010 1165,2829 1698,2500 1880,3054 1800,1727 1429,2797 826,2597 1128,3423 1411,1759 1240,3302 1346,3183 1366,3325 985,2503 1136,2627 1510,2490 1191,2616 1386,1058 1221,2156 1403,2469 969,2509 1631,2348 1830,2931 999,2563 1490,1496 1589,1519 1785,1623 1066,1903 1374,2398 2432,2296 731,2371 1694,1647 1576,3885 1963,2938 847,2441 1424,1325 1851,1444 930,2526 883,2466 1161,1659 1024,1983 1945,3004 1938,3127 1995,3058 1084,2886 2052,3086 996,2456 1114,1786 795,2528 934,2555 1198,3029 1351,3627 1846,1709 1972,2892 1125,2543 1175,2075 1919,2763 925,2443 792,2679 1215,2720 946,2333 1184,610 654,2216 885,2337 825,1818 1623,1675 1117,1964 1708,2912 1545,1691 1054,2556 1867,1645 1277,782 1332,1423 1995,3165 1351,3084 1115,2713 1839,3022 980,2862 1786,1490 1210,3129 933,1847 705,2307 2174,2330 1349,1833 1602,2850 2252,1620 1982,2812 723,2030 1442,1207 1074,2628 1921,2800 1847,2364 1069,2492 1516,2640 1262,2896 755,2553 714,2628 1037,3071 1066,3151 2326,1741 1486,2395 1268,2833 806,2439 1722,2369 1969,3089 1064,2824 1067,2191 1131,2378 2119,3004 998,2639 1205,2439 2023,3127 996,1874 1031,2314 1032,2239 807,2393 762,1914 1712,3494 1175,2927 1762,1713 1778,1666 1786,1580 1376,974 1314,2690 733,2471 931,2606 2054,3026 2150,3101 2169,3067 946,2060 835,2518 1840,2974 896,2168 1867,2905 1952,3158 1039,2525 1915,3060 2097,3049 2159,3021 1878,1696 2491,2200 1917,2955 1827,1624 1498,2727 775,2509 1096,3300 1432,3534 1311,1972 1003,2391 2053,2973 1803,1453 1982,2179 1029,2754 1200,2258 2085,2986 1354,2882 1542,3441 1560,3547 1457,3385 1259,2073 1272,3466 996,2974 766,2457 973,2735 2128,3066 1767,1536 824,2483 709,2099 1973,2756 861,2270 1326,2471 1894,2858 1212,489 1403,368 1301,396 1299,2992 1419,3615 1546,2328 2364,1872 2483,1857 2267,1938 1392,2708 1975,1474 1818,2449 2294,2350 1164,3491 1204,3573 1287,3649'.split(' ').map(x=>x.split(',').map(Number)).map(([a,b])=>[1.2+a/1e4,103.6+b/1e4]);
// The stations of each line in the order trains call at them, as places in LIST then SOON. The Circle Line is there twice over, because it is a ring.
const RAIL='71 23 24 35 181 84 98 177 0 139 28 183 81 182 2 14 18 169 109 106 112 147 45 36 129 94 95|116 155 145 159 9 78 49 117 1 74 88 22 36 129 161 114 168 131 128 39 26 46 38 71 34 87 16 121 70 60 171 173 172|159 50 31|61 114 33 37 45 91 53 15 122 180 142 83 66 21 140 125 126|45 19 48 124 108 151 104 43 117 93 154 5 142 92 14 99 27 17 54 65 26 111 79 63 115 86 166 61 80 29 123 94 6|124 108 151 104 43 117 93 154 5 142 92 14 99 27 17 54 65 26 111 79 63 115 86 166 61 80 29 123 94 6 124 108 151 104 43 117 93 154 5 142 92 14 99 27 17 54 65 26 111 79 63 115 86 166 61 80 29 123 94 6|45 19 48 124 6 94|25 30 64 67 8 82 146 158 17 152 106 91 134 22 124 6 47 165 33 56 12 68 13 58 100 93 174 73 10 11 157 155 156 175 50 186 185|178 177 179 150 90 102 20 176 27 152 105 113 112 59 62 114 101 143 94 57 162 76 160 96 97 144 7 184 185|35 149 77 164 120 25 119 118 4 51 138 69 141 25|140 40 135 3 75 130 140|140 32 52 85 167 55 89 170 132 140|125 42 103 41 133 72 110 44 125|125 136 163 127 137 107 153 148 125'.split('|').map(l=>l.split(' ').map(Number));
const plain=s=>String(s??'').toLowerCase().replace(/\(.*?\)/g,'').replace(/\b(mrt|lrt|station|stn)\b/g,'').replace(/[^a-z0-9]/g,'');
const metres=(a,b)=>Math.hypot((a[0]-b[0])*110574,(a[1]-b[1])*111290);
// The open station closest to a position: {name: 'Somerset MRT', metres}.
Trip.nearStation=(at,now)=>Trip.stations(now).reduce((best,s,i)=>{const d=metres(AT[i],at);return !best||d<best.metres?{name:s.label,metres:d}:best},null);
// The end of the line as the signs in the station say it. Google can go on naming the old last station after a line has grown.
// Thomson-East Coast Line signs already said Sungei Bedok the evening before it opened. The Downtown Line follows on the day.
const GROWN=[{line:/^TE|thomson/i,was:'bayshore',now:'Sungei Bedok',from:0},{line:/^DT|downtown/i,was:'expo',now:'Sungei Bedok',from:OPENS}];
Trip.towards=(leg,now)=>{
 const end=leg.headsign||'',new_=leg.vehicle==='TRAIN'&&GROWN.find(g=>(g.line.test(leg.line||'')||g.line.test(leg.lineName||''))&&plain(end).replace(/^(te|dt)\d+|(te|dt)\d+$/g,'')===g.was&&now>=g.from);
 return new_?new_.now:end};
// Interchanges where changing lines means going out through the gates and in again (Ministry of Transport, May 2026). Everywhere else you stay inside.
const GATES=['newton','tampines','bukitpanjang'];
// Changing from one train to another at the same station, to ride j: {station, gates}. Null when it isn't that.
Trip.changeTo=(legs,j)=>{
 const next=legs[j],before=legs[j-1]?.mode==='WALK'?legs[j-2]:legs[j-1];
 if(next?.vehicle!=='TRAIN'||before?.vehicle!=='TRAIN'||!plain(next.from)||plain(before.to)!==plain(next.from))return null;
 return{station:next.from,gates:GATES.includes(plain(next.from))}};
// Whether part i is only the walk between two platforms of one station.
Trip.insideWalk=(legs,i)=>legs[i]?.mode==='WALK'&&!!Trip.changeTo(legs,i+1);
// What the direction of a ride is called, for when the route doesn't say: 'Tuas Link'. '' when unsure.
Trip.lineEnd=leg=>{
 // The Circle Line has no last station to name, so it's the next interchange the train reaches after yours.
 if(leg?.vehicle==='TRAIN'&&leg.line==='CC'){
  const all=[...now_,...soon],path=Trip.railStops(leg)?.map(s=>all.findIndex(x=>x.name===s.name));if(!path)return'';
  const[p,b]=path.slice(-2),found=new Set;
  for(const line of RAIL)if(line.every(s=>all[s].lines.includes('CC')))for(const l of[line,[...line].reverse()]){
   const i=l.findIndex((s,i)=>s===b&&l[i-1]===p),x=i<0?undefined:l.slice(i+1).find(s=>all[s].lines.length>1);if(x!==undefined)found.add(all[x].name)}
  // At the end of the line, or where it forks, your own interchange is the name to go by.
  return found.size===1?[...found][0]:all[b].lines.length>1?all[b].name:''}
 const code={CG:'EW'}[leg?.line]??leg?.line;if(leg?.vehicle!=='TRAIN'||!['NS','EW','NE','DT','TE'].includes(code))return'';
 const all=[...now_,...soon],a=all.findIndex(s=>plain(s.name)===plain(leg.from)),b=all.findIndex(s=>plain(s.name)===plain(leg.to)),ends=new Set;if(a<0||b<0||a===b)return'';
 for(const line of RAIL)if(line.every(s=>all[s].lines.includes(code)))for(const l of[line,[...line].reverse()])if(l.includes(a)&&l.indexOf(b)>l.indexOf(a))ends.add(all[l.at(-1)].name);
 return ends.size===1?[...ends][0]:''};
// Which way round the Circle Line a ride goes, as the platforms say it: 'Clockwise', 'Anticlockwise', or '' for other lines and the Dhoby Ghaut branch.
const ROUND=RAIL.filter(l=>l.every(s=>[...now_,...soon][s].lines.includes('CC'))).sort((a,b)=>b.length-a.length)[0];
Trip.ringWay=leg=>{
 const all=[...now_,...soon],path=leg?.line==='CC'&&Trip.railStops(leg)?.map(s=>all.findIndex(x=>x.name===s.name));if(!path)return'';
 const along=(a,b)=>ROUND.some((s,i)=>s===a&&ROUND[i+1]===b);
 for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],on=along(a,b),back=along(b,a);if(on!==back)return on?'Anticlockwise':'Clockwise'}
 return''};
// The direction sign for a train or bus: 'Towards Tuas Link', or 'Clockwise, towards Promenade'.
Trip.signFor=(leg,now)=>{const way=Trip.ringWay(leg),end=Trip.towards(leg,now)||leg.lineName;return way?`${way}, towards ${end}`:`Towards ${end}`};
Trip.addSigns=routes=>{for(const r of routes)for(const l of r.legs)if(l.mode==='TRANSIT'&&!l.headsign)l.headsign=Trip.lineEnd(l);return routes};
// Which exit to leave a station by: the one the walking route goes out through. `list` is that station's [code, lat, lng] rows.
// '' when no exit is near the route, rather than a guess.
Trip.exitFor=(list,path)=>{
 if(!list?.length||!(path?.length>1))return'';
 // Only the start of the walk, sampled every 5 m or so: further on it may pass an exit you never use.
 const near=[path[0]];let gone=0;
 for(let i=1;i<path.length&&gone<350;i++){const a=path[i-1],b=path[i],d=metres(a,b),n=Math.max(1,Math.ceil(d/5));for(let k=1;k<=n;k++)near.push([a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n]);gone+=d}
 const rows=list.map(([code,...at])=>({code,at,off:Math.min(...near.map(p=>metres(p,at))),left:metres(at,path.at(-1))}));
 const best=Math.min(...rows.map(x=>x.off));if(best>60)return'';
 // Exits about as close to the route as each other: the one nearer to where you're going.
 return rows.filter(x=>x.off<=best+15).sort((x,y)=>x.left-y.left)[0].code;
};
// The exit for the walk that is part i of a trip, when it follows a train. `exits` is {STATION NAME: rows}.
Trip.exitAt=(exits,legs,i)=>{
 const walk=legs[i],train=legs[i-1];
 if(walk?.mode!=='WALK'||train?.vehicle!=='TRAIN'||Trip.insideWalk(legs,i))return'';
 return Trip.exitFor(Object.entries(exits??{}).find(([name])=>plain(name)===plain(train.to))?.[1],walk.points);
};
// Every station of a train ride, from where you board to where you get off: [{name, at, along}], or null when it isn't certain.
Trip.railStops=leg=>{
 if(leg?.vehicle!=='TRAIN')return null;
 const all=[...now_,...soon],a=all.findIndex(s=>plain(s.name)===plain(leg.from)),b=all.findIndex(s=>plain(s.name)===plain(leg.to));if(a<0||b<0||a===b)return null;
 const found=new Map();
 for(const line of RAIL)for(const l of[line,[...line].reverse()])l.forEach((s,i)=>{if(s!==a)return;const j=l.indexOf(b,i+1),part=l.slice(i,j+1);if(j>0&&part.indexOf(a,1)<0)found.set(part.join(),part)});
 // Two ways round: the number of stops decides, then the line Google drew.
 const off=l=>leg.points?.length>1?Math.max(...l.map(s=>Math.min(...leg.points.map(p=>metres(p,AT[s]))))):0;
 let fits=[...found.values()];if(leg.stops){const same=fits.filter(l=>l.length-1===leg.stops);fits=same.length?same:fits.filter(l=>Math.abs(l.length-1-leg.stops)<=1)}
 fits.sort((x,y)=>off(x)-off(y));if(!fits.length||fits[1]&&off(fits[1])-off(fits[0])<300)return null;
 let along=0;return fits[0].map((s,k,l)=>({name:all[s].name,at:AT[s],along:along+=k?metres(AT[l[k-1]],AT[s]):0}));
};

const words=s=>s.toLowerCase().replace(/['’]/g,'').split(/[^a-z0-9]+/).filter(Boolean),tight=s=>words(s).join('');
// Fewest typing slips between q and the start of s.
const slips=(q,s)=>{let row=Array.from({length:s.length+1},(_,i)=>i);for(let i=1;i<=q.length;i++){const next=[i];for(let j=1;j<=s.length;j++)next[j]=Math.min(row[j]+1,next[j-1]+1,row[j-1]+(q[i-1]!==s[j-1]));row=next}return Math.min(...row)};
const rank=(q,label)=>{
 const w=words(label),t=w.join('');if(t.startsWith(q))return 0;
 if(w.some((_,i)=>i&&w.slice(i).join('').startsWith(q)&&!/^[ml]rt$/.test(w[i])))return 1;
 if(q.length>1&&w.map(x=>x[0]).join('').startsWith(q))return 2;
 if(q.length>2&&t.replace(/[ml]rt$/,'').includes(q))return 3;
 return q.length>3&&slips(q,t)<=(q.length>6?2:1)?4+slips(q,t):9;
};
// Best matches for what has been typed. mine = the person's own places, listed before stations that match equally well.
// Malls, schools, hospitals, sights and so on, from icons/places.json: [name, lat, lng, how likely 0-3, other names].
Trip.readPlaces=rows=>rows.map(([label,lat,lng,w,also])=>{const names=[label,...(also?also.split('|'):[])];return{label,at:[lat,lng],w,place:true,tight:names.map(tight),words:names.map(words)}});
// Words can come in any order, so "somerset 313" finds 313@somerset.
const rankPlace=(q,typed,p)=>{
 if(p.tight.some(t=>t.startsWith(q)))return 0;
 if(p.words.some(ws=>typed.every(x=>ws.some(w=>w.startsWith(x)))))return 1;
 return q.length>3&&p.tight.some(t=>t.includes(q))?3:9;
};
const findPlaces=(q,typed,places,loose)=>{
 // One letter says too little, and a long number is a postal code or a bus stop.
 if(q.length<2||/^\d{4,}$/.test(q))return[];
 return places.map(x=>({x,r:loose?4+Math.min(...x.tight.map(t=>slips(q,t))):rankPlace(q,typed,x)})).filter(o=>loose?q.length>4&&o.r<=(q.length>6?6:5):o.r<9)
  // A well-known place whose name only contains the word is as good as a lesser one that starts with it.
  .map(o=>({x:o.x,r:loose?o.r:.5+(o.r+(o.x.tight.includes(q)?-.5:o.x.w))/2})).sort((a,b)=>a.r-b.r||a.x.w-b.x.w||a.x.label.length-b.x.label.length);
};
// Streets and HDB blocks, from icons/streets.json: [name, lat, lng, long street, "block north east,..."], where north and east are steps of 0.0001 degrees from the street.
const SHORT={rd:'road',str:'street',ave:'avenue',av:'avenue',dr:'drive',cres:'crescent',ctrl:'central',cl:'close',pl:'place',nth:'north',sth:'south',bt:'bukit',jln:'jalan',jl:'jalan',lor:'lorong',upp:'upper',ter:'terrace',gdn:'garden',gdns:'gardens',pk:'park',tg:'tanjong',kg:'kampong',hts:'heights',mkt:'market',cwealth:'commonwealth',est:'estate',ln:'lane',ctr:'centre',sq:'square',blvd:'boulevard',wk:'walk',lk:'link',ind:'industrial',amk:'ang mo kio',cck:'choa chu kang',tpy:'toa payoh',st:'street'};
const ROAD=/^(road|street|avenue|drive|crescent|close|lane|walk|link|lorong|jalan|terrace|boulevard)$/;
// "ST. GEORGE'S RD" and "Saint George's Road" both become saint georges road.
Trip.streetWords=s=>words(s.replace(/^\s*st\.?\s+(?=[a-z])/i,'saint ')).flatMap(w=>(Object.hasOwn(SHORT,w)?SHORT[w]:w).split(' '));
Trip.readStreets=rows=>rows.map(([label,lat,lng,long,blocks])=>({label,at:lat?[lat,lng]:null,long:!!long,street:true,words:Trip.streetWords(label),blocks:blocks??''}));
const blockOf=(s,no)=>{const m=(','+s.blocks+',').match(new RegExp(','+no+'(?: (-?\\d+) (-?\\d+))?,','i'));return m&&{label:'Blk '+no.toUpperCase()+' '+s.label,street:true,at:m[1]&&s.at?[+(s.at[0]+m[1]/1e4).toFixed(4),+(s.at[1]+m[2]/1e4).toFixed(4)]:null}};
// Whether every word typed starts a word of the street, each one used once. Lower is better, 9 is no match.
const rankStreet=(typed,s,loose)=>{
 const left=[...s.words];let exact=0;
 for(const t of typed){let i=left.indexOf(t);if(i>=0)exact++;else i=left.findIndex(w=>w.startsWith(t)&&(w.length-t.length<2||!/^\d/.test(t)));if(i<0&&loose&&t.length>4)i=left.findIndex(w=>w.length>4&&slips(t,w)<=(t.length>6?2:1));if(i<0)return 9;left.splice(i,1)}
 return (left.length?1:0)+(typed.length-exact)*.2+(s.words[0].startsWith(typed[0])?0:.5)+left.length*.05;
};
const matching=(typed,streets,loose)=>typed.some(t=>/^[a-z]{2}/.test(t))?streets.map(s=>({s,r:rankStreet(typed,s,loose)})).filter(o=>o.r<9).sort((a,b)=>a.r-b.r||a.s.words.length-b.s.words.length):[];
// Streets, and blocks when a number was typed that is a block there: "406 amk ave 10", "blk 406 ang mo kio", "ang mo kio ave 10 blk 406".
const findStreets=(text,streets,loose)=>{
 const typed=Trip.streetWords(text.replace(/\b(blk|block)\.?\s*(?=\d)/gi,'blk ').replace(/#.*$/,'')),said=typed.indexOf('blk'),all=typed.filter(t=>t!=='blk'),isNo=t=>/^\d{1,4}[a-z]?$/.test(t);
 const spots=said>=0?[said]:[...new Set([0,all.length-1])],blocks=[];
 for(const i of spots){const no=all[i];if(!no||!isNo(no))continue;const rest=all.filter((_,k)=>k!==i);if(!rest.length)continue;
  for(const{s,r}of matching(rest,streets,loose)){if(!s.blocks)continue;const b=blockOf(s,no);if(b)blocks.push({x:b,r})}}
 let roads=said>=0&&blocks.length?[]:matching(said>=0?all.filter((_,k)=>k!==said):all,streets,loose);
 // The number may be a house, or a block too new for the list: the street itself is still worth offering.
 if(!blocks.length&&!roads.length&&all.length>1&&isNo(all[0]))roads=matching(all.slice(1),streets,loose);
 roads=roads.map(o=>({x:o.s,r:o.r}));
 blocks.sort((a,b)=>a.r-b.r);return{blocks,roads,sure:blocks.length>0||all.length>1&&all.some(t=>ROAD.test(t))};
};
// Where something picked from the suggestions is, or null: [lat, lng].
Trip.spotOf=(label,places,streets)=>{
 const s=label.trim().toLowerCase(),p=places.find(x=>x.label.toLowerCase()===s);if(p)return p.at;
 const m=s.match(/^blk (\d+[a-z]?) (.+)$/),road=streets.find(x=>x.label.toLowerCase()===(m?m[2]:s));return(m?road&&blockOf(road,m[1])?.at:road?.at)??null;
};
Trip.suggest=(typed,mine,now,most=6,places=[],streets=[])=>{
 const q=tight(typed.replace(/\bstation\s*$/i,''));if(!q)return[];
 const all=[...mine.map(label=>({label,mine:true})),...Trip.stations(now)],seen=new Map();
 for(const x of all){const k=x.label.toLowerCase(),had=seen.get(k);if(had){if(x.lines)had.lines=x.lines}else seen.set(k,{...x})}
 const known=[...seen.values()].map((x,i)=>({x,i,r:rank(q,x.label)})).filter(o=>o.r<9).sort((a,b)=>a.r-b.r||a.i-b.i),typedWords=words(typed);
 let spots=findPlaces(q,typedWords,places).filter(o=>!seen.has(o.x.label.toLowerCase()));
 const look=loose=>{const f=q.length<2||/^\d+$/.test(q)?{blocks:[],roads:[]}:findStreets(typed,streets,loose),taken=new Set([...seen.keys(),...spots.map(o=>o.x.label.toLowerCase())]);return{...f,ways:[...f.blocks,...f.roads].filter(o=>!taken.has(o.x.label.toLowerCase()))}};
 let near=look();const none=()=>!spots.length&&!near.ways.length&&!known.some(o=>o.r<4);
 // Spelling slips are only looked for when nothing matches as typed.
 if(none())spots=findPlaces(q,typedWords,places,true).filter(o=>!seen.has(o.x.label.toLowerCase()));
 if(none())near=look(true);
 const{ways}=near;
 // An address was typed: streets and blocks first, after any place that has every word too.
 if(near.sure&&ways.length){const exact=ways[0].r<.5,own=known.filter(o=>o.r<(o.x.mine?4:1)),named=exact?[]:spots.filter(o=>o.r<1).slice(0,1),lead=[...own,...named].slice(0,2),roads=ways.slice(0,most-lead.length);return[...lead,...roads,...[...known,...spots].filter(o=>!lead.includes(o)&&o.r<4).slice(0,most-lead.length-roads.length)].map(o=>o.x)}
 // Keeps room for at least two places and a street when many stations match.
 const room=most-Math.min(1,ways.length),some=known.slice(0,room-Math.min(2,spots.length)),both=[...some,...spots.slice(0,room-some.length)].sort((a,b)=>a.r-b.r);
 return[...both,...ways.slice(0,most-both.length)].map(o=>o.x);
};
}
