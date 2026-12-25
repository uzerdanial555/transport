import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../public/trip.js'; import '../public/walk.js';

// Made-up trips in metres east and north of a point, ridden with 15 m of jitter and a slow drift on top.
const LAT = 110574, LNG = Math.cos(1.35 * Math.PI / 180) * 111320, at = ([x, y]) => [1.3 + y / LAT, 103.8 + x / LNG];
const along = (a, b, s) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]); return [a[0] + (b[0] - a[0]) * s / d, a[1] + (b[1] - a[1]) * s / d]; };
const walkLeg = (a, b) => ({ mode: 'WALK', points: [at(a), at(b)], turns: [] });
const rideLeg = (vehicle, line, a, b) => ({ mode: 'TRANSIT', vehicle, line, from: line + ' start', to: line + ' end', fromPoint: at(a), toPoint: at(b), stops: 0, points: [at(a), at(b)] });
// Stops every 400 m from a to b.
const stopsFor = (a, b) => { const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 400); return { list: Array.from({ length: n + 1 }, (_, i) => ({ code: String(i), name: 'Stop ' + i, at: at(along(a, b, i * 400)), along: i * 400 })) }; };
// Walk east 200 m, bus north 2 km, walk east 300 m, train north 4 km, walk east 200 m.
const P = [[0, 0], [200, 0], [200, 2000], [500, 2000], [500, 6000], [700, 6000]];
const ROUTE = { legs: [walkLeg(P[0], P[1]), rideLeg('BUS', '53', P[1], P[2]), walkLeg(P[2], P[3]), rideLeg('TRAIN', 'EW', P[3], P[4]), walkLeg(P[4], P[5])] };
const STOPS = { 1: stopsFor(P[1], P[2]) };
const seeded = seed => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const gauss = rand => Math.sqrt(-2 * Math.log(rand())) * Math.cos(2 * Math.PI * rand());

function setup(seed = 1, { route = ROUTE, match = STOPS, noise = 15 } = {}) {
  let now = 1_000_000, pos = [0, 0], drift = [0, 0];
  const rand = seeded(seed * 977 + 13), f = Trip.follow(route, { now, match: i => match[i] });
  const t = {
    f, seen: [], view: () => f.view(now),
    // One fix at `p`, `dt` seconds after the last.
    fix(p, dt = 2, accuracy = 12) {
      now += dt * 1000; pos = p; drift = drift.map(d => d * .97 + gauss(rand) * noise * .1);
      f.fix(at([p[0] + gauss(rand) * noise + drift[0], p[1] + gauss(rand) * noise + drift[1]]), accuracy, now);
      const v = f.view(now); const last = t.seen.at(-1);
      if (last?.leg !== v.leg) t.seen.push({ leg: v.leg, state: v.ride?.state, pos: p, now });
      return v;
    },
    // Moves in a straight line at `speed` m/s, checking every view on the way.
    go(to, speed, check) {
      const from = pos, d = Math.hypot(to[0] - from[0], to[1] - from[1]);
      for (let s = 0; s < d;) { const dt = 1 + rand() * 3; s = Math.min(d, s + speed * dt); const v = t.fix(along(from, to, s), dt); check?.(v, s); }
      return t.view();
    },
    stay(seconds, check) { const p = pos; for (let s = 0; s < seconds; s += 2) { const v = t.fix(p); check?.(v); } return t.view(); },
    lock(seconds) { now += seconds * 1000; f.resume(now); return f.view(now); },
    wait(seconds) { now += seconds * 1000; return f.view(now); },
    tap() { f.tap(now); return f.view(now); },
    legs: () => t.seen.map(x => x.leg),
  };
  return t;
}
const seeds = (n, run) => { for (let seed = 1; seed <= n; seed++) run(seed); };
const count = v => v.ride?.left;
// Walks to the stop and waits, then rides to `s` metres up the bus road.
const board = t => { t.go(P[1], 1.3); t.stay(20); };
const rideTo = (t, s, speed = 11, check) => t.go([200, s], speed, check);

