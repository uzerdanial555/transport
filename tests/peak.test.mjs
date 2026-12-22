import {test} from 'node:test';import assert from 'node:assert/strict';import '../public/trip.js';import '../public/peak.js';
const n=(day,a,b,vehicle='TRAIN')=>Trip.peak([{mode:'WALK'},{mode:'TRANSIT',vehicle,departMs:Date.parse(`${day}T${a}:00+08:00`),arriveMs:Date.parse(`${day}T${b}:00+08:00`)}]).rides.length;
test('weekday windows and their edges',()=>{const d='2026-12-22';
 assert.equal(n(d,'08:35','08:50'),1);assert.equal(n(d,'08:35','08:50','BUS'),0);
 assert.equal(n(d,'06:35','06:55'),0);assert.equal(n(d,'06:35','06:55','BUS'),1);
 assert.equal(n(d,'09:00','09:20'),0);assert.equal(n(d,'16:30','17:00'),0);assert.equal(n(d,'16:30','17:01'),1);
 assert.equal(n(d,'18:59','19:30'),1);assert.equal(n(d,'19:00','19:30'),0);assert.equal(n(d,'12:00','12:30'),0)});
test('weekends and public holidays are not peak',()=>{for(const d of['2026-12-26','2026-12-27','2026-12-25','2027-02-08'])assert.equal(n(d,'08:00','08:20'),0);assert.equal(n('2026-12-24','08:00','08:20'),1)});
test('ride past midnight, walk only, unknown holidays',()=>{
 assert.equal(Trip.peak([{mode:'TRANSIT',vehicle:'BUS',departMs:Date.parse('2026-12-21T23:50:00+08:00'),arriveMs:Date.parse('2026-12-22T00:20:00+08:00')}]).rides.length,0);
 assert.equal(Trip.peak([{mode:'WALK'}]).rides.length,0);
 assert.equal(Trip.peak([{mode:'TRANSIT',vehicle:'BUS',departMs:Date.parse('2028-01-04T08:00:00+08:00'),arriveMs:Date.parse('2028-01-04T08:20:00+08:00')}]).holidaysKnown,false)});
