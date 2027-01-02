{
const{$,el,store,ask}=Page;
const WHY={no_lta_key:'Live bus times are off. Add LTA_ACCOUNT_KEY in Vercel, then redeploy.',lta_key_refused:'LTA refused the key. Check LTA_ACCOUNT_KEY in Vercel, then redeploy.',offline:'You seem to be offline. Connect, then try again.',passcode:'This app needs its passcode. Search for a route on the Plan page once to enter it.',
 loc_denied:'Location is turned off for this app. Allow it in your browser or phone settings, or search for a stop.',loc_failed:'Couldn’t find where you are. Try again, or search for a stop.'};
const why=e=>WHY[e?.code]||'LTA didn’t answer. Try again in a moment.';
const noPlace=(e,code)=>['not_found','bad_postal'].includes(e?.code)?'Couldn’t find postal code '+code+'. Check the number.':['offline','passcode'].includes(e?.code)?WHY[e.code]:['busy','quota'].includes(e?.code)?'Too many postal code searches for now. Try again later, or search by stop name or road.':'Couldn’t look up that postal code. Try again, or search by stop name or road.';
const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Singapore',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}),MOST=8;
const say=t=>{$('msg').textContent=t;$('msg').hidden=!t};
const saved=()=>{const s=store.get('stops',[]);return Array.isArray(s)?s.filter(x=>x&&/^\d{5}$/.test(x.code)&&typeof x.name==='string').slice(0,MOST):[]};
let stops=null,open=null,near=null,times=new Map(),places=new Map(),asking=false,used=Date.now(),failed=null;

// ---- What is on screen: one stop, search results, nearby stops, or the saved ones.
const wanted=()=>open?[open.code]:$('q').value.trim()||near?[]:saved().map(s=>s.code);
function draw(){
 const q=$('q').value.trim(),view=q?'found':near?'near':open?'stop':'home';
 $('stop').hidden=view!=='stop';$('home').hidden=view!=='home';$('found').hidden=view!=='found'&&view!=='near';
 if(view==='stop')drawStop();else if(view==='home')drawHome();else drawFound(q);
 document.title=(view==='stop'?open.name+' - ':'')+'Da Bus stops - Da Map';
}
const row=(s,extra)=>el('li',{},el('button',{type:'button',className:'stoprow',onclick:()=>show(s)},el('strong',{textContent:s.name}),el('span',{textContent:[s.code,s.road,extra].filter(Boolean).join(' · ')})));
// Stops around a postal code. Each code is asked for once; one that failed is asked for again when it is next typed or entered.
async function locate(code){
 if(places.has(code))return;places.set(code,{});
 try{places.set(code,{at:(await ask('/api/route',{postal:code})).at})}catch(e){places.set(code,{error:noPlace(e,code)})}
 if(Trip.postalCode($('q').value)===code)draw();
}
const again=code=>{if(places.get(code)?.error)places.delete(code);return locate(code)};
function drawPostal(code){
 const p=places.get(code),list=p?.at&&stops?Trip.nearStops(stops,p.at):[];
 $('foundh').textContent=p?.error||(!p?.at||!stops?'Finding stops near '+code+'…':list.length?'Bus stops near '+code:'No bus stops within 1 km of '+code);
 $('foundlist').replaceChildren(...list.map(s=>row(s,'about '+away(s.m))));
}
const away=m=>m<1000?Math.max(10,Math.round(m/10)*10)+' m away':'1 km away';
function drawFound(q){
 const code=Trip.postalCode(q);if(code)return drawPostal(code);
 if(q&&!stops){$('foundh').textContent='Finding stops…';$('foundlist').replaceChildren();return}
 const list=q?Trip.findStops(stops,q):near;
 $('foundh').textContent=q?(list.length?'Bus stops':'No bus stop matches “'+q+'”'):list.length?'Nearest bus stops':'No bus stops within 1 km of you';
 $('foundlist').replaceChildren(...list.map(s=>row(s,s.m===undefined?'':away(s.m))));
}
const fresh=t=>t&&Date.now()-t.at<12e4;
const inMin=b=>b.min?b.min+' min':'Now';
function drawHome(){
 const list=saved();$('none').hidden=!!list.length;
 $('savedlist').replaceChildren(...list.map(s=>{
  const b=row(s),t=times.get(s.code),soon=fresh(t)?t.services.flatMap(v=>{const n=Trip.comingBuses(v.next,Date.now())[0];return n?[{no:v.no,...n}]:[]}).sort((a,b)=>a.at-b.at).slice(0,6):null;
  b.firstChild.append(el('span',{className:'soonest'},...(soon?.length?soon.map(n=>el('span',{},el('b',{textContent:n.no}),' '+inMin(n))):[soon?'No buses due right now':failed?'No live times':'Checking live times…'])));return b}));
}
function drawStop(){
 const on=saved().some(s=>s.code===open.code),t=times.get(open.code),now=Date.now();
 $('name').textContent=open.name;$('where').textContent=[open.code,open.road].filter(Boolean).join(' · ');
 $('save').setAttribute('aria-pressed',on);$('save').lastChild.textContent=on?'Saved':'Save';
 const ok=fresh(t);$('asof').textContent=ok?'Updated '+clock.format(t.at)+(now-used>12e5?'. Paused, tap Refresh.':''):failed?why(failed):t?'These times are out of date. Tap Refresh.':'Checking live times…';
 $('key').hidden=!ok||!t.services.length;
 $('decks').replaceChildren(...(ok&&t.services.some(v=>v.next.some(b=>b.deck))?[Trip.deckKey()]:[]));
 if(ok&&!t.services.length){$('services').replaceChildren(el('li',{className:'empty',textContent:'LTA lists no buses here right now. Services may have stopped for the night.'}));return}
 $('services').replaceChildren(...(ok?t.services:[]).map(v=>{
  const list=Trip.comingBuses(v.next,now),to=v.to&&stops&&Trip.stopBy(stops,v.to)?.name;
  return el('li',{},el('b',{className:'no',textContent:v.no}),el('span',{className:'dest',textContent:to?'to '+to:''}),
   el('div',{className:'times'},...(list.length?list.map(b=>el('span',{className:'bus '+(b.load||'')},el('b',{textContent:(b.tracked?'':'~')+inMin(b)}),el('small',{},Trip.loadWord[b.load]||'Load unknown',Trip.deckIcon(b.deck)))):[el('span',{className:'gone',textContent:'No estimate right now'})])))}));
}

// ---- Live times, every 30 seconds while the page is in view, for up to 20 minutes after it was last used.
async function refresh(){
 const codes=wanted();if(!codes.length||asking)return;asking=true;
 try{const d=await ask('/api/stop',{codes});for(const s of d.stops??[])if(s)times.set(s.code,{...s,at:Date.now()});failed=null}catch(e){failed=e}
 asking=false;draw();
 // Something else was opened while waiting.
 if(!failed&&wanted().some(c=>!times.has(c))&&wanted().join()!==codes.join())refresh();
}
const touch=()=>{used=Date.now()};
for(const t of['pointerdown','keydown'])addEventListener(t,touch,{passive:true});
setInterval(()=>{if(document.hidden)return;if(Date.now()-used<12e5&&!['no_lta_key','lta_key_refused'].includes(failed?.code))refresh()},30000);
setInterval(()=>{if(!document.hidden&&!$('q').value.trim()&&!near)draw()},10000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){touch();draw();refresh()}});

