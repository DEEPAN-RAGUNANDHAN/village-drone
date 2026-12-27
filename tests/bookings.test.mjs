import test from 'node:test';
import assert from 'node:assert/strict';
import { Bookings, priceOf } from '../web/core/bookings.js';
import { Service } from '../web/core/service.js';

const receipt = b => ({ ref: 'r' + b.id, booking: b.id, amount: b.price });

test('no payment, no flight', () => {
  const s = new Service(), b = s.bookings.book({ farmer: 2, parts: [0, 1], slot: '07:00' });
  assert.throws(() => s.send(b.id), /not paid/);
  assert.equal(s.megha.state, 'ready'); assert.equal(s.job, null);
  s.bookings.pay(b.id, receipt(b)); s.send(b.id);
  assert.equal(s.megha.state, 'flying');
});
test('a wrong, short or reused payment does not unlock the drones', () => {
  const s = new Service(), a = s.bookings.book({ farmer: 1, parts: [0], slot: '06:00' }), b = s.bookings.book({ farmer: 2, parts: [0, 1, 2], slot: '07:00' });
  for (const bad of [undefined, {}, { ...receipt(b), amount: b.price - 1 }, { ...receipt(b), booking: a.id }, { ...receipt(b), ref: '' }]) assert.throws(() => s.bookings.pay(b.id, bad), /does not match/);
  s.bookings.pay(a.id, receipt(a));
  assert.throws(() => s.bookings.pay(b.id, { ...receipt(b), ref: 'r' + a.id }), /already used/);
  assert.throws(() => s.send(b.id), /not paid/);
});
test('one time, one farmer', () => {
  const k = new Bookings(), a = k.book({ farmer: 1, parts: [0], slot: '06:00' });
  assert.throws(() => k.book({ farmer: 2, parts: [0], slot: '06:00' }), /taken/);
  k.cancel(a.id); k.book({ farmer: 2, parts: [0], slot: '06:00' });
});
test('bad bookings are refused', () => {
  const k = new Bookings();
  assert.throws(() => k.book({ farmer: 99, parts: [0], slot: '06:00' }), /farmer/);
  assert.throws(() => k.book({ farmer: 1, parts: [], slot: '06:00' }), /part/);
  assert.throws(() => k.book({ farmer: 1, parts: [0, 9], slot: '06:00' }), /not in this field/);
  assert.throws(() => k.book({ farmer: 1, parts: [0], slot: '03:00' }), /time/);
});
test('a paid booking gives the money back when cancelled before take-off, and not after', () => {
  const s = new Service(), b = s.bookings.book({ farmer: 3, parts: [1], slot: '08:00' }); s.bookings.pay(b.id, receipt(b));
  const c = s.bookings.book({ farmer: 4, parts: [1], slot: '09:00' }); s.bookings.pay(c.id, receipt(c));
  assert.equal(s.bookings.cancel(b.id), b.price); assert.throws(() => s.send(b.id), /cancelled/);
  s.send(c.id); assert.throws(() => s.bookings.cancel(c.id), /already left/);
});
test('the same booking cannot fly twice, and two fields cannot share the drones', () => {
  const s = new Service(), a = s.bookings.book({ farmer: 5, parts: [0], slot: '06:00' }), b = s.bookings.book({ farmer: 6, parts: [0], slot: '07:00' });
  s.bookings.pay(a.id, receipt(a)); s.bookings.pay(b.id, receipt(b)); s.send(a.id);
  assert.throws(() => s.send(b.id), /busy/); assert.throws(() => s.send(a.id), /already started/);
});
test('the price follows the area, with a smallest price', () => { assert.equal(priceOf(1), 500); assert.equal(priceOf(.01), 150); });
