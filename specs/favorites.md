# Favorites (#122)

## User story
- #122: As a user, I can save favorite musicians and see them in one list.

## Rules
- Target must be a musician (404) and not yourself (400); invalid id is 400.
- Save and remove are idempotent.

## API (all JSON, 401 when not logged in)
- `GET /api/favorites` -> `[{ user_id, username, stage_name, genre, location, starting_price, saved_at }]`, newest first. `starting_price` is a NUMERIC string.
- `PUT /api/favorites/:musicianId` -> 200 `{ favorite: true }`.
- `DELETE /api/favorites/:musicianId` -> 200 `{ favorite: false }`.
- `GET /api/favorites/:musicianId` -> `{ favorite: boolean }`.

## Pages
- Someone else's profile `/musicians/:id`: a toggle button (`#favorite-button`, "Save" / "Saved", `aria-pressed`) in `#profile-actions`.
- `GET /favorites` (login required): saved musicians as cards linking to `/musicians/:id`, each with Remove. Empty state links to Discover.

## Not included
Folders or notes, favoriting from the Discover cards, a nav link (added by the integrator).
