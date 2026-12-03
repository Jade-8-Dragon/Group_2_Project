/*
  Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
  Response (significant part): integration tests for verified reviews (#128, #129).
*/
const chai = require('chai');
const { createApp } = require('../src/app');
const { db } = require('../src/db');
const { createUser, loginAgent, deleteUsers } = require('./helpers');

const { expect } = chai;
const app = createApp(db, { sessionSecret: process.env.SESSION_SECRET });

async function makeBooking(customer, musician, { status = 'accepted', days = -7 } = {}) {
  const slot = await db.one(
    `INSERT INTO availability (musician_id, event_date, start_time, end_time)
     VALUES ($1, CURRENT_DATE + $2::int, '18:00', '21:00') RETURNING availability_id`,
    [musician.user_id, days]);
  return db.one(
    `INSERT INTO bookings (customer_id, musician_id, availability_id, event_date, start_time, end_time, status)
     VALUES ($1, $2, $3, CURRENT_DATE + $4::int, '18:00', '21:00', $5) RETURNING booking_id`,
    [customer.user_id, musician.user_id, slot.availability_id, days, status]);
}

describe('Verified reviews (#128, #129)', () => {
  const users = [];
  let musician, other, customer, stranger, cAgent, sAgent, mAgent;
  before(async () => {
    musician = await createUser(db, { type: 'musician' });
    other = await createUser(db, { type: 'musician' });
    customer = await createUser(db);
    stranger = await createUser(db);
    users.push(musician, other, customer, stranger);
    cAgent = await loginAgent(app, customer);
    sAgent = await loginAgent(app, stranger);
    mAgent = await loginAgent(app, musician);
  });
  after(async () => {
    cAgent.close(); sAgent.close(); mAgent.close();
    await deleteUsers(db, users);
  });

  describe('POST /api/reviews', () => {
    it('requires login', async () => {
      const res = await chai.request(app).post('/api/reviews').send({ booking_id: 1, rating: 5 });
      expect(res).to.have.status(401);
    });
    it('is customer only', async () => {
      const res = await mAgent.post('/api/reviews').send({ booking_id: 1, rating: 5 });
      expect(res).to.have.status(403);
    });
    it('validates rating, comment and booking_id', async () => {
      const b = await makeBooking(customer, musician);
      for (const body of [
        { booking_id: b.booking_id, rating: 0 },
        { booking_id: b.booking_id, rating: 6 },
        { booking_id: b.booking_id, rating: 2.5 },
        { booking_id: b.booking_id, rating: 5, comment: 'x'.repeat(1001) },
        { rating: 5 },
      ]) {
        const res = await cAgent.post('/api/reviews').send(body);
        expect(res, JSON.stringify(body)).to.have.status(400);
      }
    });
    it('404s for a booking that is not yours or does not exist', async () => {
      const b = await makeBooking(customer, musician);
      const res = await sAgent.post('/api/reviews').send({ booking_id: b.booking_id, rating: 5 });
      expect(res).to.have.status(404);
      const none = await cAgent.post('/api/reviews').send({ booking_id: 2147483000, rating: 5 });
      expect(res.body.error).to.be.a('string');
      expect(none).to.have.status(404);
    });
    it('rejects bookings that are not accepted or not yet past', async () => {
      for (const opts of [{ status: 'pending' }, { status: 'declined' }, { status: 'cancelled' }, { days: 5 }]) {
        const b = await makeBooking(customer, musician, opts);
        const res = await cAgent.post('/api/reviews').send({ booking_id: b.booking_id, rating: 5 });
        expect(res, JSON.stringify(opts)).to.have.status(400);
        expect(res.body.error).to.equal('You can review a musician after your booked event.');
      }
    });
    it('rejects an event that is today', async () => {
      const b = await makeBooking(customer, musician, { days: 0 });
      const res = await cAgent.post('/api/reviews').send({ booking_id: b.booking_id, rating: 5 });
      expect(res).to.have.status(400);
    });
    it('creates a verified review, taking musician_id from the booking, and 409s on a repeat', async () => {
      const b = await makeBooking(customer, musician, { days: -1 });
      const res = await cAgent.post('/api/reviews')
        .send({ booking_id: b.booking_id, rating: 4, comment: '  Lovely set  ', musician_id: other.user_id });
      expect(res).to.have.status(201);
      expect(res.body.rating).to.equal(4);
      expect(res.body.comment).to.equal('Lovely set');
      const row = await db.one('SELECT * FROM reviews WHERE booking_id = $1', [b.booking_id]);
      expect(row.musician_id).to.equal(musician.user_id);
      expect(row.customer_id).to.equal(customer.user_id);
      const again = await cAgent.post('/api/reviews').send({ booking_id: b.booking_id, rating: 5 });
      expect(again).to.have.status(409);
    });
  });

  describe('GET /api/reviews/eligible', () => {
    it('requires login', async () => {
      const res = await chai.request(app).get('/api/reviews/eligible?musician_id=1');
      expect(res).to.have.status(401);
    });
    it('lists only accepted, past, unreviewed bookings with that musician', async () => {
      const c2 = await createUser(db);
      users.push(c2);
      const a2 = await loginAgent(app, c2);
      const ok = await makeBooking(c2, musician, { days: -10 });
      const reviewed = await makeBooking(c2, musician, { days: -9 });
      await makeBooking(c2, musician, { days: 9 });
      await makeBooking(c2, musician, { status: 'pending', days: -8 });
      await makeBooking(c2, other, { days: -8 });
      await a2.post('/api/reviews').send({ booking_id: reviewed.booking_id, rating: 3 });
      const res = await a2.get('/api/reviews/eligible?musician_id=' + musician.user_id);
      expect(res).to.have.status(200);
      expect(res.body).to.have.length(1);
      expect(res.body[0].booking_id).to.equal(ok.booking_id);
      expect(res.body[0].event_date).to.match(/^\d{4}-\d{2}-\d{2}$/);
      a2.close();
    });
    it('400s on a bad musician_id and returns [] for musicians', async () => {
      expect(await cAgent.get('/api/reviews/eligible?musician_id=abc')).to.have.status(400);
      const res = await mAgent.get('/api/reviews/eligible?musician_id=' + other.user_id);
      expect(res).to.have.status(200);
      expect(res.body).to.deep.equal([]);
    });
  });

  describe('GET /api/musicians/:id/reviews', () => {
    it('requires login', async () => {
      const res = await chai.request(app).get('/api/musicians/' + musician.user_id + '/reviews');
      expect(res).to.have.status(401);
    });
    it('400s on a bad id and 404s on a non-musician', async () => {
      expect(await cAgent.get('/api/musicians/abc/reviews')).to.have.status(400);
      expect(await cAgent.get('/api/musicians/' + customer.user_id + '/reviews')).to.have.status(404);
      expect(await cAgent.get('/api/musicians/2147483000/reviews')).to.have.status(404);
    });
    it('returns an empty summary for a musician without reviews', async () => {
      const res = await cAgent.get('/api/musicians/' + other.user_id + '/reviews');
      expect(res).to.have.status(200);
      expect(res.body).to.deep.equal({ average: null, count: 0, reviews: [] });
    });
    it('returns average, count and newest-first reviews with verified flag', async () => {
      const m = await createUser(db, { type: 'musician' });
      const c1 = await createUser(db);
      const c2 = await createUser(db);
      users.push(m, c1, c2);
      const b = await makeBooking(c1, m);
      await db.none(
        `INSERT INTO reviews (customer_id, musician_id, rating, comment, booking_id, created_at)
         VALUES ($1, $2, 5, 'Verified one', $3, '2026-01-02')`, [c1.user_id, m.user_id, b.booking_id]);
      await db.none(
        `INSERT INTO reviews (customer_id, musician_id, rating, comment, created_at)
         VALUES ($1, $2, 2, 'Old one', '2025-01-01')`, [c2.user_id, m.user_id]);
      const res = await sAgent.get('/api/musicians/' + m.user_id + '/reviews');
      expect(res).to.have.status(200);
      expect(res.body.count).to.equal(2);
      expect(res.body.average).to.equal(3.5);
      expect(res.body.reviews.map(r => r.comment)).to.deep.equal(['Verified one', 'Old one']);
      expect(res.body.reviews[0]).to.include({ customer_name: c1.username, rating: 5, verified: true, created_at: '2026-01-02' });
      expect(res.body.reviews[1].verified).to.equal(false);
      expect(res.body.reviews[0]).to.have.property('review_id');
    });
  });
});
