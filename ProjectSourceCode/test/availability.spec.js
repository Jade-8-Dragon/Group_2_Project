/*
Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
Response (significant part): Integration tests for posting, listing and deleting availability and the profile availability endpoint.
*/
const chai = require('chai');
const { createApp } = require('../src/app');
const { db } = require('../src/db');
const { todayString } = require('../src/availability');
const { createUser, loginAgent, deleteUsers } = require('./helpers');

const { expect } = chai;
const app = createApp(db, { sessionSecret: process.env.SESSION_SECRET });

function inDays(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return todayString(d);
}

describe('Availability API', () => {
  const users = [];
  let musician, other, customer, mAgent, oAgent, cAgent;

  before(async () => {
    musician = await createUser(db, { type: 'musician' });
    other = await createUser(db, { type: 'musician' });
    customer = await createUser(db);
    users.push(musician, other, customer);
    mAgent = await loginAgent(app, musician);
    oAgent = await loginAgent(app, other);
    cAgent = await loginAgent(app, customer);
  });

  after(async () => {
    mAgent.close(); oAgent.close(); cAgent.close();
    await deleteUsers(db, users);
  });

  const slot = (over = {}) => ({ event_date: inDays(10), start_time: '18:00', end_time: '21:00', area: 'Boulder', price: '200', ...over });

  describe('POST /api/availability', () => {
    it('401 when not logged in', async () => {
      const res = await chai.request(app).post('/api/availability').send(slot());
      expect(res).to.have.status(401);
    });

    it('403 for a customer', async () => {
      const res = await cAgent.post('/api/availability').send(slot());
      expect(res).to.have.status(403);
    });

    it('creates a slot and returns it in the documented shape', async () => {
      const res = await mAgent.post('/api/availability').send(slot());
      expect(res).to.have.status(201);
      expect(res.body).to.include({
        musician_id: musician.user_id, event_date: inDays(10),
        start_time: '18:00', end_time: '21:00', area: 'Boulder', booked: false,
      });
      expect(Number(res.body.price)).to.equal(200);
      expect(res.body.availability_id).to.be.a('number');
    });

    it('accepts today, and no area or price', async () => {
      const res = await mAgent.post('/api/availability').send({ event_date: todayString(), start_time: '23:00', end_time: '23:30' });
      expect(res).to.have.status(201);
      expect(res.body.area).to.equal(null);
      expect(res.body.price).to.equal(null);
    });

    it('400 for bad input', async () => {
      const bad = [
        slot({ event_date: 'nope' }),
        slot({ event_date: inDays(-1) }),
        slot({ event_date: inDays(400) }),
        slot({ start_time: '21:00', end_time: '18:00' }),
        slot({ end_time: '25:00' }),
        slot({ area: 'x'.repeat(101) }),
        slot({ price: '-5' }),
        slot({ price: '100001' }),
        slot({ price: 'abc' }),
      ];
      for (const body of bad) {
        const res = await mAgent.post('/api/availability').send(body);
        expect(res, JSON.stringify(body)).to.have.status(400);
        expect(res.body.error).to.be.a('string');
      }
    });

    it('409 when overlapping one of your own slots, but touching is fine', async () => {
      const date = inDays(20);
      expect(await mAgent.post('/api/availability').send(slot({ event_date: date, start_time: '10:00', end_time: '12:00' }))).to.have.status(201);
      expect(await mAgent.post('/api/availability').send(slot({ event_date: date, start_time: '11:00', end_time: '13:00' }))).to.have.status(409);
      expect(await mAgent.post('/api/availability').send(slot({ event_date: date, start_time: '12:00', end_time: '13:00' }))).to.have.status(201);
    });

    it('lets different musicians post the same time', async () => {
      const date = inDays(21);
      expect(await mAgent.post('/api/availability').send(slot({ event_date: date }))).to.have.status(201);
      expect(await oAgent.post('/api/availability').send(slot({ event_date: date }))).to.have.status(201);
    });
  });

  describe('GET /api/availability/mine and /api/musicians/:id/availability', () => {
    let m2, m2Agent;
    before(async () => {
      m2 = await createUser(db, { type: 'musician' });
      users.push(m2);
      m2Agent = await loginAgent(app, m2);
      await db.none(
        `INSERT INTO availability (musician_id, event_date, start_time, end_time) VALUES
         ($1, $2, '09:00', '10:00'), ($1, $3, '20:00', '21:00'), ($1, $3, '08:00', '09:00'), ($1, $4, '09:00', '10:00')`,
        [m2.user_id, inDays(5), inDays(3), inDays(-3)]
      );
    });
    after(() => m2Agent.close());

    it('lists only upcoming slots sorted by date then start time', async () => {
      const res = await m2Agent.get('/api/availability/mine');
      expect(res).to.have.status(200);
      expect(res.body.map(s => `${s.event_date} ${s.start_time}`)).to.deep.equal([
        `${inDays(3)} 08:00`, `${inDays(3)} 20:00`, `${inDays(5)} 09:00`,
      ]);
      expect(res.body.every(s => s.booked === false)).to.equal(true);
    });

    it('mine: 401 anonymous, 403 customer', async () => {
      expect(await chai.request(app).get('/api/availability/mine')).to.have.status(401);
      expect(await cAgent.get('/api/availability/mine')).to.have.status(403);
    });

    it('marks a slot booked only when a booking is accepted', async () => {
      const [first, second] = await db.any('SELECT availability_id FROM availability WHERE musician_id = $1 AND event_date >= $2 ORDER BY event_date, start_time', [m2.user_id, todayString()]);
      const book = (id, status, cust) => db.none(
        `INSERT INTO bookings (customer_id, musician_id, availability_id, event_date, start_time, end_time, status)
         SELECT $1, musician_id, availability_id, event_date, start_time, end_time, $3 FROM availability WHERE availability_id = $2`,
        [cust.user_id, id, status]
      );
      await book(second.availability_id, 'accepted', customer);
      await book(first.availability_id, 'pending', customer);
      const res = await m2Agent.get(`/api/musicians/${m2.user_id}/availability`);
      const upcoming = res.body.filter(s => s.event_date >= todayString());
      const byId = Object.fromEntries(upcoming.map(s => [s.availability_id, s.booked]));
      expect(byId[second.availability_id]).to.equal(true);
      expect(byId[first.availability_id]).to.equal(false);
    });

    it('any logged-in user can read a musician\'s slots', async () => {
      const res = await cAgent.get(`/api/musicians/${m2.user_id}/availability`);
      expect(res).to.have.status(200);
      expect(res.body).to.have.length(3);
      expect(res.body[0]).to.have.all.keys('availability_id', 'musician_id', 'event_date', 'start_time', 'end_time', 'area', 'price', 'booked');
    });

    it('401 anonymous, 400 bad id, empty list for unknown musician', async () => {
      expect(await chai.request(app).get(`/api/musicians/${m2.user_id}/availability`)).to.have.status(401);
      expect(await cAgent.get('/api/musicians/abc/availability')).to.have.status(400);
      expect(await cAgent.get('/api/musicians/0/availability')).to.have.status(400);
      const res = await cAgent.get('/api/musicians/2147483000/availability');
      expect(res).to.have.status(200);
      expect(res.body).to.deep.equal([]);
    });
  });

  describe('DELETE /api/availability/:id', () => {
    const create = async (agent, over) => (await agent.post('/api/availability').send(slot(over))).body;

    it('deletes your own slot with 204', async () => {
      const s = await create(mAgent, { event_date: inDays(30) });
      expect(await mAgent.delete(`/api/availability/${s.availability_id}`)).to.have.status(204);
      const row = await db.oneOrNone('SELECT 1 FROM availability WHERE availability_id = $1', [s.availability_id]);
      expect(row).to.equal(null);
    });

    it('401 anonymous, 403 customer', async () => {
      const s = await create(mAgent, { event_date: inDays(31) });
      expect(await chai.request(app).delete(`/api/availability/${s.availability_id}`)).to.have.status(401);
      expect(await cAgent.delete(`/api/availability/${s.availability_id}`)).to.have.status(403);
    });

    it("404 (not 403) for another musician's slot, and it survives", async () => {
      const s = await create(mAgent, { event_date: inDays(32) });
      expect(await oAgent.delete(`/api/availability/${s.availability_id}`)).to.have.status(404);
      expect(await db.oneOrNone('SELECT 1 FROM availability WHERE availability_id = $1', [s.availability_id])).to.not.equal(null);
    });

    it('404 for a missing or malformed id', async () => {
      expect(await mAgent.delete('/api/availability/2147483000')).to.have.status(404);
      expect(await mAgent.delete('/api/availability/abc')).to.have.status(404);
    });

    it('409 when the slot has an accepted booking; pending does not block', async () => {
      const s = await create(mAgent, { event_date: inDays(33) });
      await db.none(
        `INSERT INTO bookings (customer_id, musician_id, availability_id, event_date, start_time, end_time, status)
         VALUES ($1, $2, $3, $4, '18:00', '21:00', 'accepted')`,
        [customer.user_id, musician.user_id, s.availability_id, s.event_date]
      );
      expect(await mAgent.delete(`/api/availability/${s.availability_id}`)).to.have.status(409);

      const p = await create(mAgent, { event_date: inDays(34) });
      await db.none(
        `INSERT INTO bookings (customer_id, musician_id, availability_id, event_date, start_time, end_time, status)
         VALUES ($1, $2, $3, $4, '18:00', '21:00', 'pending')`,
        [customer.user_id, musician.user_id, p.availability_id, p.event_date]
      );
      expect(await mAgent.delete(`/api/availability/${p.availability_id}`)).to.have.status(204);
    });
  });
});
