/*
Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
Response (significant part): Booking request API: create, list for My Bookings, accept/decline/cancel with double-booking checks, and the /bookings page.
*/
const path = require('path');
const { validateBookingRequest, canTransition } = require('../bookings');

const BOOKING_COLUMNS = `b.booking_id, b.customer_id, b.musician_id, b.availability_id, b.status,
  to_char(b.event_date, 'YYYY-MM-DD') AS event_date,
  to_char(b.start_time, 'HH24:MI') AS start_time,
  to_char(b.end_time, 'HH24:MI') AS end_time,
  b.message, b.created_at`;

const BOOKED_MESSAGE = 'That time is already booked.';

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function register(app, db, deps) {
  const { requireLogin, requireApiLogin, pages } = deps;

  app.get('/bookings', requireLogin, (req, res) => {
    res.sendFile(path.join(pages, 'myBookings_012-2.html'));
  });

  app.post('/api/bookings', requireApiLogin, async (req, res) => {
    if (req.session.user.user_type !== 'customer') {
      return res.status(403).json({ error: 'Only customers can request a booking.' });
    }
    const input = validateBookingRequest(req.body);
    if (input.error) return res.status(400).json({ error: input.error });
    try {
      const slot = await db.oneOrNone(
        `SELECT availability_id, musician_id, event_date, start_time, end_time,
                event_date >= CURRENT_DATE AS upcoming
         FROM availability WHERE availability_id = $1`, [input.availabilityId]);
      if (!slot) return res.status(404).json({ error: 'That availability slot was not found.' });
      if (!slot.upcoming) return res.status(400).json({ error: 'That date has already passed.' });
      if (slot.musician_id === req.session.user.user_id) {
        return res.status(400).json({ error: 'You cannot book yourself.' });
      }
      const taken = await db.oneOrNone(
        "SELECT 1 FROM bookings WHERE availability_id = $1 AND status = 'accepted'", [slot.availability_id]);
      if (taken) return res.status(409).json({ error: BOOKED_MESSAGE });
      const mine = await db.oneOrNone(
        `SELECT 1 FROM bookings WHERE availability_id = $1 AND customer_id = $2
         AND status IN ('pending', 'accepted')`, [slot.availability_id, req.session.user.user_id]);
      if (mine) return res.status(409).json({ error: 'You already have a request for that time.' });

      const booking = await db.one(
        `INSERT INTO bookings (customer_id, musician_id, availability_id, event_date, start_time, end_time, message)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING booking_id, customer_id, musician_id, availability_id, status,
           to_char(event_date, 'YYYY-MM-DD') AS event_date,
           to_char(start_time, 'HH24:MI') AS start_time,
           to_char(end_time, 'HH24:MI') AS end_time, message, created_at`,
        [req.session.user.user_id, slot.musician_id, slot.availability_id,
         slot.event_date, slot.start_time, slot.end_time, input.message]);
      res.status(201).json(booking);
    } catch (error) {
      if (error.code === '23505') {
        return res.status(409).json({ error: 'You already have a request for that time.' });
      }
      console.error('Could not create booking:', error.message);
      res.status(500).json({ error: 'Could not send your booking request.' });
    }
  });

  app.get('/api/bookings', requireApiLogin, async (req, res) => {
    const userId = req.session.user.user_id;
    try {
      const asCustomer = await db.any(
        `SELECT ${BOOKING_COLUMNS}, u.user_id, u.username, mp.stage_name
         FROM bookings b
         JOIN users u ON u.user_id = b.musician_id
         LEFT JOIN musician_profiles mp ON mp.user_id = b.musician_id
         WHERE b.customer_id = $1
         ORDER BY b.event_date DESC, b.start_time DESC, b.booking_id DESC`, [userId]);
      const asMusician = await db.any(
        `SELECT ${BOOKING_COLUMNS}, u.user_id, u.username
         FROM bookings b
         JOIN users u ON u.user_id = b.customer_id
         WHERE b.musician_id = $1
         ORDER BY b.event_date DESC, b.start_time DESC, b.booking_id DESC`, [userId]);
      res.json({ asCustomer, asMusician });
    } catch (error) {
      console.error('Could not list bookings:', error.message);
      res.status(500).json({ error: 'Could not load your bookings.' });
    }
  });

  app.patch('/api/bookings/:id', requireApiLogin, async (req, res) => {
    const { user_id: userId, user_type: role } = req.session.user;
    const id = /^\d+$/.test(req.params.id) ? Number(req.params.id) : NaN;
    const status = req.body && req.body.status;
    if (!Number.isInteger(id) || id > 2147483647) return res.status(404).json({ error: 'Booking not found.' });
    try {
      const updated = await db.tx(async t => {
        if (status === 'accepted' && role === 'musician') {
          const parties = await t.oneOrNone(
            'SELECT customer_id, musician_id FROM bookings WHERE booking_id = $1 AND musician_id = $2',
            [id, userId]);
          if (!parties) throw new HttpError(404, 'Booking not found.');

          // Lock both schedules in a consistent order before taking any booking row locks.
          // A winning transaction may also update other requests for the same slot.
          const scheduleIds = [parties.customer_id, parties.musician_id].sort((a, b) => a - b);
          for (const scheduleId of scheduleIds) {
            await t.any('SELECT pg_advisory_xact_lock($1, $2)', [3308, scheduleId]);
          }
        }

        // Lock the row so two changes to the same booking are applied one at a time.
        const booking = await t.oneOrNone(
          `SELECT booking_id, customer_id, musician_id, availability_id, status,
                  event_date, start_time, end_time, event_date < CURRENT_DATE AS past
           FROM bookings WHERE booking_id = $1 FOR UPDATE`, [id]);
        const owner = booking && (role === 'musician' ? booking.musician_id : booking.customer_id) === userId;
        if (!owner) throw new HttpError(404, 'Booking not found.');
        if (status === 'accepted' && booking.status === 'declined' && booking.availability_id !== null) {
          // Lost a race: a simultaneous accept won and auto-declined this request.
          const winner = await t.oneOrNone(
            "SELECT 1 FROM bookings WHERE availability_id = $1 AND status = 'accepted'", [booking.availability_id]);
          if (winner) throw new HttpError(409, BOOKED_MESSAGE);
        }
        if (typeof status !== 'string' || !canTransition(role, booking.status, status)) {
          throw new HttpError(400, 'That change is not allowed for this booking.');
        }
        if (booking.past) throw new HttpError(400, 'Past bookings cannot be changed.');

        if (status === 'accepted') {
          if (booking.availability_id !== null) {
            const taken = await t.oneOrNone(
              "SELECT 1 FROM bookings WHERE availability_id = $1 AND status = 'accepted' AND booking_id <> $2",
              [booking.availability_id, id]);
            if (taken) throw new HttpError(409, BOOKED_MESSAGE);
          }
          const clash = await t.oneOrNone(
            `SELECT 1 FROM bookings
             WHERE musician_id = $1 AND status = 'accepted' AND booking_id <> $2
               AND event_date = $3 AND start_time < $5 AND $4 < end_time
             LIMIT 1`,
            [booking.musician_id, id, booking.event_date, booking.start_time, booking.end_time]);
          if (clash) throw new HttpError(409, 'You already have an accepted booking that overlaps this time.');

          const customerClash = await t.oneOrNone(
            `SELECT 1 FROM bookings
             WHERE customer_id = $1 AND status = 'accepted' AND booking_id <> $2
               AND event_date = $3 AND start_time < $5 AND $4 < end_time
             LIMIT 1`,
            [booking.customer_id, id, booking.event_date, booking.start_time, booking.end_time]);
          if (customerClash) throw new HttpError(409, 'This customer already has an accepted booking that overlaps this time.');
        }

        const row = await t.one(
          `UPDATE bookings b SET status = $2 WHERE booking_id = $1
           RETURNING ${BOOKING_COLUMNS}`, [id, status]);
        if (status === 'accepted' && booking.availability_id !== null) {
          await t.none(
            `UPDATE bookings SET status = 'declined'
             WHERE availability_id = $1 AND status = 'pending' AND booking_id <> $2`,
            [booking.availability_id, id]);
        }
        return row;
      });
      res.json(updated);
    } catch (error) {
      if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
      if (error.code === '23505') return res.status(409).json({ error: BOOKED_MESSAGE });
      console.error('Could not update booking:', error.message);
      res.status(500).json({ error: 'Could not update the booking.' });
    }
  });
}

module.exports = { register };
