// Made by `npm run stamp` from the separate files. Edit those, not this.
// ---- trip.js
(function () {
  'use strict';

  function decodePolyline(str) {
    if (typeof str !== 'string' || !str) return [];
    var points = [];
    var index = 0;
    var lat = 0;
    var lng = 0;
    try {
      while (index < str.length) {
        var result = 0;
        var shift = 0;
        var byte;
        do {
          if (index >= str.length) return [];
          byte = str.charCodeAt(index++) - 63;
          if (byte < 0 || byte > 63 || shift > 30) return [];
          result |= (byte & 0x1f) << shift;
          shift += 5;
        } while (byte >= 0x20);
        lat += (result & 1) ? ~(result >> 1) : (result >> 1);

        result = 0;
        shift = 0;
        do {
          if (index >= str.length) return [];
          byte = str.charCodeAt(index++) - 63;
          if (byte < 0 || byte > 63 || shift > 30) return [];
          result |= (byte & 0x1f) << shift;
          shift += 5;
        } while (byte >= 0x20);
        lng += (result & 1) ? ~(result >> 1) : (result >> 1);
        points.push([lat / 1e5, lng / 1e5]);
      }
      return points;
    } catch (_) {
      return [];
    }
  }

  function unwrap(payload, index) {
    var value = payload;
    if (typeof value === 'string') {
      try { value = JSON.parse(value); }
      catch (error) { throw new Error('Could not parse payload: ' + error.message); }
    }
    if (!value || typeof value !== 'object') throw new Error('Invalid payload');
    if (value.error) throw new Error(String(value.error.message || value.error));
    var results = value.data && value.data.results || value.results;
    if (!Array.isArray(results) || results.length === 0) throw new Error('No results');
    var item = results.find(function (entry) { return entry && entry.index === index; });
    if (!item) item = results[index];
    if (!item) throw new Error('Result item missing');
    if (item.response && item.response.successful === false) {
      var ownError = item.response.error || item.error;
      throw new Error('Tool call failed' + (ownError ? ': ' + String(ownError.message || ownError) : ''));
    }
    var data = item.response && item.response.data;
    if (data == null) throw new Error('Result data missing');
    return data;
  }

  function seconds(value) {
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value;
    if (typeof value !== 'string') return NaN;
    var match = /^\s*(\d+(?:\.\d+)?)\s*s\s*$/.exec(value);
    return match ? Number(match[1]) : NaN;
  }

  function point(location) {
    var ll = location && location.latLng;
    if (!ll || !Number.isFinite(Number(ll.latitude)) || !Number.isFinite(Number(ll.longitude))) return null;
    return [Number(ll.latitude), Number(ll.longitude)];
  }

  function normaliseRoutes(data, nowMs) {
    var routes = data && data.response_data && data.response_data.routes || data && data.routes;
    if (!Array.isArray(routes) || routes.length === 0) return [];
    var output = [];
    routes.forEach(function (raw) {
      try {
        if (!raw) return;
        var durationS = seconds(raw.duration);
        if (!Number.isFinite(durationS)) return;
        var rawLegs = Array.isArray(raw.legs) ? raw.legs : [];
        var steps = [];
        rawLegs.forEach(function (leg) {
          if (leg && Array.isArray(leg.steps)) steps = steps.concat(leg.steps);
        });
        if (!steps.length) return;
        var legs = [];
        var busLegs = 0;
        var walkS = 0;
        var walkBefore = 0;
        var walkAfter = 0;
        var transitCount = 0;
        var firstDepart = null;
        var lastArrive = null;
        var afterLastTransit = false;

        steps.forEach(function (step) {
          if (!step) throw new Error('Malformed step');
          var mode = step.travelMode;
          var secs = seconds(step.staticDuration);
          if (!Number.isFinite(secs)) secs = 0;
          var points = decodePolyline(step.polyline && step.polyline.encodedPolyline);
          if (mode === 'WALK') {
            walkS += secs;
            if (transitCount === 0) walkBefore += secs;
            if (afterLastTransit) walkAfter += secs;
            var said = step.navigationInstruction && step.navigationInstruction.instructions;
            var turn = typeof said === 'string' && said.trim() ? said.replace(/\s+/g, ' ').trim().slice(0, 160) : '';
            var previous = legs[legs.length - 1];
            // OneMap gives every turn of a walk at once, each with where it is.
            var offset = previous && previous.mode === 'WALK' ? previous.points.length : 0;
            var listed = (Array.isArray(step.turns) ? step.turns : []).map(function (t) {
              var best = 0, away = Infinity;
              points.forEach(function (p, i) { var d = Math.hypot(p[0] - t.at[0], p[1] - t.at[1]); if (d < away) { away = d; best = i; } });
              return { text: String(t.text).slice(0, 160), at: offset + best };
            });
            if (previous && previous.mode === 'WALK') {
              previous.seconds += secs;
              if (turn) previous.turns.push({ text: turn, at: previous.points.length });
              previous.turns = previous.turns.concat(listed);
              previous.points = previous.points.concat(points);
            } else legs.push({ mode: 'WALK', seconds: secs, points: points, turns: (turn ? [{ text: turn, at: 0 }] : []).concat(listed) });
            return;
          }
          if (mode !== 'TRANSIT') return;
          var details = step.transitDetails || {};
          var stop = details.stopDetails || {};
          var dep = Date.parse(stop.departureTime);
          var arr = Date.parse(stop.arrivalTime);
          if (!Number.isFinite(dep) || !Number.isFinite(arr) || arr < dep) throw new Error('Invalid transit time');
          var vehicleType = details.transitLine && details.transitLine.vehicle && details.transitLine.vehicle.type;
          var vehicle = /^(SUBWAY|METRO_RAIL|LIGHT_RAIL|HEAVY_RAIL|COMMUTER_TRAIN|RAIL|TRAM|MONORAIL)$/.test(vehicleType) ? 'TRAIN' : vehicleType === 'BUS' ? 'BUS' : 'OTHER';
          if (vehicle === 'BUS') busLegs++;
          var lineObj = details.transitLine || {};
          var color = typeof lineObj.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(lineObj.color) ? lineObj.color : null;
          // Google paints every bus lime. Slate keeps them apart from the train lines without shouting.
          if (vehicle === 'BUS') color = '#6f8597';
          legs.push({
            mode: 'TRANSIT', vehicle: vehicle, line: lineObj.nameShort || lineObj.name || '',
            lineName: lineObj.name || '', color: color, headsign: details.headsign || '',
            from: stop.departureStop && stop.departureStop.name || '',
            to: stop.arrivalStop && stop.arrivalStop.name || '',
            fromPoint: point(stop.departureStop && stop.departureStop.location),
            toPoint: point(stop.arrivalStop && stop.arrivalStop.location),
            departMs: dep, arriveMs: arr, stops: Number.isFinite(Number(details.stopCount)) ? Number(details.stopCount) : 0,
            seconds: secs, points: points
          });
          if (firstDepart === null) firstDepart = dep;
          lastArrive = arr;
          transitCount++;
          afterLastTransit = true;
          walkAfter = 0; // only walking after the final ride counts towards arrival
        });
        var changes = Math.max(0, transitCount - 1);
        var leaveMs = transitCount ? firstDepart - walkBefore * 1000 : nowMs;
        var arriveMs = transitCount ? lastArrive + walkAfter * 1000 : nowMs + durationS * 1000;
        var key = transitCount ? legs.filter(function (leg) { return leg.mode === 'TRANSIT'; }).map(function (leg) { return leg.line + '|' + leg.from + '|' + leg.to; }).join('>') : 'WALK';
        output.push({ durationS: durationS, leaveMs: leaveMs, arriveMs: arriveMs, legs: legs, changes: changes, busLegs: busLegs, walkS: walkS, key: key, laterMs: [] });
      } catch (_) {
        // A malformed route does not prevent usable routes from being returned.
      }
    });
    return output;
  }

  function rank(routes) {
    var groups = new Map();
    (Array.isArray(routes) ? routes : []).forEach(function (route) {
      var key = route.key;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(route);
    });
    var kept = [];
    groups.forEach(function (members) {
      var ordered = members.slice().sort(function (a, b) { return a.arriveMs - b.arriveMs; });
      var best = Object.assign({}, ordered[0], { legs: ordered[0].legs, laterMs: ordered.slice(1).map(function (r) { return r.leaveMs; }).sort(function (a, b) { return a - b; }) });
      kept.push(best);
    });
    // Walking the whole way has no changes, so it would always sort first. The page places it by when you'd get there.
    var onFoot = kept.length > 1 && kept.find(function (r) { return r.key === 'WALK'; });
    if (onFoot) kept.splice(kept.indexOf(onFoot), 1);
    kept.sort(function (a, b) { return a.changes - b.changes || a.busLegs - b.busLegs || a.durationS - b.durationS || a.walkS - b.walkS; });
    var top = kept[0] || null;
    var fastest = null;
    if (top) {
      var shortest = kept.reduce(function (a, b) { return b.durationS < a.durationS ? b : a; }, kept[0]);
      if (top.durationS > shortest.durationS + 600) fastest = shortest;
    }
    var out = { top: top, fastest: fastest, others: kept.filter(function (r) { return r !== top && r !== fastest; }) };
    if (onFoot) out.walk = onFoot;
    return out;
  }

  function assessRain(input) {
    input = input || {};
    var nowMs = Number(input.nowMs);
    var start = Math.max(Number(input.startMs), nowMs);
    var end = Number(input.endMs);
    var hour = 3600000;
    var first = Math.floor(start / hour) * hour;
    var lastExclusive = end > start ? end : start + 1;
    var places = Array.isArray(input.places) ? input.places : [];
    var rankLevel = { dry: 0, unknown: 1, possible: 2, rain: 3 };
    var hours = [];
    for (var bucket = first; bucket < lastExclusive; bucket += hour) {
      var worst = 'dry';
      var worstPlace = '';
      var worstText = '';
      var worstProbability = null;
      var anyEvidence = false;
      var havePlace = false;
      places.forEach(function (place) {
        var level = 'unknown';
        var chosen = null;
        var forecasts = Array.isArray(place && place.forecasts) ? place.forecasts : [];
        forecasts.forEach(function (forecast) {
          var time = Date.parse(forecast && forecast.date_time);
          if (!Number.isFinite(time) || Math.floor(time / hour) * hour !== bucket) return;
          var hasBool = typeof forecast.HasPrecipitation === 'boolean';
          var prob = typeof forecast.precipitation_probability === 'number' && Number.isFinite(forecast.precipitation_probability) ? forecast.precipitation_probability : null;
          if (!hasBool && prob === null) return;
          var fLevel = hasBool && forecast.HasPrecipitation ? 'rain' : prob !== null && prob >= 50 ? 'possible' : 'dry';
          if (!chosen || rankLevel[fLevel] > rankLevel[level]) {
            level = fLevel;
            chosen = { text: forecast.icon_phrase || '', probability: prob };
          }
        });
        if (bucket === Math.floor(nowMs / hour) * hour && place && place.current) {
          var cur = place.current;
          if (cur.has_precipitation === true || cur.has_precipitation === false) {
            var cLevel = cur.has_precipitation ? 'rain' : 'dry';
            if (!chosen || rankLevel[cLevel] > rankLevel[level]) {
              level = cLevel;
              chosen = { text: cur.weather_text || '', probability: null };
            }
          }
        }
        if (chosen) anyEvidence = true;
        if (!havePlace || rankLevel[level] > rankLevel[worst]) {
          worst = level; worstPlace = place && place.name || ''; worstText = chosen && chosen.text || ''; worstProbability = chosen ? chosen.probability : null;
        }
        havePlace = true;
      });
      if (!places.length || !anyEvidence) { worst = 'unknown'; worstPlace = ''; worstText = ''; worstProbability = null; }
      hours.push({ startMs: bucket, level: worst, place: worstPlace, text: worstText, probability: worstProbability });
    }
    var overall = hours.reduce(function (best, h) { return rankLevel[h.level] > rankLevel[best] ? h.level : best; }, 'dry');
    return { level: overall, hours: hours };
  }

  globalThis.Trip = { decodePolyline: decodePolyline, unwrap: unwrap, normaliseRoutes: normaliseRoutes, rank: rank, assessRain: assessRain };
})();