// Now and then the jitter hides that you got off, and it takes the "I got off" tap. It must be rare.
let taps = 0;
test('one tap: walk, bus, walk, train, walk, each switching by itself', () => { seeds(100, seed => {
  const t = setup(seed);
  t.fix(P[0]);
  t.go(P[1], 1.3, v => assert.equal(count(v), undefined, `seed ${seed}: count while walking`));
  t.stay(30); assert.equal(t.view().leg, 1, `seed ${seed}`);
  let bell = false;
  rideTo(t, 2000, 11, v => { assert.equal(v.leg, 1, `seed ${seed}: left the bus early`); bell ||= v.ride.state === 'bell'; });
  t.stay(16, v => assert.equal(v.leg, 1, `seed ${seed}`));
  assert.ok(bell, `seed ${seed}: no bell`); assert.equal(t.view().ride.state, 'here', `seed ${seed}`);
  t.go([370, 2000], 1.3);
  if (t.view().leg === 1) { taps++; t.tap(); }
  assert.equal(t.view().leg, 2, `seed ${seed}: still on the bus`);
  t.go(P[3], 1.3);
  t.stay(10); assert.equal(t.view().leg, 3, `seed ${seed}: train`);
  t.lock(1200); t.fix(P[4]); t.stay(8); assert.equal(t.view().leg, 4, `seed ${seed}: off the train`);
  t.go(P[5], 1.3);
  assert.deepEqual(t.legs(), [0, 1, 2, 3, 4], `seed ${seed}`);
}); assert.ok(taps <= 2, `${taps} of 100 needed a tap`); });

test('start: the first walk, unless the fixes clearly put you on one other part', () => seeds(50, seed => {
  const near = setup(seed); near.fix(P[0]); near.stay(10); assert.equal(near.view().leg, 0);
  const onBus = setup(seed); onBus.fix([200, 900]); onBus.stay(10); assert.equal(onBus.view().leg, 1, `seed ${seed}`);
}));

test('a tap on "I’m on Bus 53" counts at once', () => {
  const t = setup(4); t.fix([200, 900]);
  const fresh = setup(4); fresh.fix(P[0]); assert.deepEqual(fresh.view().button, { kind: 'at', leg: 1 }); fresh.tap();
  fresh.fix([200, 900]); fresh.stay(10); assert.equal(count(fresh.view()), undefined); assert.deepEqual(fresh.view().button, { kind: 'board', leg: 1 }); fresh.tap(); assert.ok(count(fresh.view()));
});
test('walk to bus needs the stop, and goes back to walking if you head off elsewhere', () => seeds(50, seed => {
  const t = setup(seed); t.fix([100, 0]); t.stay(10); assert.equal(t.view().leg, 0);
  t.go(P[1], 1.3); t.stay(10); assert.equal(t.view().leg, 1, `seed ${seed}`);
  t.go([0, -40], 1.3); assert.equal(t.view().leg, 0, `seed ${seed}: not back to walking`);
}));

test('pacing about at the stop for 10 minutes switches once and no more', () => seeds(40, seed => {
  const t = setup(seed); t.fix([150, 0]);
  for (let i = 0; i < 10; i++) { t.go([225, 25], 1); t.go([180, -20], 1); t.go([200, 30], 1, v => assert.equal(count(v), undefined)); }
  assert.deepEqual(t.legs(), [0, 1], `seed ${seed}`);
}));

test('walking along the bus road past the stop never shows a stop count', () => seeds(100, seed => {
  const t = setup(seed); t.fix(P[0]); board(t);
  t.go([200, 900], 1.4, v => assert.equal(count(v), undefined, `seed ${seed}: count ${count(v)}`));
}));

