{
const $=i=>document.getElementById(i);
const PRESETS=['Bugis MRT','Tampines MRT','NUS MD6','Bishan MRT','Paya Lebar MRT','Woodlands MRT','Changi Airport Terminal 3','Orchard MRT','Raffles Place MRT'];
const store={get(k,d){try{return JSON.parse(localStorage.getItem('trip.'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('trip.'+k,JSON.stringify(v))}catch{}}};
const tf=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Singapore',hour:'2-digit',minute:'2-digit',hour12:false}),hm=t=>tf.format(t);
const mins=s=>{const m=Math.max(1,Math.round(s/60));return m<60?m+' min':Math.floor(m/60)+' h '+(m%60?m%60+' min':'')};
const plural=(n,w)=>n+' '+w+(n===1?'':'s');
const el=(tag,props={},...kids)=>{const e=Object.assign(document.createElement(tag),props);e.append(...kids);return e};
// "Home" also works in the app's other languages, unless a favourite place has that name.
const isHome=s=>/^(my )?(home|house)$/i.test(s.trim())||/^(家|我家|住家|rumah|rumah saya|வீடு|என் வீடு)$/i.test(s.trim())&&!fav(s),nice=s=>isHome(s)?'Home':isMe(s)?'My location':s;
const addr=s=>/^\d{6}$/.test(s)?'Singapore '+s:/singapore/i.test(s)?s:s+', Singapore';
// Favourite places, kept only on this device: [{name, at}], where at is the address to search for.
const favs=()=>{const f=store.get('saved',[]);return Array.isArray(f)?f.filter(x=>x&&typeof x.name==='string'&&typeof x.at==='string'):[]},same=(a,b)=>a.trim().toLowerCase()===b.trim().toLowerCase(),fav=s=>favs().find(x=>same(x.name,s));
// A bus stop, typed as 53239 or picked as "Bishan Stn (53239)", is sent as its exact position.
let stops=null;const getStops=()=>Trip.loadStops().then(d=>stops=d,()=>null);
const stopAt=async s=>{const code=Trip.stopCode(s);if(!code)return null;if(!stops)await getStops();const x=stops&&Trip.stopBy(stops,code);return x&&{lat:x.at[0],lng:x.at[1]}};
// Malls, schools and other places to suggest. The list is fetched when a box is first used, and a place picked from it is sent as its exact position.
let spots=null,roads=[],asked=null;
const list=u=>fetch(u).then(r=>r.ok?r.json():Promise.reject());
const getSpots=()=>asked??=Promise.allSettled([list('/icons/places.json').then(d=>Trip.readPlaces(d.places)),list('/icons/streets.json').then(d=>Trip.readStreets(d.streets))]).then(([p,s])=>{if(s.value)roads=s.value;if(p.value||s.value)spots=p.value??[];if(!p.value||!s.value)asked=null});
const spotAt=async s=>{if(isHome(s)||/^[\s\d]*$/.test(s))return null;if(!spots)await Promise.race([getSpots(),new Promise(r=>setTimeout(r,2500))]);const x=Trip.spotOf(s,spots??[],roads);return x?{lat:x[0],lng:x[1]}:null};
const place=async s=>{if(isMe(s))return locate();const t=isHome(s)?store.get('home',''):fav(s)?.at??s;return(!fav(s)&&await stopAt(s))||await spotAt(t)||{text:addr(t)}};
let run=0,state=null;

// ---- Routes: this site's own server, which holds the Google key.
const FIX={
 no_key:'The server has no Google Maps key yet. Add GOOGLE_MAPS_API_KEY in Vercel, then redeploy.',
 key_refused:'Google refused the key. Check that the Routes API is on and the key is allowed to use it.',
 key_api_off:'The Routes API is switched off for your Google project. Turn it on in Google Cloud, wait a few minutes, then try again.',
 key_billing:'Google needs billing set up on your project before the Routes API will work.',
 key_invalid:'Google says the key isn’t valid. Copy it again into GOOGLE_MAPS_API_KEY in Vercel, then redeploy.',
 key_blocked:'The key isn’t allowed to use the Routes API. In Google Cloud, add Routes API to the key’s API restrictions.',
 key_site_limit:'The key is limited to certain websites or addresses. In Google Cloud, set its application restrictions to None.',
 busy:'That’s a lot of searches in a short time. Wait about 10 minutes, then try again.',
 quota:'Today’s Google Maps limit is used up. Try again later.',
 not_found:'Google couldn’t find one of those places. Check the spelling, or try a postal code.',
 bad_place:'One of those places can’t be used. It must be in Singapore.',
 google_down:'Google Maps didn’t answer. Try again in a moment.',
 offline:'You seem to be offline. Connect, then try again.',
 loc_denied:'Location is turned off for this app. Allow it in your browser or phone settings, or type a place.',
 loc_failed:'Couldn’t find where you are. Try again, or type a place.',
 loc_away:'You seem to be outside Singapore, so type a place instead.'};
const explain=e=>FIX[e?.code]||'Something went wrong. Try again in a moment.';

async function ask(path,body){
 let r;try{r=await Shell.fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-App-Passcode':encodeURIComponent(store.get('pass',''))},body:JSON.stringify(body)})}catch{throw{code:'offline'}}
 let d={};try{d=await r.json()}catch{if(r.ok)throw{code:'offline'}}
 if(!r.ok)throw{code:r.status===429?'busy':d.error||'google_down'};
 return d;
}

// ---- Live location. Asked for only when "My location" is used.
let me=null,watching=null;
const isMe=s=>/^(my location|我的位置|lokasi saya|என் இடம்)$/i.test(s.trim()),own=t=>isMe(t)||isHome(t)?Shell.t(t):t;
function locate(){return new Promise((ok,no)=>{
 if(!navigator.geolocation)return no({code:'loc_failed'});
 navigator.geolocation.getCurrentPosition(p=>{seen(p);follow();
  me[0]>1.15&&me[0]<1.48&&me[1]>103.59&&me[1]<104.1?ok({lat:me[0],lng:me[1]}):no({code:'loc_away'})},
  e=>no({code:e.code===1?'loc_denied':'loc_failed'}),{enableHighAccuracy:true,timeout:12000,maximumAge:20000})})}
function seen(p){me=[p.coords.latitude,p.coords.longitude];map.me(me,p.coords.accuracy);course(p.coords);guide()}
// A trip has its own watch, so this one stops while a trip runs.
function follow(){if(trip||watching!==null)return;watching=navigator.geolocation.watchPosition(seen,()=>{},{enableHighAccuracy:true,maximumAge:10000})}
function unfollow(){if(watching!==null)navigator.geolocation.clearWatch(watching);watching=null}

// ---- Weather. Points are rounded to about 1 km, so an exact address is never sent.
// Open-Meteo's hourly figures cover the hour BEFORE each timestamp, so each one is moved back an hour.
async function weather(points){
 const at=i=>points.map(p=>p.point[i].toFixed(2)).join(',');
 try{
  const r=await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${at(0)}&longitude=${at(1)}&current=precipitation,temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,is_day,wind_speed_10m,wind_direction_10m&hourly=precipitation,precipitation_probability,temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,is_day,wind_speed_10m,wind_direction_10m&forecast_hours=14&timeformat=unixtime&timezone=GMT`,{signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw 0;const d=[].concat(await r.json());
  return{failed:'',places:points.map((p,i)=>Trip.openMeteo(p.name,d[i]))};
 }catch{return{failed:'the weather service didn’t answer.',places:points.map(p=>({name:p.name,current:null,forecasts:null}))}}
}

// NEA's readings for the whole island: one copy is shared by everyone (api/nea.js), and NEA is asked directly only for what that copy lacks. No location is sent.
let shared={until:0};
function copy(){
 if(Date.now()>=shared.until){const c=shared={until:Date.now()+24e4};c.got=Shell.fetch('/api/nea',{},10000).then(r=>r.ok?r.json():null).catch(()=>null).then(d=>{if(!d)c.until=0;return d})}
 return shared.got}
const nea1=async k=>(await copy())?.[k]||fetch('https://api-open.data.gov.sg/v2/real-time/api/'+k,{signal:AbortSignal.timeout(10000)}).then(r=>{if(!r.ok)throw 0;return r.json()});
const air=()=>nea1('pm25').catch(()=>null);
// The wind stations, for the little sky picture.
async function breeze(){try{const[a,b]=await Promise.all(['wind-direction','wind-speed'].map(nea1));return Trip.winds(a,b,Date.now())}catch{return null}}
const skymap=Trip.skyMap();
const haze=v=>v>250?'Very hazy. Keep time outdoors to a minimum. ':v>150?'Hazy. Cut down on time outdoors. ':v>55?'A bit hazy. Go easy on hard exercise outdoors. ':'';

// ---- Before a trip is chosen: NEA's wind and PM2.5 for all of Singapore, with the sun and moon. Read again every 10 minutes while it shows.
const nea={wind:undefined,air:undefined,asked:{}};
// One reading is shared by this card and the trip's weather, because NEA stops answering when asked too often. A failed one is tried again after a minute.
function reading(k,get){const c=nea.asked[k];if(c&&Date.now()<c.until)return c.got;const n=nea.asked[k]={until:Date.now()+6e5};return n.got=get().then(d=>{if(!d)n.until=Date.now()+6e4;return nea[k]=d})}
function island(){
 if(state)return;const now=Date.now(),{wind,air:d}=nea,pm=d&&Trip.pmIsland(d,now);
 if(skymap.el.parentElement!==$('island'))$('island').append(skymap.el);
 skymap.show({winds:wind,now,ends:[],note:wind?'':wind===undefined?'Checking the wind…':'Couldn’t get the wind right now.'});
 if(wind)skymap.el.lastChild.append(` NEA wind stations at ${hm(wind.at)}.`);
 $('islandair').replaceChildren(...d===undefined?[]:!pm?[el('p',{className:'air-note',textContent:'Couldn’t get NEA’s PM2.5 reading right now.'})]:[
  el('ul',{className:'air'},el('li',{className:pm.colour},el('strong',{textContent:`PM2.5 ${pm.low===pm.high?pm.high:pm.low+' to '+pm.high} ${pm.word}`}),pm.low===pm.high?' across Singapore':`, highest in the ${pm.region==='central'?'central area':pm.region}`)),
  el('p',{className:'air-note',textContent:haze(pm.high)+'NEA reading at '+hm(pm.at)+'. Search a route for the weather on your trip.'})]);
}
function getNea(){if(state||document.hidden)return;reading('wind',breeze).then(island);reading('air',air).then(island)}

// ---- Live LTA data for the chosen route: refreshed every 30 seconds while the page is open, for up to 20 minutes.
const LTA={no_lta_key:'Live bus times and crowd levels are off. Add LTA_ACCOUNT_KEY in Vercel, then redeploy.',lta_key_refused:'LTA refused the key. Check LTA_ACCOUNT_KEY in Vercel, then redeploy.',offline:'You seem to be offline, so there is no live LTA data.'};
async function getLive(){
 const s=state,sel=s?.sel;if(!s)return;const r=s.list[sel],want=Trip.liveAsk(r);
 if(!want.length||s.asking===sel)return;s.asking=sel;
 let got;try{const d=await ask('/api/live',{rides:want.map(w=>w.ask)});got={at:Date.now(),rides:Object.fromEntries(want.map((w,i)=>[w.leg,d.rides?.[i]??null]))}}
 catch(e){got={error:e?.code||'lta_down'}}
 if(s.asking===sel)s.asking=null;
 if(state!==s||s.sel!==sel)return;
 // A failed refresh keeps the last answer for two minutes; its times still count down.
 if(got.error&&s.live?.rides&&Date.now()-s.live.at<12e4)return;
 s.live=got;if(got.rides)(s.seen??={})[sel]=got;live();if(trip)paint();
}
// Crowds for the routes you haven't chosen, so they can be compared. Looked up together, at most every five minutes, as LTA's levels change slowly.
async function getCrowds(){
 const s=state;if(!s||trip||s.counting||Date.now()-(s.counted??0)<3e5)return;
 const want=[],where=[];
 s.list.forEach((r,i)=>{if(i!==s.sel)for(const w of Trip.liveAsk(r)){let k=want.findIndex(x=>JSON.stringify(x)===JSON.stringify(w.ask));if(k<0)k=want.push(w.ask)-1;where.push([i,w.leg,k])}});
 if(!want.length)return;s.counting=true;const rides=[];
 try{for(let k=0;k<want.length;k+=8)rides.push(...(await ask('/api/live',{rides:want.slice(k,k+8)})).rides)}catch{}
 s.counting=false;s.counted=Date.now();const got={};if(rides.length)for(const[i,leg,k]of where)((got[i]??={at:s.counted,rides:{}}).rides)[leg]=rides[k]??null;
 s.seen={...s.seen,...got};if(state===s)labels();
}
const canRefresh=()=>state&&(!document.hidden||notifyOn())&&(Date.now()-state.now<20*6e4||busWait()||nextBusLeg()>=0)&&!['no_lta_key','lta_key_refused'].includes(state.live?.error);
setInterval(()=>{if(canRefresh()){getLive();getCrowds()}else if(state)live();labels();getNea()},30000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;getNea();labels();if(canRefresh()){getLive();getCrowds()}if(Date.now()-trains.at>45e3)getAlerts()});

// ---- Alerts: train disruptions, checked every minute, and late buses on the chosen trip.
let trains={at:0,data:null,error:null},shown=null;
async function getAlerts(){
 if(document.hidden&&!notifyOn())return;
 try{trains={at:Date.now(),data:await ask('/api/alerts',{}),error:null}}
 catch(e){const old=trains.data&&Date.now()-trains.at<3e5;trains=old?trains:{at:Date.now(),data:null,error:e?.code||'lta_down'}}
 alerts();
}
// A plan whose leaving time has passed can't say how late a bus is, unless a trip is under way.
const expired=(r,now)=>!trip&&now>r.leaveMs+60000;
function alerts(){
 const r=state?.list[state.sel],L=state?.live,now=Date.now(),box=$('alerts'),d=trains.data;
 const late=r&&!expired(r,now)&&L?.rides&&now-L.at<=12e4?Trip.lateBuses(r,L.rides,now):[],train=d?Trip.trainAlerts(d,r):[];
 // Only major disruptions go on top. Smaller notices and late buses go on the route cards they affect.
 const top=d?.disrupted?train:[];
 // With no passcode yet there is nothing to say: the first search asks for it.
 $('alertsat').textContent=d?(d.disrupted?'':'No major train disruptions reported by LTA. ')+'Train alerts checked at '+hm(trains.at)+'.':!trains.error||trains.error==='passcode'?'':LTA[trains.error]||'Couldn’t check for train disruptions right now.';
 const key=JSON.stringify(top.map(x=>[x.key,x.mine,x.text]));
 if(key!==shown){shown=key;box.hidden=!top.length;
  box.replaceChildren(...top.map(x=>el('div',{className:'alert'+(x.kind==='stop'?' stop':'')},el('strong',{textContent:x.title}),el('p',{textContent:x.text}),...(x.mine&&x.kind!=='bus'?[el('p',{className:'mine',textContent:'Your chosen trip uses this line.'})]:[]))))}
 cardNotes(late);
 tell([...train,...late]);
}
function cardNotes(late){
 const d=trains.data,minor=d&&!d.disrupted,attached=new Set();
 state?.list.forEach((r,i)=>{
  const b=$('opts').children[i];if(!b)return;
  const mine=i===state.sel,notes=minor?Trip.trainAlerts(d,r).filter(x=>x.mine):[],lines=[];
  notes.forEach(x=>{attached.add(x.key);lines.push(mine?[x.title,x.text]:['Train notice'])});
  if(mine)late.forEach(x=>lines.push([x.title,x.text]));
  const key=JSON.stringify(lines);let p=b.querySelector('.warn');
  if((p?.dataset.key??'[]')===key)return;
  p?.remove();if(!lines.length)return;
  p=el('span',{className:'warn'},...lines.map(([title,text])=>el('span',{},...(title?[el('strong',{textContent:title})]:[]),...(text?[el('span',{textContent:text})]:[]))));
  p.dataset.key=key;b.append(p)});
 // A notice about no route shown here, or before any search, sits quietly under the check time.
 const rest=minor?Trip.trainAlerts(d,null).filter(x=>!attached.has(x.key)):[],key=JSON.stringify(rest.map(x=>x.text)),box=$('alertnotes');
 if(box.dataset.key!==key){box.dataset.key=key;box.replaceChildren(...rest.map(x=>el('p',{className:'note'},el('strong',{textContent:x.title}),' ',el('span',{textContent:x.text}))))}
}
setInterval(getAlerts,60000);

// ---- Phone and computer notifications, each alert once. They need this page to be open or recently open.
const canNotify='Notification'in window&&'serviceWorker'in navigator;
function notifyOn(){return canNotify&&Notification.permission==='granted'&&store.get('notify',false)}
async function tell(items){
 const told=store.get('told',[]),fresh=items.filter(x=>!told.includes(x.key));if(!fresh.length)return;
 if(!notifyOn())return;
 store.set('told',[...fresh.map(x=>x.key),...told].slice(0,60));
 // The page already shows it when it is in front of you.
 if(!document.hidden)return;
 const reg=await navigator.serviceWorker.getRegistration();
 for(const x of fresh)reg?.showNotification(Shell.t(x.title),{body:Shell.t(x.text),tag:x.key,icon:'/icons/icon-192.png',badge:'/icons/icon-192.png'}).catch(()=>{});
}
// The stop alert needs this device's push address, and a server that has been set up to send it.
let pushKey=null;
const headers=()=>({'Content-Type':'application/json','X-App-Passcode':encodeURIComponent(store.get('pass',''))});
const askKey=()=>Shell.fetch('/api/remind',{headers:headers()}).then(r=>r.ok?r.json():null).then(d=>{pushKey=d?.key??null}).catch(()=>{});
async function pushSub(){
 if(!notifyOn()||!pushKey)return null;
 const reg=await navigator.serviceWorker.ready,had=await reg.pushManager?.getSubscription();
 return had??await reg.pushManager?.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(atob(pushKey.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))})??null;
}
// iPhones only allow signing up inside a tap, so it's done on the taps that start a ride.
const readyPush=()=>{pushSub().catch(()=>{})};
const reminder=Trip.reminder({load:()=>store.get('remind',null),save:x=>store.set('remind',x),
 book:async seconds=>{const sub=await pushSub();if(!sub)return null;const r=await Shell.fetch('/api/remind',{method:'POST',headers:headers(),body:JSON.stringify({endpoint:sub.endpoint,seconds})});return r.ok?r.json():null},
 cancel:t=>{Shell.fetch('/api/remind',{method:'DELETE',headers:headers(),body:JSON.stringify(t),keepalive:true}).catch(()=>{})},
 // What the banner will say, kept where the service worker can read it.
 note:async words=>{const c=await caches.open('data-1');await(words?c.put('/__remind',new Response(JSON.stringify(words))):c.delete('/__remind'))}});
// Books, moves or drops the alert as the ride goes, and says on the card what to expect.
function remind(v,legs,then){
 const r=v.ride,rail=v.rail,now=Date.now(),b=reminder.booked;
 // Waiting again, past the stop or on to the next part: the old alert no longer fits.
 if(b&&(v.leg>b.leg||b.leg===v.leg&&(['away','waiting','boarding','passed','off'].includes(r?.state)||rail?.state==='board')))reminder.drop();
 const takes=r?trip.f.ride?.takes:trip.f.rail?.takes,stop=r?.stop??rail?.stop;
 const riding=r?['aboard','riding','far','ready','soon'].includes(r.state):['riding','ready'].includes(rail?.state);
 const reach=r?.state==='aboard'?now+takes*1000:(r??rail)?.reach;
 if(notifyOn()&&pushKey&&!trip.denied&&riding&&takes&&reach&&stop){
  const stops=r?(state.match[v.leg]?.list.length??0)-1:trip.f.rail.list.length-1;
  reminder.want(v.leg,v.leg+'|'+stop,Trip.remindAt(reach,takes,stops>0?stops:takes/120),{title:Shell.t(`Almost at ${stop}`),body:Shell.t(['Check your stop.',then].filter(Boolean).join(' '))},now).catch(()=>{});
 }
 const set=reminder.booked;
 return set?.id&&set.leg===v.leg&&set.at>now?`Stop alert set for about ${hm(set.at)}.`:riding&&pushKey&&!notifyOn()?'Turn on alerts to be told with the phone locked.':'';
}
function notifyLabel(){$('notify').textContent=notifyOn()?'Turn off alerts':'Turn on alerts'}
$('notify').onclick=async()=>{
 if(!canNotify){say('This browser can’t show alerts. On iPhone, add the app to your Home Screen first, then turn them on there.');return}
 if(notifyOn()){store.set('notify',false);reminder.drop();notifyLabel();say('Alerts are off.');return}
 const p=await Notification.requestPermission();
 if(p!=='granted'){say('Alerts are blocked. Allow notifications for this app in your browser or phone settings, then try again.');return}
 store.set('notify',true);notifyLabel();await askKey();readyPush();
 say(pushKey?'Alerts are on for your stop, train disruptions and late buses on your trip. Your stop alert arrives even with the app closed.':'Alerts are on for train disruptions and late buses on your trip. They work while the app is open or in the background, not after it is closed.');
 const reg=await navigator.serviceWorker.getRegistration();reg?.showNotification(Shell.t('Alerts are on'),{body:Shell.t('This is what an alert looks like.'),tag:'test',icon:'/icons/icon-192.png'}).catch(()=>{});
};

const busChip=(x,next)=>el('span',{className:'bus'+(next?' next':'')+(x.load?' '+x.load:''),textContent:(x.min?x.min+' min':'Arriving')+(x.text?', '+x.text:'')+(x.tracked?'':', timetable')},Trip.deckIcon(x.deck));

function live(){
 const r=state.list[state.sel],L=state.live,now=Date.now(),stale=L?.rides&&now-L.at>12e4;
 r.legs.forEach((l,i)=>{
  const box=state.boxes?.[i];if(!box||l.vehicle!=='BUS')return;
  if(!L){box.replaceChildren('Checking live bus times…');return}
  if(L.error){box.replaceChildren(LTA[L.error]?'No live bus times':'Live bus times aren’t available right now');return}
  if(stale){box.replaceChildren('Live times are out of date. Tap Check again.');return}
  const b=Trip.busTimes(r.legs,i,L.rides[i],now);
  if(b.state==='unknown'||b.state==='none'){box.replaceChildren(b.state==='none'?'LTA has no live estimate for this bus right now':'No live times for this stop');return}
  const late=!expired(r,now)&&Trip.lateBuses(r,L.rides,now).find(x=>x.leg===i);
  box.replaceChildren(el('b',{textContent:'Live '}),...b.buses.map(x=>busChip(x,x===b.pick)),
   el('small',{textContent:[late&&`About ${late.min} min later than planned.`,{ok:'The outlined bus is the first you can catch.',missed:'These leave before you can walk there.',early:'You reach this stop after these buses. Check again closer to the time.'}[b.state],b.mixed&&'This stop has buses in both directions, so check the sign.','As of '+hm(L.at)+'.'].filter(Boolean).join(' ')}),b.buses.some(x=>x.deck)?Trip.deckKey():'')});
 labels();alerts();
}

function say(t){$('msg').textContent=t;$('msg').hidden=!t}
function busy(b){for(const i of['go','again'])$(i).disabled=b;$('go').textContent=b?'Checking…':'Find route'}

// Where the walk-all-the-way card goes, decided once. Neither answer is waited on for long, and haze puts it second.
async function placeWalk(walk,list,now){
 const soon=p=>Promise.race([p,new Promise(ok=>setTimeout(ok,3000))]).catch(()=>null);
 const buses=list.flatMap((r,k)=>{const i=r.legs.findIndex(l=>l.mode==='TRANSIT'),w=Trip.liveAsk(r).find(w=>w.leg===i);return w?.ask.kind==='bus'?[{k,ask:w.ask}]:[]}).slice(0,8);
 const[d,pm]=await Promise.all([buses.length?soon(ask('/api/live',{rides:buses.map(b=>b.ask)})):null,soon(reading('air',air))]);
 const p=Trip.walkPlace(walk,list,Object.fromEntries(buses.map((b,j)=>[b.k,d?.rides?.[j]])),now),hazy=Trip.pmAt(pm,walk.legs[0].points[0],now)?.value>55;
 return{route:{...walk,sooner:p.sooner},at:hazy?1:p.at};
}

async function search(){
 const from=$('from').value.trim(),to=$('to').value.trim();if(!from||!to){say(from?'Where are you going?':'Where are you starting from? Type a place, or tap My location.');pick(from?'to':'from');$(active).focus();return}
 if((isHome(from)||isHome(to))&&!store.get('home','')){say('');askFor('home');return}
 const mine=++run;reminder.drop();endTrip();$('setup').hidden=true;busy(true);$('out').hidden=true;state=null;island();getNea();say('Finding routes to '+nice(to)+'…');
 try{
  const A=await place(from),B=await place(to);if(mine!==run)return;
  const d=await ask('/api/route',{from:A,to:B}),now=Date.now(),r=Trip.rank(Trip.addSigns(Trip.normaliseRoutes(d,now)));if(mine!==run)return;
  if(!r.top){say('No public transport route found to “'+to+'” right now. Check the spelling, or try a postal code. Services may also have stopped for the night.');return}
  const list=[r.top,r.fastest,...r.others].filter(Boolean);
  if(r.walk){const w=await placeWalk(r.walk,list,now);if(mine!==run)return;list.splice(w.at,0,w.route)}
  state={from,to:nice(to),toRaw:to,now,list,fastest:r.fastest,sel:0,wx:null,live:null,asking:null,boxes:[]};
  store.set('recent',[from,to].filter(x=>!isHome(x)&&!isMe(x)&&!fav(x)&&x!==store.get('home','')).concat(store.get('recent',[])).filter((x,i,a)=>a.indexOf(x)===i).slice(0,12));chips();
  say('');$('out').hidden=false;render();busy(false);getLive();getCrowds();
  const pts=list[0].legs.flatMap(l=>l.points),s=state;
  const ends=pts.length?[{name:'start',point:pts[0]},{name:'destination',point:pts.at(-1)}]:[];
  reading('wind',breeze).then(d=>{if(state===s){s.breeze=d;rain()}});
  if(ends.length)reading('air',air).then(d=>{if(state===s){s.air=ends.map(e=>Trip.pmAt(d,e.point,Date.now()));rain()}});
  const wx=ends.length?await weather(ends):{failed:'The route has no map points.',places:[]};
  if(state===s){s.wx=wx;rain();labels()}
 }catch(e){if(mine===run){state=null;$('out').hidden=true;if(e?.code==='passcode'){say('');askFor('pass')}else say('Couldn’t get routes. '+explain(e))}}
 finally{if(mine===run){busy(false);keepTab()}}
}

const lum=h=>{const c=[1,3,5].map(i=>{const v=parseInt(h.slice(i,i+2),16)/255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*c[0]+.7152*c[1]+.0722*c[2]};
const col=l=>l.color||'#5b5f66';
const ink=l=>lum(col(l))>.18?'#000':'#fff';
const pill=l=>{const p=el('span',{className:'pill',textContent:(l.vehicle==='BUS'?'Bus ':'')+l.line});p.style.background=col(l);p.style.color=ink(l);return p};
const rides=r=>r.legs.filter(l=>l.mode==='TRANSIT');
// Where every station's exits are, fetched once, the first time a route has a train.
let exits=null,exitsAsked=false;
function getExits(){if(exitsAsked||!state.list.some(r=>r.legs.some(l=>l.vehicle==='TRAIN')))return;exitsAsked=true;
 Shell.fetch('/icons/exits.json').then(r=>r.ok?r.json():Promise.reject()).then(d=>{exits=d;if(state)render()},()=>{exitsAsked=false})}
const leaveBy=(legs,i)=>{const x=Trip.exitAt(exits,legs,i);return x?'Leave by '+x:''};

function render(){
 const {list,sel,fastest,to}=state,r=list[sel];age();getExits();
 $('opts').replaceChildren(...list.map((x,i)=>{
  const t=rides(x),pills=el('span',{className:'line'},...(t.length?t.map(pill):['Walk']));
  const tag=[i===0&&'Best match',x===fastest&&'Fastest',x.sooner&&'Arrives sooner'].filter(Boolean).join(', ');
  const b=el('button',{type:'button',className:'opt'},pills,el('b',{textContent:mins(x.durationS)}),
   el('small',{textContent:[tag,t.length?(x.changes?plural(x.changes,'change'):'No changes'):'',`${hm(x.leaveMs)} to ${hm(x.arriveMs)}`,mins(x.walkS)+' walking'].filter(Boolean).join(' · ')}));
  b.setAttribute('aria-pressed',i===sel);b.onclick=()=>{if(state.sel!==i){reminder.drop();endTrip();state.sel=i;state.live=null}render();getLive();$('opts').children[i].focus()};return b}));
 let t=r.leaveMs;state.boxes=[];state.suns=[];state.onboard=[];state.match={};
 const rows=r.legs.map((l,i)=>{
  const walk=l.mode==='WALK',at=walk?t:l.departMs;t=walk?t+l.seconds*1000:l.arriveMs;
  const next=r.legs[i+1],box=el('div');
  if(Trip.insideWalk(r.legs,i))box.append(el('strong',{textContent:'Change at '+next.from}),el('p',{textContent:STAY(Trip.changeTo(r.legs,i+1))}));
  else if(walk)box.append(el('strong',{textContent:'Walk '+mins(l.seconds)}),el('p',{textContent:'to '+(next?next.from:to)}),...(leaveBy(r.legs,i)?[el('p',{className:'exit',textContent:leaveBy(r.legs,i)})]:[]),...(l.turns?.length>1?[el('details',{},el('summary',{textContent:'Turns'}),el('ol',{},...l.turns.map(x=>el('li',{textContent:x.text}))))]:[]));
  else box.append(el('span',{className:'line'},pill(l),el('strong',{textContent:l.from})),...(Trip.towards(l,Date.now())||l.vehicle!=='BUS'?[el('p',{className:'towards',textContent:Trip.signFor(l,Date.now())})]:[]),el('p',{textContent:`${plural(l.stops,'stop')}, ${mins(l.seconds)}.`}),el('p',{textContent:`Get off at ${l.to}, ${hm(l.arriveMs)}`}));
  if(!walk)box.append(state.suns[i]=el('p',{className:'sun'}));
  if(l.vehicle==='BUS'){box.append(state.boxes[i]=el('p',{className:'live'}));
   if(l.toPoint){const info=el('div',{className:'onboard'});state.onboard[i]=info;box.append(info)}}
  const stations=Trip.railStops(l),D=stations?.length-1;
  if(stations)box.append(el('div',{className:'onboard'},el('details',{},el('summary',{textContent:`See all ${plural(D,'stop')}`}),el('ol',{start:0},...stations.map((s,k)=>{const note=[k===0&&'Board here',k===D-1&&D>1&&'Get ready after this station',k===D&&'Get off here'].filter(Boolean).join('. ');
   return el('li',{},s.name,...(note?[el('b',{textContent:' '+note})]:[]))})))));
  const li=el('li',{className:walk?'walk':''},el('time',{textContent:hm(at)}),box);li.style.setProperty('--c',walk?'var(--dim)':col(l));return li});
 const end=el('li',{},el('time',{textContent:hm(r.arriveMs)}),el('div',{},el('strong',{textContent:'Arrive: '+to})));end.style.setProperty('--c','var(--red)');rows.push(end);
 if(r.laterMs.length)rows.push(el('li',{},el('span'),el('div',{textContent:'Same route, leaving later: '+r.laterMs.map(hm).join(', ')})));
 $('steps').replaceChildren(...rows);
 $('gmap').hidden=isHome(state.toRaw)||(fav(state.toRaw)&&!same(fav(state.toRaw).at,state.toRaw))||isMe(state.toRaw)||state.toRaw===store.get('home','');$('gmap').href='https://www.google.com/maps/dir/?api=1&travelmode=transit&destination='+encodeURIComponent(addr(state.toRaw));
 onboard();live();rain();draw();if(trip){map.follow(true);$('centre').hidden=true;paint()}
}

// When your first bus comes, under the route's details. During a trip only the chosen card has it, until you're on that bus.
function nextBus(b,x){
 let p=b.querySelector('.nextbus');if(!x){p?.remove();return}
 const t=(x.min?`Bus ${x.line} in ${x.min} min`:`Bus ${x.line} is arriving`)+(x.tracked?'':' (timetable)');
 const then=x.later.length?`Then ${x.later.map(b=>b.min).join(' and ')} min`+(x.tracked&&x.later.some(b=>!b.tracked)?' (timetable)':''):'';
 if(!p)b.querySelector('small').after(p=el('span',{className:'nextbus'}));
 if(p.dataset.t!==t+then){p.dataset.t=t+then;p.replaceChildren(el('strong',{textContent:t}),...(then?[' ',el('span',{textContent:then})]:[]))}
}
// A short word for how crowded each route is, on the right of its card. The colours are the ones used for buses.
const BUSY={h:['Crowded','LSD'],likely:['Peak hour','SDA'],m:['Quite busy','SDA'],l:['Not crowded','SEA'],part:['Off-peak',''],off:['Off-peak','']};
function labels(){
 if(!state)return;const now=Date.now(),L=state.live;
 state.list.forEach((r,i)=>{
  const b=$('opts').children[i],had=state.seen?.[i],mine=i===state.sel&&L?.rides&&now-L.at<=12e4?L.rides:had&&now-had.at<6e5?had.rides:null;if(!b)return;
  // Bus times go out of date sooner than crowd levels: other routes are looked up every five minutes, so six is the limit.
  const v=trip&&i===state.sel?trip.f.view(now):null,j=r.legs.findIndex(l=>l.mode==='TRANSIT'),before=!trip||!!v&&(v.leg<j||v.leg===j&&v.waiting);
  nextBus(b,before&&mine&&(mine===L?.rides||now-had.at<36e4)&&Trip.nextBus(r,mine,now,!!trip));
  // Walking has no crowds. It says when the forecast has rain in it, and leaves the choice to you.
  if(r.key==='WALK'){
   const wet=state.wx&&['rain','possible'].includes(Trip.assessRain({startMs:r.leaveMs,endMs:r.arriveMs,nowMs:state.now,places:state.wx.places}).level);
   let p=b.querySelector('.crowd');if(!wet){p?.remove();return}
   if(!p)b.children[1].after(p=el('span',{className:'crowd bus SDA',textContent:'May rain'}));return}
  // Nothing until the first answer, so a guess isn't shown and then changed.
  const c=Trip.crowd(r,mine??null,now),wait=!mine&&Trip.liveAsk(r).length&&(i===state.sel?!L:!state.counted);if(!c.rows.length||wait)return;
  let p=b.querySelector('.crowd');if(!p)b.children[1].after(p=el('span'));
  const[t,k]=BUSY[c.level];p.className='crowd bus '+k;if(p.dataset.t!==t){p.dataset.t=t;p.textContent=t}});
}


// Which side the sun is on for each ride. Waits for the weather, so it isn't shown for a cloudy or rainy trip.
function sunny(){
 if(!state.wx)return;
 state.list[state.sel].legs.forEach((l,i)=>{const box=state.suns[i];if(!box)return;
  const near=(state.wx.places[0]?.skies||[]).filter(x=>x.sky&&Math.abs(x.at-l.departMs)<=36e5).sort((a,b)=>Math.abs(a.at-l.departMs)-Math.abs(b.at-l.departMs))[0];
  box.textContent=Trip.sunTip(l,near?.sky.code)})}
function rain(){
 sunny();const r=state.list[state.sel],box=$('rain'),wx=state.wx,span=`${hm(r.leaveMs)} to ${hm(r.arriveMs)}`;box.className='rain';
 if(!wx){box.replaceChildren(el('h2',{textContent:'Checking the weather…'}),el('p',{textContent:'For the whole trip, '+span}));return}
 const a=Trip.assessRain({startMs:r.leaveMs,endMs:r.arriveMs,nowMs:state.now,places:wx.places});
 const head={rain:'Rain during this trip. Take an umbrella.',possible:'Rain is possible during this trip',dry:'No rain expected during this trip',unknown:'Couldn’t check rain for the whole trip'}[a.level];
 const word={rain:'rain',possible:'possible rain',dry:'dry',unknown:'no data'};
 if(a.level==='rain'||a.level==='possible')box.classList.add('wet');
 const skies=wx.places.map((p,i)=>{const at=i?r.arriveMs:r.leaveMs,k=Trip.skyAt(p,at,state.now);
  return k&&el('li',{},el('span',{className:'sky-icon',textContent:k.icon,ariaHidden:'true'}),el('span',{},el('strong',{textContent:(i?'Destination':'Start')+', '+hm(at)}),el('br'),k.text))}).filter(Boolean);
 const pm=state.air,got=(pm||[]).filter(Boolean),worst=Math.max(...got.map(x=>x.value));
 const airBits=!pm?[]:!got.length?[el('p',{className:'air-note',textContent:'Couldn’t get NEA’s PM2.5 reading right now.'})]:[
  el('ul',{className:'air'},...pm.map((x,i)=>x&&el('li',{className:x.colour},el('strong',{textContent:`PM2.5 ${x.value} ${x.word}`}),` ${i?'Destination':'Start'}, ${x.region}`)).filter(Boolean)),
  el('p',{className:'air-note',textContent:haze(worst)+'NEA reading at '+hm(got[0].at)+', not a forecast.'})];
 // The forecast's wind stands in when NEA's stations can't be read.
 const here=wx.places[0]?.sky,spare=typeof here?.wind==='number'&&typeof here.from==='number'?{list:[{point:[1.35,103.82],kmh:here.wind,from:here.from}]}:null,winds=state.breeze||(state.breeze===null?spare:null);
 skymap.show({winds,now:Date.now(),code:here?.code,ends:[r.legs.find(l=>l.points.length)?.points[0],r.legs.findLast(l=>l.points.length)?.points.at(-1)].filter(Boolean),note:winds?'':state.breeze===undefined?'Checking the wind…':'Couldn’t get the wind right now.'});
 if(winds)skymap.el.lastChild.append(state.breeze?` NEA wind stations at ${hm(state.breeze.at)}.`:' Wind from the weather forecast.');
 box.replaceChildren(el('h2',{textContent:head}),...(skies.length?[el('ul',{className:'sky'},...skies)]:[]),...airBits,skymap.el,el('p',{textContent:'Whole trip, '+span+(wx.failed?'. Some weather data is missing: '+wx.failed:'')}),
  el('ul',{className:'hours'},...a.hours.map(h=>el('li',{textContent:`${hm(h.startMs)} hour: ${word[h.level]}`+(h.level==='dry'||h.level==='unknown'||!h.place?'':` at ${h.place}`)+(h.probability==null?'':` (${h.probability}%)`)}))));
}

// ---- Bus stops along each ride: LTA's list, matched to Google's route on the phone. No location is needed.
let routeList=null;
const getRoutes=()=>routeList??=Shell.fetch('/api/bus-routes',{},30000).then(async r=>{const d=await r.json();if(!r.ok||!d.routes)throw 0;return d.routes}).catch(()=>{routeList=null;return null});
const dots=()=>[...Object.values(state.match).map(m=>m?.list),...state.list[state.sel].legs.map(Trip.railStops)].flatMap(l=>l?l.slice(1,-1).map(s=>[s.at,s.name]):[]);
function stopInfo(i,loading){
 const info=state.onboard[i],m=state.match[i],D=m&&m.list.length-1;
 if(loading)return info.replaceChildren(el('p',{textContent:'Loading stops…'}));
 if(!m)return info.replaceChildren(el('p',{textContent:'Stop-by-stop isn’t available for this bus.'}));
 info.replaceChildren(el('p',{textContent:`Stop ${m.list[0].code}, ${m.list[0].road}`}),...(m.differs?[el('p',{textContent:'Route data differs. Check the stop signs.'})]:[]),
  el('details',{},el('summary',{textContent:`See all ${plural(D,'stop')}`}),el('ol',{start:0},...m.list.map((s,k)=>{const note=[k===0&&'Board here',k===D-1&&'Press the bell after this stop',k===D&&'Get off here'].filter(Boolean).join('. ');
   return el('li',{},Trip.stopLabel(s),...(note?[el('b',{textContent:' '+note})]:[]))}))));
}
function onboard(){
 const s=state,boxes=s.onboard,legs=s.list[s.sel].legs;if(!boxes.length)return;
 boxes.forEach((_,i)=>stopInfo(i,true));
 Promise.all([getRoutes(),getStops()]).then(([routes,list])=>{
  if(state!==s||s.onboard!==boxes)return;
  boxes.forEach((_,i)=>{s.match[i]=Trip.busStops(legs[i],routes,list);stopInfo(i)});map.dots(dots());
  // A ride already going on distance alone picks up the stops once they arrive.
  if(trip){trip.f.matched(Date.now());paint()}
 });
}

// ---- A trip: one tap, then the panel follows you from walking to the bus and the train. Where you are never leaves the phone.
let trip=null;
const walking=()=>trip?.kind==='walk';
// Waiting for a bus on this trip, not yet riding it.
const busWait=()=>!!trip&&trip.f.view(Date.now()).waiting;
// Live times for the bus boarded on leg `i`: all LTA has while you wait, or just the next `most` while you walk to it.
function busBoard(box,i,most){
 const L=state.live,now=Date.now();
 const b=L?.rides&&now-L.at<=12e4?Trip.busTimes(state.list[state.sel].legs,i,L.rides[i],now):null;
 const none=!L?'Checking live bus times…':L.error?(LTA[L.error]?'No live bus times':'Live bus times aren’t available right now'):!b?'Live times are out of date.':b.state==='unknown'?'No live times for this stop':b.buses.length?'':'LTA has no live estimate for this bus right now';
 const buses=none?[]:b.buses.slice(0,most),key=i+'|'+(none||L.at+'|'+buses.map(x=>x.min).join());if(box.dataset.key===key)return;box.dataset.key=key;
 if(none){box.replaceChildren(none);return}
 box.replaceChildren(el('b',{textContent:'Live '}),...buses.map((x,k)=>busChip(x,!k)),el('small',{textContent:(b.mixed?'This stop has buses in both directions, so check the sign. ':'')+'As of '+hm(L.at)+'.'}),buses.some(x=>x.deck)?Trip.deckKey():'');
}
// How long until your bus comes, on the card you're looking at while you wait.
function rideBus(i){
 const box=$('ridebus');box.hidden=!busWait();
 if(box.hidden){box.dataset.key='';return}
 busBoard(box,i);
}
// The bus you're walking to, if the next thing you board is one: its place in the legs, else -1.
function nextBusLeg(){
 if(!walking())return-1;const legs=state.list[state.sel].legs,j=legs.findIndex((l,k)=>k>trip.leg&&(l.vehicle==='BUS'||l.vehicle==='TRAIN'));
 return legs[j]?.vehicle==='BUS'?j:-1;
}
const RIDE=(v,l)=>{const to=`Next: ${v.next}. Get off at ${v.stop}.`;return{
 finding:['Finding where you are…',''],
 away:[`Go to the stop for Bus ${l.line}`,`The count starts when you’re at ${l.from}.`],
 waiting:[`Waiting for Bus ${l.line}`,`Board Bus ${l.line} at ${l.from}.`],
 boarding:[`Waiting for Bus ${l.line}`,`Board Bus ${l.line} at ${l.from}. The count starts once it’s moving.`],
 aboard:[`You’re on Bus ${l.line}`,`Get off at ${v.stop}. The count starts once it’s moving.`],
 riding:[`${plural(v.left,'stop')} to go`,to],
 ready:[`Get ready, ${v.left} stops to go`,to],
 bell:['Press the bell now',`Next stop is yours: ${v.stop}.`],
 here:['Get off here',v.stop],
 passed:['You’ve passed your stop',`It was ${v.stop}. If you’re still on the bus, get off at the next stop.`],
 lost:['Can’t find you',(v.seen?`Last passed ${v.seen.name} at ${hm(v.seen.at)}. `:'')+'Check the stop signs.'],
 off:['You may be off this route','Check the bus number, or ask the driver.'],
 unsure:v.choices?.length?['Which stop did you just pass?','']:['Can’t tell where you are on this route','Check the stop signs.'],
 far:[`About ${far(v.metres??0)} to go`,`Get off at ${v.stop}.`],
 soon:['Press the bell soon',`Get off at ${v.stop}.`]}[v.state]};
// On a train. The count is worked out from the train's times, so it always says "about" and sends you to the station sign.
const RAIL=(v,l,list,change)=>{const before=list.at(-2).name,after=list.length>2?`Yours is the station after ${before}.`:'It’s the next station.';return{
 board:[`${change?'Change to':'Take'} ${named(l)}`,list.length>2?`Next station: ${list[1].name}. Get off at ${v.stop}, ${plural(v.left,'stop')}.`:`Get off at the next station, ${v.stop}.`],
 riding:[`About ${plural(v.left,'stop')} to go`,`Next should be ${v.next}. Get off at ${v.stop}. ${after}`],
 ready:[`Get ready, ${v.stop} is next`,'Get off when the station sign says '+v.stop+'.'],
 here:[`Get off at ${v.stop}`,'You should be there about now. Check the station sign.']}[v.state]};
// When you'll be where you get off. Nothing once you should be there. `bus` is when the bus you're waiting for comes, if LTA knows.
const ETA=(v,takes,now,bus)=>{
 if(v.state==='here')return'';const wait=v.state==='board',at=wait?Math.max(now,bus??now)+takes*1000:v.reach;
 return`About ${Math.max(1,Math.ceil((at-now)/6e4))} min to ${v.stop}. Arriving about ${hm(at)}${wait?bus?' if you take the next bus':' if you leave now':''}.`};
// The same for a bus: from the next live bus while you wait, then from where the bus is.
const busETA=(r,i,now)=>{
 const takes=trip.f.ride?.takes,L=state.live;if(!r||!takes||trip.denied)return'';
 if(['waiting','boarding'].includes(r.state)){const b=L?.rides&&now-L.at<=12e4?Trip.busTimes(state.list[state.sel].legs,i,L.rides[i],now):null;
  // Where buses go both ways, the next one may not be yours.
  return ETA({state:'board',stop:r.stop},takes,now,b&&!b.mixed?b.buses[0]?.at:undefined)}
 const reach=r.state==='aboard'?now+takes*1000:r.reach;return reach?ETA({...r,reach},takes,now):''};
const STAY=c=>c.gates?'Tap out, then tap in again within 15 minutes.':'Stay inside the station. Don’t tap out.';
// The stations as buttons: tap where you are and the count is put right.
function railList(f,v){
 const box=$('raillist'),list=f?.list;box.hidden=$('railhint').hidden=!list;$('railgo').hidden=!list||v.state!=='board';$('railwait').hidden=!list||v.state==='board';if(!list){trip.rail=null;return}
 text('railhint',v.state==='board'?'Tap the button once your train moves off, not while you wait. Then the stops count down.':(v.self?'Started by itself, as your location shows you moving. ':'')+'Estimated from train times, as GPS is weak underground. Tap the station you’re at to correct it.');
 const key=trip.leg+v.state+v.at;if(trip.rail===key)return;
 if(trip.railOf!==f){trip.railOf=f;box.replaceChildren(...list.map((s,k)=>el('li',{},el('button',{type:'button',onclick:()=>{const f=trip?.f.rail;
  // Tapping the station you board at, before the train has left, isn't a start.
  if(k||trip.f.view(Date.now()).rail?.state!=='board')f?.at(k,Date.now());paint()}},el('span',{textContent:s.name}),el('b')))))}
 trip.rail=key;const last=list.length-1;
 [...box.children].forEach((li,k)=>{const b=li.firstChild,now=v.state!=='board'&&k===v.at;li.className=[k<v.at&&'past',now&&'now',k===last&&'yours'].filter(Boolean).join(' ');
  now?b.setAttribute('aria-current','step'):b.removeAttribute('aria-current');b.lastChild.textContent=k===last?'Get off here':now?'About here':k===0&&v.state==='board'?'Board here':''});
 // Keeps your place in view inside the list, without moving the page.
 const li=box.children[v.at];box.scrollTop=li.offsetTop-box.offsetTop-li.offsetHeight;
}
$('railgo').onclick=()=>{readyPush();trip?.f.rail?.at(0,Date.now());paint()};
$('railwait').onclick=()=>{trip?.f.rail?.wait();paint();$('railgo').focus({preventScroll:true})};
const named=l=>l.vehicle==='BUS'?'Bus '+l.line:l.vehicle==='TRAIN'&&!/line/i.test(l.line)?`the ${l.line} Line`:l.line;
const text=(id,s)=>{const t=Shell.t(s);if($(id).textContent!==t)$(id).textContent=t};
// The bus or train after leg `i`, in words, so you know what to look out for. '' when there's none.
function thenTake(legs,i){const n=legs.slice(i+1).find(l=>l.vehicle==='BUS'||l.vehicle==='TRAIN');
 return!n?'':n.vehicle==='BUS'?`Then take Bus ${n.line} at ${n.from}.`:`Then take ${named(n)} at ${n.from}.`+(n.headsign?` ${Trip.signFor(n,Date.now())}.`:'')}
function paint(){
 if(!trip)return;
 const legs=state.list[state.sel].legs,v=trip.f.view(Date.now()),l=legs[v.leg],switched=trip.leg!==undefined&&trip.leg!==v.leg,walk=v.kind==='walk';
 // The card's bus time goes once you're on the bus.
 const on=v.leg+'|'+v.waiting;if(trip.card!==on){trip.card=on;labels()}
 if(trip.leg!==v.leg){trip.leg=v.leg;trip.kind=v.kind;trip.said=null;map.face(walk?facing:null);if(!walk){map.path(null);map.aim(null)}
  // Fresh bus times when you get to the stop.
  if((busWait()||nextBusLeg()>=0)&&canRefresh()&&!(Date.now()-state.live?.at<3e4))getLive()}
 if(walk&&reminder.booked&&v.leg>reminder.booked.leg)reminder.drop();
 // The correction button, naming the ride.
 const b=v.button,fix=b?b.kind==='off'?'I got off':b.kind==='at'?legs[b.leg].vehicle==='BUS'?'I’m at the bus stop':'I’m at the station':(b.kind==='still'?'Still on ':'I’m on ')+named(legs[b.leg]):'';
 for(const id of['wayfix','ridefix']){text(id,fix);$(id).hidden=!b}
 // The panel you're leaving is hidden only after the new one is written, so a screen reader hears the change once.
 let big,small='';
 if(walk){guide();big=$('way').textContent}
 else{
  const r=v.ride;[big,small]=trip.denied?['Location is off',trip.denied]:r?RIDE(r,l):v.rail?RAIL(v.rail,l,trip.f.rail.list,v.change):[`${v.change?'Change to':'Take'} ${named(l)}`,`No live position on trains. Get off at ${l.to}.`];
  if(trip.denied&&v.rail)[big,small]=RAIL(v.rail,l,trip.f.rail.list,v.change);
  // The way the train is going, in its line's colour, like the signs over the platform.
  const sign=v.kind==='train'&&l.headsign?Trip.signFor(l,Date.now()):'',stay=v.change&&(!v.rail||v.rail.state==='board')?STAY(v.change):'';
  const eta=v.rail?ETA(v.rail,trip.f.rail.takes,Date.now()):busETA(r,v.leg,Date.now());$('rideeta').hidden=!eta;text('rideeta',eta);
  const out=v.kind==='train'?leaveBy(legs,v.leg+1):'';$('rideexit').hidden=!out;text('rideexit',out);
  $('ridesign').hidden=!sign;$('ridestay').hidden=!stay;text('ridesign',sign);text('ridestay',stay);
  if(sign){$('ridesign').style.background=col(l);$('ridesign').style.color=ink(l)}
  // Already on board: say what comes after, well before you have to change.
  const then=v.waiting||v.rail?.state==='board'?'':thenTake(legs,v.leg);text('ridenext',then);
  trip.extra=[stay,sign&&sign+'.',eta,out&&out+'.',then].filter(Boolean).join(' ')+' ';
  text('ridealert',remind(v,legs,then));
  text('rideway',big);text('ridenote',small);rideBus(v.leg);railList(trip.f.rail,v.rail);
  const choices=r?.choices??[],key=choices.map(c=>c.number+c.stop).join('|');trip.choices=choices;
  if(trip.key!==key){trip.key=key;$('ridepick').replaceChildren(...choices.map((c,k)=>el('button',{type:'button',onclick:()=>{trip.f.ride?.pick(trip.choices[k].along);paint()},
    textContent:choices.filter(x=>x.stop===c.stop).length>1?`${c.stop}, ${c.number} of ${state.match[v.leg].list.length-1} stops in`:c.stop})))}
 }
 $('ride').classList.toggle('bell',!walk&&(v.ride?.state==='bell'||['ready','here'].includes(v.rail?.state)));$('guide').hidden=!walk;$('ride').hidden=walk;
 // Spoken at a switch and when the ride's state or count changes, not on every location fix.
 const said=walk?'walk':v.ride?v.ride.state+(v.ride.left??''):v.rail?v.rail.state+v.rail.left:v.kind;
 if(trip.said!==said){trip.said=said;keepTab();$('ridesay').textContent=!walk||switched?big+'. '+(walk?'':trip.extra??'')+small:''}
}
const wake=async()=>{const mine=trip,lock=await navigator.wakeLock?.request('screen').catch(()=>null);if(trip&&trip===mine){trip.awake?.release().catch(()=>{});trip.awake=lock}else lock?.release().catch(()=>{})};
// `back` is a trip that was under way when the phone shut the app.
function startTrip(back){
 endTrip();unfollow();
 const mine=trip={f:Trip.follow(state.list[state.sel],{now:Date.now(),match:i=>state.match[i],back})};
 $('walk').textContent='End trip';$('walk').setAttribute('aria-pressed',true);$('frame').classList.add('walking');$('centre').hidden=true;
 // iPhones only allow the compass to be asked for inside a tap.
 compass.start();map.follow(true);paint();labels();
 if(back)addEventListener('click',()=>{if(trip===mine&&!compass.works)compass.start()},{once:true,capture:true});
 $(walking()?'guide':'ride').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});
 const no=code=>{mine.denied=code==='loc_denied'?'Allow location in your browser or phone settings.':explain({code});
  if(walking()){$('way').textContent='Can’t show you on the map';$('wayto').textContent=explain({code});$('waytip').textContent=''}else paint()};
 // Runs without a location too: the train count only needs the time.
 mine.timer=setInterval(paint,1000);
 if(!navigator.geolocation)return no('loc_failed');
 mine.watch=navigator.geolocation.watchPosition(p=>{if(trip!==mine)return;
  me=[p.coords.latitude,p.coords.longitude];map.me(me,p.coords.accuracy);course(p.coords);const now=Date.now(),age=now-p.timestamp;
  // The map can only zoom in on you once it knows where you are.
  if(!mine.found){mine.found=true;if($('centre').hidden)map.follow(true)}
  // Some iPhones have stamped locations with the wrong year, so an impossible time is taken as now.
  mine.f.fix(me,p.coords.accuracy,age>=0&&age<6e5?p.timestamp:now);paint()},
  e=>{if(trip===mine&&(e.code===1||!me))no(e.code===1?'loc_denied':'loc_failed')},{enableHighAccuracy:true,maximumAge:0});
 wake();
}
function endTrip(){
 if(!trip)return;const{watch,timer,awake}=trip;trip=null;
 if(watch!==undefined)navigator.geolocation.clearWatch(watch);clearInterval(timer);awake?.release().catch(()=>{});
 compass.stop();facing=null;map.face(null);map.path(null);map.aim(null);
 $('walk').textContent='Start trip';$('walk').setAttribute('aria-pressed',false);$('frame').classList.remove('walking');
 $('guide').hidden=$('ride').hidden=$('centre').hidden=true;$('ridesay').textContent='';map.follow(false);map.fit();keepTab();labels();
}
// Ending the trip yourself also takes back its alert.
const stopTrip=()=>{reminder.drop();endTrip()};
$('walk').onclick=()=>{if(trip)return stopTrip();readyPush();startTrip()};$('wayend').onclick=$('rideend').onclick=stopTrip;
for(const id of['wayfix','ridefix'])$(id).onclick=()=>{readyPush();trip?.f.tap(Date.now());paint()};
// Out of sight, the old number is dropped at once, so it can't be on screen on the way back.
document.addEventListener('visibilitychange',()=>{if(!trip||trip.denied)return;trip.f.resume(Date.now());paint();if(!document.hidden)wake()});

const map=Trip.streetMap($('frame'),$('map'),$('streets'),t=>{$('mapnote').textContent=t},()=>{$('centre').hidden=false},()=>bigger());
if(matchMedia('(hover:hover) and (pointer:fine)').matches)$('mapnote').textContent='Drag to move, or use + and − to zoom.';
function draw(){
 const r=state.list[state.sel],all=r.legs.flatMap(l=>l.points),ts=rides(r);
 $('map').setAttribute('aria-label','Street map of the route from start to '+state.to+(ts.length?' by '+ts.map(l=>l.line).join(', then '):' on foot'));
 const marks=all.length?[[all[0],'Start'],[all.at(-1),state.to]]:[];
 for(const l of ts){if(l.fromPoint)marks.push([l.fromPoint,l.from]);if(l.toPoint)marks.push([l.toPoint,l.to])}
 map.show({legs:r.legs,marks,dots:dots()});
}
$('zin').onclick=()=>map.zoom(1.7);$('zout').onclick=()=>map.zoom(1/1.7);$('zfit').onclick=()=>{if(trip){map.follow(false);$('centre').hidden=false}map.fit()};

// ---- Full-screen map: the same map moves into the window and back. The phone's Back button closes it too.
const big=$('bigmap'),step=(x,y)=>map.pan(x*90,y*90);
function bigger(){if(big.open)return;big.append($('mapwrap'));big.showModal();map.full(true);history.pushState({map:1},'')}
$('expand').onclick=bigger;$('bigshut').onclick=()=>big.close();
big.addEventListener('close',()=>{document.querySelector('.pane-map').prepend($('mapwrap'));map.full(false);
 if(trip){map.follow(true);$('centre').hidden=true}else map.fit();
 $('expand').focus({preventScroll:true});if(history.state?.map)history.back()});
addEventListener('popstate',()=>{if(big.open)big.close()});
for(const[i,x,y]of[['pl',1,0],['pr',-1,0],['pu',0,1],['pd',0,-1]])$(i).onclick=()=>step(x,y);
big.addEventListener('keydown',e=>{const d={ArrowLeft:[1,0],ArrowRight:[-1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];if(d){e.preventDefault();step(...d)}});

// ---- On foot: the big blue arrow and the blue dashes on the map go straight to the place, for people who know a shortcut. The brown arrow and line are Google's route. The map turns the way you face.
let facing=null,shaky=false;
const compass=Trip.compass((h,poor)=>{shaky=poor;if(facing!==null&&Math.abs(((h-facing)%360+540)%360-180)<1.2)return;facing=h;if(walking()){map.face(h);guide()}});
// Without a compass, the direction you are moving in is the next best thing.
function course(c){if(walking()&&!compass.works&&typeof c.heading==='number'&&c.speed>.7){facing=c.heading;map.face(facing)}}
const far=m=>m<1000?Math.max(10,Math.round(m/10)*10)+' m':(m/1000).toFixed(1)+' km';
function guide(){
 if(!walking()||!state||trip.denied)return;
 // Only the part being walked, so the arrow can't jump to a later one.
 const g=me&&Trip.guide({legs:state.list[state.sel].legs.slice(trip.leg,trip.leg+2)},me,state.to);let big='Finding where you are…',small='',path='',turn=null;
 if(me&&!g)big='This route has no walking directions';
 else if(g?.state==='far'){big='You’re not near a walking part of this trip';small=`The closest one is about ${far(g.off)} away. Directions start when you get there.`}
 else if(g?.state==='there'){big='You’re there';small=g.name}
 else if(g){
  turn=facing===null?null:g.place-facing;big=turn===null?'Head '+Trip.compassWord(g.place):Trip.turnWord(turn);
  small=`Straight line to ${g.name}: ${far(g.direct)}`;
  path=g.state==='off'?`Walking route: ${far(g.off)} away from you`:`Walking route: ${far(g.left)}.`+(g.next?` In ${far(g.next.in)}: ${g.next.text}.`:'')}
 const lines=Boolean(g?.goal);map.path(g?.bearing??null);map.aim(lines?{goal:g.goal,points:state.list[state.sel].legs[trip.leg].points}:null);$('guide').classList.toggle('lines',lines);
 $('arrow').style.display=turn===null?'none':'';if(turn!==null)$('arrow').style.transform=`rotate(${turn}deg)`;
 const from=state.list[state.sel].legs[trip.leg]?.points?.[0],out=from&&(!me||g?.state==='far'||Math.hypot((me[0]-from[0])*110574,(me[1]-from[1])*111290)<=250)?leaveBy(state.list[state.sel].legs,trip.leg):'';
 $('wayexit').hidden=!out;text('wayexit',out);
 // Walking to a bus or train: which number to look out for, or which line and way, before you get there.
 text('waybus',thenTake(state.list[state.sel].legs,trip.leg));
 // And how soon it comes, so you know whether to hurry.
 const j=nextBusLeg();$('waytimes').hidden=j<0;if(j>=0)busBoard($('waytimes'),j,2);
 text('way',big);$('wayto').textContent=small;$('waypath').textContent=path;
 $('waytip').textContent=facing===null?'No compass reading yet, so the map keeps north at the top.':shaky?'The compass is unsure. Move your phone in a figure 8, away from metal.':'';
}
$('centre').onclick=()=>{map.follow(true);$('centre').hidden=true};


function age(){if(!state)return;const m=Math.floor((Date.now()-state.now)/60000),gone=Date.now()>state.list[state.sel].leaveMs+60000;
 $('checked').textContent='Checked at '+hm(state.now)+(m?` (${m} min ago)`:'')+(gone&&m?'. Time to leave has passed, check again.':'')}
// The list fills whichever box was picked last; it moves on to the other box while that one is empty.
let active='from';
function pick(i){active=i;for(const k of['from','to'])$(k).closest('.field').classList.toggle('on',k===i);if(!editing)$('fills').textContent='Tap a place to fill '+(i==='from'?'From':'To')}
// Hold any place to shake the list, then tap places to remove them. Built-in ones can be put back.
let editing=false,held=false,holding=0;
let bin=[];
const builtin=()=>PRESETS.filter(x=>!store.get('hidden',[]).includes(x)&&!fav(x)),olds=()=>store.get('recent',[]).filter((x,i,all)=>!builtin().some(y=>same(x,y))&&!fav(x)&&all.findIndex(y=>same(x,y))===i).slice(0,3);
// Everything the suggestions may offer besides stations.
const mine=()=>[own('My location'),...(store.get('home','')?[own('Home')]:[]),...favs().map(f=>f.name),...builtin(),...olds()];
function edit(on){editing=on;chips()}
function remove(t){
 const at=[...$('chips').children].findIndex(b=>b.dataset.t===t),f=fav(t);if(f){bin.push(f);store.set('saved',favs().filter(x=>x.name!==f.name))}
 store.set('recent',store.get('recent',[]).filter(x=>!same(x,t)));
 if(PRESETS.includes(t))store.set('hidden',[...new Set([...store.get('hidden',[]),t])]);
 chips();const b=$('chips').children;b[Math.min(at,b.length-1)]?.focus();$('gone').textContent=t+' removed'}
function hold(e){held=false;clearTimeout(holding);if(editing||e.button)return;const x=e.clientX,y=e.clientY,b=e.currentTarget,stop=()=>{clearTimeout(holding);b.removeEventListener('pointermove',move)},move=m=>{if(Math.hypot(m.clientX-x,m.clientY-y)>10)stop()};
 b.addEventListener('pointermove',move);for(const k of['pointerup','pointercancel','pointerleave'])b.addEventListener(k,stop,{once:true});
 holding=setTimeout(()=>{held=true;navigator.vibrate?.(15);editing=true;marks()},500)}
// Marks the buttons already there, so the one under your finger isn't swapped out mid-press.
function marks(){
 $('chips').classList.toggle('edit',editing);$('editchips').textContent=editing?'Done':'Edit';$('putback').hidden=!editing||!(store.get('hidden',[]).length||bin.length);$('addform').hidden=!editing;
 for(const b of $('chips').children){const t=b.dataset.t,fixed=t==='My location';b.disabled=editing&&fixed;if(editing&&!fixed)b.setAttribute('aria-label','Remove '+t);else b.removeAttribute('aria-label')}
 if(editing)$('fills').textContent='Tap a place to remove it, or add one below';else pick(active)}
$('editchips').onclick=()=>edit(!editing);$('putback').onclick=()=>{store.set('saved',[...favs(),...bin.filter(x=>!fav(x.name))]);bin=[];store.set('hidden',[]);chips()};
$('addform').onsubmit=e=>{
 e.preventDefault();const at=$('addplace').value.trim(),name=$('addname').value.trim()||at,note=t=>{$('addnote').textContent=t};
 if(!at){note('Type a place first.');$('addplace').focus();return}
 if([at,name].some(isHome)){note('Use “Set home address” at the bottom of the page for home.');return}
 if([at,name].some(isMe)){note('My location is always in the list.');return}
 if(fav(name)||builtin().some(x=>same(x,name))){note(name+' is already in your places. Pick another name.');return}
 store.set('saved',[...favs(),{name,at:fav(at)?.at??at}]);
 if(!fav(name)){note('Couldn’t save. Private browsing or full storage can block it.');return}
 // Asks the browser not to clear it when the phone runs low on space.
 navigator.storage?.persist?.().catch(()=>{});
 bin=bin.filter(x=>!same(x.name,name));$('addplace').value=$('addname').value='';chips();note(name+' added. Saved only on this phone or computer.')};
document.addEventListener('pointerdown',e=>{if(editing&&!e.target.closest('#places'))edit(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&editing)edit(false)});
function chips(){
 $('chips').replaceChildren(...['My location',...favs().map(f=>f.name),...builtin(),...olds()].map((t,i)=>{const b=el('button',{type:'button',textContent:t,oncontextmenu:e=>e.preventDefault(),onclick(){
  if(held){held=false;return}if(editing)return remove(t);
  fill(t)}});b.dataset.t=t;b.style.setProperty('--i',i%3);if(i)b.addEventListener('pointerdown',hold);return b}));marks()}

const fill=t=>{$(active).value=own(t);const other=active==='from'?'to':'from';if($(other).value.trim())search();else pick(other)};

// ---- Suggestions while typing: the person's own places, every MRT and LRT station, and well-known places. Nothing typed is sent anywhere.
function offer(input,chosen){
 const list=el('div',{className:'sugg',id:input.id+'-list',hidden:true}),opts=()=>[...list.children];let at=-1;
 list.setAttribute('role','listbox');list.setAttribute('aria-label','Suggestions');input.closest('.input-box').append(list);
 for(const[k,v]of[['role','combobox'],['aria-autocomplete','list'],['aria-expanded','false'],['aria-controls',list.id]])input.setAttribute(k,v);
 const close=()=>{list.hidden=true;at=-1;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant')};
 const mark=i=>{at=i;opts().forEach((o,k)=>o.setAttribute('aria-selected',k===i));if(i<0)input.removeAttribute('aria-activedescendant');else input.setAttribute('aria-activedescendant',opts()[i].id)};
 const take=t=>{input.value=t;close();chosen?.(t)};
 const look=()=>{
  const code=/^\d{5}$/.test(input.value.trim())&&input.value.trim();if(code&&!stops)getStops().then(d=>{if(d&&input.value.trim()===code&&document.activeElement===input)look()});
  const stop=code&&stops&&Trip.stopBy(stops,code),found=stop?[{label:Trip.stopLabel(stop),note:'Bus stop'},...(input.id==='addplace'?[]:[{label:'Live bus times at '+code,go:'/bus.html?stop='+code}])]:Trip.suggest(input.value,mine(),Date.now(),6,spots??[],roads);if(!found.length||found.length===1&&same(found[0].label,input.value))return close();
  list.replaceChildren(...found.map((x,i)=>{const o=el('div',{id:list.id+i,className:x.place||x.street?'opt-s spot':'opt-s',onclick:()=>x.go?location.href=x.go:take(x.label)},el('span',{textContent:x.label}));o.setAttribute('role','option');
   if(x.lines)o.append(el('span',{className:'lines'},...x.lines.map(l=>el('i',{className:'l-'+l,textContent:l}))));else o.append(el('small',{textContent:x.go?'Open':x.note?x.note:x.long?'Long road, add a number if you can':x.street&&!x.at?'HDB block':x.place||x.street?'Near '+Trip.nearStation(x.at,Date.now()).name:fav(x.label)?'Favourite':'Your places'}));return o}));
  list.hidden=false;input.setAttribute('aria-expanded','true');mark(-1)};
 input.addEventListener('input',look);
 input.addEventListener('focus',()=>{if(!spots)getSpots().then(()=>{if(spots&&input.value.trim()&&document.activeElement===input)look()})});
 // Keeps the box focused while a suggestion is tapped, so the list doesn't vanish first.
 list.addEventListener('pointerdown',e=>e.preventDefault());list.addEventListener('mousedown',e=>e.preventDefault());
 input.addEventListener('blur',close);
 input.addEventListener('keydown',e=>{
  if(list.hidden)return;const n=opts().length;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();mark(e.key==='ArrowDown'?(at+1)%n:(at<1?n:at)-1)}
  else if(e.key==='Enter'){if(at>=0){e.preventDefault();opts()[at].click()}else close()}
  else if(e.key==='Escape'){e.stopPropagation();close()}});
}
for(const i of['from','to'])offer($(i),t=>{pick(i);const other=i==='from'?'to':'from';if(!$(other).value.trim())$(other).focus();else{$(i).blur();fill(t)}});
offer($('addplace'),()=>$('addname').focus());
// The × in each box. Telling the box it changed also closes any open suggestions.
for(const b of document.querySelectorAll('.clear')){const input=$(b.dataset.for);b.addEventListener('pointerdown',e=>e.preventDefault());b.onclick=()=>{input.value='';input.dispatchEvent(new Event('input'));input.focus()}}
// Leaves room for the suggestions above the phone's keyboard, once it has slid up.
$('addplace').addEventListener('focus',()=>setTimeout(()=>{if(document.activeElement===$('addplace'))$('addform').scrollIntoView({block:'start'})},300));

$('form').onsubmit=e=>{e.preventDefault();search()};$('again').onclick=()=>{if(state){$('from').value=state.from;$('to').value=state.toRaw}search()};
for(const i of['from','to'])for(const t of['focus','pointerdown','input'])$(i).addEventListener(t,()=>pick(i));
setInterval(age,30000);

// ---- One small form, used for the home address and, if the server wants one, the passcode. Both stay on this device.
const ASK={home:['Your home address or postal code','Saved only on this device. Then type “home” in either box.'],pass:['Passcode','This app is private. Enter its passcode once on this device.']};
let asking='home';
function askFor(k){asking=k;$('setuplabel').textContent=ASK[k][0];$('setupnote').textContent=ASK[k][1];$('secret').type=k==='pass'?'password':'text';$('secret').value=k==='home'?store.get('home',''):'';$('setup').hidden=false;$('secret').focus()}
$('setup').onsubmit=e=>{e.preventDefault();const v=$('secret').value.trim();if(!v&&asking==='pass')return;
 if(isHome(v)||isMe(v)){$('setupnote').textContent='Enter a real address or postal code.';return}
 store.set(asking,v);$('setup').hidden=true;if($('from').value.trim()&&$('to').value.trim())search();else say(asking==='home'?(v?'Home saved on this device.':'Home address removed.'):'')};
$('sethome').onclick=()=>{askFor('home');$('setup').scrollIntoView({block:'center'})};

// ---- Install and offline
let installer=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installer=e;$('install').hidden=false;keep()});
addEventListener('appinstalled',()=>{$('install').hidden=true;keepOff()});
// iPhones and iPads can't be asked to install, so they get the steps instead. Newer iPads call themselves Macs.
const installed=navigator.standalone||matchMedia('(display-mode:standalone)').matches;
const ios=(/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)&&!installed;
// The install banner: from the second visit, until it's closed or used. Moving between the app's pages is one visit.
const visits=(()=>{let n=store.get('visits',0);try{if(!sessionStorage.getItem('trip.here')){sessionStorage.setItem('trip.here','1');store.set('visits',++n)}}catch{}return n})();
const keep=()=>{if(installed||visits<2||store.get('nokeep',false))return;if(!ios&&!/Android/.test(navigator.userAgent))$('keeph').textContent='Keep Da Map on this computer';$('keepgo').textContent=ios?'Show me how':'Install';$('keep').hidden=false};
const keepOff=()=>{store.set('nokeep',true);if($('keep').hidden)return;$('keep').hidden=true;$('islandh').tabIndex=-1;$('islandh').focus({preventScroll:true})};
$('keepshut').onclick=keepOff;
if(ios){$('install').textContent='Add to Home Screen';$('install').hidden=false;keep()}
$('iosshut').onclick=()=>$('guide-ios').close();$('iosdone').onclick=()=>{$('guide-ios').close();keepOff()};
$('guide-ios').onclick=e=>{if(e.target===e.currentTarget)e.target.close()};
$('install').onclick=$('keepgo').onclick=async()=>{if(ios)return $('guide-ios').showModal();if(!installer)return;const i=installer;installer=null;i.prompt();await i.userChoice;$('install').hidden=true;keepOff()};

// ---- Feedback. Its code is fetched only when someone presses the button, so opening the app is no slower.
window.appHeaders=headers;
$('fbopen').onclick=()=>{$('fbsay').textContent='';$('fb').showModal();
 if(!$('fbjs')){const s=document.createElement('script');s.id='fbjs';s.src='/icons/feedback.js';s.onerror=()=>{s.remove();$('fbsay').textContent='Couldn’t send. Check your connection and try again.'};document.body.append(s)}};
$('fbshut').onclick=()=>$('fb').close();
$('fbform').onsubmit=e=>{e.preventDefault();window.sendFeedback?.()};

notifyLabel();chips();pick('from');getAlerts();if(notifyOn())askKey();

// ---- Coming back from another page or another app: what was typed, the route and a trip under way are still here.
// iPhones shut an app in the background without telling it, so this is saved as things happen and not only on the way out. It stays on this device.
const KEEP=2*36e5;
function keepTab(){
 const s=state,r=s?.list[s.sel],now=Date.now();
 const all={at:now,from:$('from').value,to:$('to').value,going:trip&&s?trip.f.save():null,until:r?trip?r.arriveMs+36e5:Math.max(s.now+12e5,r.arriveMs):0,
  trip:s&&{...s,fastest:s.list.indexOf(s.fastest),boxes:[],suns:[],onboard:[],match:{},asking:null,counting:false,live:null}};
 store.set('tab',all);
}
const kept=()=>{const t=store.get('tab',null);return t&&Date.now()-t.at<KEEP||t?.until>Date.now()?t:null};
addEventListener('pagehide',keepTab);document.addEventListener('visibilitychange',()=>{if(document.hidden)keepTab()});
// A station or bus stop chosen on another page arrives as /#from=... or /#to=...
function handed(){
 const h=new URLSearchParams(location.hash.slice(1)),i=['from','to'].find(k=>h.get(k));if(!i)return false;
 history.replaceState(null,'','/');$(i).value=h.get(i).slice(0,120);const other=i==='from'?'to':'from';
 if($(other).value.trim())search();else{pick(other);$(other).focus()}return true}
{
 const was=kept();if(was){$('from').value=was.from||'';$('to').value=was.to||''}
 if(!handed()&&was?.trip&&Date.now()<was.until){
  try{state={...was.trip,fastest:was.trip.list[was.trip.fastest]};say('');$('out').hidden=false;render();getLive();if(was.going)startTrip(was.going)}catch{trip=null;state=null;$('out').hidden=true}}
}
island();getNea();
addEventListener('hashchange',handed);
}
