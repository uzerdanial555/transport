import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../public/trip.js'; import '../public/walk.js';

// Simulated rides on made-up roads, in metres east and north of a point.
const LAT = 110574, LNG = Math.cos(1.35 * Math.PI / 180) * 111320, at = ([x, y]) => [1.3 + y / LAT, 103.8 + x / LNG];
const road = corners => {
  const cum = [0]; for (let i = 1; i < corners.length; i++) cum.push(cum[i - 1] + Math.hypot(corners[i][0] - corners[i - 1][0], corners[i][1] - corners[i - 1][1]));
  const xy = s => { let j = 1; while (j < corners.length - 1 && cum[j] < s) j++; const f = (s - cum[j - 1]) / (cum[j] - cum[j - 1]), a = corners[j - 1], b = corners[j]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; };
  return { xy, total: cum.at(-1), points: corners.map(at) };
};
const row = (code, name, [x, y]) => [code, name, 'Test Rd', ...at([x, y])];
// A ride along `r` calling at these distances. Returns the leg, the phone's stop list and LTA's route list.
const trip = (r, alongs, extra = {}) => {
  const stops = alongs.map((s, i) => row(String(10000 + i), 'Stop ' + i, r.xy(s)));
  const leg = { line: '961', from: 'Stop 0', to: 'Stop ' + (alongs.length - 1), fromPoint: at(r.xy(alongs[0])), toPoint: at(r.xy(alongs.at(-1))), stops: alongs.length - 1, points: r.points, ...extra };
  return { leg, stops, routes: { 961: [stops.map(s => s[0])] } };
};
const seeded = seed => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const gauss = rand => Math.sqrt(-2 * Math.log(rand())) * Math.cos(2 * Math.PI * rand());

// The path ends at your stop, as Google's does.
const MARKS = [0, 400, 800, 1150, 1600, 2100, 2500, 2850, 3200, 3900];
const R = road([[0, 0], [0, 1600], [900, 1600], [900, 3000]]);
const T0 = 1_000_000;
function setup(r = R, marks = MARKS) {
  const t = trip(r, marks);
  // On the loop, the seventh stop is the second one again, visited on the way back.
  if (r === LOOP) t.routes[961][0][6] = t.routes[961][0][1];
  const match = Trip.busStops(t.leg, t.routes, t.stops);
  assert.ok(match, 'matched');
  const ride = Trip.ride(t.leg, match, T0);
  let now = T0, rand = seeded(7);
  return {
    ride, match, leg: t.leg, D: marks.length - 1,
    seed: n => { rand = seeded(n); }, rand: () => rand(),
    // One fix `dt` seconds after the last, with the phone truly `s` metres along (or at an exact spot).
    go(s, dt = 2, { noise = 0, accuracy = 10, side = 0, spot } = {}) {
      now += dt * 1000; const [x, y] = spot ?? r.xy(s);
      ride.fix(at([x + side + noise * gauss(rand), y + noise * gauss(rand)]), accuracy, now); return ride.view(now);
    },
    wait(seconds) { now += seconds * 1000; return ride.view(now); },
    resume(seconds) { now += seconds * 1000; ride.resume(now); return ride.view(now); },
  };
}
// Stops still to go for a bus truly this far along.
const truly = (s, marks = MARKS) => marks.length - 1 - marks.slice(1, -1).filter(m => m < s).length;
const noNumber = (v, state) => { assert.equal(v.state, state); assert.equal(v.left, undefined); };

