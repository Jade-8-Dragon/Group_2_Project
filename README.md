# Group_2_Project
Group 2 project CSCI 3308 Reserve Music




# Application Description

Reserve Music is a site for finding and booking local musicians to perform for you. Customers browse musicians and view their profiles, and musicians post their availability so customers can see who is free for their event. Everyone can register, log in, and view and edit their own profile.

<!--
  Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-10-28.
  Prompt: "Change the description for the diagram, properly document"
  Response (significant part): Claude rewrote this description to match the team's use case diagram
  (MilestoneSubmissions/Use_Case_Diagram_012-2.pdf): register, log in, browse musicians, post availability,
  view a musician's profile, view own profile, edit own profile. The earlier description was written by
  Seth Ciancio. Reviewed by Seth Ciancio.
-->

# Contributors

- Jade Lerch, Jade-8-Dragon on GitHub
- Fio Stepanuga, FioStepanuga on GitHub
- Misha Oberdorfer, MishaOberdorfer on GitHub
- Colin Voress, colinvoress6 on GitHub
- Cody Murschel, Going-Merry-Crypto on GitHub
- Seth Ciancio, Setherino on GitHub

# Tech Stack

- Server Layer: Node.js with Express 4
- Pages & templates: Handlebars
- Styling: Bootstrap 5.3, and style.css
- Database: PostgreSQL
- Containers: Docker Compose
- Configuration: dotenv
- Testing: Mocha and Chai
- Version control and hosting: Git via GitHub

# Prerequisites

Make sure the following are installed in order to run the application (You will also need access to the project repository and any environment variables.):

## Node.js and npm

Used to run the application and install dependencies

## Git

Used to clone the project repository

## PostgreSQL

Used for the application's database.


# Running the application locally

## 1. Clone the repository

git clone <repository-url>

## 2. navigate to the project directory

cd Group_2_Project

## 3. Install dependencies

npm install

## 4. Environment

Configure the required environment variables in a .env file. These may include the database connection details and application configuration. Refer to the project's environment configuration instructions for the required variable names and values.

## 5. Make sure PostgreSQL is running

## 6. Start the application

npm start

## 7. Open the app in your browser

http://localhost:3000

# Application Deployment

The app is live on Render: **https://reserve-music.onrender.com**

It runs as a Render web service connected to a Render PostgreSQL database, and redeploys automatically when a change is merged into `main`.

# Running the Tests

From `ProjectSourceCode/`, with Docker running (see [`ProjectSourceCode/test/README.md`](ProjectSourceCode/test/README.md) for setup):

```bash
docker compose -p lab10-tests -f docker-compose.test.yaml run --rm --no-deps tests npm ci
docker compose -p lab10-tests -f docker-compose.test.yaml up --abort-on-container-exit --exit-code-from tests
```

`npm test` runs the `node:test` unit tests (`test/*.test.js`) and then the Mocha integration tests (`test/*.spec.js`) against a separate test database.


# Database Documentation

## Overview

The project uses PostgreSQL to store user accounts, musician profile information, and customer reviews. The database is managed through Docker Compose.

## Database Tables

### `users`

Stores account information for customers and musicians.

- `user_id`: Primary key; automatically generated.
- `username`: Unique username.
- `email`: Unique email address.
- `password_hash`: Stores the password hash.
- `user_type`: Identifies the account as either `customer` or `musician`.
- `created_at`: Timestamp indicating when the account was created.

### `musician_profiles`

Stores additional profile information for musicians.

- `user_id`: Primary key and foreign key referencing `users.user_id`.
- `stage_name`: Musician's stage name.
- `bio`: Musician's biography.
- `location`: Musician's location.
- `starting_price`: Musician's starting price.

Deleting a user also deletes their associated musician profile.

### `reviews`

Stores reviews submitted by customers about musicians.

- `review_id`: Primary key; automatically generated.
- `customer_id`: Foreign key referencing the customer account in `users`.
- `musician_id`: Foreign key referencing the musician account in `users`.
- `rating`: Integer between 1 and 5.
- `comment`: Optional written feedback.
- `created_at`: Timestamp indicating when the review was created.

The schema prevents users from reviewing themselves. The application should also validate that the reviewer is a customer and the reviewed account is a musician.

- `booking_id`: The booking the review is for (unique, so one review per booking). Reviews with a booking show as "Verified booking". The app only accepts a new review for the customer's own accepted booking after its date.

### Feature tables (`src/init_data/features.sql`)

- `availability`: slots a musician posts on the Create page (`event_date`, `start_time`, `end_time`, `area`, `price`).
- `bookings`: a customer's request for an availability slot, with `status` `pending`, `accepted`, `declined` or `cancelled`. A unique index allows only one accepted booking per slot, and accepting also rejects an overlapping accepted booking on the same day.
- `favorites`: musicians a user saved (`user_id`, `musician_id`).
- `messages`: messages between a customer and a musician (`sender_id`, `recipient_id`, `body`, `read_at`).
- `musician_profiles` also gets `genre` and `featured_song_url`.

The API and page behavior for each feature are described in [`specs/`](specs/).

### Updating an existing database

New databases get these tables automatically. A database created before them can be updated without losing data, because every statement in `features.sql` is safe to run again:

```bash
docker compose exec -T db psql -U postgres -d group_project < src/init_data/features.sql
```

## Running the Database

From the `ProjectSourceCode` directory, start the services:

```bash
docker compose up -d
```

Connect to PostgreSQL:

```bash
docker compose exec db psql -U postgres -d group_project
```

## Inspecting the Database

Run these commands inside the PostgreSQL prompt:

```sql
\dt
```

Lists database tables.

```sql
\d users
\d musician_profiles
\d reviews
```

Displays each table's columns, types, and constraints.

## Example Query: View Reviews

```sql
SELECT
    r.review_id,
    customer.username AS customer_name,
    musician.username AS musician_name,
    r.rating,
    r.comment,
    r.created_at
FROM reviews AS r
JOIN users AS customer
    ON r.customer_id = customer.user_id
JOIN users AS musician
    ON r.musician_id = musician.user_id
ORDER BY r.created_at DESC;
```

## Schema Changes

The SQL initialization scripts are located in `src/init_data/`. PostgreSQL's Docker image runs these scripts when initializing a new, empty database data directory. Changes to these files do not automatically update an already-initialized database.

When changing the schema, apply the required SQL changes to existing databases and keep the initialization scripts up to date so new database setups have the correct schema.

**Important:** Do not delete the database's Docker volume just to apply a schema change unless you intend to erase its persisted data.
