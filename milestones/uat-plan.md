# User Acceptance Test Plan — Reserve Music (Team 012-2)

This plan describes how real users will check that Reserve Music does what our user stories promise. It covers four features: the three our Lab 10 work touches (registration, logging in, and viewing your own profile) and F4, the core of the site: finding a musician and requesting a booking. F4 was added for the final project, which asks for at least four use cases. The sessions were run on the live site on December 2, 2026; the results are in §6 and in the final report (`ProjectReport_012-2.pdf`, Test results).

## 1. Scope

| Feature | User story | Issues | Automated tests (Lab 10) |
|---|---|---|---|
| F1. Register an account | As a customer or musician, I want to create an account so I can use the site. | #11, #23, #24 | `POST /register` positive and negative tests; `validateRegistration` unit test |
| F2. Log in and log out | As a registered user, I want to log in with my username or email and log out when I'm done, so my account stays private. | #11, #30 | Login step of the `/api/profile` positive test |
| F3. View my own profile | As a logged-in user, I want to see my profile page with my own details, and nobody else should see it without logging in. | #15, #16 | `GET /api/profile` positive and negative tests |
| F4. Find a musician and request a booking | As a customer, I want to find a musician who is free on my date and request that slot, and as a musician I want to accept or decline the request, so a gig gets booked. | PR #131 | Booking integration tests in `test/*.spec.js` |

The automated tests check the server's responses. These UAT cases check the same features the way a user meets them: through the pages, in a browser.

Out of scope for this round: editing a profile, reviews, messaging and favorites.

## 2. Acceptance criteria

**F1. Register**
- A1.1 Registering with a valid username (1–50 characters), a valid email, a password of 8–72 bytes with a number and a special character, and a role (customer or musician) takes the user to the login page within 3 seconds, and they can then log in with those credentials.
- A1.2 Registering with invalid input (for example a password with no number) keeps the user on the register page, shows a message saying which field is wrong, and creates no account.
- A1.3 Registering with a username or email that is already taken keeps the user on the register page with a message saying so, and does not create a second account.

**F2. Log in and log out**
- A2.1 A registered user who enters their username *or* email with the right password reaches the Discover page.
- A2.2 A wrong password keeps the user on the login page with an error message, and they cannot open Discover or Profile.
- A2.3 After logging out, opening `/discover` or `/profile` sends the user back to the login page.

**F3. View my own profile**
- A3.1 A logged-in musician who opens `/profile` sees the musician profile page with their own username and email, and "No bio yet." / "Not set" where they haven't filled something in.
- A3.2 A logged-in customer who opens `/profile` sees the user profile page, not the musician one.
- A3.3 Someone who is not logged in and opens `/profile` is sent to the login page.

**F4. Find a musician and request a booking**
- A4.1 A logged-in customer can find a musician on Discover (search or filters), open their profile, and request one of their open availability slots; the request then shows as pending on the customer's My Bookings page.
- A4.2 The musician sees the request on their My Bookings page and can accept it; the customer's booking then shows as accepted, and the slot can't be booked by anyone else.

## 3. Test environment

- **Where:** the live site, <https://reserve-music.onrender.com> (Render web service and Render PostgreSQL, deployed from `main`). Because the database is shared, testers use their own made-up account names so sessions don't collide. (The plan was first written for localhost; the project page asks for testing once the app is deployed, so the sessions used the live site.)
- **Accounts:** testers register their own accounts as part of the cases below. New accounts must verify their email before logging in, so testers use an inbox they can open for the verification email.
- **Browsers and devices:** current Chrome on a laptop for every case, and Safari on an iPhone for at least F1 and F2.
- **App version:** whatever `main` Render was serving on December 2, 2026. The exact commit hash was not recorded at the sessions.

## 4. Testers

- **Who:** 4 testers, T1–T4. Ideally two people who would hire a musician (customers) and two who play music (musicians). Team members don't test features they built.
- **Recruiting:** each team member brings at most one tester; the team confirms the list at the meeting before the testing milestone.
- **Privacy:** testers are recorded only by ID (T1–T4). Test accounts use made-up names and `@example.com` emails, never the tester's real ones.
- **Limits:** if classmates stand in for real customers and musicians, we note that in the results, because classmates already know how web apps like ours usually work.
- **Who actually tested:** two people from outside the team, T1 and T2. Each ran all four features (F1–F4), so the tester IDs in the tables below are the original assignments, not who ran each case. T3 and T4 were not recruited.

## 5. Test cases

Every test case starts from the login page of the site under test (§3) unless its preconditions say otherwise; the `localhost:3000` paths in the steps map to the same paths on the live site. "Status" is one of Not run / Pass / Fail / Blocked.

### F1. Register an account

| Test ID | Feature/requirement | Acceptance criterion | Preconditions | Test data | User steps | Expected result | Tester ID | Actual result | Status | Issue/follow-up |
|---|---|---|---|---|---|---|---|---|---|---|
| UAT-01 | F1 Register | A1.1 | Fresh database; logged out | Username `uat_musician1`, email `uat_musician1@example.com`, password `StagePass1!`, role Musician | 1. Click "Register Here".<br>2. Enter the test data.<br>3. Click Register.<br>4. On the login page, log in with `uat_musician1` / `StagePass1!`. | After step 3 the login page opens within 3 seconds. After step 4 the Discover page opens. | T1 | | See §6 | See §6 | |
| UAT-02 | F1 Register | A1.2 | Logged out | Username `uat_badpass`, email `uat_badpass@example.com`, password `password` (no number or symbol), role Customer | 1. Open the register page.<br>2. Enter the test data.<br>3. Click Register.<br>4. Try to log in with `uat_badpass` / `password`. | Step 3 stays on the register page and says the password needs a number and a special character. Step 4 fails, showing no account was created. | T2 | | See §6 | See §6 | |
| UAT-03 | F1 Register | A1.3 | UAT-01 done (`uat_musician1` exists) | Username `uat_musician1`, email `another@example.com`, password `StagePass1!`, role Customer | 1. Open the register page.<br>2. Enter the test data.<br>3. Click Register. | Stays on the register page with a message that the username or email is already taken. | T2 | | See §6 | See §6 | |