// One Open-Meteo place -> {name, current, forecasts} for Trip.assessRain. 0.2 mm in an hour counts as rain.
Trip.openMeteo=(name,d)=>{
 const h=d?.hourly,mm=d?.current?.precipitation,num=v=>typeof v==='number';
 const feel=(x,i)=>{const g=k=>i==null?x?.[k]:x?.[k]?.[i],o={code:g('weather_code'),temp:g('temperature_2m'),feels:g('apparent_temperature'),humid:g('relative_humidity_2m'),day:g('is_day'),wind:g('wind_speed_10m'),from:g('wind_direction_10m')};return num(o.code)&&num(o.temp)?o:null};
 return{name,sky:feel(d?.current),skies:Array.isArray(h?.time)?h.time.map((t,i)=>({at:t*1000,sky:feel(h,i)})):[],
  current:num(mm)?{has_precipitation:mm>=.1,weather_text:''}:null,
  forecasts:Array.isArray(h?.time)?h.time.map((t,i)=>{const p=h.precipitation?.[i],c=h.precipitation_probability?.[i];
   return{date_time:new Date((t-3600)*1000).toISOString(),HasPrecipitation:num(p)?p>=.2:undefined,precipitation_probability:num(c)?c:undefined,icon_phrase:''}}):null}};

// WMO weather code -> plain words. "Sunny" only in daylight.
Trip.skyWords=(code,day)=>{
 const n=day===0;
 if(code===0)return n?['🌙','Clear night']:['☀️','Sunny'];
 if(code===1)return n?['🌙','Mostly clear']:['🌤️','Mostly sunny'];
 if(code===2)return[n?'☁️':'⛅','Partly cloudy'];
 if(code===3)return['☁️','Cloudy'];
 if(code===45||code===48)return['🌫️','Foggy'];
 if(code>=51&&code<=57)return['🌧️','Cloudy with a light drizzle'];
 if(code>=61&&code<=67)return['🌧️','Rainy'];
 if(code>=80&&code<=82)return['🌧️','Showers'];
 if(code>=95&&code<=99)return['⛈️','Thunderstorm'];
 return null;
};
// The sky at one place and time: the live reading within 30 minutes of now, else the nearest hourly forecast.
// Temperature and humidity are readings for the timestamp itself, so unlike rain they are not moved back an hour.
Trip.skyAt=(place,ms,now)=>{
 let o=ms-now<18e5?place?.sky:null;
 if(!o){const near=(place?.skies||[]).filter(x=>x.sky&&Math.abs(x.at-ms)<=36e5).sort((a,b)=>Math.abs(a.at-ms)-Math.abs(b.at-ms))[0];o=near?.sky}
 const w=o&&Trip.skyWords(o.code,o.day);if(!o)return null;
 const n=v=>typeof v==='number';
 return{icon:w?.[0]||'',text:[w?.[1],Math.round(o.temp)+'°C',n(o.feels)?`feels like ${Math.round(o.feels)}°C`:'',n(o.humid)?`humidity ${Math.round(o.humid)}%`:''].filter(Boolean).join(', ')};
};

// NEA's 1-hour PM2.5 bands (ug/m3): 0-55 Normal, 56-150 Elevated, 151-250 High, 251 and above Very high.
Trip.pmBand=v=>typeof v!=='number'||!(v>=0)?null:v<=55?{colour:'green',word:'Normal'}:v<=150?{colour:'yellow',word:'Elevated'}:v<=250?{colour:'red',word:'High'}:{colour:'red',word:'Very high'};
// NEA's answer -> the reading for the region nearest a [lat, lng] point. Readings are hourly, so anything over 3 hours old is dropped.
Trip.pmAt=(d,point,now)=>{
 const it=d?.data?.items?.[0],at=Date.parse(it?.timestamp),far=r=>(r.labelLocation.latitude-point[0])**2+(r.labelLocation.longitude-point[1])**2;
 if(!point||!(now-at<=108e5))return null;
 const near=(d.data.regionMetadata||[]).filter(r=>r.labelLocation).sort((a,b)=>far(a)-far(b))[0],value=it.readings?.pm25_one_hourly?.[near?.name],band=Trip.pmBand(value);
 return band&&{region:near.name,value,at,...band};
};
// The whole island: lowest and highest region, coloured by the highest.
Trip.pmIsland=(d,now)=>{
 const it=d?.data?.items?.[0],at=Date.parse(it?.timestamp);if(!(now-at<=108e5))return null;
 const all=Object.entries(it.readings?.pm25_one_hourly||{}).filter(([,v])=>Trip.pmBand(v)).sort((a,b)=>a[1]-b[1]);if(!all.length)return null;
 const[region,high]=all.at(-1);return{low:all[0][1],high,region,at,...Trip.pmBand(high)};
};
;
// ---- peak.js
// Peak windows in Singapore minutes of the day. Sources: LTA DataMall guide v6.11 (bus AM 0630-0830, PM 1700-1900)
// and LTA's rail page (train AM 7-9am). LTA gives no evening window for trains, so the bus one is used for both.
// Holidays: Ministry of Manpower. Add 2028 when it is announced.
{
const BUS=[[390,510],[1020,1140]],TRAIN=[[420,540],[1020,1140]],LAST_YEAR=2027;
const HOLIDAYS=new Set(['2026-12-25','2027-01-01','2027-02-06','2027-02-07','2027-02-08','2027-03-10','2027-03-26','2027-05-01','2027-05-17','2027-05-20','2027-08-09','2027-10-28','2027-12-25']);
const DAY=864e5,SGT=8*36e5;
// legs -> {rides:[peak transit legs], holidaysKnown}. A ride counts if any part of it is inside a window.
Trip.peak=legs=>{
 let holidaysKnown=true;
 const rides=legs.filter(l=>{
  if(l.mode!=='TRANSIT')return false;
  for(let d=Math.floor((l.departMs+SGT)/DAY);d*DAY-SGT<=l.arriveMs;d++){
   const day=new Date(d*DAY),w=day.getUTCDay();
   if(day.getUTCFullYear()>LAST_YEAR)holidaysKnown=false;
   if(w===0||w===6||HOLIDAYS.has(day.toISOString().slice(0,10)))continue;
   const t0=d*DAY-SGT;
   if((l.vehicle==='BUS'?BUS:TRAIN).some(([a,b])=>l.departMs<t0+b*6e4&&l.arriveMs>t0+a*6e4))return true;
  }
  return false});
 return{rides,holidaysKnown};
};
}
;
// ---- stations.js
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
;
// ---- stops.js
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
// LTA says which kind of bus is coming. A small line drawing sits on the chip's own line, and a key beside the times spells each one out.
// Double deck is a tall bus seen from the front, single deck a short one. Bendy is seen from the side: two halves with the folding middle between them.
const DECK={SD:['Single deck',14,'M4 7h6a3 3 0 0 1 3 3v8H1v-8a3 3 0 0 1 3-3zM3.5 11.5h7M3.5 18v2M10.5 18v2'],
 DD:['Double deck',14,'M4 1h6a3 3 0 0 1 3 3v14H1V4a3 3 0 0 1 3-3zM1 9.5h12M3.5 5h7M3.5 13h7M3.5 18v2M10.5 18v2'],
 BD:['Bendy bus',30,'M3 7h7a2 2 0 0 1 2 2v8H1V9a2 2 0 0 1 2-2zM20 7h7a2 2 0 0 1 2 2v8H18V9a2 2 0 0 1 2-2zM4 11.5h5M21 11.5h5M12 8.5l1.5 1 1.5-1 1.5 1 1.5-1M12 15.5l1.5-1 1.5 1 1.5-1 1.5 1M13.5 9.5v5M16.5 9.5v5',[6.5,23.5]]};
const svg=(tag,set)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const[k,v]of Object.entries(set))e.setAttribute(k,v);return e};
const draw=(deck,set)=>{const[,w,d,wheels=[]]=DECK[deck],icon=svg('svg',{class:'deck',viewBox:`0 0 ${w} 21`,width:Math.min(w,26),height:21,preserveAspectRatio:'xMidYMax',...set});icon.append(svg('path',{d}),...wheels.map(cx=>svg('circle',{cx,cy:18,r:2})));return icon};
Trip.deckIcon=deck=>DECK[deck]?draw(deck,{role:'img','aria-label':DECK[deck][0]}):'';
Trip.deckKey=()=>{const key=document.createElement('span');key.className='deckkey';
 key.append(...['DD','SD','BD'].map(d=>{const item=document.createElement('span'),name=document.createElement('span');name.textContent=DECK[d][0];item.append(draw(d,{'aria-hidden':'true'}),name);return item}));return key};
let list=null;
Trip.loadStops=()=>list??=Shell.fetch('/api/stops').then(async r=>{const d=await r.json().catch(()=>({}));if(!r.ok||!Array.isArray(d.stops))throw{code:d.error||'lta_down'};return d.stops},()=>{throw{code:'offline'}}).catch(e=>{list=null;throw e});
}
;
// ---- live.js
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
;
// ---- walk.js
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

