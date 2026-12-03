/*
Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
Response (significant part): Integration tests for the messaging API and page (#118, #98).
*/
const chai = require('chai');
const { expect } = chai;
const { createApp } = require('../src/app');
const { db } = require('../src/db');
const { createUser, loginAgent, deleteUsers } = require('./helpers');

const app = createApp(db, { sessionSecret: process.env.SESSION_SECRET });

describe('Messaging', () => {
  const users = [];
  let cust, cust2, mus, mus2, ac, ac2, am;

  before(async () => {
    cust = await createUser(db, { prefix: 'msgc' });
    cust2 = await createUser(db, { prefix: 'msgc2' });
    mus = await createUser(db, { type: 'musician', prefix: 'msgm', profile: { stage_name: 'The Stagers' } });
    mus2 = await createUser(db, { type: 'musician', prefix: 'msgm2' });
    users.push(cust, cust2, mus, mus2);
    ac = await loginAgent(app, cust);
    ac2 = await loginAgent(app, cust2);
    am = await loginAgent(app, mus);
  });
  after(async () => {
    [ac, ac2, am].forEach(a => a.close());
    await deleteUsers(db, users);
  });

  it('requires login on the API (401) and the page (redirect)', async () => {
    const r1 = await chai.request(app).get('/api/messages');
    expect(r1).to.have.status(401);
    const r2 = await chai.request(app).post('/api/messages/' + mus.user_id).send({ body: 'x' });
    expect(r2).to.have.status(401);
    const r3 = await chai.request(app).get('/messages').redirects(0);
    expect(r3).to.have.status(302);
    expect(r3.headers.location).to.equal('/login');
  });

  it('serves the messages page when logged in', async () => {
    const res = await ac.get('/messages');
    expect(res).to.have.status(200);
    expect(res.text).to.include('messages_page.js');
  });

  it('rejects invalid bodies and ids', async () => {
    for (const body of ['', '   ', 'a'.repeat(2001)]) {
      const res = await ac.post('/api/messages/' + mus.user_id).send({ body });
      expect(res, JSON.stringify(body.length)).to.have.status(400);
    }
    expect(await ac.post('/api/messages/abc').send({ body: 'hi' })).to.have.status(400);
    expect(await ac.get('/api/messages/abc')).to.have.status(400);
  });

  it('400 when messaging yourself, 404 unknown user, 403 same-type pairs', async () => {
    expect(await ac.post('/api/messages/' + cust.user_id).send({ body: 'hi' })).to.have.status(400);
    expect(await ac.post('/api/messages/2147483000').send({ body: 'hi' })).to.have.status(404);
    expect(await ac.get('/api/messages/2147483000')).to.have.status(404);
    expect(await ac.post('/api/messages/' + cust2.user_id).send({ body: 'hi' })).to.have.status(403);
    expect(await am.post('/api/messages/' + mus2.user_id).send({ body: 'hi' })).to.have.status(403);
    expect(await ac.get('/api/messages/' + cust2.user_id)).to.have.status(403);
  });

  it('sends, lists, counts unread and marks read', async () => {
    const sent = await ac.post('/api/messages/' + mus.user_id).send({ body: '  Are you free Friday?  ' });
    expect(sent).to.have.status(201);
    expect(sent.body.body).to.equal('Are you free Friday?');
    await am.post('/api/messages/' + cust.user_id).send({ body: 'Yes!' });
    await ac.post('/api/messages/' + mus.user_id).send({ body: 'Great' });

    // musician has 2 unread from the customer
    let unread = await am.get('/api/messages/unread-count');
    expect(unread).to.have.status(200);
    expect(unread.body).to.deep.equal({ unread: 2 });

    let list = await am.get('/api/messages');
    expect(list).to.have.status(200);
    expect(list.body).to.have.length(1);
    expect(list.body[0]).to.include({ user_id: cust.user_id, username: cust.username, last_message: 'Great', unread: 2 });
    expect(list.body[0].last_at).to.be.a('string');

    // customer sees the musician's stage name and 1 unread
    list = await ac.get('/api/messages');
    expect(list.body[0]).to.include({ user_id: mus.user_id, display_name: 'The Stagers', unread: 1 });

    const thread = await am.get('/api/messages/' + cust.user_id);
    expect(thread).to.have.status(200);
    expect(thread.body.with).to.include({ user_id: cust.user_id, username: cust.username });
    expect(thread.body.messages.map(m => m.body)).to.deep.equal(['Are you free Friday?', 'Yes!', 'Great']);
    expect(thread.body.messages.map(m => m.from_me)).to.deep.equal([false, true, false]);

    unread = await am.get('/api/messages/unread-count');
    expect(unread.body).to.deep.equal({ unread: 0 });
    // the customer's unread (the reply) is untouched by the musician reading
    expect((await ac.get('/api/messages/unread-count')).body).to.deep.equal({ unread: 1 });
  });

  it('opens an empty conversation for a valid partner', async () => {
    const res = await ac.get('/api/messages/' + mus2.user_id);
    expect(res).to.have.status(200);
    expect(res.body.messages).to.deep.equal([]);
    expect(res.body.with.user_id).to.equal(mus2.user_id);
  });

  it('keeps conversations private to the two people in them', async () => {
    const res = await ac2.get('/api/messages/' + mus.user_id);
    expect(res.body.messages).to.deep.equal([]);
    expect((await ac2.get('/api/messages')).body).to.deep.equal([]);
  });
});