### F2. Log in and log out

| Test ID | Feature/requirement | Acceptance criterion | Preconditions | Test data | User steps | Expected result | Tester ID | Actual result | Status | Issue/follow-up |
|---|---|---|---|---|---|---|---|---|---|---|
| UAT-04 | F2 Log in | A2.1 | Account `uat_customer1` / `uat_customer1@example.com` / `ShowTime2!` (Customer) registered; logged out | Email `UAT_Customer1@example.com` (mixed case), password `ShowTime2!` | 1. Enter the email and password.<br>2. Click Log in. | The Discover page opens. Email matching ignores case. | T3 | | See §6 | See §6 | |
| UAT-05 | F2 Log in | A2.2 | Same account as UAT-04; logged out | Username `uat_customer1`, password `WrongPass9!` | 1. Enter the username and wrong password.<br>2. Click Log in.<br>3. Type `localhost:3000/discover` in the address bar. | Step 2 stays on the login page with an error message. Step 3 goes back to the login page. | T3 | | See §6 | See §6 | |
| UAT-06 | F2 Log out | A2.3 | Logged in as `uat_customer1` | — | 1. Go to `localhost:3000/logout`.<br>2. Type `localhost:3000/discover` in the address bar.<br>3. Type `localhost:3000/profile`. | Step 1 shows the logout page. Steps 2 and 3 each go to the login page. | T4 | | See §6 | See §6 | |

### F3. View my own profile

| Test ID | Feature/requirement | Acceptance criterion | Preconditions | Test data | User steps | Expected result | Tester ID | Actual result | Status | Issue/follow-up |
|---|---|---|---|---|---|---|---|---|---|---|
| UAT-07 | F3 Profile | A3.1 | UAT-01 done; logged in as `uat_musician1` | — | 1. Go to `localhost:3000/profile`. | The musician profile page shows `@uat_musician1` and `uat_musician1@example.com`, with "No bio yet." for bio and "Not set" for location and price. | T1 | | See §6 | See §6 | |
| UAT-08 | F3 Profile | A3.2 | UAT-04 done; logged in as `uat_customer1` | — | 1. Go to `localhost:3000/profile`. | The user (customer) profile page opens, not the musician page. | T3 | | See §6 | See §6 | |
| UAT-09 | F3 Profile | A3.3 | Logged out | — | 1. Type `localhost:3000/profile` in the address bar. | The login page opens. | T4 | | See §6 | See §6 | |

### F4. Find a musician and request a booking

| Test ID | Feature/requirement | Acceptance criterion | Preconditions | Test data | User steps | Expected result | Tester ID | Actual result | Status | Issue/follow-up |
|---|---|---|---|---|---|---|---|---|---|---|
| UAT-10 | F4 Booking | A4.1 | A musician account with a profile and at least one open availability slot; logged in as a customer | A date the musician has posted | 1. On Discover, search or filter to find the musician.<br>2. Open their profile.<br>3. Request one of their open slots.<br>4. Open My Bookings. | Step 3 confirms the request. Step 4 lists the booking as pending. | T1, T2 | See §6 | See §6 | |
| UAT-11 | F4 Booking | A4.2 | UAT-10 done; logged in as the musician | — | 1. Open My Bookings.<br>2. Accept the pending request.<br>3. Log in as the customer and open My Bookings. | Step 2 marks the booking accepted. Step 3 shows it as accepted. | T1, T2 | See §6 | See §6 | |

## 6. Results

### Test log

| Date | Tester | Features run | Environment | Status | Notes |
|---|---|---|---|---|---|
| 2026-12-02 | T1 | F1, F2, F3, F4 | Live site, <https://reserve-music.onrender.com> | Pass (all four) | Followed the steps without difficulty. Comment: "Looks good dude!" |
| 2026-12-02 | T2 | F1, F2, F3, F4 | Live site, <https://reserve-music.onrender.com> | Pass (all four) | Had trouble finding the My Bookings page after requesting a booking, then completed the task. Comment: "Awesome app, they should make this real!" |

### Results by feature

| Feature | T1 | T2 |
|---|---|---|
| F1. Register an account | Pass | Pass |
| F2. Log in and log out | Pass | Pass |
| F3. View my own profile | Pass | Pass |
| F4. Find a musician and request a booking | Pass | Pass |

Results were recorded per feature, not per test case. Each tester completed every feature and reached the expected outcome, but the individual cases above (for example the invalid-input cases UAT-02, UAT-03 and UAT-05) were not logged one by one, so their rows point here rather than claiming a per-case result.

### Issues and changes

- **T2 couldn't easily find My Bookings.** A likely cause is that navigation differs between pages: a bottom nav button ("Bookings") on Discover and Create, and a top nav link ("My Bookings") on the profile pages. No change was made before the deadline; one consistent navigation bar on every page is recorded as a future improvement.
- No case failed or was blocked, so there were no fixes to retest.

### Sign-off

Both testers completed every feature and gave positive feedback (quoted in the test log); neither raised anything the app failed to do. Observations against the course's five questions are in the final report, Test results.

### Known gaps when this plan was first written

These were noted before testing, for reference: the register and login pages didn't display the `?error=` message the server sends (UAT-02, UAT-03, UAT-05), and no page linked to Log out (UAT-06 used the `/logout` address directly).
