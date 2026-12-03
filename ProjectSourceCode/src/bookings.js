/*
Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
Response (significant part): Pure booking rules: request validation, allowed status transitions and time-range overlap.
*/
const MAX_MESSAGE_LENGTH = 1000;

const TRANSITIONS = {
  musician: { pending: ['accepted', 'declined'], accepted: ['cancelled'] },
  customer: { pending: ['cancelled'], accepted: ['cancelled'] }
};

// Returns { availabilityId, message } or { error }.
function validateBookingRequest(body) {
  const input = body && typeof body === 'object' ? body : {};
  const raw = input.availability_id;
  const id = typeof raw === 'number' ? raw : (typeof raw === 'string' && /^\d+$/.test(raw.trim()) ? Number(raw.trim()) : NaN);
  if (!Number.isInteger(id) || id <= 0 || id > 2147483647) return { error: 'Choose an availability slot.' };
  let message = null;
  if (input.message !== undefined && input.message !== null) {
    if (typeof input.message !== 'string') return { error: 'Message must be text.' };
    message = input.message.trim() || null;
    if (message && message.length > MAX_MESSAGE_LENGTH) {
      return { error: `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer.` };
    }
  }
  return { availabilityId: id, message };
}

function canTransition(role, from, to) {
  const allowed = TRANSITIONS[role] && TRANSITIONS[role][from];
  return Array.isArray(allowed) && allowed.includes(to);
}

function toMinutes(time) {
  const [h, m] = String(time).split(':');
  return Number(h) * 60 + Number(m);
}

// Ranges that only touch (one ends when the other starts) do not overlap.
function timesOverlap(startA, endA, startB, endB) {
  return toMinutes(startA) < toMinutes(endB) && toMinutes(startB) < toMinutes(endA);
}

module.exports = { MAX_MESSAGE_LENGTH, validateBookingRequest, canTransition, timesOverlap };
