/*
Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
Response (significant part): API routes for musicians to post, list and delete availability, and for anyone to read a musician's slots.
*/
// Mounted from createApp() in src/app.js.
// deps: { requireLogin, requireApiLogin, requireMusician, pages }
const { validateAvailability, overlaps, todayString } = require('../availability');
const { musicianId } = require('../musicians');

// One slot in the shared JSON shape. `booked` = has an accepted booking.
const SLOT_COLUMNS = `
  a.availability_id, a.musician_id,
  to_char(a.event_date, 'YYYY-MM-DD') AS event_date,
  to_char(a.start_time, 'HH24:MI') AS start_time,
  to_char(a.end_time, 'HH24:MI') AS end_time,
  a.area, a.price,
  EXISTS (SELECT 1 FROM bookings b
          WHERE b.availability_id = a.availability_id AND b.status = 'accepted') AS booked`;

function upcomingSlots(db, id) {
  return db.any(
    `SELECT ${SLOT_COLUMNS} FROM availability a
     WHERE a.musician_id = $1 AND a.event_date >= $2
     ORDER BY a.event_date, a.start_time, a.availability_id`,
    [id, todayString()]
  );
}

function register(app, db, { requireApiLogin }) {
  function requireMusicianApi(req, res, next) {
    if (req.session.user.user_type !== 'musician') {
      return res.status(403).json({ error: 'Only musicians can post availability.' });
    }
    next();
  }

  app.post('/api/availability', requireApiLogin, requireMusicianApi, async (req, res) => {
    const result = validateAvailability(req.body, todayString());
    if (result.error) return res.status(400).json({ error: result.error });
    const { event_date, start_time, end_time, area, price } = result.data;
    const userId = req.session.user.user_id;

    try {
      const outcome = await db.tx(async t => {
        // Serialize this musician's posts so two requests can't both pass the overlap check.
        await t.any('SELECT pg_advisory_xact_lock($1)', [userId]);
        const existing = await t.any(
          `SELECT to_char(start_time, 'HH24:MI') AS start_time, to_char(end_time, 'HH24:MI') AS end_time
           FROM availability WHERE musician_id = $1 AND event_date = $2`,
          [userId, event_date]
        );
        if (existing.some(s => overlaps(start_time, end_time, s.start_time, s.end_time))) return null;
        return t.one(
          `INSERT INTO availability (musician_id, event_date, start_time, end_time, area, price)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING availability_id`,
          [userId, event_date, start_time, end_time, area, price]
        );
      });
      if (!outcome) {
        return res.status(409).json({ error: 'That overlaps another time you posted on this date.' });
      }
      const slot = await db.one(
        `SELECT ${SLOT_COLUMNS} FROM availability a WHERE a.availability_id = $1`,
        [outcome.availability_id]
      );
      return res.status(201).json(slot);
    } catch (error) {
      console.error('Could not post availability:', error.message);
      return res.status(500).json({ error: 'Could not post availability.' });
    }
  });

  app.get('/api/availability/mine', requireApiLogin, requireMusicianApi, async (req, res) => {
    try {
      return res.json(await upcomingSlots(db, req.session.user.user_id));
    } catch (error) {
      console.error('Could not load availability:', error.message);
      return res.status(500).json({ error: 'Could not load availability.' });
    }
  });

  app.delete('/api/availability/:id', requireApiLogin, requireMusicianApi, async (req, res) => {
    const id = musicianId(req.params.id); // same "positive safe integer" rule
    if (!id || id > 2147483647) return res.status(404).json({ error: 'Availability not found.' });
    try {
      const outcome = await db.tx(async t => {
        const row = await t.oneOrNone(
          'SELECT availability_id FROM availability WHERE availability_id = $1 AND musician_id = $2 FOR UPDATE',
          [id, req.session.user.user_id]
        );
        if (!row) return 'missing';
        const accepted = await t.oneOrNone(
          "SELECT 1 FROM bookings WHERE availability_id = $1 AND status = 'accepted'", [id]
        );
        if (accepted) return 'booked';
        await t.none('DELETE FROM availability WHERE availability_id = $1', [id]);
        return 'deleted';
      });
      if (outcome === 'missing') return res.status(404).json({ error: 'Availability not found.' });
      if (outcome === 'booked') {
        return res.status(409).json({ error: 'This slot has an accepted booking and cannot be deleted.' });
      }
      return res.sendStatus(204);
    } catch (error) {
      console.error('Could not delete availability:', error.message);
      return res.status(500).json({ error: 'Could not delete availability.' });
    }
  });

  app.get('/api/musicians/:id/availability', requireApiLogin, async (req, res) => {
    const id = musicianId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid musician ID.' });
    try {
      return res.json(id > 2147483647 ? [] : await upcomingSlots(db, id));
    } catch (error) {
      console.error('Could not load availability:', error.message);
      return res.status(500).json({ error: 'Could not load availability.' });
    }
  });
}

module.exports = { register };
