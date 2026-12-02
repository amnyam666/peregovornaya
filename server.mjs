import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { fail, handleApi, json, readJson, value } from './app/api.mjs';
import { staticPath, staticResponse } from './app/static.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const data = process.env.CATALOG_DATA || join(root, 'data');
const uploads = join(data, 'uploads');
await mkdir(uploads, { recursive: true });
const db = new DatabaseSync(join(data, 'catalog.sqlite'));
db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
const schema = await readFile(join(root, 'drizzle', '0000_catalog.sql'), 'utf8');
db.exec('BEGIN IMMEDIATE');
try {
  if (db.prepare('PRAGMA user_version').get().user_version === 0) {
    db.exec(schema);
    db.exec('PRAGMA user_version=1');
  }
  db.exec('COMMIT');
} catch (error) {
  db.exec('ROLLBACK');
  throw error;
}

if (process.argv[2] === 'admin') {
  const email = process.argv[3]?.trim().toLowerCase();
  const user = email && db.prepare('SELECT id, name, role FROM users WHERE email=? AND password IS NOT NULL').get(email);
  const admin = db.prepare("SELECT id FROM users WHERE role='admin'").get();
  if (!user || (admin && admin.id !== user.id)) {
    console.error(!user ? 'Сначала зарегистрируйте этот адрес на сайте.' : 'Администратор уже назначен.');
    process.exitCode = 1;
  } else {
    db.prepare("UPDATE users SET role='admin' WHERE id=?").run(user.id);
    console.log(`Пользователь ${user.name} получил роль администратора.`);
  }
  db.close();
} else {
  serve();
}

const cookieName = 'catalog_session';
const sessionLifetime = 14 * 24 * 60 * 60;
const hash = (token) => createHash('sha256').update(token).digest('hex');
const derive = promisify(scrypt);
const publicUser = ({ id, name, email, role }) => ({ id, name, email, role });
const authAttempts = new Map();

function cookieToken(request) {
  return request.headers.get('cookie')?.split(';').map((item) => item.trim())
    .find((item) => item.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
}

function makeCookie(request, token, age) {
  const secure = process.env.CATALOG_SECURE_COOKIE === '1' || new URL(request.url).protocol === 'https:';
  return `${cookieName}=${token}; Path=/; Max-Age=${age}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
}

async function passwordHash(password, salt) {
  return Buffer.from(await derive(password, salt, 64));
}

async function handleLocalAuth(request, path, clientAddress) {
  const token = cookieToken(request);
  if (path === '/api/logout') {
    if (token) db.prepare('DELETE FROM sessions WHERE digest=?').run(hash(token));
    return json({ ok: true }, 200, { 'Set-Cookie': makeCookie(request, '', 0) });
  }
  const now = Date.now();
  const cutoff = now - 15 * 60 * 1000;
  for (const [key, record] of authAttempts) if (record.started < cutoff) authAttempts.delete(key);
  const attempt = authAttempts.get(clientAddress) || { started: now, count: 0 };
  if (attempt.count >= 20) fail(429, 'Слишком много попыток. Попробуйте через 15 минут.');
  attempt.count++;
  authAttempts.set(clientAddress, attempt);
  const fields = await readJson(request);
  const email = value(fields.email, 'Электронная почта', 5, 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Укажите действительный адрес электронной почты.');
  const password = typeof fields.password === 'string' ? fields.password : '';
  if (password.length < 10 || password.length > 128) fail(400, 'Пароль должен содержать от 10 до 128 символов.');
  let user = db.prepare('SELECT * FROM users WHERE email=? AND password IS NOT NULL').get(email);
  if (path === '/api/register') {
    const name = value(fields.name, 'Имя', 2, 60);
    const salt = randomBytes(16).toString('hex');
    const digest = await passwordHash(password, salt);
    const id = randomUUID();
    const inserted = db.prepare(`INSERT INTO users (id, name, email, password) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING`)
      .run(id, name, email, `${salt}:${digest.toString('hex')}`);
    if (!inserted.changes) fail(409, 'Такой аккаунт уже зарегистрирован.');
    user = { id, name, email, role: 'user' };
  } else {
    const [salt, digest] = user?.password.split(':') ?? ['00000000000000000000000000000000', '0'.repeat(128)];
    if (!(timingSafeEqual(await passwordHash(password, salt), Buffer.from(digest, 'hex')) && user)) {
      fail(401, 'Почта или пароль указаны неверно.');
    }
    authAttempts.delete(clientAddress);
  }
  const next = randomBytes(32).toString('base64url');
  db.prepare('DELETE FROM sessions WHERE expires<? OR digest=?').run(now, token ? hash(token) : '');
  db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(hash(next), user.id, now + sessionLifetime * 1000);
  return json({ user: publicUser(user) }, 200, { 'Set-Cookie': makeCookie(request, next, sessionLifetime) });
}

function serve() {
  const port = Number(process.env.PORT ?? 3000);
  const host = process.env.CATALOG_HOST || '127.0.0.1';
  const media = {
    async put(id, bytes, type) {
      const file = Buffer.concat([Buffer.from(`${type}\n`), bytes]);
      await writeFile(join(uploads, id), file, { flag: 'wx' });
    },
    async get(id) {
      const file = await readFile(join(uploads, id)).catch((error) => {
        if (error.code !== 'ENOENT') throw error;
        return null;
      });
      if (!file) return null;
      const split = file.indexOf(10);
      return { type: file.subarray(0, split).toString(), body: file.subarray(split + 1) };
    },
    delete: (id) => rm(join(uploads, id), { force: true })
  };
  const sql = {
    get: (query, ...values) => db.prepare(query).get(...values),
    all: (query, ...values) => db.prepare(query).all(...values),
    run: (query, ...values) => db.prepare(query).run(...values).changes
  };
  const server = createServer(async (incoming, outgoing) => {
    try {
      const url = new URL(incoming.url, `http://${incoming.headers.host ?? 'localhost'}`);
      const method = incoming.method;
      const body = !['GET', 'HEAD'].includes(method) ? Readable.toWeb(incoming) : undefined;
      let response;
      if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/media/')) {
        const request = new Request(url, { method, headers: incoming.headers, body, duplex: 'half' });
        response = await handleApi(request, { db: sql, media, auth: {
          mode: 'local',
          viewer(request) {
            const token = cookieToken(request);
            const user = token && db.prepare(`SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id
              WHERE s.digest=? AND s.expires>?`).get(hash(token), Date.now());
            return user ? publicUser(user) : null;
          },
          action: (request, path) => handleLocalAuth(request, path, incoming.socket.remoteAddress)
        } });
      } else {
        const path = staticPath(url.pathname);
        const file = path && ['GET', 'HEAD'].includes(method) ? join(root, 'public', path) : null;
        const data = file && await readFile(file).catch((error) => {
          if (error.code !== 'ENOENT') throw error;
          return null;
        });
        response = staticResponse(path, data, method === 'HEAD');
      }
      outgoing.writeHead(response.status, Object.fromEntries(response.headers));
      if (!response.body) outgoing.end();
      else await pipeline(Readable.fromWeb(response.body), outgoing);
    } catch (error) {
      if (outgoing.destroyed) return;
      console.error(error);
      if (!outgoing.headersSent) outgoing.writeHead(500);
      outgoing.end();
    }
  });
  server.listen(port, host, () => console.log(`Переговорная · http://${host}:${server.address().port}`));
}
