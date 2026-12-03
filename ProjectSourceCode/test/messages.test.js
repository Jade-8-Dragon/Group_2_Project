/*
Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
Response (significant part): Unit tests for the pure message validation in src/messages.js.
*/
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseUserId, validateBody, canConverse } = require('../src/messages');

test('parseUserId accepts positive integers only', () => {
  assert.equal(parseUserId('12'), 12);
  for (const bad of ['0', '-1', 'abc', '1.5', '', '01', undefined, '9999999999999999999']) {
    assert.equal(parseUserId(bad), null, String(bad));
  }
});

test('validateBody trims and enforces 1-2000 characters', () => {
  assert.deepEqual(validateBody('  hi  '), { body: 'hi' });
  assert.ok(validateBody('   ').error);
  assert.ok(validateBody('').error);
  assert.ok(validateBody(undefined).error);
  assert.ok(validateBody(42).error);
  assert.deepEqual(validateBody('a'.repeat(2000)), { body: 'a'.repeat(2000) });
  assert.ok(validateBody('a'.repeat(2001)).error);
});

test('canConverse needs exactly one customer and one musician', () => {
  assert.equal(canConverse('customer', 'musician'), true);
  assert.equal(canConverse('musician', 'customer'), true);
  assert.equal(canConverse('customer', 'customer'), false);
  assert.equal(canConverse('musician', 'musician'), false);
});
