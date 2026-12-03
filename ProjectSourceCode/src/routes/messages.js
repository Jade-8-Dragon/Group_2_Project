/*
Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
Response (significant part): Messaging API (/api/messages) and the /messages page between customers and musicians (#118, #98).
*/
const path = require('path');
const { parseUserId, validateBody, canConverse } = require('../messages');

const THREAD_CAP = 200;

function register(app, db, deps) {
  const { requireLogin, requireApiLogin, pages } = deps;

  app.get('/messages', requireLogin, (req, res) => {
    res.sendFile(path.join(pages, 'messages_012-2.html'));
  });

  app.get('/api/messages/unread-count', requireApiLogin, async (req, res) => {
    try {
      const row = await db.one(
        'SELECT COUNT(*)::int AS unread FROM messages WHERE recipient_id = $1 AND read_at IS NULL',
        [req.session.user.user_id]
      );
      return res.json({ unread: row.unread });
    } catch (error) {
      console.error('Could not count unread messages:', error.message);
      return res.status(500).json({ error: 'Could not count unread messages.' });
    }
  });

  app.get('/api/messages', requireApiLogin, async (req, res) => {
    try {
      const rows = await db.any(
        `SELECT DISTINCT ON (other.user_id)
                other.user_id, other.username,
                COALESCE(mp.stage_name, other.username) AS display_name,
                m.body AS last_message,
                to_char(m.created_at, 'YYYY-MM-DD"T"HH24:MI:SS') || 'Z' AS last_at,
                m.created_at AS sort_at,
                (SELECT COUNT(*)::int FROM messages u
                  WHERE u.sender_id = other.user_id AND u.recipient_id = $1 AND u.read_at IS NULL) AS unread
         FROM messages m
         JOIN users other ON other.user_id = CASE WHEN m.sender_id = $1 THEN m.recipient_id ELSE m.sender_id END
         LEFT JOIN musician_profiles mp ON mp.user_id = other.user_id
         WHERE m.sender_id = $1 OR m.recipient_id = $1
         ORDER BY other.user_id, m.created_at DESC, m.message_id DESC`,
        [req.session.user.user_id]
      );
      rows.sort((a, b) => b.sort_at - a.sort_at);
      return res.json(rows.map(({ sort_at, ...rest }) => rest));
    } catch (error) {
      console.error('Could not list conversations:', error.message);
      return res.status(500).json({ error: 'Could not load your conversations.' });
    }
  });

  // Loads the other user and checks the customer/musician rule. Sends the error and returns null on failure.
  async function loadPartner(req, res) {
    const otherId = parseUserId(req.params.userId);
    if (!otherId) { res.status(400).json({ error: 'Invalid user id.' }); return null; }
    const me = req.session.user;
    if (otherId === me.user_id) { res.status(400).json({ error: 'You cannot message yourself.' }); return null; }
    const other = await db.oneOrNone(
      `SELECT u.user_id, u.username, u.user_type, COALESCE(mp.stage_name, u.username) AS display_name
       FROM users u LEFT JOIN musician_profiles mp ON mp.user_id = u.user_id
       WHERE u.user_id = $1`,
      [otherId]
    );
    if (!other) { res.status(404).json({ error: 'User not found.' }); return null; }
    if (!canConverse(me.user_type, other.user_type)) {
      res.status(403).json({ error: 'Messages are only between a customer and a musician.' });
      return null;
    }
    return other;
  }

  app.get('/api/messages/:userId', requireApiLogin, async (req, res) => {
    try {
      const other = await loadPartner(req, res);
      if (!other) return;
      const me = req.session.user.user_id;
      await db.none(
        'UPDATE messages SET read_at = CURRENT_TIMESTAMP WHERE sender_id = $1 AND recipient_id = $2 AND read_at IS NULL',
        [other.user_id, me]
      );
      const rows = await db.any(
        `SELECT * FROM (
           SELECT message_id, (sender_id = $1) AS from_me, body,
                  to_char(created_at, 'YYYY-MM-DD"T"HH24:MI:SS') || 'Z' AS created_at
           FROM messages
           WHERE (sender_id = $1 AND recipient_id = $2) OR (sender_id = $2 AND recipient_id = $1)
           ORDER BY message_id DESC LIMIT $3
         ) recent ORDER BY message_id ASC`,
        [me, other.user_id, THREAD_CAP]
      );
      return res.json({
        with: { user_id: other.user_id, username: other.username, display_name: other.display_name },
        messages: rows,
      });
    } catch (error) {
      console.error('Could not load conversation:', error.message);
      return res.status(500).json({ error: 'Could not load the conversation.' });
    }
  });

  app.post('/api/messages/:userId', requireApiLogin, async (req, res) => {
    try {
      const result = validateBody(req.body && req.body.body);
      if (result.error) return res.status(400).json({ error: result.error });
      const other = await loadPartner(req, res);
      if (!other) return;
      const message = await db.one(
        `INSERT INTO messages (sender_id, recipient_id, body) VALUES ($1, $2, $3)
         RETURNING message_id, true AS from_me, body, to_char(created_at, 'YYYY-MM-DD"T"HH24:MI:SS') || 'Z' AS created_at`,
        [req.session.user.user_id, other.user_id, result.body]
      );
      return res.status(201).json(message);
    } catch (error) {
      console.error('Could not send message:', error.message);
      return res.status(500).json({ error: 'Could not send your message.' });
    }
  });
}

module.exports = { register };
