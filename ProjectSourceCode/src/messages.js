/*
Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
Response (significant part): Pure validation helpers for messages: id parsing, body trimming/length, and who may talk to whom.
*/
const MAX_BODY = 2000;

function parseUserId(value) {
  if (typeof value !== 'string' || !/^[1-9][0-9]*$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number <= 2147483647 ? number : null;
}

function validateBody(value) {
  if (typeof value !== 'string') return { error: 'Message text is required.' };
  const body = value.trim();
  if (!body) return { error: 'Message text is required.' };
  if (body.length > MAX_BODY) return { error: 'Messages can be at most ' + MAX_BODY + ' characters.' };
  return { body };
}

// A conversation is between exactly one customer and one musician.
function canConverse(typeA, typeB) {
  return (typeA === 'customer' && typeB === 'musician') || (typeA === 'musician' && typeB === 'customer');
}

module.exports = { MAX_BODY, parseUserId, validateBody, canConverse };
