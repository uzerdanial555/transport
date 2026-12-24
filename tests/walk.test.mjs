import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../public/trip.js'; import '../public/walk.js';
const near = (a, b, d = 1) => assert.ok(Math.abs(((a - b) % 360 + 540) % 360 - 180) <= d, `${a} is not near ${b}`);

test('compass heading is the same flat, tilted and upright', () => {
  for (const h of [0, 45, 90, 200, 315]) for (const tilt of [0, 40, 70, 90]) near(Trip.heading(360 - h, tilt, 0), h);
  near(Trip.heading(270, 45, 0, 90), 180); // screen turned sideways
});
test('bearings and words', () => {
  near(Trip.bearing([1.3, 103.8], [1.31, 103.8]), 0); near(Trip.bearing([1.3, 103.8], [1.3, 103.81]), 90);
  assert.deepEqual([0, 40, 90, -90, 140, 180, 350, -340].map(Trip.turnWord), ['Straight ahead', 'Ahead, slightly right', 'To your right', 'To your left', 'Behind you, to the right', 'Turn around', 'Straight ahead', 'Straight ahead']);
  assert.deepEqual([0, 46, 359, 270].map(Trip.compassWord), ['north', 'north-east', 'north', 'west']);
});
// 200 m north, then 200 m east.
const m = 1 / 111000, A = [1.3, 103.8], B = [1.3 + 200 * m, 103.8], C = [1.3 + 200 * m, 103.8 + 200 * m];
const route = { legs: [{ mode: 'WALK', points: [A, B, C], turns: [{ text: 'Head north', at: 0 }, { text: 'Turn right', at: 1 }] }, { mode: 'TRANSIT', from: 'Bugis', points: [] }] };
test('points along the path and names the next turn', () => {
  const g = Trip.guide(route, [1.3 + 50 * m, 103.8], 'x');
  assert.equal(g.state, 'on'); near(g.bearing, 0); assert.equal(g.next.text, 'Turn right'); assert.ok(Math.abs(g.next.in - 150) < 3); assert.ok(Math.abs(g.left - 350) < 4); assert.equal(g.name, 'Bugis');
  const h = Trip.guide(route, [1.3 + 200 * m, 103.8 + 60 * m], 'x'); near(h.bearing, 90); assert.equal(h.next, null);
});
test('off the path, far away, and arrived', () => {
  const o = Trip.guide(route, [1.3 + 100 * m, 103.8 - 80 * m], 'x'); assert.equal(o.state, 'off'); near(o.bearing, 90);
  assert.equal(Trip.guide(route, [1.35, 103.9], 'x').state, 'far');
  assert.equal(Trip.guide(route, [1.3 + 200 * m, 103.8 + 195 * m], 'x').state, 'there');
  assert.equal(Trip.guide({ legs: [] }, A, 'x'), null);
});
test('the big arrow points straight at the place, and the path keeps its own direction', () => {
  const g = Trip.guide(route, A, 'x'); near(g.place, 45); near(g.bearing, 0); assert.ok(Math.abs(g.direct - 283) < 4); assert.ok(Math.abs(g.left - 400) < 4);
  // Cutting through the estate: off the path, but still pointed at the place.
  const cut = Trip.guide(route, [1.3 + 100 * m, 103.8 + 100 * m], 'x'); assert.equal(cut.state, 'off'); near(cut.place, 45); assert.ok(Math.abs(cut.direct - 141) < 3);
  // Reached by a shortcut, without having followed the path.
  assert.equal(Trip.guide(route, [1.3 + 185 * m, 103.8 + 200 * m], 'x').state, 'there');
  // The stop itself wins over where Google's walk ends.
  const stop = [1.3 + 200 * m, 103.8 + 300 * m]; near(Trip.guide({ legs: [route.legs[0], { ...route.legs[1], fromPoint: stop }] }, B, 'x').place, 90);
});
test('Google\'s walking steps are joined, keeping where each turn starts', () => {
  const step = (line, text) => ({ travelMode: 'WALK', staticDuration: '60s', polyline: { encodedPolyline: line }, navigationInstruction: text && { instructions: text } });
  const [r] = Trip.normaliseRoutes({ routes: [{ duration: '180s', legs: [{ steps: [step('_p~iF~ps|U_ulLnnqC', 'Head\nnorth'), step('_p~iF~ps|U_ulLnnqC', 'Turn right'), step('_p~iF~ps|U_ulLnnqC')] }] }] }, 0);
  assert.deepEqual(r.legs[0].turns, [{ text: 'Head north', at: 0 }, { text: 'Turn right', at: 2 }]);
});
