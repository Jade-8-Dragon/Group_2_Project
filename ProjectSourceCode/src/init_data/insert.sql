-- Insert sample customers and musicians
INSERT INTO users (username, email, password_hash, user_type, avatar_url)
VALUES
    ('Alex Johnson', 'alex@example.com', 'placeholder_hash_1', 'customer', 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcS6Ynjy4iPPiK4kwSMrsXcCd_DAyftiF1G2D6PCkZUYbQ&s=10'),
    ('Emily Davis', 'emily@example.com', 'placeholder_hash_2', 'customer', NULL),
    ('Michael Smith', 'michael@example.com', 'placeholder_hash_3', 'musician', NULL),
    ('Sarah Wilson', 'sarah@example.com', 'placeholder_hash_4', 'musician', NULL),
    ('Daniel Brown', 'daniel@example.com', 'placeholder_hash_5', 'musician', NULL);


-- Insert sample reviews
INSERT INTO reviews (customer_id, musician_id, rating, comment)
VALUES
    (1, 3, 5, 'Amazing guitarist! Everyone loved the performance.'),
    (2, 3, 4, 'Great music and very professional.'),
    (1, 4, 5, 'Fantastic singer. Would absolutely hire again.'),
    (2, 5, 3, 'Good performance, but arrived a little late.');


-- Sample musician profiles, so Discover and its filters have something to show
-- (genre comes from features.sql, which runs before this file)
INSERT INTO musician_profiles (user_id, stage_name, bio, location, starting_price, genre)
VALUES
    (3, 'Mike Smith Trio', 'Acoustic guitar trio playing covers and originals for parties and restaurants.', 'Boulder, CO', 250.00, 'Acoustic'),
    (4, 'Sarah Wilson', 'Jazz and soul vocalist with a piano player, available for weddings and events.', 'Denver, CO', 400.00, 'Jazz'),
    (5, 'Danny Brown Band', 'Four-piece rock band for bars, block parties and community events.', 'Longmont, CO', 600.00, 'Rock');

-- Sample availability over the next few weeks (dates are relative, so they stay upcoming
-- on a freshly created database)
INSERT INTO availability (musician_id, event_date, start_time, end_time, area, price)
VALUES
    (3, CURRENT_DATE + 3, '18:00', '21:00', 'Boulder', 250.00),
    (3, CURRENT_DATE + 10, '19:00', '22:00', 'Boulder', 275.00),
    (4, CURRENT_DATE + 5, '17:00', '20:00', 'Denver metro', 400.00),
    (5, CURRENT_DATE + 7, '20:00', '23:00', 'Longmont', 600.00);
