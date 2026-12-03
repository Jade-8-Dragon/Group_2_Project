// Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
// Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
// Response (significant part): a smoke test that every logged-in page loads and every local
// script and stylesheet it references is actually served, for both a customer and a musician.
const chai = require('chai');
const { createApp } = require('../src/app');
const { db } = require('../src/db');
const { createUser, loginAgent, deleteUsers } = require('./helpers');

const { expect } = chai;
const app = createApp(db, { sessionSecret: process.env.SESSION_SECRET });

const PAGES = ['/discover', '/create', '/profile', '/bookings', '/messages', '/favorites'];

function localAssets(html) {
  const refs = [...html.matchAll(/(?:src|href)="(\/(?:js|css|img)\/[^"]+)"/g)].map(m => m[1]);
  return [...new Set(refs)];
}

describe('Pages and their assets', () => {
  const users = [];
  after(() => deleteUsers(db, users));

  for (const type of ['customer', 'musician']) {
    it(`serves every page and its local assets to a ${type}`, async () => {
      const user = await createUser(db, { type });
      users.push(user);
      const agent = await loginAgent(app, user);
      const pages = [...PAGES];
      if (type === 'customer') {
        const musician = await createUser(db, { type: 'musician' });
        users.push(musician);
        pages.push(`/musicians/${musician.user_id}`);
      }
      try {
        for (const page of pages) {
          const res = await agent.get(page).redirects(0);
          expect(res, page).to.have.status(200);
          for (const asset of localAssets(res.text)) {
            const assetRes = await agent.get(asset);
            expect(assetRes, `${page} -> ${asset}`).to.have.status(200);
          }
        }
      } finally {
        agent.close(); // an open agent keeps mocha from exiting if an assertion fails
      }
    });
  }

  it('sends logged-out visitors to /login', async () => {
    for (const page of PAGES) {
      const res = await chai.request(app).get(page).redirects(0);
      expect(res, page).to.have.status(302);
      expect(res.headers.location, page).to.equal('/login');
    }
  });
});
