<!--
  Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
  Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
  Response (significant part): Spec for booking requests, My Bookings and double-booking prevention.
-->
# Bookings (#125, #126, #127)

## User stories
- #125 As a customer I can request a musician's posted availability slot, with an optional message.
- #126 As a customer I see my requests and their status; as a musician I see incoming requests and can accept, decline or cancel them.
- #127 As a musician I can never end up double booked: a slot has at most one accepted booking, and accepted bookings on the same date cannot overlap.

## API
All JSON; errors are `{ error }`. Not logged in: 401.

- `POST /api/bookings { availability_id, message? }` (customers only, else 403)
  - 400 bad id / message over 1000 chars / slot date already passed / own slot; 404 slot not found;
    409 slot already has an accepted booking ("That time is already booked.") or you already have an open request for it.
  - musician, date and times are copied from the slot server-side. 201 returns the booking
    (`booking_id, customer_id, musician_id, availability_id, status, event_date, start_time, end_time, message, created_at`).
- `GET /api/bookings` returns `{ asCustomer, asMusician }`, newest event first. Each booking has
  `booking_id, status, event_date (YYYY-MM-DD), start_time/end_time (HH:MM), message, created_at` plus the other party's
  `user_id, username` (and `stage_name` for the musician in `asCustomer`).
- `PATCH /api/bookings/:id { status }`
  - Musician (own booking): pending to accepted or declined; accepted to cancelled.
  - Customer (own booking): pending or accepted to cancelled.
  - 400 other transitions or past bookings (event date before today); 404 not your booking.
  - Accepting runs in one transaction: serialized per musician, re-checks the slot has no accepted booking (409),
    rejects an overlapping accepted booking for the same musician and date even from another slot (409; touching
    times such as 14:00-16:00 after 12:00-14:00 are fine), then sets other pending requests for the same slot to declined.
    A unique-index violation (23505) is also answered 409, and a request that lost a simultaneous accept gets 409.

## Pages
- `GET /bookings` (login required) shows My Bookings (`/js/my_bookings.js`). Customers: requests with status badges and a Cancel
  button where allowed (Upcoming / Past). Musicians: Pending / Upcoming / Past with Accept and Decline (pending) and Cancel (accepted).
  Errors such as a 409 appear inline.
- Profile page (`/js/bookings.js`): on the `availability:rendered` document event, a customer viewing another musician's profile
  gets a "Request booking" button in `.slot-actions` of each slot with `booked === false`; it opens a message form, and on success
  shows "Request sent. See My Bookings" (link to `/bookings`); a 409 message is shown inline.

## Not included
Email or in-app notifications, payments, editing a request, rebooking a declined request from the same slot UI beyond sending a new one,
nav bar links (added by the integrator).
