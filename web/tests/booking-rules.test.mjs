import assert from 'node:assert/strict';
import test from 'node:test';
import {calendarDate,bookingTransition,publicSlot} from '../lib/server/booking-rules.mjs';
test('local dates are valid dates, not silently normalized',()=>{
  assert.equal(calendarDate('2028-02-29'), true);
  assert.equal(calendarDate('2030-02-29'), false);
  assert.equal(calendarDate('2030-13-01'), false);
  assert.equal(calendarDate('2030-01-01T12:01Z'), false);
});
test('only managers confirm, reject and record completed attendance',()=>{
  assert.equal(bookingTransition('pending','confirmed',false),null);
  assert.equal(bookingTransition('pending','confirmed',true),'reserve');
  assert.equal(bookingTransition('pending','rejected',false),null);
  assert.equal(bookingTransition('pending','rejected',true),'none');
  assert.equal(bookingTransition('confirmed','completed',true),'none');
  assert.equal(bookingTransition('confirmed','completed',false),null);
  assert.equal(bookingTransition('confirmed','cancelled',false),'release');
  assert.equal(bookingTransition('pending','cancelled',false),'none');
  assert.equal(bookingTransition('cancelled','confirmed',true),null);
  assert.equal(bookingTransition('completed','cancelled',true),null);
});
test('public slot metadata excludes private or internal fields',()=>{
  assert.deepEqual(publicSlot({id:'abc',date:'2030-12-30',start_minute:730,capacity:8,reserved:3,private:'secret'}),
    {id:'abc',date:'2030-12-30',minute:730,remaining:5});
});
