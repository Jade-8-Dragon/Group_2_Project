/*
  Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
  Response (significant part): pure validation and averaging helpers for verified reviews.
*/
const MAX_COMMENT = 1000;

function validateReview(body) {
  if (!body || typeof body !== 'object') return { error: 'Send a booking and a rating.' };
  const rawId = body.booking_id;
  const bookingId = typeof rawId === 'number' ? rawId : (typeof rawId === 'string' && /^[0-9]+$/.test(rawId) ? Number(rawId) : NaN);
  if (!Number.isSafeInteger(bookingId) || bookingId < 1) return { error: 'Choose the booking you are reviewing.' };
  if (!Number.isInteger(body.rating) || body.rating < 1 || body.rating > 5) {
    return { error: 'Rating must be a whole number from 1 to 5.' };
  }
  let comment = null;
  if (body.comment !== undefined && body.comment !== null) {
    if (typeof body.comment !== 'string') return { error: 'Comment must be text.' };
    comment = body.comment.trim();
    if (comment.length > MAX_COMMENT) return { error: 'Comment must be ' + MAX_COMMENT + ' characters or fewer.' };
    if (comment === '') comment = null;
  }
  return { value: { booking_id: bookingId, rating: body.rating, comment } };
}

function averageRating(ratings) {
  if (!ratings.length) return null;
  const sum = ratings.reduce((a, b) => a + b, 0);
  return Math.round((sum / ratings.length) * 10) / 10;
}

module.exports = { MAX_COMMENT, validateReview, averageRating };
