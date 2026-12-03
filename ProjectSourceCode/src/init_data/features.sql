-- Tables and columns for availability, bookings, verified reviews, favorites and messages.
-- Runs automatically on a NEW database (Docker runs init_data/*.sql in name order:
-- create.sql, features.sql, insert.sql, profile_songs.sql).
-- Every statement is safe to run again, so an EXISTING database can be updated with:
--   docker compose exec -T db psql -U postgres -d group_project < src/init_data/features.sql

ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT;

-- Genre (#119) and the song/album featured on Discover (#121)
ALTER TABLE musician_profiles ADD COLUMN IF NOT EXISTS genre VARCHAR(50);
ALTER TABLE musician_profiles ADD COLUMN IF NOT EXISTS featured_song_url TEXT;

-- Availability a musician posts from the Create page (#115, #84, #123)
CREATE TABLE IF NOT EXISTS availability (
    availability_id SERIAL PRIMARY KEY,
    musician_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    event_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    area VARCHAR(100),
    price NUMERIC(10, 2) CHECK (price IS NULL OR price >= 0),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (end_time > start_time)
);
CREATE INDEX IF NOT EXISTS availability_musician_date ON availability (musician_id, event_date);

-- Booking requests from customers for a posted availability slot (#125, #126, #127)
CREATE TABLE IF NOT EXISTS bookings (
    booking_id SERIAL PRIMARY KEY,
    customer_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    musician_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    availability_id INTEGER REFERENCES availability(availability_id) ON DELETE SET NULL,
    event_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    message TEXT CHECK (message IS NULL OR char_length(message) <= 1000),
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (customer_id <> musician_id),
    CHECK (end_time > start_time)
);
-- No double bookings: a slot can have only one accepted booking (#127)
CREATE UNIQUE INDEX IF NOT EXISTS bookings_one_accepted_per_slot
    ON bookings (availability_id) WHERE status = 'accepted';
-- A customer can't have two open requests for the same slot
CREATE UNIQUE INDEX IF NOT EXISTS bookings_one_open_request_per_customer_slot
    ON bookings (customer_id, availability_id) WHERE status IN ('pending', 'accepted');

-- Verified reviews: a review can point at the booking it is for, one review per booking (#128)
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS booking_id INTEGER UNIQUE
    REFERENCES bookings(booking_id) ON DELETE SET NULL;

-- Saved favorite musicians (#122)
CREATE TABLE IF NOT EXISTS favorites (
    user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    musician_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, musician_id),
    CHECK (user_id <> musician_id)
);

-- Messages between customers and musicians (#118, #98)
CREATE TABLE IF NOT EXISTS messages (
    message_id SERIAL PRIMARY KEY,
    sender_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    recipient_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMP,
    CHECK (sender_id <> recipient_id)
);
CREATE INDEX IF NOT EXISTS messages_pair ON messages (sender_id, recipient_id, created_at);
