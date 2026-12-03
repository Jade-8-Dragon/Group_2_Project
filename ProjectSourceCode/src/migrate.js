const { readFile } = require('node:fs/promises');
const path = require('node:path');

async function migrateDatabase(db) {
  const sqlFiles = ['features.sql', 'profile_songs.sql'];
  const scripts = await Promise.all(sqlFiles.map(file =>
    readFile(path.join(__dirname, 'init_data', file), 'utf8')
  ));

  await db.tx(async transaction => {
    // Serialize schema upgrades when multiple app instances start together.
    await transaction.any('SELECT pg_advisory_xact_lock(3308, -1)');
    for (const script of scripts) await transaction.none(script);
  });
}

module.exports = { migrateDatabase };
