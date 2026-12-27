'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { isOpen, today } = require('../hours.js');

// January 2026: the 5th is a Monday.
const at = (day, hour, minute = 0) => new Date(2026, 0, 4 + day, hour, minute);
const [MON, TUE, SAT, SUN] = [1, 2, 6, 7];

test('one time range applies every day', () => {
  assert.equal(isOpen('10:00-22:00', at(MON, 10)), true);
  assert.equal(isOpen('10:00-22:00', at(SUN, 22)), false);
  assert.equal(isOpen('24/7', at(TUE, 3)), true);
});

test('days that are not listed are closed', () => {
  assert.equal(isOpen('Mo-Fr 09:00-17:00', at(SAT, 12)), false);
  assert.equal(isOpen('Sa-Mo 09:00-17:00', at(SUN, 12)), true);
});

test('later rules replace earlier ones for their days', () => {
  assert.equal(isOpen('Mo-Su 10:00-22:00; Tu off', at(TUE, 12)), false);
  assert.equal(isOpen('Mo-Su 10:00-22:00; Tu off', at(MON, 12)), true);
  assert.equal(isOpen('Mo,Tu closed; We-Su 10:00-22:00', at(TUE, 12)), false);
});

test('breaks and added rules', () => {
  assert.equal(isOpen('Mo-Fr 12:00-14:00,18:00-22:00', at(MON, 15)), false);
  assert.equal(isOpen('Mo-Fr 12:00-14:00, 18:00-22:00', at(MON, 19)), true);
  assert.equal(isOpen('Mo-Fr 10:00-22:00, Sa 10:00-12:00', at(SAT, 11)), true);
});

test('hours that run past midnight', () => {
  assert.equal(isOpen('Mo 18:00-02:00', at(TUE, 1)), true);
  assert.equal(isOpen('Mo 18:00-02:00', at(TUE, 3)), false);
  assert.equal(isOpen('Mo 18:00-02:00', at(MON, 1)), false);
});

test('public holiday rules are ignored', () => {
  assert.equal(isOpen('Mo-Su 10:00-22:00; PH off', at(MON, 12)), true);
  assert.equal(isOpen('Su,PH off; Mo-Sa 10:00-22:00', at(SUN, 12)), false);
});

test('hours that are missing or too complex are unknown', () => {
  for (const value of [undefined, '', 'sunrise-sunset', '10:00+', 'Jan-Mar 10:00-12:00',
    'Mo[1] 10:00-12:00', '"by appointment"', 'PH off', '10:00-12:00 || "ring"']) {
    assert.equal(isOpen(value, at(MON, 11)), null, String(value));
  }
});

test('long dashes read like hyphens', () => {
  assert.equal(isOpen('Tu–Su 18:00–22:30', at(TUE, 19)), true);
  assert.equal(isOpen('12:00—15:00', at(MON, 16)), false);
});

test('today\'s opening times are listed for showing', () => {
  assert.equal(today('Mo-Fr 12:00-14:00,18:00-02:00', at(MON, 9)), '12:00–14:00, 18:00–02:00');
  assert.equal(today('Mo-Fr 10:00-22:00', at(SAT, 9)), null);
  assert.equal(today('24/7', at(SAT, 9)), '00:00–24:00');
  assert.equal(today('sunrise-sunset', at(MON, 9)), null);
});
