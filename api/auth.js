const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env.local') });

const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const { neon } = require('@neondatabase/serverless');

const SESSION_COOKIE = 'daymark_session';
const SESSION_DAYS = 7;

function respond(res, status, body) {
  return res.status(status).json(body);
}

function setSessionCookie(res, token, maxAge) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`);
}

function clearSessionCookie(res) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
}

function readCookie(req) {
  for (const item of (req.headers.cookie || '').split(';')) {
    const part = item.trim();
    if (part.startsWith(`${SESSION_COOKIE}=`)) {
      try { return decodeURIComponent(part.slice(SESSION_COOKIE.length + 1)); } catch { return null; }
    }
  }
  return null;
}

function validEmail(email) {
  return typeof email === 'string' && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function safeUser(user) {
  return { id: user.id, name: user.name, email: user.email };
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) return respond(res, 500, { error: 'Database is not configured. Add DATABASE_URL to the server environment.' });
  if (!['GET', 'POST'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST');
    return respond(res, 405, { error: 'Method not allowed.' });
  }

  const sql = neon(databaseUrl);
  try {
    const token = readCookie(req);
    const tokenHash = token ? crypto.createHash('sha256').update(token).digest('hex') : null;

    if (req.method === 'GET') {
      if (!tokenHash) return respond(res, 200, { user: null });
      const users = await sql`SELECT users.id, users.name, users.email FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.token_hash = ${tokenHash} AND sessions.expires_at > NOW() LIMIT 1`;
      if (!users.length) {
        clearSessionCookie(res);
        return respond(res, 200, { user: null });
      }
      return respond(res, 200, { user: safeUser(users[0]) });
    }

    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) return respond(res, 400, { error: 'A JSON object is required.' });
    if (!['register', 'login', 'logout'].includes(body.action)) return respond(res, 400, { error: 'Choose register, login, or logout.' });

    if (body.action === 'logout') {
      if (tokenHash) await sql`DELETE FROM sessions WHERE token_hash = ${tokenHash}`;
      clearSessionCookie(res);
      return respond(res, 200, { ok: true });
    }

    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!validEmail(email)) return respond(res, 400, { error: 'Enter a valid email address.' });
    if (typeof body.password !== 'string' || body.password.length < 10 || Buffer.byteLength(body.password, 'utf8') > 72) {
      return respond(res, 400, { error: 'Password must be at least 10 characters and no more than 72 bytes.' });
    }

    let user;
    if (body.action === 'register') {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (!name || name.length > 80) return respond(res, 400, { error: 'Name must be 1 to 80 characters.' });
      const passwordHash = await bcrypt.hash(body.password, 12);
      try {
        const rows = await sql`INSERT INTO users (name, email, password_hash) VALUES (${name}, ${email}, ${passwordHash}) RETURNING id, name, email`;
        user = rows[0];
      } catch (error) {
        if (error.code === '23505') return respond(res, 409, { error: 'An account with that email already exists.' });
        throw error;
      }
    } else {
      const rows = await sql`SELECT id, name, email, password_hash FROM users WHERE email = ${email} LIMIT 1`;
      user = rows[0];
      const matches = user && await bcrypt.compare(body.password, user.password_hash);
      if (!matches) return respond(res, 401, { error: 'Email or password is incorrect.' });
    }

    const sessionToken = crypto.randomBytes(32).toString('base64url');
    const sessionHash = crypto.createHash('sha256').update(sessionToken).digest('hex');
    await sql`INSERT INTO sessions (user_id, token_hash, expires_at) VALUES (${user.id}, ${sessionHash}, NOW() + (${SESSION_DAYS} * INTERVAL '1 day'))`;
    setSessionCookie(res, sessionToken, SESSION_DAYS * 24 * 60 * 60);
    return respond(res, 200, { user: safeUser(user) });
  } catch (error) {
    console.error('Authentication API error:', error);
    return respond(res, 500, { error: 'Authentication is temporarily unavailable. Please try again.' });
  }
};