// Where I am on the route's walking parts. `place` is straight to where the walk ends, whatever is in between; `bearing` is along Google's path, or back to it.
Trip.guide=(route,me,to)=>{
 const o=M(me);let best=null;
 route.legs.forEach((leg,i)=>{
  if(leg.mode!=='WALK'||leg.points.length<2||Trip.insideWalk?.(route.legs,i))return;
  const q=leg.points.map(M),cum=[0];for(let j=1;j<q.length;j++)cum.push(cum[j-1]+Math.hypot(q[j][0]-q[j-1][0],q[j][1]-q[j-1][1]));
  for(let j=1;j<q.length;j++){const[x,y]=q[j-1],dx=q[j][0]-x,dy=q[j][1]-y,len=dx*dx+dy*dy,t=len?Math.max(0,Math.min(1,((o[0]-x)*dx+(o[1]-y)*dy)/len)):0,off=Math.hypot(x+t*dx-o[0],y+t*dy-o[1]);
   if(!best||off<best.off-.01)best={leg,i,off,cum,along:cum[j-1]+t*(cum[j]-cum[j-1])}}});
 if(!best)return null;
 const{leg,cum,along,off}=best,total=cum.at(-1),left=total-along,name=route.legs[best.i+1]?.from||to,goal=route.legs[best.i+1]?.fromPoint??leg.points.at(-1),g=M(goal),direct=Math.hypot(g[0]-o[0],g[1]-o[1]),base={name,left,direct,goal,place:Trip.bearing(me,goal)};
 const at=d=>{d=Math.min(total,d);let j=1;while(j<cum.length-1&&cum[j]<d)j++;const f=cum[j]-cum[j-1]?(d-cum[j-1])/(cum[j]-cum[j-1]):0,a=leg.points[j-1],b=leg.points[j];return[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]};
 if(off>300&&direct>300)return{state:'far',off,name};
 if(direct<20||off<=40&&left<20)return{state:'there',name};
 if(off>40)return{...base,state:'off',off,bearing:Trip.bearing(me,at(along))};
 const next=(leg.turns||[]).map(t=>({text:t.text,in:cum[Math.min(t.at,cum.length-1)]-along})).find(t=>t.in>8);
 return{...base,state:'on',next:next||null,bearing:Trip.bearing(me,at(along+25))};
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

// ---- Ride mode. Where the bus is = how far along the ride's path line. A number is given only when there is one answer.
const apart=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),plain=s=>String(s??'').toLowerCase().replace(/[^a-z0-9]/g,'');
const track=points=>{
 const q=points.map(M),cum=[0];for(let j=1;j<q.length;j++)cum.push(cum[j-1]+apart(q[j],q[j-1]));
 const near=o=>q.slice(1).map((b,i)=>{const[x,y]=q[i],dx=b[0]-x,dy=b[1]-y,len=dx*dx+dy*dy,t=len?Math.max(0,Math.min(1,((o[0]-x)*dx+(o[1]-y)*dy)/len)):0;
  return{d:Math.hypot(x+t*dx-o[0],y+t*dy-o[1]),right:dx*(o[1]-y)<dy*(o[0]-x),along:cum[i]+t*(cum[i+1]-cum[i])}});
 // Every separate place on the path within `max` metres, in ride order. A path that comes back gives more than one.
 const places=(o,max,sides)=>{const all=near(o),out=[];
  for(const x of all.filter((x,i)=>x.d<=max&&![all[i-1],all[i+1]].some(y=>y?.d<x.d&&Math.abs(y.along-x.along)<=120)).sort((a,b)=>a.d-b.d))if(!out.some(y=>Math.abs(y.along-x.along)<=120&&(!sides||y.right===x.right)))out.push(x);
  return out.sort((a,b)=>a.along-b.along)};
 let end=q.length-1;while(end>0&&apart(q[end],q[end-1])<1)end--;
 const way=end>0?[q[end][0]-q[end-1][0],q[end][1]-q[end-1][1]]:[0,0];
 return{q,total:cum.at(-1),near,places,way};
};

// Google's ride matched to LTA's stops: {list: boarding stop to yours, each with `along`; differs} or null when it isn't certain.
Trip.busStops=(leg,routes,stops)=>{
 if(!routes||!stops||!leg.fromPoint||!leg.toPoint||!(leg.points?.length>1))return null;
 const no=Object.keys(routes).find(k=>plain(k)===plain(leg.line));if(!no)return null;
 // A route's line can stop short of an interchange's stop, so it is carried on to both ends of the ride.
 const far=(p,q)=>apart(M(p),M(q))>30,path=[...(far(leg.fromPoint,leg.points[0])?[leg.fromPoint]:[]),...leg.points,...(far(leg.toPoint,leg.points.at(-1))?[leg.toPoint]:[])];
 const T=track(path),by=new Map(stops.map(([code,name,road,lat,lng])=>[code,{code,name,road,at:[lat,lng]}]));
 // Where a stop may be at one end of the ride: those with Google's name, else only the nearest.
 const ends=(list,at,name)=>{const near=list.map((s,i)=>({i,s,d:s?apart(M(s.at),M(at)):1/0})).filter(x=>x.d<=60).sort((a,b)=>a.d-b.d),named=near.filter(x=>plain(x.s.name)===plain(name));
  return(named.length?named:near.filter(x=>x.s.code===near[0].s.code)).map(x=>x.i)};
 const found=[];
 for(const codes of routes[no]){
  const all=codes.map(c=>by.get(c)),starts=ends(all,leg.fromPoint,leg.from),finishes=ends(all,leg.toPoint,leg.to);
  for(const i of starts)for(const j of finishes){
   const n=j-i,diff=leg.stops?Math.abs(n-leg.stops):0;if(n<1||diff>2)continue;
   const part=all.slice(i,j+1);if(part.some(s=>!s))continue;
   // Google sometimes draws a bus along a road it doesn't take. When both ends and the count agree with Google, a few stops may be off that line.
   const spots=part.map((s,k)=>k===n?[]:T.places(M(s.at),60,true)),lone=spots.map((x,k)=>k>0&&k<n&&!x.length),sameEnds=plain(part[0].name)===plain(leg.from)&&plain(part[n].name)===plain(leg.to);
   if(lone.some(Boolean)){if(!sameEnds||!leg.stops||diff||lone.filter(Boolean).length>Math.max(1,(n-1)/3))continue;
    lone.forEach((x,k)=>{if(x)spots[k]=T.places(M(part[k].at),300,true)})}
   // Each stop must lie on the path, in order. Yours is the last time the path goes by it.
   const last=T.places(M(part[n].at),60).at(-1);if(!last)continue;
   // A road can pass near a stop on the way out and serve it on the way back, so take the set of places, in order, that fits the stops best overall:
   // close by, and on the left, where buses drive. Many roads are one line on the map for both directions, so distance alone can't tell them apart.
   let rows=[{cost:0,along:-1/0,up:null}];
   for(let k=0;k<=n&&rows.length;k++){const again=k&&part[k].code===part[k-1].code;
    rows=(k===n?[last]:spots[k]).filter(x=>x.along<=last.along+30).flatMap(x=>{
     const up=rows.filter(r=>x.along>=r.along-(again?-50:30)).reduce((a,r)=>!a||r.cost<a.cost?r:a,null);return up?[{cost:up.cost+x.d*x.d+(x.right&&x.d>2?900:0),along:x.along,up}]:[]})}
   const list=[];let r=rows.reduce((a,x)=>!a||x.cost<a.cost?x:a,null);
   for(let k=n;r?.up;k--,r=r.up)list.unshift({...part[k],along:r.along,...(lone[k]&&{astray:true})});
   let done=0;for(const x of list)done=x.along=Math.max(done,x.along);
   if(list.length===n+1)found.push({list,diff,differs:!!leg.stops&&n!==leg.stops,key:list.map(s=>s.code).join()});
  }
 }
 const best=found.filter(f=>f.diff===Math.min(...found.map(x=>x.diff)));
 return best.length&&best.every(f=>f.key===best[0].key)?{list:best[0].list,differs:best[0].differs}:null;
};

// Seconds without a usable fix before the number goes. A bus can pass a stop in less than 30.
const QUIET=15;
// Follows one ride. Feed it each location fix, then ask view(now) what may be shown. Times are in milliseconds.
Trip.ride=(leg,match,now)=>{
 const T=leg.points?.length>1?track(leg.points):null,list=match?.list??[],D=list.length-1;
 const dest=D>0?M(list[D].at):leg.toPoint?M(leg.toPoint):T?.q.at(-1),destAlong=D>0?list[D].along:T?.total??0,short=D>0&&destAlong-list[D-1].along<200;
 // at: metres along, or null before the first certain position. since: when looking started, for "can't find you".
 let at=null,sure=false,hyps=null,prev=0,passed=0,seen=null,since=now,ok=null,last=now,off=0,beyond=0,missed=false,here=false,bell=false,back=false,stale=false,straight=null,detour=false;
 const unsure=()=>{sure=false;hyps=null};
 const takes=leg.arriveMs>leg.departMs?(leg.arriveMs-leg.departMs)/1000:leg.seconds||0;
 // moving: when and where this bus was first seen under way. reach: when it should get to your stop.
 let moving=null,reach=null;
 // The planned time for the road left, leaning towards this bus's own pace the further it has gone. Small changes are held back so the time doesn't flicker.
 const pace=t=>{
  if(!takes||!(destAlong>0)||at===null||at<=60)return;
  moving??={t,at};const plan=takes/destAlong,gone=at-moving.at,own=gone>0?Math.min(3*plan,Math.max(plan/2,(t-moving.t)/1000/gone)):plan,w=Math.min(.7,gone/3000);
  const next=t+Math.max(0,destAlong-at)*(plan*(1-w)+own*w)*1000;if(reach===null||Math.abs(next-reach)>4e4)reach=next};
 // The last stop passed for someone this far along.
 const lastAt=a=>{let k=0;while(k<D-1&&list[k+1].along<a-30)k++;return k};
 const move=(a,was,o,t)=>{
  at=Math.max(at??0,a);
  // Two fixes in a row past a stop, so one stray fix can't count it. It never goes back.
  const k=lastAt(Math.min(a,was));if(k>passed){passed=k;seen={name:list[k].name,at:t}}
  if(D>0?at>list[D-1].along+30||short&&at>=list[D-1].along-30:destAlong-at<=400)bell=bell||at>60;
  if(at>=destAlong-80&&(apart(o,dest)<=50||destAlong-a<=40))here=true;
 };
 function locate(o,t){
  const cands=T.places(o,100).filter(c=>at===null||c.along>=at-60);
  if(!cands.some(c=>c.d<=60))return;
  ok=t;
  const first=cands[0];
  // Just starting, at the boarding stop: the first time the path comes here.
  if(!back&&first.d<=60&&first.along<=80&&apart(o,T.q[0])<=80){sure=true;stale=false;hyps=null;prev=first.along;move(first.along,first.along,o,t);return}
  // Otherwise follow each place it could be. Going the wrong way along the path rules a place out.
  const next=[];
  for(const h of hyps??[]){const c=cands.find(c=>c.along>=h.max-40&&c.along<=h.along+25*(t-h.t)/1000+100);
   if(c&&!next.some(x=>x.along===c.along))next.push({along:c.along,was:h.along,max:Math.max(h.max,c.along),t,n:h.n+1,born:h.born,from:h.from,many:h.many})}
  if(!next.length){hyps=cands.map(c=>({along:c.along,was:c.along,max:c.along,t,n:1,born:t,from:o,many:cands.length>1}));return}
  hyps=next;const h=next[0];
  // Where there was a choice, only real movement settles it.
  if(next.length===1&&(!h.many||apart(o,h.from)>=80)){sure=true;stale=false;hyps=null;move(h.along,h.was,o,t);prev=h.along}
 }
 return{
  matched:!!match,takes,
  // The app was out of sight: forget what was on screen and look again.
  resume(t){unsure();back=true;stale=true;ok=null;since=t;off=0;beyond=0;straight=null},
  fix(me,accuracy,t){
   if(t<since||t<=last&&ok!==null||missed)return;
   const dt=(t-(ok??last))/1000;last=t;
   if(!(accuracy<=50))return;
   const o=M(me);
   if(!T){if(dest){ok=t;stale=false;straight=apart(o,dest);if(straight<=400)bell=true;if(straight<=50)here=true}return}
   if(ok!==null&&dt>QUIET)unsure();
   // Past your stop, going the way the ride was going. The road can bend that way before the stop too, so the end of the path must be the closest part of it.
   if(at!==null&&at>60&&(beyond||destAlong-at<=25*dt+150)&&apart(o,dest)>100&&T.near(o).reduce((a,b)=>b.d<a.d?b:a).along>=destAlong-30&&(o[0]-dest[0])*T.way[0]+(o[1]-dest[1])*T.way[1]>0){if(++beyond>=2)missed=true;return}
   beyond=0;
   detour=list.some(s=>s.astray&&apart(o,M(s.at))<=600);const off100=!T.near(o).some(x=>x.d<=100);off=off100?off+1:0;
   if(off>=3)unsure();
   if(off100)return;
   if(!sure){locate(o,t);if(sure)pace(t);return}
   const places=T.places(o,60),ahead=places.filter(c=>c.along>=at-60&&c.along<=at+25*dt+100);
   if(ahead.length){const min=Math.min(...ahead.map(c=>c.d)),c=ahead.find(c=>c.d<=min+25);ok=t;move(c.along,prev,o,t);prev=c.along;pace(t)}
   else if(places.some(c=>c.along<at&&c.along>=at-300))ok=t;
  },
  // What is known for certain, for when the phone shuts the app. Afterwards it looks again, as after a lock.
  save:()=>({at,passed,seen,bell,here,missed,moving}),
  back(s,t){({at,passed,seen,bell,here,missed,moving=null}=s);reach=null;if(passed>=D)passed=Math.max(0,D-1);prev=at??0;this.resume(t)},
  // A tap on "Which stop did you just pass?".
  pick(along){const h=hyps?.reduce((a,b)=>Math.abs(b.along-along)<Math.abs(a.along-along)?b:a);if(!h)return;sure=true;stale=false;hyps=null;prev=at=Math.max(at??0,h.along);passed=Math.max(passed,lastAt(h.along+30))},
  view(t){
   const base={stop:D>0?list[D].name:leg.to,seen};
   if(missed)return{...base,state:'passed'};
   // "Get off here" has no number to go wrong, so it stays until you end the ride or pass the stop.
   if(here&&!stale)return{...base,state:'here'};
   // Before the ride has begun, being off the route only means you aren't at the stop yet.
   if(off>=3&&!detour)return{...base,state:at===null&&!back?'away':'off'};
   if(t-(ok??since)>(sure?QUIET:30)*1000){unsure();return{...base,state:'lost'}}
   if(!T){if(straight===null)return{...base,state:'finding'};return{...base,state:here?'here':bell?'soon':'far',metres:straight}}
   if(!sure){
    if(hyps?.length>1&&t-hyps[0].born>=8000)return{...base,state:'unsure',choices:D>0?hyps.map(h=>{const k=lastAt(h.along+30);return{along:h.along,stop:list[k].name,number:k}}):[]};
    return{...base,state:'finding'}}
   if(at<=60&&!passed)return{...base,state:'waiting'};
   if(D<1)return{...base,state:bell?'soon':'far',metres:Math.max(0,destAlong-at),reach};
   const left=bell?1:D-passed;
   return{...base,state:left<=1?'bell':left===2?'ready':'riding',left,next:list[passed+1].name,reach};
  }};
};

