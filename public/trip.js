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