test('a bus crawling at 1.5 m/s is never taken for walking, and the bell still comes', () => seeds(60, seed => {
  const t = setup(seed); t.fix(P[0]); board(t);
  let bell = false;
  rideTo(t, 2000, 1.5, v => { assert.equal(v.leg, 1, `seed ${seed}: taken for walking`); bell ||= v.ride.state === 'bell'; });
  assert.ok(bell, `seed ${seed}: no bell`);
}));
test('a bus stuck just short of your stop stays a bus', () => seeds(60, seed => {
  const t = setup(seed); t.fix(P[0]); board(t); rideTo(t, [1880, 1930, 1955, 1965][seed % 4]);
  t.stay(600, v => assert.equal(v.leg, 1, `seed ${seed}`));
  // Then stop and go up to your stop.
  for (let s = t.view().leg && 1965; s <= 2000; s += 7) { rideTo(t, s, 1.5, v => assert.equal(v.leg, 1, `seed ${seed}`)); t.stay(30, v => assert.equal(v.leg, 1, `seed ${seed}`)); }
}));

test('got off: only after "Get off here", and walking away', () => seeds(60, seed => {
  const t = setup(seed); t.fix(P[0]); board(t); rideTo(t, 2000); t.stay(16);
  t.go([260, 2000], 1.3); t.stay(4);
  t.go([370, 2000], 1.3); assert.equal(t.view().leg, 2, `seed ${seed}`);
  // From "ready" or the bell, nothing walks you off.
  const early = setup(seed); early.fix(P[0]); board(early); rideTo(early, 1450);
  early.go([290, 1450], 1.3, v => assert.equal(v.leg, 1, `seed ${seed}`));
}));

test('crawling past your stop while aboard: once the bus speeds up, it says you passed it', () => seeds(60, seed => {
  const t = setup(seed); t.fix(P[0]); board(t); rideTo(t, 2000); t.stay(10);
  t.go([200, 2070], 1.5); t.go([200, 2600], 10);
  const v = t.view(); assert.equal(v.leg, 1, `seed ${seed}`); assert.equal(v.ride.state, 'passed', `seed ${seed}`);
}));

test('for 90 s after getting off, "Still on" goes back to the ride as passed', () => {
  const t = setup(3); t.fix(P[0]); board(t); rideTo(t, 2000); t.stay(16); t.go([330, 2000], 1.3);
  assert.deepEqual(t.view().button, { kind: 'still', leg: 1 });
  const v = t.tap(); assert.equal(v.leg, 1); assert.equal(v.ride.state, 'passed');
  const later = setup(3); later.fix(P[0]); board(later); rideTo(later, 2000); later.stay(16); later.go([330, 2000], 1.3);
  assert.deepEqual(later.wait(100).button, { kind: 'at', leg: 3 });
});

test('a train with no fixes for 20 minutes, and fixes back at the far station', () => seeds(50, seed => {
  // Taps: at the stop, on the bus, off it, at the station.
  const onTrain = () => { const t = setup(seed); t.fix(P[0]); t.tap(); t.tap(); t.tap(); t.tap(); assert.equal(t.view().leg, 3); return t; };
  const t = onTrain();
  t.lock(1200); t.fix([500, 5990]); t.stay(10); assert.equal(t.view().leg, 4, `seed ${seed}`);
  const still = onTrain(); still.fix(P[3]); still.stay(120); assert.equal(still.view().leg, 3, `seed ${seed}: at the boarding station`);
}));

test('walk to train needs two fixes at the station', () => seeds(50, seed => {
  const route = { legs: [walkLeg([0, 0], [300, 0]), rideLeg('TRAIN', 'EW', [300, 0], [300, 4000])] };
  const t = setup(seed, { route, match: {} }); t.fix([0, 0]); t.stay(10); assert.equal(t.view().leg, 0);
  t.go([300, 0], 1.3); t.stay(10); assert.equal(t.view().leg, 1, `seed ${seed}`);
}));

