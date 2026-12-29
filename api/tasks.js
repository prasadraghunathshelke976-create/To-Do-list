const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env.local') });

const { neon } = require('@neondatabase/serverless');

const tableSql = `CREATE TABLE IF NOT EXISTS tasks (
  id BIGSERIAL PRIMARY KEY,
  title VARCHAR(160) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  priority VARCHAR(10) NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
  due_date DATE,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)`;

function respond(res, status, body) {
  res.status(status).json(body);
}

function parseId(value) {
  if (!/^\d+$/.test(String(value || ''))) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function validTask(body, partial = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'A JSON object is required.';
  if (!partial || Object.hasOwn(body, 'title')) {
    if (typeof body.title !== 'string' || !body.title.trim() || body.title.trim().length > 160) return 'Title must be 1 to 160 characters.';
  }
  if (Object.hasOwn(body, 'description') && (typeof body.description !== 'string' || body.description.length > 2000)) return 'Description must be 2000 characters or fewer.';
  if (Object.hasOwn(body, 'priority') && !['high', 'medium', 'low'].includes(body.priority)) return 'Priority must be high, medium, or low.';
  if (Object.hasOwn(body, 'completed') && typeof body.completed !== 'boolean') return 'Completed must be true or false.';
  if (Object.hasOwn(body, 'dueDate') && body.dueDate !== null && !isValidDate(body.dueDate)) return 'Due date must be a valid YYYY-MM-DD date or null.';
  return null;
}

module.exports = async function handler(req, res) {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) return respond(res, 500, { error: 'Database is not configured. Add DATABASE_URL to .env.local.' });
  const sql = neon(databaseUrl);
  const id = parseId(req.query && req.query.id);
  if (req.query && req.query.id !== undefined && id === null) return respond(res, 400, { error: 'Task id must be a positive integer.' });

  try {
    await sql.query(tableSql);
    if (req.method === 'GET') {
      if (id !== null) {
        const rows = await sql`SELECT id, title, description, priority, due_date::text AS due_date, completed, created_at, updated_at FROM tasks WHERE id = ${id}`;
        return rows.length ? respond(res, 200, rows[0]) : respond(res, 404, { error: 'Task not found.' });
      }
      const rows = await sql`SELECT id, title, description, priority, due_date::text AS due_date, completed, created_at, updated_at FROM tasks ORDER BY created_at DESC, id DESC`;
      return respond(res, 200, rows);
    }

    if (req.method === 'POST') {
      const error = validTask(req.body);
      if (error) return respond(res, 400, { error });
      const body = req.body;
      const rows = await sql`INSERT INTO tasks (title, description, priority, due_date) VALUES (${body.title.trim()}, ${body.description || ''}, ${body.priority || 'medium'}, ${body.dueDate || null}) RETURNING id, title, description, priority, due_date::text AS due_date, completed, created_at, updated_at`;
      return respond(res, 201, rows[0]);
    }

    if (req.method === 'PUT') {
      if (id === null) return respond(res, 400, { error: 'Task id is required.' });
      const error = validTask(req.body, true);
      if (error) return respond(res, 400, { error });
      const body = req.body;
      const rows = await sql`UPDATE tasks SET title = COALESCE(${Object.hasOwn(body, 'title') ? body.title.trim() : null}, title), description = COALESCE(${Object.hasOwn(body, 'description') ? body.description : null}, description), priority = COALESCE(${Object.hasOwn(body, 'priority') ? body.priority : null}, priority), due_date = CASE WHEN ${Object.hasOwn(body, 'dueDate')} THEN ${body.dueDate || null}::date ELSE due_date END, completed = COALESCE(${Object.hasOwn(body, 'completed') ? body.completed : null}, completed), updated_at = NOW() WHERE id = ${id} RETURNING id, title, description, priority, due_date::text AS due_date, completed, created_at, updated_at`;
      return rows.length ? respond(res, 200, rows[0]) : respond(res, 404, { error: 'Task not found.' });
    }

    if (req.method === 'DELETE') {
      if (id === null) return respond(res, 400, { error: 'Task id is required.' });
      const rows = await sql`DELETE FROM tasks WHERE id = ${id} RETURNING id`;
      return rows.length ? respond(res, 200, { id: rows[0].id }) : respond(res, 404, { error: 'Task not found.' });
    }

    res.setHeader('Allow', 'GET, POST, PUT, DELETE');
    return respond(res, 405, { error: 'Method not allowed.' });
  } catch (error) {
    return respond(res, 500, { error: 'Something went wrong while saving your tasks. Please try again.' });
  }
};
