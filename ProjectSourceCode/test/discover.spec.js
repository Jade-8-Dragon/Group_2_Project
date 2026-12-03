/*
  Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
  Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
  Response (significant part): integration tests for Discover genre, filters, date filter and featured song (#119, #120, #121, #124).
*/
const chai = require('chai');
const { createApp } = require('../src/app');
const { db } = require('../src/db');
const { GENRES } = require('../src/genres');
const { createUser, loginAgent, deleteUsers } = require('./helpers');

const { expect } = chai;
const app = createApp(db, { sessionSecret: process.env.SESSION_SECRET });

const SPOTIFY = 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC';
const YOUTUBE = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const DATE = '2031-06-15';

describe('Discover: genre, filters, featured song', () => {
  const users = [];
  let jazz, rock, nopricer, customer, customerAgent, jazzAgent, rockAgent;
  let tag;

  before(async () => {
    tag = 'Zzq' + Date.now().toString(36);
    jazz = await createUser(db, { type: 'musician', profile: { stage_name: tag + ' Jazz', genre: 'Jazz', location: 'Boulder, CO', starting_price: 100 } });
    rock = await createUser(db, { type: 'musician', profile: { stage_name: tag + ' Rock', genre: 'Rock', location: 'Denver, CO', starting_price: 300 } });
    nopricer = await createUser(db, { type: 'musician', profile: { stage_name: tag + ' Nopriced', genre: 'Jazz', location: 'Boulder, CO' } });
    customer = await createUser(db);
    users.push(jazz, rock, nopricer, customer);
    customerAgent = await loginAgent(app, customer);
    jazzAgent = await loginAgent(app, jazz);
    rockAgent = await loginAgent(app, rock);
    await db.none('UPDATE musician_profiles SET song_links = $2::text[] WHERE user_id = $1', [jazz.user_id, [YOUTUBE, SPOTIFY]]);
  });

  after(async () => {
    customerAgent.close(); jazzAgent.close(); rockAgent.close();
    await deleteUsers(db, users);
  });

  const names = res => res.body.map(m => m.stage_name);
  const list = (query = '') => customerAgent.get('/api/musicians?search=' + tag + query);

  it('GET /api/genres lists the genres (and needs login)', async () => {
    const res = await customerAgent.get('/api/genres');
    expect(res).to.have.status(200);
    expect(res.body).to.deep.equal(GENRES);
    const anon = await chai.request(app).get('/api/genres');
    expect(anon).to.have.status(401);
  });

  it('lists genre and a featured song fallback (first link) on each musician', async () => {
    const res = await list();
    expect(res).to.have.status(200);
    const j = res.body.find(m => m.user_id === jazz.user_id);
    expect(j.genre).to.equal('Jazz');
    expect(j.featured_song.provider).to.equal('YouTube');
    expect(j.featured_song.embedUrl).to.contain('youtube.com/embed/');
    const r = res.body.find(m => m.user_id === rock.user_id);
    expect(r.featured_song).to.equal(null);
  });

  it('filters by genre', async () => {
    const res = await list('&genre=Jazz');
    expect(names(res)).to.have.members([tag + ' Jazz', tag + ' Nopriced']);
  });

  it('rejects a genre outside the list', async () => {
    const res = await list('&genre=Polka');
    expect(res).to.have.status(400);
    expect(res.body.error).to.be.a('string');
  });

  it('filters by location substring, case-insensitive', async () => {
    const res = await list('&location=DENV');
    expect(names(res)).to.deep.equal([tag + ' Rock']);
  });

  it('treats % in location literally', async () => {
    const res = await list('&location=%25');
    expect(res.body).to.have.length(0);
  });

  it('filters by max price and drops musicians with no price', async () => {
    const res = await list('&maxPrice=150');
    expect(names(res)).to.deep.equal([tag + ' Jazz']);
    expect(await list('&maxPrice=-5')).to.have.status(400);
    expect(await list('&maxPrice=abc')).to.have.status(400);
  });

  it('combines filters', async () => {
    const res = await list('&genre=Jazz&location=boulder&maxPrice=500');
    expect(names(res)).to.deep.equal([tag + ' Jazz']);
  });

  it('keeps the existing search', async () => {
    const res = await customerAgent.get('/api/musicians?search=' + encodeURIComponent(tag + ' Rock'));
    expect(names(res)).to.deep.equal([tag + ' Rock']);
  });

  it('filters by event date: open slot yes, no slot no, accepted booking no', async () => {
    const slot = (musician, date) => db.one(
      `INSERT INTO availability (musician_id, event_date, start_time, end_time)
       VALUES ($1, $2, '18:00', '21:00') RETURNING availability_id`, [musician.user_id, date]);
    await slot(jazz, DATE);
    const rockSlot = await slot(rock, DATE);
    await slot(nopricer, '2031-06-16');
    await db.none(
      `INSERT INTO bookings (customer_id, musician_id, availability_id, event_date, start_time, end_time, status)
       VALUES ($1, $2, $3, $4, '18:00', '21:00', 'accepted')`,
      [customer.user_id, rock.user_id, rockSlot.availability_id, DATE]);
    const res = await list('&date=' + DATE);
    expect(names(res)).to.deep.equal([tag + ' Jazz']);
    expect(await list('&date=2031-13-40')).to.have.status(400);
    expect(await list('&date=soon')).to.have.status(400);
  });

  it('a pending booking does not hide the musician for that date', async () => {
    const other = await createUser(db, { type: 'musician', profile: { stage_name: tag + ' Pending' } });
    users.push(other);
    const s = await db.one(
      `INSERT INTO availability (musician_id, event_date, start_time, end_time)
       VALUES ($1, '2031-07-01', '18:00', '21:00') RETURNING availability_id`, [other.user_id]);
    await db.none(
      `INSERT INTO bookings (customer_id, musician_id, availability_id, event_date, start_time, end_time, status)
       VALUES ($1, $2, $3, '2031-07-01', '18:00', '21:00', 'pending')`,
      [customer.user_id, other.user_id, s.availability_id]);
    const res = await list('&date=2031-07-01');
    expect(names(res)).to.deep.equal([tag + ' Pending']);
  });

  describe('PUT /api/profile/featured-song', () => {
    it('requires login', async () => {
      const res = await chai.request(app).put('/api/profile/featured-song').send({ url: SPOTIFY });
      expect(res).to.have.status(401);
    });

    it('is musician only', async () => {
      const res = await customerAgent.put('/api/profile/featured-song').send({ url: SPOTIFY });
      expect(res).to.have.status(403);
    });

    it('rejects a url that is not one of the musician\'s saved songs', async () => {
      const res = await jazzAgent.put('/api/profile/featured-song').send({ url: 'https://open.spotify.com/track/aaaaaaaaaaaaaaaaaaaaaa' });
      expect(res).to.have.status(400);
      const noLinks = await rockAgent.put('/api/profile/featured-song').send({ url: SPOTIFY });
      expect(noLinks).to.have.status(400);
      const bad = await jazzAgent.put('/api/profile/featured-song').send({ url: 42 });
      expect(bad).to.have.status(400);
    });

    it('features a saved song, shows it on Discover and the profile, and clears it', async () => {
      const res = await jazzAgent.put('/api/profile/featured-song').send({ url: SPOTIFY });
      expect(res).to.have.status(200);
      expect(res.body.featured_song.provider).to.equal('Spotify');

      const found = (await list()).body.find(m => m.user_id === jazz.user_id);
      expect(found.featured_song.provider).to.equal('Spotify');

      const mine = await jazzAgent.get('/api/profile');
      expect(mine.body.featured_song_url).to.equal(SPOTIFY);
      expect(mine.body.featured_song.provider).to.equal('Spotify');
      expect(mine.body.genre).to.equal('Jazz');

      const other = await customerAgent.get('/api/musicians/' + jazz.user_id);
      expect(other.body.featured_song.provider).to.equal('Spotify');
      expect(other.body.genre).to.equal('Jazz');

      for (const clear of [null, '']) {
        const cleared = await jazzAgent.put('/api/profile/featured-song').send({ url: clear });
        expect(cleared).to.have.status(200);
        expect(cleared.body.featured_song.provider).to.equal('YouTube'); // falls back to first link
      }
      const row = await db.one('SELECT featured_song_url FROM musician_profiles WHERE user_id = $1', [jazz.user_id]);
      expect(row.featured_song_url).to.equal(null);
    });
  });

  describe('PUT /api/profile/genre', () => {
    it('requires login and a musician', async () => {
      expect(await chai.request(app).put('/api/profile/genre').send({ genre: 'Jazz' })).to.have.status(401);
      expect(await customerAgent.put('/api/profile/genre').send({ genre: 'Jazz' })).to.have.status(403);
    });

    it('rejects genres outside the list', async () => {
      expect(await rockAgent.put('/api/profile/genre').send({ genre: 'Polka' })).to.have.status(400);
    });

    it('changes and clears the genre', async () => {
      const res = await rockAgent.put('/api/profile/genre').send({ genre: 'Metal' });
      expect(res).to.have.status(200);
      expect(res.body.genre).to.equal('Metal');
      expect((await rockAgent.get('/api/profile')).body.genre).to.equal('Metal');
      const cleared = await rockAgent.put('/api/profile/genre').send({ genre: '' });
      expect(cleared.body.genre).to.equal(null);
    });
  });

  describe('POST /musician/setup genre', () => {
    it('saves a valid genre and rejects an invalid one', async () => {
      const m = await createUser(db, { type: 'musician' });
      users.push(m);
      const agent = await loginAgent(app, m);
      const ok = await agent.post('/musician/setup').redirects(0).type('form')
        .send({ stage_name: 'Setup Band', genre: 'Folk' });
      expect(ok).to.have.status(302);
      const row = await db.one('SELECT genre FROM musician_profiles WHERE user_id = $1', [m.user_id]);
      expect(row.genre).to.equal('Folk');
      const bad = await agent.post('/musician/setup').redirects(0).type('form')
        .send({ stage_name: 'Setup Band', genre: 'Polka' });
      expect(bad.headers.location).to.contain('/musician/setup?error=');
      agent.close();
    });
  });
});
