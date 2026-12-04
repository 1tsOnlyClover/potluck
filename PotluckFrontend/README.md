# Potluck Frontend

## Run locally with Neon

1. Install Node.js and dependencies:

   ```powershell
   npm install
   ```

2. Copy `.env.example` to `.env` if needed and set `SESSION_SECRET` to a
   random, private value. Keep `.env` out of source control.
3. Sign in to Neon and link this workspace to the intended project if it is
   not already linked:

   ```powershell
   neon login
   neon env pull
   ```

   `neon env pull` writes `DATABASE_URL` (the pooled application connection)
   and `DATABASE_URL_UNPOOLED` (for schema operations) to `.env`.
4. Apply the PostgreSQL schema using the direct connection:

   ```powershell
   $env:DATABASE_URL = (Get-Content .env | Where-Object { $_ -match '^DATABASE_URL_UNPOOLED=' } | ForEach-Object { ($_ -split '=', 2)[1] })
   node --input-type=module -e "import pg from 'pg'; import { readFileSync } from 'node:fs'; const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL }); try { await pool.query(readFileSync('schema.sql', 'utf8')); } finally { await pool.end(); }"
   Remove-Item Env:DATABASE_URL
   ```

5. Start the app:

   ```powershell
   npm start
   ```

The Express app uses `pg` with Neon's pooled connection string for ordinary
queries and session storage. The direct connection string is reserved for
schema changes and other operations that require a persistent PostgreSQL
session. The app verifies the required tables when it starts locally.

## Deploy to Vercel

1. Import this repository into Vercel and set the project root to
   `PotluckFrontend`.
2. Add `SESSION_SECRET` and the Neon pooled `DATABASE_URL` in the Vercel
   project's Environment Variables for the environments you deploy.
3. Apply `schema.sql` to the Neon database if it has not already been applied.
4. Deploy. Vercel runs the Express app exported from `server.js` as a Function.
   The build creates browser bundles in `public/build`; files in `public` are
   served as static assets.

The serverless runtime does not run the local database startup check or the
local expired-session cleanup timer. Database connectivity and tables are
needed for sign-in, registration, and saved assets.

Stylesheets are organized by scope: `css/site.css` contains shared styles,
`css/maker.css` contains shared 3D maker styles, and page-specific styles live
in `css/index.css`, `css/login-signup.css`, `css/profile.css`,
`css/mini-maker.css`, and `css/modeller.css`.
