/*
Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
Response (significant part): Unit tests for the pure booking rules (request validation, status transitions, time overlap).
*/
const test = require('node:test');
const assert = require('node:assert/strict');
const { validateBookingRequest, canTransition, timesOverlap, MAX_MESSAGE_LENGTH } = require('../src/bookings');

test('validateBookingRequest accepts an id and trims the message', () => {
  const r = validateBookingRequest({ availability_id: '12', message: '  Hello  ' });
  assert.deepEqual(r, { availabilityId: 12, message: 'Hello' });
});

test('validateBookingRequest allows a missing message (stored as null)', () => {
  assert.deepEqual(validateBookingRequest({ availability_id: 3 }), { availabilityId: 3, message: null });
  assert.deepEqual(validateBookingRequest({ availability_id: 3, message: '   ' }), { availabilityId: 3, message: null });
});

test('validateBookingRequest rejects bad ids and long or non-string messages', () => {
  for (const id of [undefined, null, 'abc', 0, -1, 1.5, '1; DROP']) {
    assert.ok(validateBookingRequest({ availability_id: id }).error, String(id));
  }
  assert.ok(validateBookingRequest({ availability_id: 1, message: 'x'.repeat(MAX_MESSAGE_LENGTH + 1) }).error);
  assert.ok(validateBookingRequest({ availability_id: 1, message: 5 }).error);
  assert.ok(validateBookingRequest(undefined).error);
});

test('canTransition follows the musician rules', () => {
  assert.equal(canTransition('musician', 'pending', 'accepted'), true);
  assert.equal(canTransition('musician', 'pending', 'declined'), true);
  assert.equal(canTransition('musician', 'accepted', 'cancelled'), true);
  assert.equal(canTransition('musician', 'pending', 'cancelled'), false);
  assert.equal(canTransition('musician', 'declined', 'accepted'), false);
  assert.equal(canTransition('musician', 'accepted', 'declined'), false);
});

test('canTransition follows the customer rules', () => {
  assert.equal(canTransition('customer', 'pending', 'cancelled'), true);
  assert.equal(canTransition('customer', 'accepted', 'cancelled'), true);
  assert.equal(canTransition('customer', 'pending', 'accepted'), false);
  assert.equal(canTransition('customer', 'declined', 'cancelled'), false);
  assert.equal(canTransition('customer', 'cancelled', 'cancelled'), false);
});

test('canTransition rejects unknown roles and statuses', () => {
  assert.equal(canTransition('admin', 'pending', 'accepted'), false);
  assert.equal(canTransition('musician', 'pending', 'bogus'), false);
});

test('timesOverlap treats touching ranges as not overlapping', () => {
  assert.equal(timesOverlap('18:00', '21:00', '20:00', '22:00'), true);
  assert.equal(timesOverlap('18:00', '21:00', '18:00:00', '21:00:00'), true);
  assert.equal(timesOverlap('18:00', '21:00', '19:00', '20:00'), true);
  assert.equal(timesOverlap('18:00', '21:00', '21:00', '23:00'), false);
  assert.equal(timesOverlap('18:00', '21:00', '15:00', '18:00'), false);
  assert.equal(timesOverlap('18:00', '21:00', '09:00', '10:00'), false);
});
