# Messaging (#118, #98)

## User stories
- #118: As a customer or musician, I can send messages to the other side and read replies, so we can sort out details before a booking.
- #98: As a customer viewing a musician's profile, I can press "Message" to start a conversation.

## Rules
- A conversation is between exactly one customer and one musician; any other pairing is 403.
- Messaging yourself is 400. Unknown user is 404. Invalid id is 400.
- Body is trimmed, 1 to 2000 characters (400 otherwise).
- Reading a thread marks the messages sent to you as read.

## API (all JSON, 401 when not logged in)
- `GET /api/messages` -> `[{ user_id, username, display_name, last_message, last_at, unread }]`, most recent first. `display_name` is the stage name for musicians.
- `GET /api/messages/unread-count` -> `{ unread }`.
- `GET /api/messages/:userId` -> `{ with: { user_id, username, display_name }, messages: [{ message_id, from_me, body, created_at }] }`, oldest first, last 200 only.
- `POST /api/messages/:userId { body }` -> 201 `{ message_id, from_me, body, created_at }`.

## Pages
- `GET /messages` (login required): conversation list on the left, open thread and send box on the right. `/messages?with=<userId>` opens that conversation even when it has no messages. The open thread and list refresh every 10 seconds with plain fetch.
- Musician profile `/musicians/:id`: customers see a "Message" button (`#message-button`) in `#profile-actions`.

## Not included
Websockets or push, attachments, deleting or editing messages, blocking, email notifications, a nav-bar unread badge (the unread-count endpoint exists for the integrator), customer-to-customer or musician-to-musician chat.
