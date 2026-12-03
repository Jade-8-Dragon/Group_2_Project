// Shared helpers for the Mocha integration tests (test/*.spec.js).
// They create real, email-verified users in the test database and log them in
// through POST /login, so a test exercises the same session flow a browser does.
const bcrypt = require('bcryptjs');
const chai = require('chai');
const chaiHttp = require('chai-http');
const { randomUUID } = require('node:crypto');

chai.use(chaiHttp);

const PASSWORD = 'TestPassword123!';
let passwordHash;

function uniqueName(prefix = 'test') {
  return `${prefix}_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

// Insert a verified user. Musicians also get a profile row (with a stage name, so
// login goes to /discover instead of /musician/setup). Returns the users row.
async function createUser(db, { type = 'customer', prefix, profile = {} } = {}) {
  passwordHash ??= await bcrypt.hash(PASSWORD, 4);
  const username = uniqueName(prefix || type);
  const user = await db.one(
    `INSERT INTO users (username, email, email_verified, password_hash, user_type)
     VALUES ($1, $2, TRUE, $3, $4)
     RETURNING user_id, username, email, user_type`,
    [username, `${username}@example.com`, passwordHash, type]
  );
  if (type === 'musician') {
    await db.none(
      `INSERT INTO musician_profiles (user_id, stage_name, bio, location, starting_price, genre)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [user.user_id, profile.stage_name ?? username, profile.bio ?? null,
       profile.location ?? null, profile.starting_price ?? null, profile.genre ?? null]
    );
  }
  return user;
}

// A chai agent (keeps the session cookie) logged in as `user`.
async function loginAgent(app, user) {
  const agent = chai.request.agent(app);
  const res = await agent.post('/login').redirects(0).type('form')
    .send({ identifier: user.username, password: PASSWORD });
  if (res.status !== 302 || /\/login/.test(res.headers.location)) {
    throw new Error(`Test login failed for ${user.username}: ${res.headers.location}`);
  }
  return agent;
}

// Delete users created by a test file. ON DELETE CASCADE removes their rows elsewhere.
async function deleteUsers(db, users) {
  const ids = users.filter(Boolean).map(u => u.user_id);
  if (ids.length) await db.none('DELETE FROM users WHERE user_id IN ($1:csv)', [ids]);
}

module.exports = { PASSWORD, uniqueName, createUser, loginAgent, deleteUsers };