test('reopened three parts later, it catches up', () => seeds(50, seed => {
  const t = setup(seed); t.fix(P[0]); board(t); rideTo(t, 600);
  t.lock(1500); t.fix([620, 6000]); t.stay(20); assert.equal(t.view().leg, 4, `seed ${seed}`);
}));

test('the bell and "passed" are never swapped for a walking panel', () => seeds(50, seed => {
  const t = setup(seed); t.fix(P[0]); board(t); rideTo(t, 1750); assert.equal(t.view().ride.state, 'bell');
  // The bus is diverted past a later part of the trip.
  t.go([620, 6000], 14, v => assert.ok(v.leg === 1, `seed ${seed}: ${v.leg}`));
}));
test('a lock that hides and then shows the app still catches up', () => seeds(30, seed => {
  const t = setup(seed); t.fix(P[0]); board(t); rideTo(t, 1750);
  t.lock(1500); t.lock(0); t.fix([620, 6000]); t.stay(20); assert.equal(t.view().leg, 4, `seed ${seed}`);
}));

test('if two later parts fit, it stays where it is', () => seeds(50, seed => {
  const route = { legs: [walkLeg([0, 0], [100, 0]), rideLeg('TRAIN', 'A', [100, 0], [100, 3000]), rideLeg('TRAIN', 'B', [900, 0], [900, 2000]), rideLeg('TRAIN', 'C', [900, 2000], [900, 0])] };
  const t = setup(seed, { route, match: {} }); t.fix([0, 0]); t.stay(10); t.lock(600); t.fix([900, 1000]); t.stay(60);
  assert.equal(t.view().leg, 0, `seed ${seed}`);
}));

test('bus to bus with no walk between: the rider taps, and automatic switching waits 100 m', () => {
  const route = { legs: [walkLeg([0, 0], [200, 0]), rideLeg('BUS', '53', P[1], P[2]), rideLeg('BUS', '14', P[2], [2000, 2000]), walkLeg([2000, 2000], [2100, 2000])] };
  seeds(30, seed => {
    const t = setup(seed, { route, match: { 1: STOPS[1], 2: stopsFor(P[2], [1800, 2000]) } });
    t.fix(P[0]); board(t); rideTo(t, 2000); t.stay(16); t.go([240, 2000], 1.3); t.stay(60);
    assert.equal(t.view().leg, 1, `seed ${seed}`); assert.deepEqual(t.view().button, { kind: 'off', leg: 2 });
    assert.equal(t.tap().leg, 2); t.stay(20, v => assert.equal(v.leg, 2));
  });
  // A tap wins over what the fixes say until you've moved on.
  const t = setup(5); t.fix(P[1]); t.stay(10); assert.equal(t.view().leg, 1);
  assert.equal(t.tap().leg, 1); assert.equal(t.tap().leg, 2); t.go([200, 60], 1.3, v => assert.equal(v.leg, 2)); t.stay(30, v => assert.equal(v.leg, 2));
});

test('a weak fix switches nothing, and a lost ride shows no number', () => {
  const t = setup(2); t.fix(P[0]); for (let i = 0; i < 6; i++) t.fix(P[1], 2, 80);
  assert.equal(t.view().leg, 0);
  const r = setup(2); r.fix(P[0]); board(r); rideTo(r, 900); assert.ok(count(r.view()));
  assert.equal(r.wait(20).ride.state, 'lost'); assert.equal(count(r.lock(5)), undefined);
});

