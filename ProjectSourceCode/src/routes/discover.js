/*
  Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
  Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
  Response (significant part): routes for the genre list, changing your genre, and picking a featured song (#119, #121).
*/
// Routes for this feature. Mounted from createApp() in src/app.js.
// deps: { requireLogin, requireApiLogin, requireMusician, pages }
const { GENRES, normalizeGenre } = require('../genres');
const { featuredSong } = require('../musicians');
const { profileWithSongs } = require('../songLinks');

const isBlank = value => value === undefined || value === null || (typeof value === 'string' && !value.trim());

function register(app, db, deps) {
  const { requireApiLogin } = deps;

  app.get('/api/genres', requireApiLogin, (req, res) => res.json(GENRES));

  app.put('/api/profile/genre', requireApiLogin, async (req, res) => {
    if (req.session.user.user_type !== 'musician') {
      return res.status(403).json({ error: 'Only musicians can set a genre.' });
    }
    const raw = req.body?.genre;
    const genre = isBlank(raw) ? null : normalizeGenre(raw);
    if (!isBlank(raw) && !genre) {
      return res.status(400).json({ error: 'Genre must be one of: ' + GENRES.join(', ') + '.' });
    }
    try {
      await db.none(
        `INSERT INTO musician_profiles (user_id, genre) VALUES ($1, $2)
         ON CONFLICT (user_id) DO UPDATE SET genre = EXCLUDED.genre`,
        [req.session.user.user_id, genre]
      );
      return res.json({ genre });
    } catch (error) {
      console.error('Could not save genre:', error.message);
      return res.status(500).json({ error: 'Could not save genre.' });
    }
  });

  app.put('/api/profile/featured-song', requireApiLogin, async (req, res) => {
    const user = req.session.user;
    if (user.user_type !== 'musician') {
      return res.status(403).json({ error: 'Only musicians can feature a song.' });
    }
    const raw = req.body?.url;
    if (!isBlank(raw) && typeof raw !== 'string') {
      return res.status(400).json({ error: 'Song link must be text.' });
    }

    try {
      const profile = await db.oneOrNone(
        'SELECT song_links FROM musician_profiles WHERE user_id = $1', [user.user_id]);
      const songLinks = profile?.song_links || [];

      let chosen = null;
      if (!isBlank(raw)) {
        const url = raw.trim();
        const songs = profileWithSongs({ song_links: songLinks }).songs;
        const index = songLinks.findIndex((link, i) => link === url || songs[i]?.url === url);
        if (index === -1) {
          return res.status(400).json({ error: 'Pick one of your saved song links.' });
        }
        chosen = songLinks[index];
      }

      await db.none('UPDATE musician_profiles SET featured_song_url = $2 WHERE user_id = $1',
        [user.user_id, chosen]);
      return res.json({ featured_song_url: chosen, featured_song: featuredSong(songLinks, chosen) });
    } catch (error) {
      console.error('Could not save featured song:', error.message);
      return res.status(500).json({ error: 'Could not save featured song.' });
    }
  });
}

module.exports = { register };