// ---- On a train. GPS rarely works underground, so the count is an estimate from the trip's own times: it starts when you say the train is leaving,
// and is put right whenever you tap the station you're at, or the phone does find itself at one.
Trip.rail=(leg,list,now)=>{
 const n=list.length-1,took=Math.max(60*n,(leg.arriveMs-leg.departMs)/1000||120*n),dwell=Math.min(30,took/(3*n)),drive=took-dwell*(n-1),total=list[n].along||1;
 // Seconds from leaving the first station until the train stops at each one.
 const arrive=list.map((s,k)=>k?drive*s.along/total+dwell*(k-1):0);
 let start=null,known=0,near=null,self=false,signs=[];
 const at=(k,t)=>{start=t-arrive[k]*1000;known=k;self=false;signs=[]};
 let past=null;
 // Which stretch a position is on, clear of both its stations: {k, part} where part is how far along, or null.
 const stretch=o=>{for(let k=known;k<n;k++){const a=M(list[k].at),b=M(list[k+1].at),v=[b[0]-a[0],b[1]-a[1]],part=((o[0]-a[0])*v[0]+(o[1]-a[1])*v[1])/(v[0]*v[0]+v[1]*v[1]||1);
  if(part>0&&part<1&&apart([a[0]+v[0]*part,a[1]+v[1]*part],o)<=150&&apart(a,o)>200&&apart(b,o)>200)return{k,part}}return null};
 return{
  list,at,
  // Seconds from the doors closing until the train stops where you get off.
  takes:arrive[n],
  // Not on the train after all: back to waiting.
  wait(){start=null;known=0;near=null;self=false;signs=[]},
  save:()=>({start,known,self}),back(s){start=s.start;known=s.known;self=!!s.self},
  fix(me,accuracy,t){
   if(!(accuracy<=100))return;const o=M(me),k=list.findIndex((s,i)=>i>known&&apart(M(s.at),o)<=200);
   // For a forgotten tap, the count can start by itself, but underground a phone can wrongly say you're stations away while you're still in the queue.
   // So it takes two later stations, one after the other, or a sharp location at one for 15 seconds. Being back where you board starts it over.
   if(start===null){
    if(apart(M(list[0].at),o)<=200)signs=[];
    if(k<1)return;
    signs=[...signs.filter(s=>s.k<=k&&t-s.t<=6e5),{k,t,sharp:accuracy<=50}];
    const here=signs.filter(s=>s.k===k&&s.sharp);
    if(signs[0].k<k&&t-signs[0].t>=2e4||here.length>2&&t-here[0].t>=15e3){at(k,t);self=true}
    return}
   // Two fixes in a row at the same station, so one stray fix can't move the count.
   if(k>0&&near===k){at(k,t);near=null}else near=k>0?k:null;
   // Above ground the phone often places you between two stations. Twice in a row, sharply, moves a count that has fallen behind.
   const s=accuracy<=50&&k<0?stretch(o):null;
   if(s&&past===s.k&&this.view(t).at<s.k){start=t-(arrive[s.k]+s.part*(arrive[s.k+1]-arrive[s.k]))*1000;known=s.k;self=false}
   past=s?s.k:null;
  },
  view(t){
   if(start===null)return{state:'board',stop:list[n].name,left:n,at:0};
   let k=known;while(k<n&&(t-start)/1000>=arrive[k+1])k++;
   return{state:k===n?'here':k===n-1?'ready':'riding',stop:list[n].name,left:n-k,at:k,next:list[k+1]?.name,self,reach:start+arrive[n]*1000}}};
};