test('a shortcut on foot, along the bus’s road and far from the path, stays on the walking panel', () => {
  // The path goes 400 m west and round to the stop; the shortcut follows the road the bus will take, 160 m or more away from the path.
  const at = (x, y) => [1.3 + y / 110574, 103.8 + x / (Math.cos(1.35 * Math.PI / 180) * 111320)];
  const route = { legs: [{ mode: 'WALK', points: [at(300, 600), at(-400, 600), at(-400, 0), at(0, 0)] },
    { mode: 'TRANSIT', vehicle: 'BUS', line: '15', from: 'Stop A', to: 'Stop B', fromPoint: at(0, 0), toPoint: at(300, 2000), points: [at(0, 0), at(300, 0), at(300, 2000)] },
    { mode: 'WALK', points: [at(300, 2000), at(500, 2000)] }] };
  let t = 1e6; const f = Trip.follow(route, { now: t });
  for (let y = 600; y > 60; y -= 2.7) { f.fix(at(300, y), 10, t += 2000); assert.equal(f.view(t).kind, 'walk', `at ${Math.round(y)} m`); }
  // But carried along the same road at bus speed, it does catch up.
  const g = Trip.follow(route, { now: t }); let y = 600; for (; y > 420; y -= 2.7) g.fix(at(300, y), 10, t += 2000);
  for (; y < 1500; y += 20) g.fix(at(300, y), 10, t += 2000);
  assert.equal(g.view(t).kind, 'bus');
});

// ---- The phone shuts the app in the background. What was saved starts a new follower, as if the app was opened again.
const reopen = (f, now, match) => Trip.follow(ROUTE, { now, match, back: JSON.parse(JSON.stringify(f.save())) });
test('a bus ride carries on after the app was shut, even before the stop list has loaded', () => seeds(30, seed => {
  const t = setup(seed); t.fix(P[0]); board(t); rideTo(t, 1000); const before = count(t.view()); assert.ok(before > 0);
  let now = 2_000_000, list = null; const f = reopen(t.f, now, i => list?.[i]);
  assert.equal(f.view(now).leg, 1); assert.equal(f.view(now).ride.state, 'finding');
  list = STOPS; f.matched(now);
  for (let s = 1100; s < 1400; s += 22) { now += 2000; f.fix(at([200, s]), 10, now); }
  const v = f.view(now); assert.equal(v.leg, 1); assert.ok(['riding', 'ready'].includes(v.ride.state), v.ride.state); assert.equal(v.ride.left, 2); assert.ok(v.ride.left <= before);
}));
test('a train count carries on by the clock while the app was shut', async () => {
  await import('../public/stations.js');
  const leg = { mode: 'TRANSIT', vehicle: 'TRAIN', line: 'EW', from: 'Tampines', to: 'Bugis', stops: 10, points: [], departMs: 0, arriveMs: 21 * 60000 }, route = { legs: [leg] };
  const a = Trip.follow(route, { now: 0 }); a.rail.at(0, 0); const b = Trip.follow(route, { now: 6e5, back: JSON.parse(JSON.stringify(a.save())) });
  assert.deepEqual(b.view(6e5).rail, a.view(6e5).rail); assert.ok(b.view(6e5).rail.left < 7); assert.equal(b.view(3e6).rail.state, 'here');
});

test('"I got off" is only offered once you are on, never while you wait', () => seeds(50, seed => {
  const t = setup(seed); t.fix(P[0]); board(t);
  let v = t.view(); assert.equal(v.ride.state, 'waiting', `seed ${seed}`); assert.ok(v.waiting); assert.deepEqual(v.button, { kind: 'board', leg: 1 });
  // No signal under the shelter: still waiting.
  v = t.wait(40); assert.equal(v.ride.state, 'lost'); assert.ok(v.waiting); assert.equal(v.button.kind, 'board');
  t.stay(10); v = t.tap(); assert.equal(v.leg, 1); assert.equal(v.ride.state, 'aboard'); assert.ok(!v.waiting); assert.equal(v.button.kind, 'off');
  assert.equal(t.tap().leg, 2);
  // Without a tap, moving at bus speed is enough.
  const u = setup(seed); u.fix(P[0]); board(u); rideTo(u, 900); assert.ok(!u.view().waiting, `seed ${seed}`); assert.equal(u.view().button.kind, 'off');
}));
