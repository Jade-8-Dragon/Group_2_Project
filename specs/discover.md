# Discover: genre, filters, date filter, featured song

Issues: #119 genre on musician profiles, #120 filters on Discover, #124 filter by event date,
#121 feature a song on Discover, #77 real musicians on Discover.

## User stories
- As a musician I pick a genre when I set up my profile and can change it from my profile (#119).
- As a customer I filter Discover by genre, location, max price and event date (#120, #124).
- As a musician I choose which of my saved song links is featured; Discover shows it as a small player (#121).
- As a customer I see real musicians from the database on Discover (#77).

## Data
`musician_profiles.genre` VARCHAR(50) and `musician_profiles.featured_song_url` TEXT (schema in `src/init_data/features.sql`).
Genres are a fixed list in `src/genres.js`: Rock, Pop, Jazz, Blues, Country, Folk, Hip-Hop, R&B, Classical, Electronic, Latin, Metal, Indie, Acoustic, Other.

## API (all JSON, all need login: 401 otherwise)
- `GET /api/genres` -> `["Rock", ...]`.
- `GET /api/musicians?search=&genre=&location=&maxPrice=&date=` -> up to 50 items
  `{ user_id, username, stage_name, bio, location, starting_price, genre, featured_song }`.
  - All params optional; a blank value means "not set". Invalid value -> `400 { error }`.
  - `genre` must be in the list. `location` is a case-insensitive substring (`%` and `_` are literal). `maxPrice` is a number >= 0;
    musicians with no starting price are excluded when it is set. `date` is a real `YYYY-MM-DD`; keeps musicians with an
    `availability` slot on that date that has no `accepted` booking (pending/declined/cancelled do not block).
  - `featured_song` is `{ provider, url, embedUrl }` or `null`: the chosen song if it is still one of the musician's saved
    links, otherwise their first valid saved link. Embed conversion is `src/songLinks.js`.
- `PUT /api/profile/featured-song` body `{ url }`: musician only (403 otherwise). `url` must be one of the musician's
  current `song_links` (400 otherwise); `null` or `''` clears it. -> `{ featured_song_url, featured_song }`.
- `PUT /api/profile/genre` body `{ genre }`: musician only (403). Must be in the list (400); `null`/`''` clears. -> `{ genre }`.
- `GET /api/profile` and `GET /api/musicians/:id` now also return `genre` and `featured_song` (`/api/profile` also `featured_song_url`).
- `POST /musician/setup` accepts an optional `genre` (invalid -> redirect back with an error message).

## Pages
- Discover: filter bar (genre select filled from `/api/genres`, location, max price, event date) with Apply and Clear, next to the
  existing search; filters and search go in the query string. Cards show a genre badge and a compact featured-song player.
- Musician setup: optional genre select.
- Musician profile: "Genre: X" in the info list. On your own profile: a genre select (saves on change) and a "Feature this song"
  button under the song player that features the song in the selected tab.

## #77 real musicians on Discover
Confirmed: Discover already lists real rows from the database via `/api/musicians` (users with `user_type = 'musician'`,
LEFT JOIN `musician_profiles`). The three seed musicians in `insert.sql` have no `musician_profiles` row, so they show with
their username as the name, "No bio available.", "Location not provided", "Price not provided" and no genre/song.
They are excluded by genre, location, price and date filters (they have no profile data or availability).

## Not included
- Multiple genres per musician, free-text genres, sorting, pagination (list is capped at 50).
- Featuring albums or more than one song; the featured song must be one of the three saved links.
- No browser click-through testing of the UI was done.