// ---- A whole trip: which part you're on, so the right panel shows without a tap. Speed comes from several fixes, never one.
Trip.follow=(route,start)=>{
 const legs=route.legs,walk=i=>legs[i]?.mode==='WALK',bus=i=>legs[i]?.vehicle==='BUS';
 const lines=legs.map(l=>track(l.points?.length>1?l.points:[l.fromPoint,l.toPoint].filter(Boolean)));
 const off=(j,o)=>lines[j].near(o).reduce((a,x)=>Math.min(a,x.d),1/0),gap=(p,o)=>p?apart(M(p),o):1/0;
 let leg=0;
 // fixes: the last minute of good ones. n: how many in a row have met each rule.
 let ride=null,rail=null,auto=false,aboard=false,saidHere=false,near=1/0,gapped=false,heard=start.now,fixes=[],n={},first=0,hold=null,left=null,missed=false,kept=null;
 const hit=(k,yes)=>n[k]=yes?(n[k]||0)+1:0;
 // Where you were around a time: the average of a few seconds of fixes, to take the jitter out.
 const spot=end=>{const some=fixes.filter(f=>f.t<=end&&f.t>end-12000);return some.length?{o:[0,1].map(k=>some.reduce((a,f)=>a+f.o[k],0)/some.length),t:some.reduce((a,f)=>a+f.t,0)/some.length,count:some.length}:null};
 const moved=(t,seconds)=>{const last=fixes.findLast(f=>f.t<=t-seconds*1000);if(!last||t-last.t>60000)return null;const a=spot(last.t),b=spot(t);return b&&{a:a.o,b:b.o,speed:apart(a.o,b.o)/Math.max(1,(b.t-a.t)/1000)}};
 const kind=j=>walk(j)?'walk':bus(j)?'bus':'train';
 const enter=(j,t,self,feed=[])=>{
  // Between two platforms of one station there is nothing to follow outdoors, so the next train's panel shows straight away.
  if(Trip.insideWalk?.(legs,j))j++;
  leg=j;n={};first=0;kept=null;near=1/0;saidHere=false;gapped=false;missed=false;auto=self;aboard=!self;ride=null;const list=kind(j)==='train'?Trip.railStops?.(legs[j]):null;rail=list?Trip.rail(legs[j],list,t):null;
  if(bus(j)){ride=Trip.ride(legs[j],start.match?.(j)??null,feed[0]?.t??t);for(const f of feed)ride.fix(f.me,f.accuracy,f.t)}
 };
 const end=()=>ride&&(start.match?.(leg)?.list.at(-1).at??legs[leg].toPoint);
 function switches(o,t){
  const l=legs[leg],next=legs[leg+1],two=fixes.slice(-2);
  // Just off the bus, but now going faster than anyone walks: still aboard, and past your stop.
  if(left){if(t-left.t>90000)left=null;else{const m=moved(t,15);if(hit('aboard',m&&m.speed>5&&apart(m.b,left.stop)>apart(m.a,left.stop))>=2){leg=left.leg;ride=left.ride;left=null;n={};missed=true;auto=false;aboard=true;return}}}
  if(first){first--;
   const only=legs.map((_,j)=>j).filter(j=>j!==leg&&off(j,o)<=40);
   if(hit('start'+only[0],only.length===1&&off(leg,o)>150)>=2)return enter(only[0],t,true,two);
  }
  if(walk(leg)){
   if(next&&!walk(leg+1)&&hit('board',gap(next.fromPoint,o)<=(bus(leg+1)?40:60))>=2)return enter(leg+1,t,true,two);
  }else if(ride){
   const v=ride.view(t).state,stop=end(),now=spot(t);
   saidHere||=v==='here';aboard||=hit('fast',moved(t,20)?.speed>4)>=3;
   // Got on by mistake: walked away from the stop and never went along the ride.
   if(auto&&!aboard&&walk(leg-1)&&hit('back',gap(l.fromPoint,o)>100&&off(leg,o)>60&&!['riding','ready','bell','here','passed'].includes(v))>=3)return enter(leg-1,t,true);
   if(stop&&now){
    const away=apart(now.o,M(stop)),on=lines[leg].near(now.o).reduce((a,x)=>!a||x.d<a.d?x:a,null),short=on?.d<45&&on.along<lines[leg].total-20;
    if(now.count>1)near=Math.min(near,away);
    const m=moved(t,20);
    // On the bus road short of the stop could still be the bus coming in, so there it takes 120 m.
    if(hit('got',saidHere&&!(short&&away<120)&&!missed&&walk(leg+1)&&!['ready','bell','passed'].includes(v)&&m&&m.speed>=.5&&m.speed<=2.2&&away>=40&&away-near>=25)>=3){
     const was={leg,ride,t,stop:M(stop)};enter(leg+1,t,true);left=was;return}
   }
   // The bell and "passed" are never swapped for another panel, unless the phone was locked or silent and you're no longer riding.
   if((v==='bell'||v==='passed'||missed)&&!(gapped&&!(moved(t,20)?.speed>4)))return;
  }else if(next&&walk(leg+1)){
   const there=gap(l.toPoint,o),path=off(leg+1,o),back=gap(l.fromPoint,o);
   // Not while the train is still moving: "get off" must stay up until it stops.
   if(hit('train',(there<=150&&there<back||path<=60&&path<back)&&!(rail&&moved(t,10)?.speed>3))>=2)return enter(leg+1,t,true);
  }
  // Catching up after a lock or a missed switch: far from this part, and on exactly one later one.
  const later=legs.map((_,j)=>j).filter(j=>j>leg&&off(j,o)<=40),only=off(leg,o)>150&&later.length===1?later[0]:null,
   // On foot, a shortcut can run beside the bus's road, so being on a later ride takes more than walking speed.
   to=only!==null&&walk(leg)&&!(walk(only)&&gapped)&&!(moved(t,20)?.speed>2.5)?null:only;
  for(const k in n)if(k.startsWith('to')&&k!=='to'+to)n[k]=0;
  if(to!==null&&hit('to'+to,true)>=3){left=null;enter(to,t,true,fixes.slice(-3))}
 }
 enter(leg,start.now,true);first=3;
 // Carrying on with a trip after the phone shut the app: the same part, and nothing already passed is forgotten.
 const was=start.back;
 if(was&&legs[was.leg]){
  enter(was.leg,start.now,was.auto);aboard=was.aboard;missed=was.missed;gapped=true;
  if(was.rail)rail?.back(was.rail);if(was.ride&&ride){ride.back(was.ride,start.now);kept=was.ride}
 }
 return{
  save:()=>({leg,auto,aboard,missed,rail:rail?.save()??null,ride:ride?(kept?{...kept,...ride.save(),passed:Math.max(kept.passed,ride.save().passed)}:ride.save()):null}),
  get leg(){return leg},get ride(){return ride},get rail(){return rail},
  fix(me,accuracy,t){
   const before=leg;ride?.fix(me,accuracy,t);rail?.fix(me,accuracy,t);left?.ride.fix(me,accuracy,t);
   if(!(accuracy<=50)||t<=fixes.at(-1)?.t)return;
   const o=M(me);gapped||=t-heard>60000;heard=t;fixes=[...fixes.filter(f=>t-f.t<60000),{me,accuracy,t,o}];
   // After a tap, the rider is believed until they've gone 100 m.
   if(hold){hold.o??=o;if(apart(o,hold.o)<100)return;hold=null;n={}}
   switches(o,t);
   if(leg!==before)ride?.view(t);
  },
  resume(t){gapped||=t-heard>60000;ride?.resume(t);left?.ride.resume(t);fixes=[];n={}},
  // The correction button.
  tap(t){
   const b=this.view(t).button;if(!b)return;
   if(b.kind==='still'){leg=left.leg;ride=left.ride;left=null;missed=true;auto=false;aboard=true;n={}}
   else if(b.kind==='board')aboard=true;
   // Being at the stop isn't being on the bus yet.
   else{left=null;enter(b.leg,t,false);aboard=false}
   hold={o:fixes.at(-1)&&t-fixes.at(-1).t<15000?fixes.at(-1).o:null};
  },
  // LTA's stops can arrive after the ride has begun.
  matched(t){if(ride&&!ride.matched&&start.match?.(leg)){const keep=[auto,aboard,missed],had=kept;enter(leg,t,auto);[auto,aboard,missed]=keep;if(had)ride.back(had,t)}},
  view(t){
   let v=ride?.view(t)??null;
   if(v?.state==='here')saidHere=true;
   if(missed)v={...v,state:'passed'};
   // Until the phone has moved faster than walking, it may just be someone walking along the bus road, so no count.
   else if(v&&!aboard&&(v.state==='riding'||v.state==='ready'))v={state:'boarding',stop:v.stop};
   else if(v&&aboard&&(v.state==='waiting'||v.state==='away'))v={state:'aboard',stop:v.stop};
   // Still waiting: you can't get off yet, so the button says you're on. A train has its own button for that.
   const train=rail?.view(t)??null,waiting=bus(leg)&&!aboard&&(!v||['finding','away','waiting','boarding','lost'].includes(v.state));
   const on=legs.findIndex((l,j)=>j>leg&&l.mode!=='WALK');
   const button=waiting?{kind:'board',leg}:train?.state==='board'?null:!walk(leg)?(legs[leg+1]?{kind:'off',leg:leg+1}:null):left&&t-left.t<=90000?{kind:'still',leg:left.leg}:on>=0?{kind:'at',leg:on}:null;
   return{leg,kind:kind(leg),ride:v,rail:train,waiting,change:Trip.changeTo?.(legs,leg)??null,button};
  }};
};
}
;
// ---- remind.js
// The stop alert: a banner about one stop before yours, even with the phone locked. A server sends it at a booked time,
// and the words stay here for public/sw.js to show. While the app is open the time follows your position.
// When to ring: one stop's worth of time before you arrive, between one and three minutes.
Trip.remindAt=(reach,takes,stops)=>reach-Math.min(18e4,Math.max(6e4,takes*1000/Math.max(stops,1)));
// Keeps at most one alert booked. `book` gives a ticket, `cancel` takes it back.
Trip.reminder=({load,save,book,cancel,note})=>{
 let now_=load();
 const set=x=>{now_=x;save(x)};
 const drop=()=>{const old=now_;if(!old)return;set(null);note(null);if(old.id)cancel({id:old.id,mac:old.mac})};
 return{
  get booked(){return now_},drop,
  async want(leg,key,at,words,now){
   const old=now_,same=old?.key===key;
   if(at-now<2e4){
    // Too close to book. An alert left for later than this would ring after you're off.
    if(old&&(!same||old.at-at>6e4))drop();return}
   // Small changes are left alone, and one ride books a dozen times at most.
   if(same&&(Math.abs(at-old.at)<=6e4||now-old.made<45e3||old.n>=12))return;
   if(old?.id)cancel({id:old.id,mac:old.mac});
   const mine={leg,key,at,made:now,n:same?old.n+1:1};set(mine);
   const ticket=await Promise.resolve().then(()=>{note(words);return book(Math.round((at-now)/1000))}).catch(()=>null);
   // Overtaken while it was being booked.
   if(now_!==mine){if(ticket)cancel(ticket);return}
   if(ticket)set({...mine,id:ticket.id,mac:ticket.mac});else set({...mine,at:0});
  },
 };
};
;
// ---- sun.js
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
;
// ---- sky.js
// A small picture of the sky now: NEA's wind stations, the sun and the moon over Singapore's outline (coast from OpenStreetMap).
{
const COAST='M247.3 109.4L239.3 109.0L232.0 104.8L230.0 101.1L227.8 99.5L228.1 97.0L220.0 89.5L218.7 90.0L217.8 87.3L213.3 87.8L210.7 89.3L198.0 81.3L194.3 82.8L190.4 86.5L186.9 85.0L189.8 79.6L185.5 72.1L180.8 72.2L181.5 73.5L180.4 72.4L180.5 68.9L181.7 71.7L184.0 70.5L183.1 68.1L175.2 63.3L172.7 65.3L174.0 62.9L170.2 60.8L168.6 63.7L167.2 61.9L165.1 63.4L167.3 60.6L165.0 59.1L157.8 60.2L159.1 62.4L157.5 60.3L155.7 60.9L138.5 72.1L137.2 68.9L137.8 71.9L133.9 78.0L126.6 78.6L123.5 76.6L120.3 77.4L120.0 76.5L119.3 77.5L119.6 75.3L115.7 71.6L111.6 72.3L110.8 70.5L106.1 71.5L102.5 73.5L96.4 79.7L92.2 80.7L90.8 82.2L86.5 83.0L84.4 85.2L83.1 89.3L83.7 91.4L77.8 96.1L78.4 97.9L77.3 105.5L75.0 108.0L72.5 114.2L71.4 113.5L70.4 114.7L67.3 121.5L65.5 122.8L64.2 127.0L63.4 126.3L62.1 127.5L62.2 129.3L63.2 129.7L62.8 130.8L62.0 130.2L62.7 130.9L61.9 131.7L61.8 130.3L61.4 131.3L62.3 131.7L61.7 134.1L54.8 144.2L54.4 146.9L55.4 147.3L56.5 144.4L57.7 144.9L53.0 156.8L53.8 164.3L48.7 169.4L48.4 167.5L48.6 169.4L46.6 175.0L48.3 175.0L48.3 177.0L46.0 177.0L48.3 177.5L48.3 179.9L46.0 180.0L49.5 180.0L49.5 181.5L46.2 181.6L47.8 181.7L47.8 183.3L46.2 183.3L47.8 183.4L47.8 185.1L46.2 185.2L49.8 185.2L49.8 186.8L46.0 186.7L46.1 199.1L47.9 200.7L66.5 205.5L75.6 201.6L72.8 199.3L53.5 199.2L53.5 194.9L70.7 194.8L70.7 189.9L52.5 189.9L52.5 186.0L63.9 186.0L67.6 184.3L67.6 181.0L52.5 181.0L52.5 177.1L67.1 177.1L67.1 172.1L65.1 172.1L65.4 166.9L69.6 166.6L70.9 163.9L62.5 149.1L63.9 146.0L64.9 148.2L67.0 148.9L70.6 145.5L71.8 146.4L68.7 150.2L70.7 152.3L70.2 153.1L73.1 149.5L74.7 149.0L73.5 152.0L70.7 154.3L71.3 154.9L72.7 153.7L71.5 155.2L72.8 154.3L71.7 155.5L72.9 154.6L73.6 155.4L72.5 156.4L73.7 155.4L74.9 156.4L73.5 157.7L75.4 156.7L79.1 159.8L80.0 161.4L78.9 162.5L84.5 157.9L81.7 155.0L81.3 151.7L83.5 151.4L83.8 154.0L86.7 157.1L86.4 155.4L87.7 156.8L88.7 156.3L87.6 151.0L88.4 149.6L89.3 150.3L89.8 155.7L95.3 154.7L96.1 150.8L97.4 150.8L100.1 153.0L100.1 154.2L103.7 154.1L103.5 150.9L104.9 150.5L105.2 156.8L105.5 155.4L111.1 155.5L107.0 151.5L105.8 151.5L105.9 150.2L114.4 155.1L115.5 154.3L121.7 155.9L123.0 154.6L123.1 155.3L123.8 154.8L123.5 156.3L126.3 157.3L131.7 155.7L134.1 158.1L132.8 160.5L139.3 164.3L137.5 167.3L130.4 163.1L128.5 163.4L126.9 166.1L138.4 173.0L141.8 167.1L147.3 170.4L142.8 178.1L146.7 180.4L152.2 171.1L157.7 176.3L158.6 174.1L160.5 175.0L162.1 174.1L165.9 176.5L172.8 173.5L176.9 173.3L180.5 176.7L179.6 174.5L180.4 173.8L183.5 177.2L183.7 170.4L187.5 172.4L188.9 175.0L188.4 173.2L194.9 168.1L194.8 166.1L196.1 165.2L198.3 166.0L197.3 166.0L200.2 163.6L203.2 162.8L203.6 161.2L207.3 158.8L238.0 149.3L242.0 148.9L245.8 146.9L257.6 145.8L258.5 147.7L257.8 148.4L261.6 147.4L265.8 149.4L270.0 148.8L273.3 149.9L274.9 149.1L275.4 146.4L279.7 146.4L279.6 144.0L282.9 143.9L283.0 146.3L285.0 146.3L284.9 141.2L280.0 141.3L278.7 138.9L284.8 125.3L285.0 122.4L290.0 124.9L290.5 128.0L291.2 127.2L290.0 124.5L282.5 119.5L274.5 115.9L272.5 116.7L270.3 116.0L271.7 114.0L270.0 113.1L266.3 105.3L259.9 103.0L261.3 104.8L258.5 103.3L253.5 103.6L248.5 108.6L248.6 109.7L247.3 109.4ZM74.2 169.5L73.0 170.4L72.9 173.0L78.1 186.0L81.3 191.7L83.7 192.0L85.7 195.1L83.3 198.0L81.8 195.3L83.8 198.5L93.4 188.7L90.9 178.9L87.7 175.9L90.4 172.9L95.2 177.3L96.8 182.7L106.7 178.1L101.5 174.5L102.5 172.7L103.9 173.3L104.4 172.3L104.7 173.7L112.0 177.7L116.8 174.7L112.1 172.4L117.7 174.0L116.7 172.4L113.3 171.3L117.2 172.4L121.3 169.9L118.8 167.4L115.1 165.9L112.6 161.1L110.4 160.1L109.4 160.9L110.0 160.1L108.9 159.7L108.6 160.4L105.8 159.9L105.2 157.1L105.1 159.8L102.4 159.4L101.2 160.3L96.0 166.5L96.7 167.6L94.5 168.1L92.3 170.7L89.9 168.4L96.3 160.4L89.8 161.1L76.7 169.9L75.6 168.4L74.2 169.5ZM313.7 95.2L314.8 93.6L311.9 88.5L305.7 83.9L293.0 79.6L290.1 76.5L280.2 78.6L272.2 85.8L272.0 88.8L274.3 94.0L279.6 94.4L282.0 92.6L283.8 92.6L282.7 94.8L283.7 96.7L282.9 97.6L275.5 98.3L278.3 104.9L297.7 121.9ZM235.3 92.8L238.0 93.7L239.2 96.0L241.2 96.2L243.4 99.6L250.4 98.1L252.3 97.0L252.0 95.8L254.8 94.7L257.9 95.3L262.5 94.6L261.5 93.8L262.3 90.8L261.0 89.1L258.8 88.5L255.2 89.6L249.9 88.2L243.9 89.9L241.8 88.5L237.9 88.0L238.2 87.1L236.3 85.8L230.0 83.7L225.5 86.7L228.0 89.5L230.0 89.2L230.0 90.4L232.7 90.8L235.3 92.8ZM165.0 177.6L158.5 177.9L164.9 183.3L168.0 184.5L168.0 185.5L173.0 190.0L177.1 188.5L181.8 182.5L180.8 181.4L178.3 182.0L178.0 181.1L169.3 180.4L168.0 178.2L165.0 177.6ZM108.8 209.8L119.2 209.3L120.4 208.2L118.7 206.8L114.5 206.8L115.2 205.8L116.0 206.8L115.2 205.0L112.9 205.5L111.9 204.3L112.8 204.1L110.8 203.6L106.5 204.9L102.8 208.3L108.8 209.8ZM121.1 192.5L134.1 197.0L137.4 197.2L138.4 195.9L136.4 194.4L132.3 193.8L131.0 190.7L129.3 192.0L124.4 190.3L121.2 191.6L121.1 192.5ZM136.7 206.3L134.3 206.7L135.6 205.9L133.3 205.3L131.7 201.6L131.2 207.8L132.0 210.4L134.0 209.4L132.2 211.1L132.6 212.1L134.2 209.9L132.5 213.8L137.2 217.3L139.8 216.0L141.1 212.9L144.0 211.2L144.3 208.7L143.3 205.1L136.7 206.3ZM132.8 193.0L138.4 194.7L139.8 197.3L143.1 197.7L142.0 195.1L134.8 188.5L132.3 189.1L132.8 193.0ZM168.3 177.5L175.2 180.5L178.6 178.8L175.0 175.4L171.9 175.6L168.3 177.5Z';
const D=Math.PI/180,mod=(a,n)=>((a%n)+n)%n,NS='http://www.w3.org/2000/svg';
const XY=([lat,lng])=>[(lng-103.845)*560+180,130-(lat-1.345)*560];

// The moon's direction, height and how much of it is lit. Good to a couple of degrees, plenty for a picture.
Trip.moonAt=(ms,[lat,lng])=>{
 const d=ms/864e5-10957.5,M=(134.963+13.064993*d)*D,F=(93.272+13.22935*d)*D,l=(218.316+13.176396*d+6.289*Math.sin(M))*D,b=5.128*Math.sin(F)*D,e=23.439*D;
 const ra=Math.atan2(Math.sin(l)*Math.cos(e)-Math.tan(b)*Math.sin(e),Math.cos(l)),dec=Math.asin(Math.sin(b)*Math.cos(e)+Math.cos(b)*Math.sin(e)*Math.sin(l)),h=mod(18.697374558+24.06570982441908*d,24)*15*D+lng*D-ra,f=lat*D;
 const g=(357.529+.98560028*d)*D,sun=280.459+.98564736*d+1.915*Math.sin(g),age=mod(l/D-sun,360);
 return{height:Math.asin(Math.sin(f)*Math.sin(dec)+Math.cos(f)*Math.cos(dec)*Math.cos(h))/D,from:mod(Math.atan2(-Math.sin(h),Math.tan(dec)*Math.cos(f)-Math.sin(f)*Math.cos(h))/D,360),
  age,name:age<10||age>350?'New moon':age<80?'Crescent moon':age<=100?'Half moon':age<168?'Nearly full moon':age<=192?'Full moon':age<260?'Just past full moon':age<=280?'Half moon':'Crescent moon'};
};

// NEA's wind stations -> [{point, kmh, from}]. Old readings, and stations missing either half, are dropped.
Trip.winds=(dirs,speeds,now)=>{
 const a=dirs?.data?.readings?.[0],b=speeds?.data?.readings?.[0],at=Date.parse(a?.timestamp);if(!b||!(now-at<=36e5)||!(now-Date.parse(b.timestamp)<=36e5))return null;
 const v=Object.fromEntries((b.data||[]).map(x=>[x.stationId,x.value])),where=Object.fromEntries((dirs.data.stations||[]).map(s=>[s.id,s.location]));
 const list=(a.data||[]).filter(x=>typeof x.value==='number'&&typeof v[x.stationId]==='number'&&where[x.stationId]).map(x=>({point:[where[x.stationId].latitude,where[x.stationId].longitude],kmh:v[x.stationId]*1.852,from:x.value}));
 return list.length?{at,list}:null;
};
// Average as arrows, not as angles: 350 and 10 degrees average to north, not south.
Trip.windMean=list=>{
 let x=0,y=0,s=0;for(const w of list){x+=Math.sin(w.from*D)*w.kmh;y+=Math.cos(w.from*D)*w.kmh;s+=w.kmh}
 return{kmh:s/list.length,from:mod(Math.atan2(x,y)/D,360),steady:s?Math.hypot(x,y)/s:0,min:Math.min(...list.map(w=>w.kmh)),max:Math.max(...list.map(w=>w.kmh))};
};
Trip.windWords=list=>{
 const m=Trip.windMean(list),r=Math.round,feel=m.kmh<2?'Hardly any wind':m.kmh<12?'Light breeze':m.kmh<29?'Breezy':'Strong wind';
 return feel+(m.kmh<2?'':m.steady<.5?', blowing in different directions':` from the ${Trip.compassWord(m.from)}`)+(list.length>1?`, ${r(m.min)} to ${r(m.max)} km/h across the island`:`, about ${r(m.kmh)} km/h`)+'.';
};

// The little picture: Singapore, wind drifting across it, and the sun or moon on the side it is really on.
Trip.skyMap=()=>{
 const box=document.createElement('div'),svg=document.createElementNS(NS,'svg'),canvas=document.createElement('canvas'),cap=document.createElement('p');
 box.className='skymap';svg.setAttribute('viewBox','0 0 360 260');svg.setAttribute('role','img');canvas.width=720;canvas.height=520;canvas.setAttribute('aria-hidden','true');
 const pic=document.createElement('div');pic.className='skypic';pic.append(svg,canvas);box.append(pic,cap);
 let list=[],bits=[],on=false,frame=0,last=0,paused=false;const calm=matchMedia('(prefers-reduced-motion:reduce)');
 // Wind anywhere = nearby stations, nearest counting most.
 const wind=(x,y)=>{let a=0,b=0,t=0;for(const w of list){const k=1/((x-w.x)**2+(y-w.y)**2+120);a+=w.dx*k;b+=w.dy*k;t+=k}return t?[a/t,b/t]:[0,0]};
 const born=b=>Object.assign(b,{x:Math.random()*360,y:Math.random()*260,left:40+Math.random()*90,trail:[]});
 function step(t){
  frame=0;if(!on||paused||!list.length||calm.matches)return;frame=requestAnimationFrame(step);if(t-last<33)return;last=t;
  const c=canvas.getContext('2d');c.setTransform(2,0,0,2,0,0);c.clearRect(0,0,360,260);c.lineCap='round';c.lineWidth=1.7;c.strokeStyle=box.classList.contains('night')?'#d6ecff':'#0d5a94';
  for(const b of bits){const[u,v]=wind(b.x,b.y);b.trail.push([b.x,b.y]);if(b.trail.length>12)b.trail.shift();b.x+=u;b.y+=v;
   for(let i=1;i<b.trail.length;i++){c.globalAlpha=i/b.trail.length*.75*Math.min(1,b.left/12);c.beginPath();c.moveTo(...b.trail[i-1]);c.lineTo(...b.trail[i]);c.stroke()}
   if(--b.left<0||b.x<-9||b.x>369||b.y<-9||b.y>269)born(b)}}
 const go=()=>{if(!frame&&on&&!paused&&list.length&&!calm.matches)frame=requestAnimationFrame(step)};
 const stop=document.createElement('button');stop.type='button';stop.id='windpause';stop.textContent='Pause wind';stop.onclick=()=>{paused=!paused;stop.textContent=paused?'Play wind':'Pause wind';go()};pic.append(stop);
 new IntersectionObserver(e=>{on=e.at(-1).isIntersecting;go()}).observe(pic);calm.addEventListener('change',()=>{canvas.getContext('2d').clearRect(0,0,720,520);go()});
 return{el:box,show({winds,ends,now,code,note}){
  const mid=[1.35,103.82],sun=Trip.sunAt(now,mid),moon=Trip.moonAt(now,mid),night=sun.height<-1,low=!night&&sun.height<9;
  box.classList.toggle('night',night);box.classList.toggle('low',low);
  svg.replaceChildren();const S=(tag,a,txt,to=svg)=>{const e=document.createElementNS(NS,tag);for(const k in a)e.setAttribute(k,a[k]);if(txt)e.textContent=txt;to.append(e);return e};
  if(night)for(let i=0;i<34;i++)S('circle',{cx:(i*97.3)%360,cy:(i*61.7+i*i*3.1)%260,r:i%5?.7:1.2,class:'star'});
  S('path',{d:COAST,class:'land'});
  for(const[t,x,y]of[['N',180,14],['S',180,255],['W',8,134],['E',352,134]])S('text',{x,y,class:'pole'},t);
  const spot=(s,ry=112)=>[180+158*Math.sin(s.from*D),130-ry*Math.cos(s.from*D)];
  if(moon.height>0){const[x,y]=spot(moon),g=S('g',{transform:`translate(${x} ${y})`,class:'moon',opacity:night?1:.55}),r=12,k=Math.cos(moon.age*D)*r,wax=moon.age<180;
   S('circle',{r,class:'dark'},'',g);S('path',{d:`M0 ${-r}A${r} ${r} 0 0 ${wax?1:0} 0 ${r}A${Math.abs(k).toFixed(2)} ${r} 0 0 ${(k>0)===wax?0:1} 0 ${-r}Z`,class:'lit'},'',g)}
  if(!night){const[x,y]=spot(sun),g=S('g',{transform:`translate(${x} ${y})`,class:'sun-pic'});for(let i=0;i<8;i++)S('line',{x1:0,y1:-13,x2:0,y2:-18,transform:`rotate(${i*45})`},'',g);S('circle',{r:9.5},'',g)}
  list=(winds?.list||[]).map(w=>{const[x,y]=XY(w.point),to=(w.from+180)*D,v=Math.min(2.4,.25+w.kmh*.07);return{...w,x,y,dx:Math.sin(to)*v,dy:-Math.cos(to)*v}});
  for(const w of list){const l=7+Math.min(14,w.kmh*.7);S('path',{d:`M0 ${l/2}V${-l/2}M-3.6 ${-l/2+4.4}L0 ${-l/2}L3.6 ${-l/2+4.4}`,transform:`translate(${w.x} ${w.y}) rotate(${w.from+180})`,class:'gust'})}
  (ends||[]).forEach((p,i)=>{const[cx,cy]=XY(p);S('circle',{cx,cy,r:4.2,class:i?'end':'begin'})});
  if(!bits.length)bits=Array.from({length:70},()=>born({}));go();
  const hid=code>=3?', likely behind cloud':'',word=Trip.compassWord;
  const up=night?(moon.height>0?`${moon.name} in the ${word(moon.from)}${hid}.`:'The moon isn’t up right now.'):sun.height>70?`Sun almost overhead${hid}.`:`Sun in the ${word(sun.from)}${hid}.`;
  cap.textContent=(note||(list.length?Trip.windWords(list):''))+' '+up;svg.setAttribute('aria-label','Singapore from above. '+cap.textContent)}};
};
}
;
// ---- map.js
// Singapore's official OneMap tiles, over a simpler street map kept on the phone for when they can't load.
// The simple map is drawn from streets-main.json and streets-small.json (OpenStreetMap, packed as [class, name, polyline]).
// Classes: a motorway/trunk, b primary, c secondary, d tertiary, e small street, l slip road, r rail, w water, p park, s coast.
{
const K=Math.cos(1.35*Math.PI/180),P=([a,b])=>[b*K,-a],NS='http://www.w3.org/2000/svg';
Trip.streetMap=(box,svg,canvas,onStatus,onDrag,onTap)=>{
 const roads={main:null,small:null};let view=null,route=null,mine=null,near=0,facing=null,path=null,aim=null,own=false,follow=false,moved=false,queued=false,W=0,H=0;
 const load=async(k,file)=>{try{const r=await Shell.fetch(file,{},30000);if(!r.ok)throw 0;const rows=await r.json();
   roads[k]=rows.map(([c,name,line])=>{const q=Trip.decodePolyline(line).map(P);let x0=1/0,x1=-1/0,y0=1/0,y1=-1/0;
    for(const[x,y]of q){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}return{c,name,q,x0,x1,y0,y1}});redraw()}
  catch{onStatus('Streets could not load, so this shows the route shape only.')}};
 // Only wanted when OneMap's tiles are missing or slow, because unpacking them is a lot of work for a phone.
 let started=false,due=0,saved=false;const start=()=>{if(started)return;started=true;load('main','streets-main.json').then(()=>load('small','streets-small.json'))};
 const slow=()=>{if(!started&&!due)due=setTimeout(()=>{due=0;if(route&&view&&W&&!tiles(null,Math.min(devicePixelRatio||1,2),true))start()},2500)};
 // Once things are quiet, puts them away on the phone unopened, for a day with no signal.
 const putAway=()=>{if(saved||!navigator.serviceWorker?.controller)return;saved=true;setTimeout(async()=>{for(const f of['/streets-main.json','/streets-small.json'])try{if(!started&&!await caches.match(f))await(await fetch(f)).blob()}catch{}},12000)};
 const redraw=()=>{if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;paint()})}};
 // view.r is the compass direction at the top of the map, in radians. Following keeps you below the middle, to show more of what is ahead.
 const cy=()=>follow?H*.66:H/2;
 const X=([x,y])=>{const a=(x-view.x)*view.z,b=(y-view.y)*view.z,c=Math.cos(view.r),s=Math.sin(view.r);return[W/2+a*c+b*s,cy()-a*s+b*c]};
 const back=(a,b)=>{const c=Math.cos(view.r),s=Math.sin(view.r);return[a*c-b*s,a*s+b*c]};
 const limit=()=>{view.z=Math.max(700,Math.min(700000,view.z))};
 function fit(){moved=false;const q=route.legs.flatMap(l=>l.points).map(P);if(!q.length){view=null;return}
  const xs=q.map(p=>p[0]),ys=q.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),pad=40;
  view={r:0,x:(x0+x1)/2,y:(y0+y1)/2,z:Math.min((W-2*pad)/(x1-x0||1e-6),(H-2*pad)/(y1-y0||1e-6),60000)};limit()}
 const zoom=(f,px=W/2,py=cy())=>{if(!view)return;const old=view.z;view.z*=f;limit();const g=1/old-1/view.z,[a,b]=back(px-W/2,py-cy());view.x+=a*g;view.y+=b*g;moved=true;redraw()};
 const css=n=>{canvas.style.color=`var(${n})`;return getComputedStyle(canvas).color};
 function paint(){
  W=svg.clientWidth;H=svg.clientHeight;if(!route||!W)return;if(!view||!moved)fit();
  const d=Math.min(devicePixelRatio||1,2);canvas.width=W*d;canvas.height=H*d;const c=canvas.getContext('2d');c.scale(d,d);c.clearRect(0,0,W,H);
  if(view){if(!tiles(c,d,true)){streets(c);slow()}tiles(c,d)}lines();dot()}
 // ---- OneMap tiles. Each is placed by its own corners, so it lines up with the route exactly.
 const kept=new Map(),dark=()=>{const t=document.documentElement.dataset.theme;return t?t==='dark':matchMedia('(prefers-color-scheme:dark)').matches};
 function tile(key){
  let t=kept.get(key);if(t&&!(t.bad&&Date.now()-t.bad>3e4)){kept.delete(key);kept.set(key,t);return t}
  const img=new Image();t={img,ok:false,bad:0};kept.set(key,t);img.referrerPolicy='no-referrer';
  img.onload=()=>{t.ok=true;redraw()};img.onerror=()=>{t.bad=Date.now();start()};img.src=`https://www.onemap.gov.sg/maps/tiles/${key}.png`;
  if(kept.size>240)kept.delete(kept.keys().next().value);return t}
 // With `test`, only says whether every tile in view is ready.
 function tiles(c,d,test){
  const tz=Math.max(11,Math.min(19,Math.round(Math.log2(360*K*view.z/256)+(d>1?.9:0)))),n=2**tz,style=dark()?'Night_HD':'Default_HD';
  const far=Math.hypot(W/2,Math.max(cy(),H-cy())),lng=view.x/K,lat=-view.y,dl=far/view.z,row=a=>(1-Math.asinh(Math.tan(a*Math.PI/180))/Math.PI)/2*n,top=j=>Math.atan(Math.sinh(Math.PI*(1-2*j/n)))*180/Math.PI;
  let all=true;if(!test){c.save();c.translate(W/2,cy());c.rotate(-view.r)}
  for(let i=Math.floor((lng-dl/K+180)/360*n);i<=Math.floor((lng+dl/K+180)/360*n);i++)for(let j=Math.floor(row(lat+dl));j<=Math.floor(row(lat-dl));j++){
   const x=((i/n*360-180)*K-view.x)*view.z,y=(-top(j)-view.y)*view.z,w=360/n*K*view.z,h=(top(j)-top(j+1))*view.z;
   if(Math.hypot(Math.max(x,Math.min(0,x+w)),Math.max(y,Math.min(0,y+h)))>far)continue;
   const t=tile(`${style}/${tz}/${i}/${j}`);if(!t.ok)all=false;else if(!test)c.drawImage(t.img,x,y,w+.6,h+.6)}
  if(!test)c.restore();return all}
 function streets(c){
  const z=view.z,hw=Math.hypot(W,H)/z,hh=hw,all=[...(roads.main||[]),...(z>7000&&roads.small||[])].filter(r=>r.x1>view.x-hw&&r.x0<view.x+hw&&r.y1>view.y-hh&&r.y0<view.y+hh);
  const by={};for(const r of all)(by[r.c]??=[]).push(r);
  const path=r=>r.q.forEach((p,i)=>{const[x,y]=X(p);i?c.lineTo(x,y):c.moveTo(x,y)});
  for(const[k,v]of[['p','--park'],['w','--water']]){c.fillStyle=css(v);for(const r of by[k]||[]){c.beginPath();path(r);c.fill()}}
  c.lineJoin=c.lineCap='round';const g=Math.max(.55,Math.min(3.2,z/16000));
  for(const[k,v,w,min]of[['s','--coast',1.5,0],['e','--road',1.3,7000],['d','--road',1.8,2500],['l','--road',1.5,5000],['c','--road',2.4,0],['b','--road',3,0],['a','--road2',3.6,0],['r','--railway',1.2,2500]]){
   if(z<min||!by[k])continue;c.strokeStyle=css(v);c.lineWidth=k==='s'||k==='r'?w:Math.max(.8,w*g);c.setLineDash(k==='r'?[5,4]:[]);c.beginPath();by[k].forEach(path);c.stroke()}
  c.setLineDash([]);names(c,all,z)}
 function names(c,all,z){
  const used=[],seen={};c.font='600 12px Barlow,system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.lineWidth=3;c.strokeStyle=css('--bg');c.fillStyle=css('--dim');
  const min={a:3000,b:7000,c:11000,d:18000,e:42000};
  for(const k of'abcde')for(const r of all){if(r.c!==k||!r.name||z<min[k]||used.length>45)continue;
   const w=c.measureText(r.name).width;let best=null,len=0;
   for(let i=1;i<r.q.length;i++){const a=X(r.q[i-1]),b=X(r.q[i]),l=Math.hypot(b[0]-a[0],b[1]-a[1]),x=(a[0]+b[0])/2,y=(a[1]+b[1])/2;if(l>len&&x>30&&x<W-30&&y>12&&y<H-12){len=l;best=[x,y,Math.atan2(b[1]-a[1],b[0]-a[0])]}}
   if(!best||len<w*.6)continue;let[x,y,t]=best;if(t>Math.PI/2)t-=Math.PI;if(t<-Math.PI/2)t+=Math.PI;
   const bw=Math.abs(Math.cos(t))*w/2+9,bh=Math.abs(Math.sin(t))*w/2+9,b=[x-bw,y-bh,x+bw,y+bh];
   if(used.some(u=>b[0]<u[2]&&b[2]>u[0]&&b[1]<u[3]&&b[3]>u[1])||(seen[r.name]||[]).some(s=>Math.hypot(s[0]-x,s[1]-y)<260))continue;
   used.push(b);(seen[r.name]??=[]).push([x,y]);c.save();c.translate(x,y);c.rotate(t);c.strokeText(r.name,0,0);c.fillText(r.name,0,0);c.restore()}}
 function lines(){
  svg.replaceChildren();const S=(t,a,txt)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);if(txt)e.textContent=txt;svg.append(e)};
  if(!view){S('text',{x:16,y:32},'No map for this route');return}
  const o={fill:'none','stroke-linecap':'round','stroke-linejoin':'round'};
  for(const[i,l]of route.legs.entries()){if(l.points.length<2||Trip.insideWalk(route.legs,i))continue;const points=l.points.map(p=>X(P(p)).map(n=>n.toFixed(1)).join()).join(' ');
   if(l.mode==='WALK'){S('polyline',{points,...o,style:'stroke:var(--bg)','stroke-width':7});S('polyline',{points,...o,style:'stroke:var(--ink)','stroke-width':4,'stroke-dasharray':'1 7'})}
   else{S('polyline',{points,...o,style:'stroke:var(--ink)','stroke-width':9});S('polyline',{points,...o,stroke:l.color||'#5b5f66','stroke-width':6})}}
  const used=[],named=new Set(),inside=(x,y)=>x>=0&&x<=W&&y>=0&&y<=H;
  // A bus ride's stops in between: small dots, named only once zoomed in enough to keep them apart.
  const between=(route.dots||[]).map(([p,name])=>[...X(P(p)),name]).filter(([x,y])=>inside(x,y));
  for(const[x,y]of between)S('circle',{cx:x,cy:y,r:3.5,class:'halt',style:'fill:var(--card);stroke:var(--ink);stroke-width:1.5'});
  route.marks.forEach(([p,name],i)=>{const[x,y]=X(P(p));S('circle',{cx:x,cy:y,r:i<2?7:5,style:`fill:var(${i<2?'--red':'--bg'});stroke:var(--ink);stroke-width:2`});
   if(named.has(name)||x<0||x>W||y<0||y>H)return;named.add(name);const s=name.length>24?name.slice(0,23)+'…':name,w=s.length*7.6;
   for(const dy of[-13,25]){const left=Math.max(6,Math.min(W-w-6,x-w/2)),top=y+dy-13,b=[left,top,left+w,top+17];
    if(top>0&&top+17<H&&!used.some(u=>b[0]<u[2]&&b[2]>u[0]&&b[1]<u[3]&&b[3]>u[1])){used.push(b);S('text',{x:left,y:y+dy},s);break}}});
  if(view.z>60000)for(const[x,y,name]of between){const s=name.length>24?name.slice(0,23)+'…':name,w=s.length*7.6,b=[x+8,y-9,x+8+w,y+8];
   if(b[2]<W&&!used.some(u=>b[0]<u[2]&&b[2]>u[0]&&b[1]<u[3]&&b[3]>u[1])){used.push(b);S('text',{x:x+8,y:y+4},s)}}}
 // You: a dot, how unsure the location is, a blue pointer for the way the phone faces, and a brown arrow for the way the path goes.
 // On foot, two lines: the walking route in brown, and blue dashes straight to the place, in the colours of the arrows that follow them.
 function dot(){
  if(!mine||!view)return;const[x,y]=X(P(mine)),S=(t,a)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);svg.append(e)},r=near/111320*view.z;
  if(aim){const o={fill:'none','stroke-linecap':'round','stroke-linejoin':'round'},points=aim.points.map(p=>X(P(p)).map(n=>n.toFixed(1)).join()).join(' '),[gx,gy]=X(P(aim.goal)),line={x1:x,y1:y,x2:gx,y2:gy,'stroke-linecap':'round'};
   S('polyline',{points,...o,stroke:'#fff','stroke-width':10});S('polyline',{points,...o,stroke:'#7a4526','stroke-width':6,class:'route-line'});
   S('line',{...line,stroke:'#fff','stroke-width':7});S('line',{...line,stroke:'#1b75d0','stroke-width':4,'stroke-dasharray':'9 9',class:'straight-line'});
   S('circle',{cx:gx,cy:gy,r:9,fill:'#c0271c',stroke:'#fff','stroke-width':3})}
  if(r>12&&r<Math.max(W,H))S('circle',{cx:x,cy:y,r,fill:'#1b75d0','fill-opacity':.13,stroke:'#1b75d0','stroke-opacity':.4});
  if(facing!==null)S('path',{d:'M0 -30 L13 -9 Q0 -17 -13 -9 Z',transform:`translate(${x} ${y}) rotate(${facing-view.r*180/Math.PI})`,fill:'#1b75d0',stroke:'#fff','stroke-width':2.5,'stroke-linejoin':'round',class:'facing'});
  if(path!==null)S('path',{d:'M0 -58 L13 -36 L0 -42 L-13 -36 Z',transform:`translate(${x} ${y}) rotate(${path-view.r*180/Math.PI})`,fill:'#3e2718',stroke:'#fff','stroke-width':2.5,'stroke-linejoin':'round',class:'path-way'});
  S('circle',{cx:x,cy:y,r:9,fill:'#1b75d0',stroke:'#fff','stroke-width':3,class:'me'})}
 const centre=()=>{if(!follow||!mine||!view)return;
  // On foot the map shows you and the place together, and closes in as you get near. Your own zoom is left alone.
  if(aim&&!own){const a=P(mine),b=P(aim.goal);view.z=Math.max(70000,Math.min(260000,W*.42/Math.max(1e-9,Math.hypot(a[0]-b[0],a[1]-b[1]))))}
  [view.x,view.y]=P(mine);view.r=facing===null?0:facing*Math.PI/180;moved=true};
 // On the page a finger always scrolls, so a swipe is never caught by the map, and a tap opens it full screen.
 // Full screen, or with a mouse: one finger or the mouse drags, two fingers zoom. Plain wheel still scrolls the page; Ctrl or Cmd with wheel zooms.
 const loose=()=>{if(!follow)return;const[x,y]=back(0,H/2-cy());follow=false;view.x+=x/view.z;view.y+=y/view.z;onDrag?.()};
 const pan=(dx,dy)=>{if(!view)return;loose();const[x,y]=back(dx,dy);view.x-=x/view.z;view.y-=y/view.z;moved=true;redraw()};
 const fingers=new Map();let full=false,touch=false;
 svg.addEventListener('click',()=>{if(touch&&!full)onTap?.()});
 svg.addEventListener('pointerdown',e=>{touch=e.pointerType!=='mouse';if(!view||touch&&!full)return;fingers.set(e.pointerId,[e.clientX,e.clientY]);try{svg.setPointerCapture(e.pointerId)}catch{}});
 svg.addEventListener('pointermove',e=>{const a=fingers.get(e.pointerId);if(!a||!view)return;const b=[e.clientX,e.clientY];
  if(fingers.size===1)pan(b[0]-a[0],b[1]-a[1]);
  else{const o=[...fingers].find(([i])=>i!==e.pointerId)[1],r=svg.getBoundingClientRect(),was=Math.hypot(a[0]-o[0],a[1]-o[1]),is=Math.hypot(b[0]-o[0],b[1]-o[1]);if(was>5&&is>5)own=true,zoom(is/was,(b[0]+o[0])/2-r.left,(b[1]+o[1])/2-r.top)}
  fingers.set(e.pointerId,b)});
 for(const t of['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(t,e=>fingers.delete(e.pointerId));
 svg.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();own=true;const r=svg.getBoundingClientRect();zoom(Math.exp(-e.deltaY/200),e.clientX-r.left,e.clientY-r.top)},{passive:false});
 const size=new ResizeObserver(redraw);size.observe(svg);matchMedia('(prefers-color-scheme:dark)').addEventListener('change',redraw);
 const theme=new MutationObserver(redraw);theme.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
 return{pan,dots(list){if(route){route.dots=list;redraw()}},full(on){full=on;fingers.clear();redraw()},show(r){route=r;view=null;moved=false;putAway();redraw()},zoom(...a){own=true;zoom(...a)},me(p,accuracy=0){mine=p;near=accuracy;centre();redraw()},face(deg){facing=deg;centre();redraw()},path(deg){if(path!==deg){path=deg;redraw()}},aim(a){if(aim?.goal!==a?.goal||aim?.points!==a?.points){const other=aim?.goal!==a?.goal;aim=a;if(other){own=false;if(follow&&!a&&view)view.z=260000}centre();redraw()}},
  follow(on){follow=on;own=false;if(on&&view){if(view.z<200000)view.z=260000;centre()}else if(view)view.r=0;redraw()},fit(){moved=false;redraw()},info:()=>({z:view?.z,r:view?.r,follow,tiles:[...kept.values()].filter(t=>t.ok).length,main:roads.main?.length,small:roads.small?.length})};
};
}
;
// ---- app.js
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
;
