// Database queries for the musician directory. No passwords or emails are returned.
function searchTerm(value) {
  return typeof value === 'string' ? value.trim().slice(0, 100) : '';
}

function musicianId(value) {
  if (typeof value !== 'string' || !/^[1-9][0-9]*$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : null;
}

const { GENRES, normalizeGenre } = require('./genres');
const { profileWithSongs } = require('./songLinks');

const MAX_PRICE = 100000000;

// Validates the Discover query string. Blank values mean "not set".
// Returns { filters } or { error }.
function parseMusicianFilters(query = {}) {
  const single = name => {
    const value = query[name];
    if (value === undefined) return '';
    if (typeof value !== 'string') return null;
    return value.trim();
  };
  const search = typeof query.search === 'string' ? searchTerm(query.search) : '';
  const genreText = single('genre');
  const locationText = single('location');
  const priceText = single('maxPrice');
  const dateText = single('date');

  if (genreText === null) return { error: 'Genre must be one of: ' + GENRES.join(', ') + '.' };
  if (locationText === null) return { error: 'Location must be text.' };
  if (priceText === null) return { error: 'Max price must be a number.' };
  if (dateText === null) return { error: 'Date must be YYYY-MM-DD.' };

  let genre = null;
  if (genreText) {
    genre = normalizeGenre(genreText);
    if (!genre) return { error: 'Genre must be one of: ' + GENRES.join(', ') + '.' };
  }

  let maxPrice = null;
  if (priceText) {
    maxPrice = /^[0-9]+(\.[0-9]+)?$/.test(priceText) ? Number(priceText) : NaN;
    if (!Number.isFinite(maxPrice) || maxPrice < 0 || maxPrice > MAX_PRICE) {
      return { error: 'Max price must be a number of 0 or more.' };
    }
  }

  let date = null;
  if (dateText) {
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(dateText) ? new Date(dateText + 'T00:00:00Z') : null;
    if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== dateText) {
      return { error: 'Date must be a real date as YYYY-MM-DD.' };
    }
    date = dateText;
  }

  return { filters: { search, genre, location: locationText.slice(0, 100), maxPrice, date } };
}

// The song shown on Discover: the chosen one if it is still one of the saved links,
// otherwise the first valid saved link. Provider parsing lives in songLinks.js.
function featuredSong(songLinks, featuredUrl) {
  const songs = profileWithSongs({ song_links: songLinks }).songs.filter(Boolean);
  return (featuredUrl && songs.find(song => song.url === featuredUrl)) || songs[0] || null;
}

function withFeaturedSong(musician) {
  return { ...musician, featured_song: featuredSong(musician.song_links, musician.featured_song_url) };
}

// Escape LIKE wildcards so a typed % or _ is matched literally.
const likeEscape = text => text.replace(/[\\%_]/g, '\\$&');

// `filters` comes from parseMusicianFilters (a plain search string still works).
async function listMusicians(db, filters = {}) {
  const f = typeof filters === 'string' ? { search: searchTerm(filters) } : filters;
  const search = f.search || '';
  const rows = await db.any(`
    SELECT u.user_id, u.username,
           COALESCE(mp.stage_name, u.username) AS stage_name,
           mp.bio, mp.location, mp.starting_price, mp.genre,
           mp.featured_song_url, mp.song_links
    FROM users AS u
    LEFT JOIN musician_profiles AS mp ON mp.user_id = u.user_id
    WHERE u.user_type = 'musician'
      AND ($1 = '' OR u.username ILIKE $2 OR mp.stage_name ILIKE $2 OR mp.location ILIKE $2)
      AND ($3::text IS NULL OR mp.genre = $3)
      AND ($4::text IS NULL OR mp.location ILIKE $4)
      AND ($5::numeric IS NULL OR mp.starting_price <= $5::numeric)
      AND ($6::date IS NULL OR EXISTS (
            SELECT 1 FROM availability a
            WHERE a.musician_id = u.user_id
              AND a.event_date = $6::date
              AND NOT EXISTS (
                SELECT 1 FROM bookings b
                WHERE b.availability_id = a.availability_id AND b.status = 'accepted')))
    ORDER BY u.username ASC
    LIMIT 50
  `, [
    search,
    `%${search}%`,
    f.genre ?? null,
    f.location ? `%${likeEscape(f.location)}%` : null,
    f.maxPrice ?? null,
    f.date ?? null,
  ]);
  return rows.map(withFeaturedSong).map(({ song_links, featured_song_url, ...card }) => card);
}

async function findMusician(db, id) {
  const musician = await db.oneOrNone(`
    SELECT u.user_id, u.username,
           COALESCE(mp.stage_name, u.username) AS stage_name,
           u.avatar_url, mp.bio, mp.location, mp.starting_price, mp.song_links,
           mp.genre, mp.featured_song_url
    FROM users AS u
    LEFT JOIN musician_profiles AS mp ON mp.user_id = u.user_id
    WHERE u.user_type = 'musician' AND u.user_id = $1
  `, [id]);
  return musician && withFeaturedSong(musician);
}

module.exports = {
  searchTerm, musicianId, parseMusicianFilters, featuredSong, withFeaturedSong, listMusicians, findMusician,
};
