/*
Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
Response (significant part): Integration tests for booking requests, My Bookings listing, status changes and double-booking prevention.
*/
const chai = require('chai');
const { createApp } = require('../src/app');
const { db } = require('../src/db');
const { createUser, loginAgent, deleteUsers } = require('./helpers');

const { expect } = chai;
const app = createApp(db, { sessionSecret: process.env.SESSION_SECRET });

async function makeSlot(musician, { dayOffset = 7, start = '18:00', end = '21:00' } = {}) {
  return db.one(
    `INSERT INTO availability (musician_id, event_date, start_time, end_time)
     VALUES ($1, CURRENT_DATE + $2::int, $3, $4) RETURNING availability_id`,
    [musician.user_id, dayOffset, start, end]
  );
}

describe('Bookings', () => {
  const users = [];
  const agents = [];
  let musician, otherMusician, customer, customer2, mAgent, cAgent, c2Agent, oAgent;

  before(async () => {
    musician = await createUser(db, { type: 'musician', profile: { stage_name: 'Booked Band' } });
    otherMusician = await createUser(db, { type: 'musician' });
    customer = await createUser(db);
    customer2 = await createUser(db);
    users.push(musician, otherMusician, customer, customer2);
    mAgent = await loginAgent(app, musician);
    oAgent = await loginAgent(app, otherMusician);
    cAgent = await loginAgent(app, customer);
    c2Agent = await loginAgent(app, customer2);
    agents.push(mAgent, oAgent, cAgent, c2Agent);
  });
  after(async () => {
    agents.forEach(a => a.close());
    await deleteUsers(db, users);
  });

  describe('POST /api/bookings', () => {
    it('requires login', async () => {
      const res = await require('chai').request(app).post('/api/bookings').send({ availability_id: 1 });
      expect(res).to.have.status(401);
    });

    it('lets a customer request a slot and copies the slot data server-side', async () => {
      const slot = await makeSlot(musician);
      const res = await cAgent.post('/api/bookings').send({
        availability_id: slot.availability_id, message: '  Our wedding  ',
        musician_id: otherMusician.user_id, event_date: '2001-01-01', start_time: '01:00', end_time: '02:00'
      });
      expect(res).to.have.status(201);
      expect(res.body.status).to.equal('pending');
      expect(res.body.musician_id).to.equal(musician.user_id);
      expect(res.body.customer_id).to.equal(customer.user_id);
      expect(res.body.message).to.equal('Our wedding');
      expect(res.body.start_time).to.equal('18:00');
      expect(res.body.end_time).to.equal('21:00');
      expect(res.body.event_date).to.match(/^\d{4}-\d{2}-\d{2}$/);
      expect(res.body.event_date).to.not.equal('2001-01-01');
    });

    it('rejects musicians with 403', async () => {
      const slot = await makeSlot(musician, { dayOffset: 8 });
      const res = await oAgent.post('/api/bookings').send({ availability_id: slot.availability_id });
      expect(res).to.have.status(403);
    });

    it('400 for a bad body, 404 for a missing slot', async () => {
      expect(await cAgent.post('/api/bookings').send({})).to.have.status(400);
      expect(await cAgent.post('/api/bookings').send({ availability_id: 'x' })).to.have.status(400);
      const slot = await makeSlot(musician, { dayOffset: 9 });
      expect(await cAgent.post('/api/bookings')
        .send({ availability_id: slot.availability_id, message: 'x'.repeat(1001) })).to.have.status(400);
      expect(await cAgent.post('/api/bookings').send({ availability_id: 2147483000 })).to.have.status(404);
    });

    it('400 for a slot in the past', async () => {
      const slot = await makeSlot(musician, { dayOffset: -2 });
      const res = await cAgent.post('/api/bookings').send({ availability_id: slot.availability_id });
      expect(res).to.have.status(400);
    });

    it('allows a slot today', async () => {
      const slot = await makeSlot(musician, { dayOffset: 0, start: '10:00', end: '11:00' });
      const res = await cAgent.post('/api/bookings').send({ availability_id: slot.availability_id });
      expect(res).to.have.status(201);
    });

    it('409 when the same customer already has an open request', async () => {
      const slot = await makeSlot(musician, { dayOffset: 10 });
      expect(await cAgent.post('/api/bookings').send({ availability_id: slot.availability_id })).to.have.status(201);
      const res = await cAgent.post('/api/bookings').send({ availability_id: slot.availability_id });
      expect(res).to.have.status(409);
    });

    it('409 "That time is already booked." when the slot has an accepted booking', async () => {
      const slot = await makeSlot(musician, { dayOffset: 11 });
      const first = await cAgent.post('/api/bookings').send({ availability_id: slot.availability_id });
      expect(await mAgent.patch(`/api/bookings/${first.body.booking_id}`).send({ status: 'accepted' })).to.have.status(200);
      const res = await c2Agent.post('/api/bookings').send({ availability_id: slot.availability_id });
      expect(res).to.have.status(409);
      expect(res.body.error).to.equal('That time is already booked.');
    });

    it('lets a customer ask again after cancelling', async () => {
      const slot = await makeSlot(musician, { dayOffset: 12 });
      const first = await cAgent.post('/api/bookings').send({ availability_id: slot.availability_id });
      expect(await cAgent.patch(`/api/bookings/${first.body.booking_id}`).send({ status: 'cancelled' })).to.have.status(200);
      expect(await cAgent.post('/api/bookings').send({ availability_id: slot.availability_id })).to.have.status(201);
    });
  });

  describe('GET /api/bookings', () => {
    it('requires login', async () => {
      expect(await require('chai').request(app).get('/api/bookings')).to.have.status(401);
    });

    it('lists bookings for each side with the other party, newest event first', async () => {
      const lister = await createUser(db);
      users.push(lister);
      const agent = await loginAgent(app, lister);
      agents.push(agent);
      const early = await makeSlot(musician, { dayOffset: 20 });
      const late = await makeSlot(musician, { dayOffset: 30 });
      await agent.post('/api/bookings').send({ availability_id: early.availability_id });
      await agent.post('/api/bookings').send({ availability_id: late.availability_id, message: 'hi' });

      const mine = await agent.get('/api/bookings');
      expect(mine).to.have.status(200);
      expect(mine.body.asMusician).to.deep.equal([]);
      expect(mine.body.asCustomer).to.have.length(2);
      const [first, second] = mine.body.asCustomer;
      expect(first.event_date > second.event_date).to.equal(true);
      expect(first).to.include.keys('booking_id', 'status', 'event_date', 'start_time', 'end_time', 'message', 'created_at', 'user_id', 'username', 'stage_name');
      expect(first.user_id).to.equal(musician.user_id);
      expect(first.stage_name).to.equal('Booked Band');
      expect(first.start_time).to.equal('18:00');

      const theirs = await mAgent.get('/api/bookings');
      const fromLister = theirs.body.asMusician.filter(b => b.user_id === lister.user_id);
      expect(fromLister).to.have.length(2);
      expect(fromLister[0].username).to.equal(lister.username);
    });
  });

  describe('PATCH /api/bookings/:id', () => {
    async function request(slot, agent = cAgent) {
      const res = await agent.post('/api/bookings').send({ availability_id: slot.availability_id });
      expect(res).to.have.status(201);
      return res.body.booking_id;
    }

    it('requires login', async () => {
      expect(await require('chai').request(app).patch('/api/bookings/1').send({ status: 'accepted' })).to.have.status(401);
    });

    it('musician accepts, then cancels', async () => {
      const id = await request(await makeSlot(musician, { dayOffset: 40 }));
      const acc = await mAgent.patch(`/api/bookings/${id}`).send({ status: 'accepted' });
      expect(acc).to.have.status(200);
      expect(acc.body.status).to.equal('accepted');
      const can = await mAgent.patch(`/api/bookings/${id}`).send({ status: 'cancelled' });
      expect(can).to.have.status(200);
    });

    it('musician declines', async () => {
      const id = await request(await makeSlot(musician, { dayOffset: 41 }));
      const res = await mAgent.patch(`/api/bookings/${id}`).send({ status: 'declined' });
      expect(res).to.have.status(200);
      expect(res.body.status).to.equal('declined');
    });

    it('customer cancels pending and accepted bookings', async () => {
      const id = await request(await makeSlot(musician, { dayOffset: 42 }));
      expect(await cAgent.patch(`/api/bookings/${id}`).send({ status: 'cancelled' })).to.have.status(200);
      const id2 = await request(await makeSlot(musician, { dayOffset: 43 }));
      await mAgent.patch(`/api/bookings/${id2}`).send({ status: 'accepted' });
      expect(await cAgent.patch(`/api/bookings/${id2}`).send({ status: 'cancelled' })).to.have.status(200);
    });

    it('400 for disallowed transitions and bad statuses', async () => {
      const id = await request(await makeSlot(musician, { dayOffset: 44 }));
      expect(await cAgent.patch(`/api/bookings/${id}`).send({ status: 'accepted' })).to.have.status(400);
      expect(await cAgent.patch(`/api/bookings/${id}`).send({ status: 'bogus' })).to.have.status(400);
      expect(await mAgent.patch(`/api/bookings/${id}`).send({ status: 'cancelled' })).to.have.status(400);
      await mAgent.patch(`/api/bookings/${id}`).send({ status: 'declined' });
      expect(await mAgent.patch(`/api/bookings/${id}`).send({ status: 'accepted' })).to.have.status(400);
    });

    it('404 for someone else\'s booking or a missing one', async () => {
      const id = await request(await makeSlot(musician, { dayOffset: 45 }));
      expect(await oAgent.patch(`/api/bookings/${id}`).send({ status: 'declined' })).to.have.status(404);
      expect(await c2Agent.patch(`/api/bookings/${id}`).send({ status: 'cancelled' })).to.have.status(404);
      expect(await cAgent.patch('/api/bookings/2147483000').send({ status: 'cancelled' })).to.have.status(404);
      expect(await cAgent.patch('/api/bookings/abc').send({ status: 'cancelled' })).to.have.status(404);
    });

    it('400 when the booking is in the past', async () => {
      const slot = await makeSlot(musician, { dayOffset: 46 });
      const id = await request(slot);
      await db.none("UPDATE bookings SET event_date = CURRENT_DATE - 3 WHERE booking_id = $1", [id]);
      expect(await mAgent.patch(`/api/bookings/${id}`).send({ status: 'accepted' })).to.have.status(400);
      expect(await cAgent.patch(`/api/bookings/${id}`).send({ status: 'cancelled' })).to.have.status(400);
    });
  });

  describe('double-booking prevention (#127)', () => {
    it('accepting auto-declines the other pending requests for the same slot', async () => {
      const slot = await makeSlot(musician, { dayOffset: 50 });
      const a = await cAgent.post('/api/bookings').send({ availability_id: slot.availability_id });
      const b = await c2Agent.post('/api/bookings').send({ availability_id: slot.availability_id });
      expect(await mAgent.patch(`/api/bookings/${a.body.booking_id}`).send({ status: 'accepted' })).to.have.status(200);
      const row = await db.one('SELECT status FROM bookings WHERE booking_id = $1', [b.body.booking_id]);
      expect(row.status).to.equal('declined');
      const mine = await db.one('SELECT status FROM bookings WHERE booking_id = $1', [a.body.booking_id]);
      expect(mine.status).to.equal('accepted');
    });

    it('409 when the musician already has an overlapping accepted booking on another slot', async () => {
      const s1 = await makeSlot(musician, { dayOffset: 51, start: '18:00', end: '21:00' });
      const s2 = await makeSlot(musician, { dayOffset: 51, start: '20:00', end: '23:00' });
      const a = await cAgent.post('/api/bookings').send({ availability_id: s1.availability_id });
      const b = await c2Agent.post('/api/bookings').send({ availability_id: s2.availability_id });
      expect(await mAgent.patch(`/api/bookings/${a.body.booking_id}`).send({ status: 'accepted' })).to.have.status(200);
      const res = await mAgent.patch(`/api/bookings/${b.body.booking_id}`).send({ status: 'accepted' });
      expect(res).to.have.status(409);
      const row = await db.one('SELECT status FROM bookings WHERE booking_id = $1', [b.body.booking_id]);
      expect(row.status).to.equal('pending');
    });

    it('blocks simultaneous overlapping accepts for the same customer across musicians', async () => {
      const s1 = await makeSlot(musician, { dayOffset: 56, start: '18:00', end: '21:00' });
      const s2 = await makeSlot(otherMusician, { dayOffset: 56, start: '20:00', end: '23:00' });
      const a = await cAgent.post('/api/bookings').send({ availability_id: s1.availability_id });
      const b = await cAgent.post('/api/bookings').send({ availability_id: s2.availability_id });
      expect(a).to.have.status(201);
      expect(b).to.have.status(201);

      const results = await Promise.all([
        mAgent.patch('/api/bookings/' + a.body.booking_id).send({ status: 'accepted' }),
        oAgent.patch('/api/bookings/' + b.body.booking_id).send({ status: 'accepted' })
      ]);

      expect(results.map(result => result.status).sort()).to.deep.equal([200, 409]);
      expect(results.find(result => result.status === 409).body.error).to.include('customer');
      const saved = await cAgent.get('/api/bookings');
      const ids = [a.body.booking_id, b.body.booking_id];
      expect(saved.body.asCustomer.filter(booking => ids.includes(booking.booking_id) && booking.status === 'accepted'))
        .to.have.length(1);
    });

    it('allows back-to-back accepted bookings and different days', async () => {
      const s1 = await makeSlot(musician, { dayOffset: 52, start: '12:00', end: '14:00' });
      const s2 = await makeSlot(musician, { dayOffset: 52, start: '14:00', end: '16:00' });
      const s3 = await makeSlot(musician, { dayOffset: 53, start: '12:00', end: '14:00' });
      for (const s of [s1, s2, s3]) {
        const r = await cAgent.post('/api/bookings').send({ availability_id: s.availability_id });
        expect(await mAgent.patch(`/api/bookings/${r.body.booking_id}`).send({ status: 'accepted' })).to.have.status(200);
      }
    });

    it('409 when the slot got an accepted booking from another request (e.g. a duplicate slot row)', async () => {
      const slot = await makeSlot(musician, { dayOffset: 54 });
      const a = await cAgent.post('/api/bookings').send({ availability_id: slot.availability_id });
      const b = await c2Agent.post('/api/bookings').send({ availability_id: slot.availability_id });
      // Simulate a concurrent winner: force b to accepted directly, then try accepting a.
      await db.none("UPDATE bookings SET status = 'accepted' WHERE booking_id = $1", [b.body.booking_id]);
      const res = await mAgent.patch(`/api/bookings/${a.body.booking_id}`).send({ status: 'accepted' });
      expect(res).to.have.status(409);
    });

    it('two simultaneous accepts: exactly one wins', async () => {
      const slot = await makeSlot(musician, { dayOffset: 55 });
      const a = await cAgent.post('/api/bookings').send({ availability_id: slot.availability_id });
      const b = await c2Agent.post('/api/bookings').send({ availability_id: slot.availability_id });
      const results = await Promise.all([
        mAgent.patch(`/api/bookings/${a.body.booking_id}`).send({ status: 'accepted' }),
        mAgent.patch(`/api/bookings/${b.body.booking_id}`).send({ status: 'accepted' })
      ]);
      const codes = results.map(r => r.status).sort();
      expect(codes).to.deep.equal([200, 409]);
      const accepted = await db.any(
        "SELECT 1 FROM bookings WHERE availability_id = $1 AND status = 'accepted'", [slot.availability_id]);
      expect(accepted).to.have.length(1);
    });
  });

  describe('GET /bookings page', () => {
    it('redirects to /login when logged out', async () => {
      const res = await require('chai').request(app).get('/bookings').redirects(0);
      expect(res).to.have.status(302);
      expect(res.headers.location).to.equal('/login');
    });

    it('serves the My Bookings page when logged in', async () => {
      const res = await cAgent.get('/bookings');
      expect(res).to.have.status(200);
      expect(res.text).to.include('My Bookings');
      expect(res.text).to.include('/js/my_bookings.js');
    });
  });
});
