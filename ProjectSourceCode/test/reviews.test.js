/*
  Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
  Response (significant part): unit tests for the pure review validation in src/reviews.js.
*/
const test = require('node:test');
const assert = require('node:assert/strict');
const { validateReview, averageRating } = require('../src/reviews');

test('accepts a valid review and trims the comment', () => {
  const r = validateReview({ booking_id: 5, rating: 4, comment: '  Great  ' });
  assert.deepEqual(r, { value: { booking_id: 5, rating: 4, comment: 'Great' } });
});
test('comment is optional and becomes null', () => {
  assert.equal(validateReview({ booking_id: '7', rating: 5 }).value.comment, null);
  assert.equal(validateReview({ booking_id: 7, rating: 5, comment: '   ' }).value.comment, null);
});
test('rejects bad booking ids', () => {
  for (const b of [undefined, null, 0, -1, 1.5, 'abc', {}]) {
    assert.ok(validateReview({ booking_id: b, rating: 5 }).error, String(b));
  }
});
test('rejects bad ratings', () => {
  for (const r of [undefined, 0, 6, 3.5, '4x', null, true]) {
    assert.ok(validateReview({ booking_id: 1, rating: r }).error, String(r));
  }
});
test('rejects non-string and too long comments', () => {
  assert.ok(validateReview({ booking_id: 1, rating: 5, comment: 12 }).error);
  assert.ok(validateReview({ booking_id: 1, rating: 5, comment: 'x'.repeat(1001) }).error);
  assert.ok(validateReview({ booking_id: 1, rating: 5, comment: 'x'.repeat(1000) }).value);
});
test('rejects a missing body', () => {
  assert.ok(validateReview(undefined).error);
});
test('averageRating rounds to one decimal, null when empty', () => {
  assert.equal(averageRating([]), null);
  assert.equal(averageRating([5, 4, 4]), 4.3);
  assert.equal(averageRating([5]), 5);
});