test('matches the ride and lists the boarding stop first and yours last', () => {
  const { match } = setup();
  assert.deepEqual(match.list.map(s => s.name), MARKS.map((_, i) => 'Stop ' + i)); assert.equal(match.differs, false);
  assert.ok(match.list.every((s, i) => Math.abs(s.along - MARKS[i]) < 5));
});
test('the opposite direction and the stop across the road are not matched', () => {
  const t = trip(R, MARKS), back = [...t.stops].reverse().map((s, i) => ['2' + s[0].slice(1), 'Opp ' + s[1], s[2], s[3], s[4] + 20 / LNG]);
  const stops = [...back, ...t.stops], right = t.routes[961][0], wrong = back.map(s => s[0]);
  assert.equal(Trip.busStops(t.leg, { 961: [wrong] }, stops), null);
  const m = Trip.busStops(t.leg, { 961: [wrong, right] }, stops);
  assert.deepEqual(m.list.map(s => s.code), right);
});
test('a matching name wins over a nearer stop', () => {
  const t = trip(R, MARKS), nearer = row('30000', 'Elsewhere', [0, 1]), named = row('30001', 'Stop 0', [30, 0]);
  const m = Trip.busStops(t.leg, { 961: [['30000', '30001', ...t.routes[961][0].slice(1)]] }, [...t.stops, nearer, named]);
  assert.equal(m.list[0].code, '30001');
});
test('no match: wrong service, stop off the path, count far out, two different lists, or no data', () => {
  const t = trip(R, MARKS), codes = t.routes[961][0];
  assert.equal(Trip.busStops(t.leg, { 962: [codes] }, t.stops), null);
  assert.equal(Trip.busStops({ ...t.leg, stops: 5 }, t.routes, t.stops), null);
  const stray = row('40000', 'Stray', [500, 400]);
  assert.equal(Trip.busStops(t.leg, { 961: [[...codes.slice(0, 3), '40000', ...codes.slice(4)]] }, [...t.stops, stray]), null);
  const twin = row('40001', 'Twin', [5, 800]);
  assert.equal(Trip.busStops(t.leg, { 961: [codes, codes.map((c, i) => (i === 2 ? '40001' : c))] }, [...t.stops, twin]), null);
  assert.equal(Trip.busStops(t.leg, null, t.stops), null); assert.equal(Trip.busStops(t.leg, t.routes, null), null);
  assert.ok(Trip.busStops({ ...t.leg, line: ' 961 ' }, t.routes, t.stops));
});
test('a count that differs from Google\'s by up to 2 still matches, and says so', () => {
  const t = trip(R, MARKS);
  assert.equal(Trip.busStops({ ...t.leg, stops: 7 }, t.routes, t.stops).differs, true);
});
test('waiting at the boarding stop before the bus comes', () => {
  const s = setup();
  for (let i = 0; i < 100; i++) noNumber(s.go(0, 3, { noise: 8 }), 'waiting');
});