// ---- Moving around. Each stop has its own address, so Back, bookmarks and sharing work.
function show(s,push=true){
 open=s;near=null;$('q').value='';say('');if(push)history.pushState(null,'','/bus.html?stop='+s.code);
 draw();refresh();if(push){scrollTo(0,0);$('name').focus({preventScroll:true})}
}
function home(){open=null;near=null;draw();refresh()}
async function fromUrl(){
 const code=new URLSearchParams(location.search).get('stop');$('q').value='';near=null;
 if(!/^\d{5}$/.test(code??''))return home();
 const known=saved().find(s=>s.code===code);if(known)show(known,false);
 try{stops??=await Trip.loadStops();const s=Trip.stopBy(stops,code);if(s)show(s,false);else if(!known){home();say('There is no bus stop '+code+'.')}}catch(e){if(!known){home();say(why(e))}}
}
addEventListener('popstate',fromUrl);
$('all').onclick=()=>{history.pushState(null,'','/bus.html');home();$('q').focus()};
$('refresh').onclick=()=>{touch();refresh()};
$('save').onclick=()=>{
 const list=saved(),on=list.some(s=>s.code===open.code);
 if(!on&&list.length>=MOST){say('You can save up to '+MOST+' stops. Open a saved one and tap Saved to remove it first.');return}
 const kept=store.set('stops',on?list.filter(s=>s.code!==open.code):[...list,{code:open.code,name:open.name,road:open.road}]);
 say(kept?'':'This browser wouldn’t save the stop.');$('done').textContent=on?'Removed from saved stops':'Saved on this device';drawStop()};
$('fromhere').onclick=()=>Page.plan('from',Trip.stopLabel(open));$('tohere').onclick=()=>Page.plan('to',Trip.stopLabel(open));

// ---- Search and nearby. Both happen on this device, except that a postal code is looked up by Google.
const need=async()=>{try{stops??=await Trip.loadStops();return true}catch(e){say('Couldn’t get the list of bus stops. '+why(e));return false}};
$('q').addEventListener('input',async()=>{near=null;say('');const code=Trip.postalCode($('q').value);if(code)again(code);draw();if(!stops&&$('q').value.trim()&&await need())draw()});
$('find').onsubmit=async e=>{e.preventDefault();const q=$('q').value.trim();if(!q)return;const code=Trip.postalCode(q);if(code){again(code);draw();$('q').blur();await need();return draw()}if(!await need())return;const hit=Trip.findStops(stops,q);if(hit.length===1||hit[0]?.code===q)show(hit[0]);else{draw();$('q').blur()}};
$('nearby').onclick=async()=>{
 if(!navigator.geolocation)return say(WHY.loc_failed);
 $('nearby').disabled=true;say('Finding where you are…');
 try{
  const p=await new Promise((ok,no)=>navigator.geolocation.getCurrentPosition(ok,e=>no({code:e.code===1?'loc_denied':'loc_failed'}),{enableHighAccuracy:true,timeout:12000,maximumAge:20000}));
  if(await need()){say('');$('q').value='';near=Trip.nearStops(stops,[p.coords.latitude,p.coords.longitude]);draw()}
 }catch(e){say(why(e))}finally{$('nearby').disabled=false}
};
fromUrl();need().then(ok=>ok&&draw());
}
