# WorkTrack

Staff clock in from their phone. The server measures how far they are from the office and marks the record on-site (within 200 metres) or remote, and late after 09:15. Admins see who is in, where they are, and answer time off requests.

Next.js, Express, MySQL. First built in April 2026, redesigned in December 2026.

## Try it without a database

Needs Node 22.13 or newer. The demo keeps sample people in memory and prints how to sign in.

    npm install
    npm run demo
    npm run dev

Run the last two in separate terminals, then open http://localhost:3000.

## Put the demo online

Import the repository in Vercel and deploy, `vercel.json` does the rest. No database and no environment variables. Every visitor gets their own copy of the sample data, kept in their browser and started over each day.

## Run it for real

1. Create a MySQL database and load `schema.sql`.
2. Copy `.env.example` to `.env` and fill it in.
3. `npm run api` in one terminal, `npm run build` and `npm start` in another.
4. Everyone registers as staff. Make the first admin in the database: `UPDATE users SET role = 'admin' WHERE staff_id = '...'`.

Phones only share their location over HTTPS, so put it behind a certificate when it is not on localhost.

`npm test` checks the API: roles, lateness, the 200 metre rule and time off.

Known limit: the phone reports its own location, so someone determined could fake it. Sign-in attempts are not rate limited yet.

Street model rendered from data © OpenStreetMap contributors.
