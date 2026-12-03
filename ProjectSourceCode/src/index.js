require('dotenv').config();
const { createApp } = require('./app');
const { db, pgp } = require('./db');
const { verifyEmailConnection } = require('./email');
const { migrateDatabase } = require('./migrate');

async function start() {
  await migrateDatabase(db);
  const app = createApp(db, { sessionSecret: process.env.SESSION_SECRET });
  verifyEmailConnection();

  const port = process.env.PORT || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Website running at http://localhost:${port}`);
  });
}

start().catch(error => {
  console.error('Could not start Reserve Music:', error.message);
  pgp.end();
  process.exitCode = 1;
});
