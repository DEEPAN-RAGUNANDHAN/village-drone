// Who has booked, what they booked, and whether it is paid. The drones ask this file before every flight.
import { acresOf, fieldOf } from './village.js';

export const SLOTS = ['06:00', '07:00', '08:00', '09:00', '16:00', '17:00'];      // cool hours, when the wind is usually low
export const PRICE = { acre: 500, least: 150 };                                   // example price in rupees
export const priceOf = acres => Math.max(PRICE.least, Math.round(acres * PRICE.acre / 10) * 10);

export class Bookings {
  list = []; next = 1;
  taken(slot) { return this.list.some(b => b.slot === slot && b.status !== 'cancelled'); }
  get(id) { const b = this.list.find(b => b.id === id); if (!b) throw Error('There is no such booking.'); return b; }

  book({ farmer, parts, slot }) {
    const f = fieldOf(farmer); if (!f) throw Error('Choose a farmer first.');
    const mine = [...new Set(parts)].sort((a, b) => a - b);
    if (!mine.length) throw Error('Choose at least one part of the field.');
    if (mine.some(i => !f.plots[i])) throw Error('That part is not in this field.');
    if (!SLOTS.includes(slot)) throw Error('Choose a time.');
    if (this.taken(slot)) throw Error('That time is already taken.');
    const acres = acresOf(f, mine), b = { id: this.next++, farmer, parts: mine, slot, acres, price: priceOf(acres), status: 'not paid', receipt: null };
    this.list.push(b); this.list.sort((a, c) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(c.slot));
    return b;
  }
  // The receipt must come from the payment service, for this booking and the full amount.
  pay(id, receipt) {
    const b = this.get(id);
    if (b.status !== 'not paid') throw Error('This booking cannot be paid now.');
    if (!receipt?.ref || receipt.booking !== id || receipt.amount !== b.price) throw Error('The payment does not match this booking.');
    if (this.list.some(o => o.receipt?.ref === receipt.ref)) throw Error('This payment was already used.');
    b.receipt = { ...receipt }; b.status = 'paid'; return b;
  }
  cancel(id) {
    const b = this.get(id);
    if (b.status !== 'not paid' && b.status !== 'paid') throw Error('The drones have already left.');
    const refund = b.status === 'paid' ? b.price : 0; b.status = 'cancelled'; return refund;
  }
  // The one rule that matters: no payment, no flight.
  whyLocked(id) {
    const b = this.get(id);
    return b.status === 'not paid' ? 'Locked. This booking is not paid yet.' : b.status === 'cancelled' ? 'This booking was cancelled.' : b.status !== 'paid' ? 'This flight has already started.' : null;
  }
}
