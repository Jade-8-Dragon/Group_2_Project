/*
Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
Response (significant part): Favorite musicians API (/api/favorites) and the /favorites page (#122).
*/
const path = require('path');
const { parseUserId } = require('../messages');

function register(app, db, deps) {
  const { requireLogin, requireApiLogin, pages } = deps;

  app.get('/favorites', requireLogin, (req, res) => {
    res.sendFile(path.join(pages, 'favorites_012-2.html'));
  });

  app.get('/api/favorites', requireApiLogin, async (req, res) => {
    try {
      const rows = await db.any(
        `SELECT u.user_id, u.username, COALESCE(mp.stage_name, u.username) AS stage_name,
                mp.genre, mp.location, mp.starting_price,
                to_char(f.created_at, 'YYYY-MM-DD"T"HH24:MI:SS') AS saved_at
         FROM favorites f
         JOIN users u ON u.user_id = f.musician_id
         LEFT JOIN musician_profiles mp ON mp.user_id = u.user_id
         WHERE f.user_id = $1
         ORDER BY f.created_at DESC, u.user_id`,
        [req.session.user.user_id]
      );
      return res.json(rows);
    } catch (error) {
      console.error('Could not list favorites:', error.message);
      return res.status(500).json({ error: 'Could not load your favorites.' });
    }
  });

  app.get('/api/favorites/:musicianId', requireApiLogin, async (req, res) => {
    const id = parseUserId(req.params.musicianId);
    if (!id) return res.status(400).json({ error: 'Invalid musician id.' });
    try {
      const row = await db.oneOrNone(
        'SELECT 1 FROM favorites WHERE user_id = $1 AND musician_id = $2',
        [req.session.user.user_id, id]
      );
      return res.json({ favorite: !!row });
    } catch (error) {
      console.error('Could not check favorite:', error.message);
      return res.status(500).json({ error: 'Could not check favorite.' });
    }
  });

  app.put('/api/favorites/:musicianId', requireApiLogin, async (req, res) => {
    const id = parseUserId(req.params.musicianId);
    if (!id) return res.status(400).json({ error: 'Invalid musician id.' });
    if (id === req.session.user.user_id) return res.status(400).json({ error: 'You cannot save yourself.' });
    try {
      const musician = await db.oneOrNone(
        "SELECT user_id FROM users WHERE user_id = $1 AND user_type = 'musician'", [id]);
      if (!musician) return res.status(404).json({ error: 'Musician not found.' });
      await db.none(
        'INSERT INTO favorites (user_id, musician_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [req.session.user.user_id, id]
      );
      return res.json({ favorite: true });
    } catch (error) {
      console.error('Could not save favorite:', error.message);
      return res.status(500).json({ error: 'Could not save favorite.' });
    }
  });

  app.delete('/api/favorites/:musicianId', requireApiLogin, async (req, res) => {
    const id = parseUserId(req.params.musicianId);
    if (!id) return res.status(400).json({ error: 'Invalid musician id.' });
    try {
      await db.none('DELETE FROM favorites WHERE user_id = $1 AND musician_id = $2', [req.session.user.user_id, id]);
      return res.json({ favorite: false });
    } catch (error) {
      console.error('Could not remove favorite:', error.message);
      return res.status(500).json({ error: 'Could not remove favorite.' });
    }
  });
}

module.exports = { register };
