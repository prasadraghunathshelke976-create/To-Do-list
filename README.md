# Daymark To-Do List

A responsive multi-user to-do list built with HTML, CSS, browser JavaScript, Vercel Node.js functions, and Neon PostgreSQL. Each account can access only its own tasks. The database URL, password hashes, and session tokens stay on the server.

## Requirements

- Node.js 18 or later
- A Neon PostgreSQL project and connection string
- Vercel CLI (`npx vercel`)

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and set `DATABASE_URL` to the Neon connection string. Keep `.env.local` private; it is ignored by Git and is read only by server functions.

3. Apply the database migration once to the Neon database. In the Neon SQL Editor, run the complete contents of [`migrations/001_multi_user_auth.sql`](migrations/001_multi_user_auth.sql). It creates the users and sessions tables and adds the ownership foreign key and index to tasks. It is safe to run again.

   Existing task rows are preserved with `user_id = NULL` because they have no known owner. They are not shown to any account. If the list contains data that should belong to a person, assign those rows to a user with a deliberate one-time database update after that user registers.

4. Start the local Vercel server:

   ```bash
   npx vercel dev
   ```

5. Open the local URL printed by Vercel. Create an account at `/auth.html?mode=register`; returning users can sign in at `/auth.html`.

## Authentication and sessions

Passwords are hashed with bcrypt (cost 12). The server creates a cryptographically random session token, stores only its SHA-256 hash in PostgreSQL, and sends the original token in an HTTP-only, SameSite=Lax cookie. Production cookies also use the Secure flag. Sessions expire after seven days and are checked by the server on every auth or task API request. Logging out revokes the server-side session and clears the cookie.

All task reads, inserts, updates, and deletes include the authenticated user ID in their database query. The browser never supplies an owner ID. A user attempting to access another user's task receives the same not-found response as an unknown task.

## Deployment to Vercel

1. Import the repository into Vercel or link it with `npx vercel`.
2. Add `DATABASE_URL` to the Vercel project environment variables for Preview and Production (and Development if needed). Keep it server-only; do not prefix it with `NEXT_PUBLIC_` or place it in `public/`.
3. Apply `migrations/001_multi_user_auth.sql` to the target Neon database before deploying the authentication code.
4. Deploy with `npx vercel --prod` or through the Vercel dashboard. Set `NODE_ENV=production` through the platform's normal production environment so session cookies use `Secure`.

## API

`POST /api/auth` accepts `{ "action": "register", "name": "…", "email": "…", "password": "…" }`, `{ "action": "login", "email": "…", "password": "…" }`, or `{ "action": "logout" }`. `GET /api/auth` returns `{ "user": null }` or the signed-in user's public profile. Passwords must be at least 10 characters and no more than 72 UTF-8 bytes.

Task routes require a valid session cookie:

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/tasks` | List the signed-in user's tasks |
| GET | `/api/tasks?id=123` | Read one of the signed-in user's tasks |
| POST | `/api/tasks` | Create a task owned by the signed-in user |
| PUT | `/api/tasks?id=123` | Update supplied task fields on an owned task |
| DELETE | `/api/tasks?id=123` | Delete an owned task |

Task JSON fields remain `title` (required, up to 160 characters), `description` (up to 2000 characters), `priority` (`high`, `medium`, or `low`), `dueDate` (`YYYY-MM-DD` or `null`), and `completed` (boolean).
