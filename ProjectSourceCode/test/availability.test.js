/*
Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
Response (significant part): Unit tests for the pure availability validation and overlap helpers.
*/
const test = require('node:test');
const assert = require('node:assert/strict');
const { validateAvailability, overlaps, todayString } = require('../src/availability');

const TODAY = '2026-12-02';
const good = { event_date: '2026-12-10', start_time: '18:00', end_time: '21:30', area: ' Boulder ', price: '150.50' };

test('a valid slot is normalized', () => {
  const r = validateAvailability(good, TODAY);
  assert.equal(r.error, undefined);
  assert.deepEqual(r.data, { event_date: '2026-12-10', start_time: '18:00', end_time: '21:30', area: 'Boulder', price: 150.5 });
});

test('area and price are optional', () => {
  const r = validateAvailability({ event_date: TODAY, start_time: '09:00', end_time: '10:00', area: '  ', price: '' }, TODAY);
  assert.equal(r.error, undefined);
  assert.equal(r.data.area, null);
  assert.equal(r.data.price, null);
  const r2 = validateAvailability({ event_date: TODAY, start_time: '09:00', end_time: '10:00' }, TODAY);
  assert.equal(r2.data.price, null);
});

test('rejects non-object bodies and bad dates', () => {
  assert.ok(validateAvailability(null, TODAY).error);
  assert.ok(validateAvailability({}, TODAY).error);
  for (const d of ['2026-02-30', '12/10/2026', 'tomorrow', 20261210, '2026-13-01', '']) {
    assert.ok(validateAvailability({ ...good, event_date: d }, TODAY).error, String(d));
  }
});

test('rejects past dates but allows today', () => {
  assert.match(validateAvailability({ ...good, event_date: '2026-12-01' }, TODAY).error, /past/i);
  assert.equal(validateAvailability({ ...good, event_date: TODAY }, TODAY).error, undefined);
});

test('rejects dates more than a year ahead', () => {
  assert.equal(validateAvailability({ ...good, event_date: '2027-12-02' }, TODAY).error, undefined);
  assert.match(validateAvailability({ ...good, event_date: '2027-12-03' }, TODAY).error, /year/i);
});

test('validates times and ordering', () => {
  for (const t of ['25:00', '9:00', '18:60', 'noon', '', null, 1800]) {
    assert.ok(validateAvailability({ ...good, start_time: t }, TODAY).error, String(t));
  }
  assert.match(validateAvailability({ ...good, end_time: '18:00' }, TODAY).error, /after/i);
  assert.match(validateAvailability({ ...good, end_time: '17:00' }, TODAY).error, /after/i);
});

test('limits area length after trimming', () => {
  assert.equal(validateAvailability({ ...good, area: 'a'.repeat(100) }, TODAY).error, undefined);
  assert.ok(validateAvailability({ ...good, area: 'a'.repeat(101) }, TODAY).error);
  assert.ok(validateAvailability({ ...good, area: 5 }, TODAY).error);
});

test('limits price to 0 - 100000', () => {
  assert.equal(validateAvailability({ ...good, price: 0 }, TODAY).data.price, 0);
  assert.equal(validateAvailability({ ...good, price: 100000 }, TODAY).error, undefined);
  for (const p of [-1, 100000.01, 'abc', NaN, Infinity, {}]) {
    assert.ok(validateAvailability({ ...good, price: p }, TODAY).error, String(p));
  }
});

test('overlaps treats touching slots as not overlapping', () => {
  assert.equal(overlaps('18:00', '20:00', '19:00', '21:00'), true);
  assert.equal(overlaps('18:00', '20:00', '20:00', '21:00'), false);
  assert.equal(overlaps('18:00', '20:00', '16:00', '18:00'), false);
  assert.equal(overlaps('18:00', '20:00', '18:30', '19:00'), true);
});

test('todayString is YYYY-MM-DD', () => {
  assert.match(todayString(), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(todayString(new Date(2026, 0, 5)), '2026-01-05');
});
