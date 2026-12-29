# Daymark To-Do List

A responsive to-do list built with HTML, CSS, browser JavaScript, a JavaScript serverless API, and Neon PostgreSQL. The database URL is only used by the server API and is never sent to the browser.

## Requirements

- Node.js 18 or later
- A Neon PostgreSQL project and its connection string
- Vercel CLI (installed by `npm install` as a project development dependency)

## Run locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and replace the sample value with your Neon connection string. In the Neon console, open your project, choose **Connect**, and copy the connection string. Keep `.env.local` private; do not commit or paste the real connection string into frontend files.

3. Start the local Vercel server:

   ```bash
   npx vercel dev
   ```

4. Open the local URL printed by the command (usually `http://localhost:3000`). The API creates the `tasks` table on its first request.

## Deploy

Deploy with Vercel and add `DATABASE_URL` under the project’s Environment Variables for each environment you use. Redeploy after adding or changing the variable. The included `api/tasks.js` is a Vercel Node.js function and `public/` is the static site directory.

## API

All routes use `/api/tasks`. JSON task fields are `title` (required, up to 160 characters), `description` (up to 2000 characters), `priority` (`high`, `medium`, or `low`), `dueDate` (`YYYY-MM-DD` or `null`), and `completed` (boolean).

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/tasks` | List tasks |
| GET | `/api/tasks?id=123` | Read one task |
| POST | `/api/tasks` | Create a task |
| PUT | `/api/tasks?id=123` | Update supplied task fields |
| DELETE | `/api/tasks?id=123` | Delete a task |

The API validates inputs and uses parameterized queries. Database failures return a generic message to the browser; details are logged by the server. For a personal to-do list this starter has no sign-in or per-user access control, so deploy it only where a shared list is acceptable or add authentication before exposing it to multiple users.
