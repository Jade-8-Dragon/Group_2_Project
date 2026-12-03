/*
Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
Response (significant part): Pure validation and overlap helpers for posted availability slots.
*/
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

// Local calendar date as YYYY-MM-DD (not UTC, so "today" matches the user's day).
function todayString(now = new Date()) {
  const pad = n => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function isRealDate(text) {
  const m = typeof text === 'string' && DATE_RE.exec(text);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

function oneYearAfter(today) {
  const [y, m, d] = today.split('-').map(Number);
  const date = new Date(Date.UTC(y + 1, m - 1, d));
  // Feb 29 + 1 year rolls into March; clamp back to the last day of Feb.
  if (date.getUTCMonth() !== m - 1) date.setUTCDate(0);
  return date.toISOString().slice(0, 10);
}

// Returns { data } with normalized values, or { error } with a message for the user.
function validateAvailability(body, today = todayString()) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Send the date, start time and end time.' };
  }
  const { event_date, start_time, end_time } = body;

  if (!isRealDate(event_date)) return { error: 'Enter a real date (YYYY-MM-DD).' };
  if (event_date < today) return { error: 'The date cannot be in the past.' };
  if (event_date > oneYearAfter(today)) return { error: 'The date cannot be more than a year ahead.' };

  if (typeof start_time !== 'string' || !TIME_RE.test(start_time)) return { error: 'Enter a valid start time (HH:MM).' };
  if (typeof end_time !== 'string' || !TIME_RE.test(end_time)) return { error: 'Enter a valid end time (HH:MM).' };
  if (end_time <= start_time) return { error: 'The end time must be after the start time.' };

  let area = null;
  if (body.area !== undefined && body.area !== null) {
    if (typeof body.area !== 'string') return { error: 'Area must be text.' };
    area = body.area.trim() || null;
    if (area && area.length > 100) return { error: 'Area must be 100 characters or less.' };
  }

  let price = null;
  const raw = body.price;
  if (raw !== undefined && raw !== null && !(typeof raw === 'string' && raw.trim() === '')) {
    if (typeof raw !== 'number' && typeof raw !== 'string') return { error: 'Price must be a number.' };
    price = typeof raw === 'number' ? raw : Number(raw.trim());
    if (!Number.isFinite(price)) return { error: 'Price must be a number.' };
    if (price < 0 || price > 100000) return { error: 'Price must be between 0 and 100000.' };
    price = Math.round(price * 100) / 100;
  }

  return { data: { event_date, start_time, end_time, area, price } };
}

// True when [aStart, aEnd) and [bStart, bEnd) share time. Touching slots don't overlap.
function overlaps(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}

module.exports = { validateAvailability, overlaps, todayString };
