<!--
  Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
  Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
  Response (significant part): spec for verified reviews (#128, #129).
-->
# Verified reviews

## User stories
- #128: As a customer, I can review a musician after an event I booked, so reviews come from real bookings.
- #129: As any logged-in user, I can see a musician's reviews (average, count, each review) on their profile.

## Rules
- A review is for a booking that is yours (customer), `status = 'accepted'`, and `event_date` before today.
- One review per booking (`reviews.booking_id` is UNIQUE).
- `musician_id` comes from the booking, never from the client.
- Rating: whole number 1-5. Comment: optional, trimmed, at most 1000 characters.
- Reviews without a `booking_id` (older/seed reviews) still display, without the "Verified booking" badge.

## API
All routes need login (401 JSON otherwise). Errors are `{ error }`.
- `GET /api/musicians/:id/reviews` -> `{ average (1 decimal or null), count, reviews: [{ review_id, customer_name, rating, comment, created_at 'YYYY-MM-DD', verified }] }`, newest first. 400 bad id, 404 not a musician.
- `GET /api/reviews/eligible?musician_id=N` -> `[{ booking_id, event_date }]` the current customer can still review. Musicians get `[]`. 400 bad id.
- `POST /api/reviews { booking_id, rating, comment? }` -> 201 `{ review_id, musician_id, booking_id, rating, comment, created_at }`.
  403 not a customer; 400 invalid input or booking not accepted/past ("You can review a musician after your booked event."); 404 booking not yours or missing; 409 already reviewed (also on a unique-violation race).
- `GET /api/reviews` (existing) still returns the logged-in musician's own reviews.

## Page (`/profile` and `/musicians/:id`, `js/reviews.js`)
- The `#profile-reviews` card is shown on every musician profile: average stars and count, then each review with stars, comment, date, name and a "Verified booking" badge. Empty: "No reviews yet."
- A customer with eligible bookings sees a "Write a review" form (booking picker if more than one, 1-5 star select, comment, Submit). Success reloads the list; 4xx messages show inline.

## Not included
Editing or deleting reviews, musician replies, review moderation or reporting, reviews on the Discover cards.
