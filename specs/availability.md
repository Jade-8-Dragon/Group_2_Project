# Availability (issues #115, #84, #123)

## User stories
- As a musician, I post the dates and times I am free, the area I can play in and my price for the slot, from the Create page (#115, #84).
- As a musician, I see my upcoming slots on the Create page and can delete one that is not booked.
- As a customer, I see a musician's upcoming availability on their profile so I know who is free on a given day (#123).
- As a customer who opens the Create page, I am told only musicians post availability and get a link to Discover.

## Data
Table `availability` (in `src/init_data/features.sql`): `availability_id`, `musician_id`, `event_date`, `start_time`, `end_time` (> start), `area` (<= 100, optional), `price` (>= 0, optional).

Slot JSON everywhere:
`{ availability_id, musician_id, event_date: "YYYY-MM-DD", start_time: "HH:MM", end_time: "HH:MM", area, price, booked }`
`price` is a string from Postgres (NUMERIC) or null. `booked` is true when the slot has a booking with status `accepted`.

## API
All routes answer 401 `{ error }` when not logged in.

| Method and path | Who | Success | Errors |
|---|---|---|---|
| `POST /api/availability` | musician | 201 + slot | 403 customer; 400 invalid input; 409 overlaps one of your own slots that date |
| `GET /api/availability/mine` | musician | 200 + your upcoming slots | 403 customer |
| `DELETE /api/availability/:id` | musician, owner | 204 | 403 customer; 404 missing, malformed or someone else's slot; 409 has an accepted booking |
| `GET /api/musicians/:id/availability` | any logged-in user | 200 + that musician's upcoming slots (empty list if none) | 400 invalid id |

Request body for POST: `{ event_date, start_time, end_time, area?, price? }`.

Lists contain slots with `event_date >= today`, sorted by date, then start time. "Today" is the server's local date.

## Validation (`src/availability.js`)
- `event_date`: a real `YYYY-MM-DD` date, not in the past (today is fine), at most one year ahead.
- `start_time`, `end_time`: `HH:MM` (24 hour); end must be after start.
- `area`: text, trimmed, at most 100 characters; empty becomes null.
- `price`: a number from 0 to 100000, or empty (null); rounded to cents.
- Slots of the same musician on the same date may not overlap; touching slots (end = next start) are fine. The check runs in a transaction under a per-musician advisory lock.

## Pages
- `/create` (`pages/create_012-2.html`, `js/create.js`): musicians get a form (date, start, end, area, price) that posts to the API with inline errors, and a list of upcoming slots with Delete (booked slots show a "Booked" badge instead). Customers see a note and a Discover link.
- Musician profile (`/profile`, `/musicians/:id`; `js/availability.js`): an "Availability" card grouped by month; each slot shows weekday and date, time range, area, price and a "Booked" badge. Empty: "No upcoming availability."

### DOM contract for other features
Each slot is an element with class `availability-slot`, attribute `data-availability-id`, containing an empty `<div class="slot-actions"></div>`. After rendering, `document` receives
`CustomEvent('availability:rendered', { detail: { musicianId, ownProfile, slots } })` (`slots` is the API array).

## Not included
Editing a slot, recurring availability, a visual month grid, time zones other than the server's, notifications, and booking itself (bookings feature).
