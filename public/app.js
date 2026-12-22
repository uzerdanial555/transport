{
const $=i=>document.getElementById(i);
const PRESETS=['Bugis MRT','Tampines MRT','NUS MD6','Bishan MRT','Paya Lebar MRT','Woodlands MRT','Changi Airport Terminal 3','Orchard MRT','Raffles Place MRT'];
const store={get(k,d){try{return JSON.parse(localStorage.getItem('trip.'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('trip.'+k,JSON.stringify(v))}catch{}}};
const tf=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Singapore',hour:'2-digit',minute:'2-digit',hour12:false}),hm=t=>tf.format(t);
const mins=s=>{const m=Math.max(1,Math.round(s/60));return m<60?m+' min':Math.floor(m/60)+' h '+(m%60?m%60+' min':'')};
const plural=(n,w)=>n+' '+w+(n===1?'':'s');
const el=(tag,props={},...kids)=>{const e=Object.assign(document.createElement(tag),props);e.append(...kids);return e};
const isHome=s=>/^(my )?(home|house)$/i.test(s.trim()),nice=s=>isHome(s)?'Home':isMe(s)?'My location':s;
const addr=s=>/^\d{6}$/.test(s)?'Singapore '+s:/singapore/i.test(s)?s:s+', Singapore';
const place=async s=>isMe(s)?locate():{text:addr(isHome(s)?store.get('home',''):s)};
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
 let r;try{r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-App-Passcode':encodeURIComponent(store.get('pass',''))},body:JSON.stringify(body)})}catch{throw{code:'offline'}}
 let d={};try{d=await r.json()}catch{}
 if(!r.ok)throw{code:d.error||'google_down'};
 return d;
}

// ---- Live location. Asked for only when "My location" is used.
let me=null,watching=false;
const isMe=s=>/^my location$/i.test(s.trim());
function locate(){return new Promise((ok,no)=>{
 if(!navigator.geolocation)return no({code:'loc_failed'});
 navigator.geolocation.getCurrentPosition(p=>{seen(p);follow();
  me[0]>1.15&&me[0]<1.48&&me[1]>103.59&&me[1]<104.1?ok({lat:me[0],lng:me[1]}):no({code:'loc_away'})},
  e=>no({code:e.code===1?'loc_denied':'loc_failed'}),{enableHighAccuracy:true,timeout:12000,maximumAge:20000})})}
function seen(p){me=[p.coords.latitude,p.coords.longitude];map.me(me)}
function follow(){if(watching)return;watching=true;navigator.geolocation.watchPosition(seen,()=>{},{enableHighAccuracy:true,maximumAge:10000})}

// ---- Weather. Points are rounded to about 1 km, so an exact address is never sent.
// Open-Meteo's hourly figures cover the hour BEFORE each timestamp, so each one is moved back an hour.
async function weather(points){
 const at=i=>points.map(p=>p.point[i].toFixed(2)).join(',');
 try{
  const r=await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${at(0)}&longitude=${at(1)}&current=precipitation,temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,is_day&hourly=precipitation,precipitation_probability,temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,is_day&forecast_hours=14&timeformat=unixtime&timezone=GMT`,{signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw 0;const d=[].concat(await r.json());
  return{failed:'',places:points.map((p,i)=>Trip.openMeteo(p.name,d[i]))};
 }catch{return{failed:'the weather service didn’t answer.',places:points.map(p=>({name:p.name,current:null,forecasts:null}))}}
}

// NEA's PM2.5 for the whole island. No location is sent.
async function air(){
 try{const r=await fetch('https://api-open.data.gov.sg/v2/real-time/api/pm25',{signal:AbortSignal.timeout(10000)});return r.ok?await r.json():null}catch{return null}
}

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
 s.live=got;live();
}
const canRefresh=()=>state&&(!document.hidden||notifyOn())&&Date.now()-state.now<20*6e4&&!['no_lta_key','lta_key_refused'].includes(state.live?.error);
setInterval(()=>{if(canRefresh())getLive();else if(state)live()},30000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;if(canRefresh())getLive();if(Date.now()-trains.at>45e3)getAlerts()});

// ---- Alerts: train disruptions, checked every minute, and late buses on the chosen trip.
let trains={at:0,data:null,error:null},shown=null;
async function getAlerts(){
 if(document.hidden&&!notifyOn())return;
 try{trains={at:Date.now(),data:await ask('/api/alerts',{}),error:null}}
 catch(e){const old=trains.data&&Date.now()-trains.at<3e5;trains=old?trains:{at:Date.now(),data:null,error:e?.code||'lta_down'}}
 alerts();
}
function alerts(){
 const r=state?.list[state.sel],L=state?.live,now=Date.now(),box=$('alerts'),d=trains.data;
 const late=r&&L?.rides&&now-L.at<=12e4?Trip.lateBuses(r,L.rides,now):[],items=[...(d?Trip.trainAlerts(d,r):[]),...late].sort((a,b)=>b.mine-a.mine);
 // With no passcode yet there is nothing to say: the first search asks for it.
 $('alertsat').textContent=d?(d.disrupted||items.some(x=>x.kind!=='bus')?'':'No train disruptions reported by LTA. ')+'Train alerts checked at '+hm(trains.at)+'.':!trains.error||trains.error==='passcode'?'':LTA[trains.error]||'Couldn’t check for train disruptions right now.';
 const key=JSON.stringify(items.map(x=>[x.key,x.mine,x.text]));
 if(key!==shown){shown=key;box.hidden=!items.length;
  box.replaceChildren(...items.map(x=>el('div',{className:'alert'+(x.kind==='stop'?' stop':'')},el('strong',{textContent:x.title}),el('p',{textContent:x.text}),...(x.mine&&x.kind!=='bus'?[el('p',{className:'mine',textContent:'Your chosen trip uses this line.'})]:[]))))}
 tell(items);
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
 for(const x of fresh)reg?.showNotification(x.title,{body:x.text,tag:x.key,icon:'/icons/icon-192.png',badge:'/icons/icon-192.png'}).catch(()=>{});
}
function notifyLabel(){$('notify').textContent=notifyOn()?'Turn off alerts':'Turn on alerts'}
$('notify').onclick=async()=>{
 if(!canNotify){say('This browser can’t show alerts. On iPhone, add the app to your Home Screen first, then turn them on there.');return}
 if(notifyOn()){store.set('notify',false);notifyLabel();say('Alerts are off.');return}
 const p=await Notification.requestPermission();
 if(p!=='granted'){say('Alerts are blocked. Allow notifications for this app in your browser or phone settings, then try again.');return}
 store.set('notify',true);notifyLabel();say('Alerts are on for train disruptions and late buses on your trip. They work while the app is open or in the background, not after it is closed.');
 const reg=await navigator.serviceWorker.getRegistration();reg?.showNotification('Alerts are on',{body:'This is what an alert looks like.',tag:'test',icon:'/icons/icon-192.png'}).catch(()=>{});
};

function live(){
 const r=state.list[state.sel],L=state.live,now=Date.now(),stale=L?.rides&&now-L.at>12e4;
 r.legs.forEach((l,i)=>{
  const box=state.boxes?.[i];if(!box||l.vehicle!=='BUS')return;
  if(!L){box.replaceChildren('Checking live bus times…');return}
  if(L.error){box.replaceChildren(LTA[L.error]?'No live bus times':'Live bus times aren’t available right now');return}
  if(stale){box.replaceChildren('Live times are out of date. Tap Check again.');return}
  const b=Trip.busTimes(r.legs,i,L.rides[i],now);
  if(b.state==='unknown'||b.state==='none'){box.replaceChildren(b.state==='none'?'LTA has no live estimate for this bus right now':'No live times for this stop');return}
  const late=Trip.lateBuses(r,L.rides,now).find(x=>x.leg===i);
  box.replaceChildren(el('b',{textContent:'Live '}),...b.buses.map(x=>el('span',{className:'bus'+(x===b.pick?' next':'')+(x.load?' '+x.load:''),textContent:(x.min?x.min+' min':'Arriving')+(x.text?', '+x.text:'')+(x.tracked?'':', timetable')})),
   el('small',{textContent:[late&&`About ${late.min} min later than planned.`,{ok:'The outlined bus is the first you can catch.',missed:'These leave before you can walk there.',early:'You reach this stop after these buses. Check again closer to the time.'}[b.state],b.mixed&&'This stop has buses in both directions, so check the sign.','As of '+hm(L.at)+'.'].filter(Boolean).join(' ')}))});
 crowd(r);alerts();
}

function say(t){$('msg').textContent=t;$('msg').hidden=!t}
function busy(b){for(const i of['go','again'])$(i).disabled=b;$('go').textContent=b?'Checking…':'Find route'}

async function search(){
 const from=$('from').value.trim(),to=$('to').value.trim();if(!from||!to){say(from?'Where are you going?':'Where are you starting from? Type a place, or tap My location.');pick(from?'to':'from');$(active).focus();return}
 if((isHome(from)||isHome(to))&&!store.get('home','')){say('');askFor('home');return}
 const mine=++run;$('setup').hidden=true;busy(true);$('out').hidden=true;state=null;say('Finding routes to '+nice(to)+'…');
 try{
  const A=await place(from),B=await place(to);if(mine!==run)return;
  const d=await ask('/api/route',{from:A,to:B}),now=Date.now(),r=Trip.rank(Trip.normaliseRoutes(d,now));if(mine!==run)return;
  if(!r.top){say('No public transport route found to “'+to+'” right now. Check the spelling, or try a postal code. Services may also have stopped for the night.');return}
  const list=[r.top,r.fastest,...r.others].filter(Boolean);
  state={from,to:nice(to),toRaw:to,now,list,fastest:r.fastest,sel:0,wx:null,live:null,asking:null,boxes:[]};
  store.set('recent',[from,to].filter(x=>!isHome(x)&&!isMe(x)&&x!==store.get('home','')).concat(store.get('recent',[])).filter((x,i,a)=>a.indexOf(x)===i).slice(0,12));chips();
  say('');$('out').hidden=false;render();busy(false);getLive();
  const pts=list[0].legs.flatMap(l=>l.points),s=state;
  const ends=pts.length?[{name:'start',point:pts[0]},{name:'destination',point:pts.at(-1)}]:[];
  if(ends.length)air().then(d=>{if(state===s){s.air=ends.map(e=>Trip.pmAt(d,e.point,Date.now()));rain()}});
  const wx=ends.length?await weather(ends):{failed:'The route has no map points.',places:[]};
  if(state===s){s.wx=wx;rain()}
 }catch(e){if(mine===run){state=null;$('out').hidden=true;if(e?.code==='passcode'){say('');askFor('pass')}else say('Couldn’t get routes. '+explain(e))}}
 finally{if(mine===run)busy(false)}
}

const lum=h=>{const c=[1,3,5].map(i=>{const v=parseInt(h.slice(i,i+2),16)/255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*c[0]+.7152*c[1]+.0722*c[2]};
const col=l=>l.color||'#5b5f66';
const pill=l=>{const p=el('span',{className:'pill',textContent:(l.vehicle==='BUS'?'Bus ':'')+l.line});p.style.background=col(l);p.style.color=lum(col(l))>.18?'#000':'#fff';return p};
const rides=r=>r.legs.filter(l=>l.mode==='TRANSIT');

function render(){
 const {list,sel,fastest,to}=state,r=list[sel];age();
 $('opts').replaceChildren(...list.map((x,i)=>{
  const t=rides(x),pills=el('span',{className:'line'},...(t.length?t.map(pill):['Walk']));
  const tag=[i===0&&'Best match',x===fastest&&'Fastest'].filter(Boolean).join(', ');
  const b=el('button',{type:'button',className:'opt'},pills,el('b',{textContent:mins(x.durationS)}),
   el('small',{textContent:[tag,t.length?(x.changes?plural(x.changes,'change'):'No changes'):'',`${hm(x.leaveMs)} to ${hm(x.arriveMs)}`,mins(x.walkS)+' walking'].filter(Boolean).join(' · ')}));
  b.setAttribute('aria-pressed',i===sel);b.onclick=()=>{if(state.sel!==i){state.sel=i;state.live=null}render();getLive();$('opts').children[i].focus()};return b}));
 let t=r.leaveMs;state.boxes=[];
 const rows=r.legs.map((l,i)=>{
  const walk=l.mode==='WALK',at=walk?t:l.departMs;t=walk?t+l.seconds*1000:l.arriveMs;
  const next=r.legs[i+1],box=el('div');
  if(walk)box.append(el('strong',{textContent:'Walk '+mins(l.seconds)}),el('p',{textContent:'to '+(next?next.from:to)}));
  else box.append(el('span',{className:'line'},pill(l),el('strong',{textContent:l.from})),el('p',{textContent:`Towards ${l.headsign||l.lineName}. ${plural(l.stops,'stop')}, ${mins(l.seconds)}.`}),el('p',{textContent:`Get off at ${l.to}, ${hm(l.arriveMs)}`}));
  if(l.vehicle==='BUS')box.append(state.boxes[i]=el('p',{className:'live'}));
  const li=el('li',{className:walk?'walk':''},el('time',{textContent:hm(at)}),box);li.style.setProperty('--c',walk?'var(--dim)':col(l));return li});
 const end=el('li',{},el('time',{textContent:hm(r.arriveMs)}),el('div',{},el('strong',{textContent:'Arrive: '+to})));end.style.setProperty('--c','var(--red)');rows.push(end);
 if(r.laterMs.length)rows.push(el('li',{},el('span'),el('div',{textContent:'Same route, leaving later: '+r.laterMs.map(hm).join(', ')})));
 $('steps').replaceChildren(...rows);
 $('gmap').hidden=isHome(state.toRaw)||isMe(state.toRaw)||state.toRaw===store.get('home','');$('gmap').href='https://www.google.com/maps/dir/?api=1&travelmode=transit&destination='+encodeURIComponent(addr(state.toRaw));
 live();rain();draw();
}

function crowd(r){
 const box=$('peak'),L=state.live,now=Date.now(),fresh=L?.rides&&now-L.at<=12e4,c=Trip.crowd(r,fresh?L.rides:null,now);box.hidden=!c.rows.length;
 if(!L&&Trip.liveAsk(r).length){box.classList.remove('busy');box.replaceChildren(el('h2',{textContent:'Checking crowds…'}));return}
 box.classList.toggle('busy',c.level==='h'||c.level==='likely');
 const head={h:'Crowded on this trip',likely:'Peak hour. Likely crowded.',m:'Moderately busy',l:'Not crowded',part:'Not crowded where LTA has data',off:'Outside usual peak hours'}[c.level];
 const word=x=>x.source==='usual'?(x.level?'usual peak time':'no LTA data, outside usual peak'):{l:'not crowded',m:'moderate',h:'crowded'}[x.level]+(x.source==='live'?', live':', LTA forecast');
 const busy=c.rows.filter((x,i,a)=>x.busy&&a.findIndex(y=>y.place===x.place&&y.name===x.name)===i);
 box.replaceChildren(el('h2',{textContent:head}),
  el('ul',{className:'hours'},...c.rows.map(x=>el('li',{textContent:`${x.name} at ${x.place}: ${word(x)}`}))),
  ...busy.map(x=>el('p',{textContent:`${x.busyLevel==='h'?'Crowded':'Moderately busy'} at ${x.place} (${x.name}) today: `+x.busy.map(([a,b])=>hm(a)+' to '+hm(b)).join(', ')})),
  el('p',{textContent:c.real?'From LTA. Train levels are for the station, not each train.':(L?.error&&LTA[L.error]||'No LTA crowd data right now.')+' Based on usual peak times.'+(Trip.peak(r.legs).holidaysKnown?'':' Public holidays not checked.')}));
}

function rain(){
 const r=state.list[state.sel],box=$('rain'),wx=state.wx,span=`${hm(r.leaveMs)} to ${hm(r.arriveMs)}`;box.className='rain';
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
  el('p',{className:'air-note',textContent:(worst>250?'Very hazy. Keep time outdoors to a minimum. ':worst>150?'Hazy. Cut down on time outdoors. ':worst>55?'A bit hazy. Go easy on hard exercise outdoors. ':'')+'NEA reading at '+hm(got[0].at)+', not a forecast.'})];
 box.replaceChildren(el('h2',{textContent:head}),...(skies.length?[el('ul',{className:'sky'},...skies)]:[]),...airBits,el('p',{textContent:'Whole trip, '+span+(wx.failed?'. Some weather data is missing: '+wx.failed:'')}),
  el('ul',{className:'hours'},...a.hours.map(h=>el('li',{textContent:`${hm(h.startMs)} hour: ${word[h.level]}`+(h.level==='dry'||h.level==='unknown'||!h.place?'':` at ${h.place}`)+(h.probability==null?'':` (${h.probability}%)`)}))));
}

const map=Trip.streetMap($('frame'),$('map'),$('streets'),t=>{$('mapnote').textContent=t});
function draw(){
 const r=state.list[state.sel],all=r.legs.flatMap(l=>l.points),ts=rides(r);
 $('map').setAttribute('aria-label','Street map of the route from start to '+state.to+(ts.length?' by '+ts.map(l=>l.line).join(', then '):' on foot'));
 const marks=all.length?[[all[0],'Start'],[all.at(-1),state.to]]:[];
 for(const l of ts){if(l.fromPoint)marks.push([l.fromPoint,l.from]);if(l.toPoint)marks.push([l.toPoint,l.to])}
 map.show({legs:r.legs,marks});
}
$('zin').onclick=()=>map.zoom(1.7);$('zout').onclick=()=>map.zoom(1/1.7);$('zfit').onclick=()=>map.fit();

function age(){if(!state)return;const m=Math.floor((Date.now()-state.now)/60000),gone=Date.now()>state.list[state.sel].leaveMs+60000;
 $('checked').textContent='Checked at '+hm(state.now)+(m?` (${m} min ago)`:'')+(gone&&m?'. Time to leave has passed, check again.':'')}
// The list fills whichever box was picked last; it moves on to the other box while that one is empty.
let active='from';
function pick(i){active=i;for(const k of['from','to'])$(k).closest('.field').classList.toggle('on',k===i);$('fills').textContent='Tap a place to fill '+(i==='from'?'From':'To')}
function chips(){const old=store.get('recent',[]).filter(x=>!PRESETS.includes(x)).slice(0,3);
 $('chips').replaceChildren(...['My location',...PRESETS,...old].map(t=>el('button',{type:'button',textContent:t,onclick(){
  $(active).value=t;const other=active==='from'?'to':'from';
  if($(other).value.trim())search();else pick(other)}})))}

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
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installer=e;$('install').hidden=false});
addEventListener('appinstalled',()=>{$('install').hidden=true});
$('install').onclick=async()=>{if(!installer)return;installer.prompt();await installer.userChoice;installer=null;$('install').hidden=true};
if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});

notifyLabel();chips();pick('from');getAlerts();
}