test('200 noisy rides at 60 km/h: the count is never wrong, never rises, and the bell always comes in time', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const t = setup(); t.seed(seed * 977);
    let s = 0, shown = Infinity, bell = null, here = false;
    const see = v => {
      assert.ok(!['off', 'lost', 'passed', 'unsure'].includes(v.state), `seed ${seed}: ${v.state} at ${s}`);
      if (v.left === undefined) return;
      // Never counted early by more than the noise, and never late by more than two 5-second fixes past the 30 m mark.
      assert.ok(v.left >= truly(s + 45) && v.left <= truly(s - 250), `seed ${seed}: ${v.left} shown at ${s}, truly ${truly(s)}`);
      assert.ok(v.left <= shown, `seed ${seed}: count rose`); shown = v.left;
      if (v.state === 'bell') bell ??= s;
    };
    for (let i = 0; i < 3; i++) see(t.go(0, 2, { noise: 15 }));
    let stop = 1;
    while (s < MARKS.at(-1)) {
      const dt = 1 + t.rand() * 4; s = Math.min(s + 60 / 3.6 * dt, MARKS[stop]);
      let v = t.go(s, dt, { noise: 15 }); see(v); here ||= v.state === 'here';
      if (s === MARKS[stop]) {
        // Halts at every other stop, and drives past the rest.
        if (stop % 2 || stop === t.D) for (let k = 0; k < 8; k++) { v = t.go(s, 2, { noise: 15 }); see(v); here ||= v.state === 'here'; }
        stop++;
      }
    }
    assert.ok(bell !== null && bell < MARKS.at(-1) - 50 && bell > MARKS.at(-2) - 45, `seed ${seed}: bell at ${bell}`);
    assert.ok(here, `seed ${seed}: never said get off`);
  }
});
test('stops skipped without halting are all counted', () => {
  const t = setup(); t.go(0); t.go(0);
  let v; for (let s = 30; s <= 2400; s += 45) v = t.go(s, 3);
  assert.equal(v.left, truly(2400)); assert.equal(v.next, 'Stop 6'); assert.equal(v.stop, 'Stop 9');
});
test('two left is get ready, one left is the bell, then get off here', () => {
  const t = setup(); t.go(0);
  const states = []; for (let s = 0; s <= 3900; s += 20) { const v = t.go(s, 2); if (v.state !== states.at(-1)) states.push(v.state); }
  assert.deepEqual(states, ['waiting', 'riding', 'ready', 'bell', 'here']);
});
test('starting mid-ride needs two agreeing fixes', () => {
  const t = setup();
  noNumber(t.go(1300), 'finding');
  assert.equal(t.go(1330).left, truly(1330));
});
test('one stray fix never counts a stop', () => {
  const t = setup(); t.go(0); for (let s = 0; s <= 700; s += 30) t.go(s, 2);
  assert.equal(t.go(850, 6).left, truly(700)); assert.equal(t.go(730, 2).left, truly(730));
});
test('walking to the stop first is not called off route', () => {
  const t = setup(); let v; for (let i = 0; i < 5; i++) v = t.go(0, 2, { side: -300 + i * 10 });
  noNumber(v, 'away'); t.go(0); assert.equal(t.go(0).state, 'waiting');
});
test('a tunnel: no number after 15 s, and none again until two fixes agree', () => {
  const t = setup(); t.go(0); for (let s = 0; s <= 900; s += 30) t.go(s, 2);
  assert.ok(t.wait(14).left); const lost = t.wait(2); noNumber(lost, 'lost'); assert.equal(lost.seen.name, 'Stop 2'); assert.ok(lost.seen.at > T0);
  noNumber(t.go(2200, 40), 'finding');
  assert.equal(t.go(2230).left, truly(2230));
});
test('a weak signal hides the number', () => {
  const t = setup(); t.go(0); for (let s = 0; s <= 900; s += 30) t.go(s, 2);
  let v; for (let i = 0; i < 17; i++) v = t.go(930, 2, { accuracy: 80 });
  noNumber(v, 'lost');
});
test('back from the background: the old number is gone until two fresh fixes agree', () => {
  const t = setup(); t.go(0); for (let s = 0; s <= 900; s += 30) t.go(s, 2);
  noNumber(t.resume(5), 'finding');
  noNumber(t.go(1200, 1), 'finding');
  assert.equal(t.go(1230).left, truly(1230));
});
test('off route: three fixes over 100 m away hide the number', () => {
  const t = setup(); t.go(0); for (let s = 0; s <= 900; s += 30) t.go(s, 2);
  assert.ok(t.go(930, 2, { side: 250 }).left); assert.ok(t.go(960, 2, { side: 250 }).left);
  noNumber(t.go(990, 2, { side: 250 }), 'off');
  noNumber(t.go(1020), 'finding');
  assert.equal(t.go(1050).left, truly(1050));
});
test('two fixes more than 100 m beyond your stop: passed', () => {
  const t = setup(); t.go(0); for (let s = 0; s <= 3900; s += 40) t.go(s, 3);
  assert.equal(t.go(0, 8, { spot: [900, 3080] }).state, 'here');
  assert.equal(t.go(0, 3, { spot: [900, 3120] }).state, 'here');
  noNumber(t.go(0, 3, { spot: [900, 3170] }), 'passed');
});
test('get off here stays through lost signal, but not through a return from the background', () => {
  const t = setup(); t.go(0); let v; for (let s = 0; s <= 3900; s += 40) v = t.go(s, 3);
  assert.equal(t.go(3900).state, 'here'); assert.equal(t.wait(60).state, 'here');
  noNumber(t.resume(5), 'finding');
});
test('passed while the app was out of sight', () => {
  const t = setup(); t.go(0); for (let s = 0; s <= 3600; s += 40) t.go(s, 3);
  t.resume(10); t.go(0, 10, { spot: [900, 3120] });
  noNumber(t.go(0, 3, { spot: [900, 3170] }), 'passed');
});

