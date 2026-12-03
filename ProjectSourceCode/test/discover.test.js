/*
  Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
  Response (significant part): unit tests for the Discover filter validation, genre list, featured-song choice and setup genre validation.
*/
const test = require('node:test');
const assert = require('node:assert/strict');
const { GENRES, normalizeGenre } = require('../src/genres');
const { parseMusicianFilters, featuredSong, listMusicians } = require('../src/musicians');
const { validateMusicianSetup } = require('../src/validation');

const SPOTIFY = 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC';
const YOUTUBE = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

test('genre list contains the fixed genres and normalizes input', () => {
  assert.ok(GENRES.includes('Jazz') && GENRES.includes('Other') && GENRES.length === 15);
  assert.equal(normalizeGenre(' Jazz '), 'Jazz');
  assert.equal(normalizeGenre('Polka'), null);
  assert.equal(normalizeGenre(['Jazz']), null);
});

test('no filters gives empty filters', () => {
  assert.deepEqual(parseMusicianFilters({}), {
    filters: { search: '', genre: null, location: '', maxPrice: null, date: null },
  });
});

test('valid filters are parsed and trimmed', () => {
  const { filters, error } = parseMusicianFilters({
    search: ' jazz ', genre: 'Jazz', location: ' Boulder ', maxPrice: '150.5', date: '2026-12-25',
  });
  assert.equal(error, undefined);
  assert.deepEqual(filters, { search: 'jazz', genre: 'Jazz', location: 'Boulder', maxPrice: 150.5, date: '2026-12-25' });
});

test('empty strings mean "not set" (a blank form field)', () => {
  const { filters } = parseMusicianFilters({ genre: '', location: '', maxPrice: '', date: '' });
  assert.equal(filters.genre, null);
  assert.equal(filters.maxPrice, null);
  assert.equal(filters.date, null);
});

test('bad filter values are rejected', () => {
  for (const query of [
    { genre: 'Polka' }, { genre: ['Jazz', 'Rock'] },
    { maxPrice: '-1' }, { maxPrice: 'abc' }, { maxPrice: '1e999' }, { maxPrice: ['1'] },
    { date: '2026-13-01' }, { date: '2026-02-30' }, { date: 'tomorrow' }, { date: '2026-1-1' },
    { location: ['a'] },
  ]) {
    assert.ok(parseMusicianFilters(query).error, JSON.stringify(query));
  }
  assert.equal(parseMusicianFilters({ maxPrice: '0' }).filters.maxPrice, 0);
});

test('featured song: chosen one if still saved, else the first song, else null', () => {
  const links = [YOUTUBE, SPOTIFY];
  assert.equal(featuredSong(links, SPOTIFY).provider, 'Spotify');
  assert.equal(featuredSong(links, SPOTIFY).embedUrl, 'https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC');
  assert.equal(featuredSong(links, null).provider, 'YouTube');
  assert.equal(featuredSong(links, 'https://example.com/gone').provider, 'YouTube');
  assert.equal(featuredSong([], null), null);
  assert.equal(featuredSong(null, SPOTIFY), null);
});

test('directory filters are all bound parameters', async () => {
  let observed;
  const db = { any: async (sql, params) => { observed = { sql, params }; return []; } };
  const { filters } = parseMusicianFilters({
    genre: 'Jazz', location: "50%' OR 1=1 --", maxPrice: '100', date: '2026-12-25',
  });
  await listMusicians(db, filters);
  assert.doesNotMatch(observed.sql, /OR 1=1|Jazz|2026-12-25/);
  assert.match(observed.sql, /NOT EXISTS/);
  assert.match(observed.sql, /status = 'accepted'/);
  assert.ok(observed.params.includes('Jazz'));
  assert.ok(observed.params.includes('2026-12-25'));
  assert.ok(observed.params.some(p => typeof p === 'string' && p.includes("50\\%' OR 1=1 --")));
});

test('musician setup accepts an optional listed genre', () => {
  const base = { stage_name: 'The Owls' };
  assert.equal(validateMusicianSetup({ ...base, genre: 'Jazz' }).data.genre, 'Jazz');
  assert.equal(validateMusicianSetup({ ...base, genre: '' }).data.genre, null);
  assert.equal(validateMusicianSetup({ ...base }).data.genre, null);
  assert.match(validateMusicianSetup({ ...base, genre: 'Polka' }).error, /genre/i);
});
