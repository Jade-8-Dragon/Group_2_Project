/*
  Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
  Response (significant part): routes to list a musician's reviews, find bookings a customer can still
  review, and post a verified review (#128, #129).
*/
const { musicianId } = require('../musicians');
const { validateReview, averageRating } = require('../reviews');

function register(app, db, deps) {
  const { requireApiLogin } = deps;

  app.get('/api/musicians/:id/reviews', requireApiLogin, async (req, res) => {
    const id = musicianId(req.params.id);
    if (id === null) return res.status(400).json({ error: 'Invalid musician id.' });
    try {
      const musician = await db.oneOrNone(
        "SELECT user_id FROM users WHERE user_id = $1 AND user_type = 'musician'", [id]);
      if (!musician) return res.status(404).json({ error: 'Musician not found.' });
      const reviews = await db.any(
        `SELECT r.review_id, u.username AS customer_name, r.rating, r.comment,
                to_char(r.created_at, 'YYYY-MM-DD') AS created_at,
                (r.booking_id IS NOT NULL) AS verified
         FROM reviews AS r
         JOIN users AS u ON u.user_id = r.customer_id
         WHERE r.musician_id = $1
         ORDER BY r.created_at DESC, r.review_id DESC`, [id]);
      return res.json({ average: averageRating(reviews.map(r => r.rating)), count: reviews.length, reviews });
    } catch (error) {
      console.error('Could not load musician reviews:', error.message);
      return res.status(500).json({ error: 'Could not load reviews.' });
    }
  });

  app.get('/api/reviews/eligible', requireApiLogin, async (req, res) => {
    const id = musicianId(typeof req.query.musician_id === 'string' ? req.query.musician_id : '');
    if (id === null) return res.status(400).json({ error: 'Invalid musician id.' });
    if (req.session.user.user_type !== 'customer') return res.json([]);
    try {
      const rows = await db.any(
        `SELECT b.booking_id, to_char(b.event_date, 'YYYY-MM-DD') AS event_date
         FROM bookings AS b
         WHERE b.customer_id = $1 AND b.musician_id = $2
           AND b.status = 'accepted' AND b.event_date < CURRENT_DATE
           AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = b.booking_id)
         ORDER BY b.event_date DESC, b.booking_id DESC`, [req.session.user.user_id, id]);
      return res.json(rows);
    } catch (error) {
      console.error('Could not load reviewable bookings:', error.message);
      return res.status(500).json({ error: 'Could not load bookings.' });
    }
  });

  app.post('/api/reviews', requireApiLogin, async (req, res) => {
    if (req.session.user.user_type !== 'customer') {
      return res.status(403).json({ error: 'Only customers can write reviews.' });
    }
    const { error, value } = validateReview(req.body);
    if (error) return res.status(400).json({ error });
    try {
      const booking = await db.oneOrNone(
        `SELECT musician_id, status, (event_date < CURRENT_DATE) AS is_past,
                EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = bookings.booking_id) AS reviewed
         FROM bookings WHERE booking_id = $1 AND customer_id = $2`,
        [value.booking_id, req.session.user.user_id]);
      if (!booking) return res.status(404).json({ error: 'Booking not found.' });
      if (booking.status !== 'accepted' || !booking.is_past) {
        return res.status(400).json({ error: 'You can review a musician after your booked event.' });
      }
      if (booking.reviewed) return res.status(409).json({ error: 'You already reviewed this booking.' });
      const review = await db.one(
        `INSERT INTO reviews (customer_id, musician_id, rating, comment, booking_id)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING review_id, musician_id, booking_id, rating, comment, to_char(created_at, 'YYYY-MM-DD') AS created_at`,
        [req.session.user.user_id, booking.musician_id, value.rating, value.comment, value.booking_id]);
      return res.status(201).json(review);
    } catch (err) {
      if (err.code === '23505') return res.status(409).json({ error: 'You already reviewed this booking.' });
      console.error('Could not save review:', err.message);
      return res.status(500).json({ error: 'Could not save review.' });
    }
  });
}

module.exports = { register };