// Up a road, round, and back down the other side of it: stops 1 and 6 are the same place passed twice.
const LOOP = road([[0, 0], [0, 1500], [400, 1500], [400, 1900], [15, 1900], [15, 0]]);
const LOOPMARKS = [0, 500, 1000, 1500, 2300, 3300, 4085, 4585];
test('a ride that visits the same stop twice asks rather than guesses', () => {
  const t = setup(LOOP, LOOPMARKS);
  noNumber(t.go(700), 'finding');
  let v; for (let i = 0; i < 6; i++) v = t.go(700, 2, { noise: 5 });
  noNumber(v, 'unsure'); assert.equal(v.choices.length, 2);
  t.ride.pick(v.choices[1].along);
  assert.equal(t.go(700).left, LOOPMARKS.length - 1 - v.choices[1].number);
});
test('movement settles which way you are going, and the number is right', () => {
  for (let seed = 1; seed <= 100; seed++) for (const [start, ] of [[600], [3600]]) {
    const t = setup(LOOP, LOOPMARKS); t.seed(seed * 131);
    let v, shown = false;
    for (let s = start; s < start + 700; s += 25) {
      v = t.go(s, 2, { noise: 12 });
      if (v.left !== undefined) { shown = true; assert.ok(v.left >= truly(s + 45, LOOPMARKS) && v.left <= truly(s - 250, LOOPMARKS), `seed ${seed}: ${v.left} at ${s}`); }
    }
    assert.ok(shown, `seed ${seed} from ${start}`);
  }
});
test('boarding a loop counts from the first time round', () => {
  const t = setup(LOOP, LOOPMARKS); t.go(0);
  let v; for (let s = 0; s <= 700; s += 30) v = t.go(s, 2);
  assert.equal(v.left, truly(700, LOOPMARKS));
});
test('without a match it goes by distance, with no stop count', () => {
  const t = trip(R, MARKS), ride = Trip.ride(t.leg, null, T0);
  let now = T0; const go = s => { ride.fix(at(R.xy(s)), 10, now += 2000); const v = ride.view(now); assert.equal(v.left, undefined); return v; };
  assert.equal(go(0).state, 'waiting');
  const states = []; let v;
  for (let s = 40; s <= 3900; s += 20) { v = go(s); if (v.state !== states.at(-1)) { states.push(v.state); } if (s === 2000) assert.ok(Math.abs(v.metres - 1900) < 20); }
  assert.deepEqual(states, ['waiting', 'far', 'soon', 'here']); assert.equal(v.stop, 'Stop 9');
});
test('a stop the road passes on the way out but serves on the way back is counted on the way back', () => {
  // Out along y = 0, back along y = 45. Stop 1 stands beside the road back.
  const r = road([[0, 0], [1000, 0], [1000, 45], [0, 45]]), t = trip(r, [0, 700, 1545, 2045]);
  assert.equal(Math.round(Trip.busStops(t.leg, t.routes, t.stops).list[2].along), 1545);
});
test('a road that bends past your stop before reaching it does not say you passed it', () => {
  // Goes 150 m beyond the stop's line, 130 m to the side, then comes back and arrives heading the same way.
  const r = road([[0, 0], [0, 1000], [130, 1000], [130, 700], [260, 700], [260, 850]]), t = setup(r, [0, 500, 1580]);
  t.go(0); for (let s = 0; s < 1500; s += 20) assert.notEqual(t.go(s, 2).state, 'passed', `at ${s}`);
});
test('a road the bus drives both ways: a stop is counted when it is on the left', () => {
  // Out east and back west along the same line. The first stop is on the left going out, the second on the left coming back.
  const r = road([[0, 0], [1000, 0], [0, 0.5]]), t = trip(r, [0, 500, 1500, 1950]);
  t.stops[1] = row('10001', 'Stop 1', [500, 12]); t.stops[2] = row('10002', 'Stop 2', [500, -12]);
  const spot = codes => Trip.busStops(t.leg, { 961: [codes] }, t.stops).list.slice(1, -1).map(s => Math.round(s.along / 10) * 10);
  assert.deepEqual(spot(['10000', '10001', '10002', '10003']), [500, 1500]);
  assert.deepEqual(spot(['10000', '10002', '10003']), [1500]);
  assert.deepEqual(spot(['10000', '10001', '10003']), [500]);
});
