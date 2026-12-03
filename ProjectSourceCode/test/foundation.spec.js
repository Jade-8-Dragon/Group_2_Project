// Checks the shared test helpers and the features.sql schema the feature tests build on.
const chai = require('chai');
const { createApp } = require('../src/app');
const { db } = require('../src/db');
const { createUser, loginAgent, deleteUsers } = require('./helpers');

const { expect } = chai;
const app = createApp(db, { sessionSecret: process.env.SESSION_SECRET });

describe('Test helpers and feature schema', () => {
  const users = [];
  after(() => deleteUsers(db, users));

  it('logs a created musician in and reaches /api/profile', async () => {
    const musician = await createUser(db, { type: 'musician', profile: { genre: 'Jazz' } });
    users.push(musician);
    const agent = await loginAgent(app, musician);
    const res = await agent.get('/api/profile');
    expect(res).to.have.status(200);
    expect(res.body.username).to.equal(musician.username);
    agent.close();
  });

  it('has the tables features.sql creates', async () => {
    const rows = await db.any(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public'
         AND table_name IN ('availability', 'bookings', 'favorites', 'messages')`
    );
    expect(rows.map(r => r.table_name)).to.have.members(['availability', 'bookings', 'favorites', 'messages']);
  });

  it('allows only one accepted booking per availability slot', async () => {
    const musician = await createUser(db, { type: 'musician' });
    const a = await createUser(db);
    const b = await createUser(db);
    users.push(musician, a, b);
    const slot = await db.one(
      `INSERT INTO availability (musician_id, event_date, start_time, end_time)
       VALUES ($1, CURRENT_DATE + 7, '18:00', '21:00') RETURNING availability_id`,
      [musician.user_id]
    );
    const insert = customer => db.none(
      `INSERT INTO bookings (customer_id, musician_id, availability_id, event_date, start_time, end_time, status)
       VALUES ($1, $2, $3, CURRENT_DATE + 7, '18:00', '21:00', 'accepted')`,
      [customer.user_id, musician.user_id, slot.availability_id]
    );
    await insert(a);
    let error;
    try { await insert(b); } catch (e) { error = e; }
    expect(error && error.code).to.equal('23505');
  });
});
