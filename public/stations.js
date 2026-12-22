// Station names for the suggestions under the search boxes. Names from LTA's station list (January 2025), plus the stations opened since.
{
const LIST='Admiralty:NS|Aljunied:EW|Ang Mo Kio:NS|Bakau:SK|Bangkit:BP|Bartley:CC|Bayfront:CC DT|Bayshore:TE|Beauty World:DT|Bedok:EW|Bedok North:DT|Bedok Reservoir:DT|Bencoolen:DT|Bendemeer:DT|Bishan:NS CC|Boon Keng:NE|Boon Lay:EW|Botanic Gardens:CC DT|Braddell:NS|Bras Basah:CC|Bright Hill:TE|Buangkok:NE|Bugis:EW DT|Bukit Batok:NS|Bukit Gombak:NS|Bukit Panjang:DT BP|Buona Vista:EW CC|Caldecott:CC TE|Canberra:NS|Cantonment:CC|Cashew:DT|Changi Airport:EW|Cheng Lim:SK|Chinatown:NE DT|Chinese Garden:EW|Choa Chu Kang:NS BP|City Hall:NS EW|Clarke Quay:NE|Clementi:EW|Commonwealth:EW|Compassvale:SK|Coral Edge:PG|Cove:PG|Dakota:CC|Damai:PG|Dhoby Ghaut:NS NE CC|Dover:EW|Downtown:DT|Esplanade:CC|Eunos:EW|Expo:EW DT|Fajar:BP|Farmway:SK|Farrer Park:NE|Farrer Road:CC|Fernvale:SK|Fort Canning:DT|Gardens by the Bay:TE|Geylang Bahru:DT|Great World:TE|Gul Circle:EW|HarbourFront:NE CC|Havelock:TE|Haw Par Villa:CC|Hillview:DT|Holland Village:CC|Hougang:NE|Hume:DT|Jalan Besar:DT|Jelapang:BP|Joo Koon:EW|Jurong East:NS EW|Kadaloor:PG|Kaki Bukit:DT|Kallang:EW|Kangkar:SK|Katong Park:TE|Keat Hong:BP|Kembangan:EW|Kent Ridge:CC|Keppel:CC|Khatib:NS|King Albert Park:DT|Kovan:NE|Kranji:NS|Kupang:SK|Labrador Park:CC|Lakeside:EW|Lavender:EW|Layar:SK|Lentor:TE|Little India:NE DT|Lorong Chuan:CC|MacPherson:CC DT|Marina Bay:NS CC TE|Marina South Pier:NS|Marine Parade:TE|Marine Terrace:TE|Marsiling:NS|Marymount:CC|Mattar:DT|Maxwell:TE|Mayflower:TE|Meridian:PG|Mountbatten:CC|Napier:TE|Newton:NS DT|Nibong:PG|Nicoll Highway:CC|Novena:NS|Oasis:PG|one-north:CC|Orchard:NS TE|Orchard Boulevard:TE|Outram Park:EW NE TE|Pasir Panjang:CC|Pasir Ris:EW|Paya Lebar:EW CC|Pending:BP|Petir:BP|Phoenix:BP|Pioneer:EW|Potong Pasir:NE|Prince Edward Road:CC|Promenade:CC DT|Punggol:NE PG|Punggol Coast:NE|Punggol Point:PG|Queenstown:EW|Raffles Place:NS EW|Ranggung:SK|Redhill:EW|Renjong:SK|Riviera:PG|Rochor:DT|Rumbia:SK|Sam Kee:PG|Samudera:PG|Segar:BP|Sembawang:NS|Sengkang:NE SK|Senja:BP|Serangoon:NE CC|Shenton Way:TE|Siglap:TE|Simei:EW|Sixth Avenue:DT|Somerset:NS|Soo Teck:PG|South View:BP|Springleaf:TE|Stadium:CC|Stevens:DT TE|Sumang:PG|Tai Seng:CC|Tampines:EW DT|Tampines East:DT|Tampines West:DT|Tan Kah Kee:DT|Tanah Merah:EW|Tanjong Katong:TE|Tanjong Pagar:EW|Tanjong Rhu:TE|Teck Lee:PG|Teck Whye:BP|Telok Ayer:DT|Telok Blangah:CC|Thanggam:SK|Tiong Bahru:EW|Toa Payoh:NS|Tongkang:SK|Tuas Crescent:EW|Tuas Link:EW|Tuas West Road:EW|Ubi:DT|Upper Changi:DT|Upper Thomson:TE|Woodlands:NS TE|Woodlands North:TE|Woodlands South:TE|Woodleigh:NE|Yew Tee:NS|Yio Chu Kang:NS|Yishun:NS';
// Announced by LTA for 26 December 2026. They appear from that day.
const SOON='Bedok South:TE|Sungei Bedok:DT TE|Xilin:DT',OPENS=Date.parse('2026-12-26T00:00:00+08:00');
const LRT=['BP','SK','PG'],read=s=>s.split('|').map(x=>{const[name,l]=x.split(':'),lines=l.split(' ');return{label:name+(lines.every(k=>LRT.includes(k))?' LRT':' MRT'),name,lines}});
const now_=read(LIST),soon=read(SOON);
Trip.stations=now=>now>=OPENS?[...now_,...soon]:now_;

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
Trip.suggest=(typed,mine,now,most=6)=>{
 const q=tight(typed.replace(/\bstation\s*$/i,''));if(!q)return[];
 const all=[...mine.map(label=>({label,mine:true})),...Trip.stations(now)],seen=new Map();
 for(const x of all){const k=x.label.toLowerCase(),had=seen.get(k);if(had){if(x.lines)had.lines=x.lines}else seen.set(k,{...x})}
 return[...seen.values()].map((x,i)=>({x,i,r:rank(q,x.label)})).filter(o=>o.r<9).sort((a,b)=>a.r-b.r||a.i-b.i).slice(0,most).map(o=>o.x);
};
}
