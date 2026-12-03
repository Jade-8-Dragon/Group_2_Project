/*
Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
Response (significant part): Integration tests for the favorite musicians API and page (#122).
*/
const chai = require('chai');
const { expect } = chai;
const { createApp } = require('../src/app');
const { db } = require('../src/db');
const { createUser, loginAgent, deleteUsers } = require('./helpers');

const app = createApp(db, { sessionSecret: process.env.SESSION_SECRET });

describe('Favorites', () => {
  const users = [];
  let cust, mus, mus2, ac, am;

  before(async () => {
    cust = await createUser(db, { prefix: 'favc' });
    mus = await createUser(db, { type: 'musician', prefix: 'favm',
      profile: { stage_name: 'Fav Band', genre: 'Jazz', location: 'Boulder', starting_price: 150 } });
    mus2 = await createUser(db, { type: 'musician', prefix: 'favm2' });
    users.push(cust, mus, mus2);
    ac = await loginAgent(app, cust);
    am = await loginAgent(app, mus);
  });
  after(async () => {
    ac.close(); am.close();
    await deleteUsers(db, users);
  });

  it('requires login on API (401) and page (redirect)', async () => {
    expect(await chai.request(app).get('/api/favorites')).to.have.status(401);
    expect(await chai.request(app).put('/api/favorites/' + mus.user_id)).to.have.status(401);
    const page = await chai.request(app).get('/favorites').redirects(0);
    expect(page).to.have.status(302);
    expect(page.headers.location).to.equal('/login');
  });

  it('serves the favorites page', async () => {
    const res = await ac.get('/favorites');
    expect(res).to.have.status(200);
    expect(res.text).to.include('favorites_page.js');
  });

  it('starts empty and not favorited', async () => {
    expect((await ac.get('/api/favorites')).body).to.deep.equal([]);
    const res = await ac.get('/api/favorites/' + mus.user_id);
    expect(res).to.have.status(200);
    expect(res.body).to.deep.equal({ favorite: false });
  });

  it('saves a musician idempotently and lists it', async () => {
    for (let i = 0; i < 2; i++) {
      const res = await ac.put('/api/favorites/' + mus.user_id);
      expect(res).to.have.status(200);
      expect(res.body).to.deep.equal({ favorite: true });
    }
    expect((await ac.get('/api/favorites/' + mus.user_id)).body).to.deep.equal({ favorite: true });
    const list = (await ac.get('/api/favorites')).body;
    expect(list).to.have.length(1);
    expect(list[0]).to.include({ user_id: mus.user_id, username: mus.username, stage_name: 'Fav Band',
      genre: 'Jazz', location: 'Boulder' });
    expect(Number(list[0].starting_price)).to.equal(150);
    expect(list[0].saved_at).to.be.a('string');
  });

  it('removes idempotently', async () => {
    for (let i = 0; i < 2; i++) {
      const res = await ac.delete('/api/favorites/' + mus.user_id);
      expect(res).to.have.status(200);
      expect(res.body).to.deep.equal({ favorite: false });
    }
    expect((await ac.get('/api/favorites')).body).to.deep.equal([]);
  });

  it('only saves musicians (404) and not yourself (400); bad id 400', async () => {
    expect(await ac.put('/api/favorites/' + cust.user_id)).to.have.status(400);
    const other = await createUser(db, { prefix: 'favc2' });
    users.push(other);
    expect(await ac.put('/api/favorites/' + other.user_id)).to.have.status(404);
    expect(await ac.put('/api/favorites/2147483000')).to.have.status(404);
    expect(await am.put('/api/favorites/' + mus.user_id)).to.have.status(400);
    expect(await ac.put('/api/favorites/abc')).to.have.status(400);
    expect(await ac.get('/api/favorites/abc')).to.have.status(400);
    expect(await ac.delete('/api/favorites/abc')).to.have.status(400);
  });

  it('keeps favorites per user', async () => {
    await ac.put('/api/favorites/' + mus2.user_id);
    expect((await am.get('/api/favorites')).body).to.deep.equal([]);
    await ac.delete('/api/favorites/' + mus2.user_id);
  });
});
