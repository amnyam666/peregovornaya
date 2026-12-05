import { demoListings, types } from './demo.mjs';

const MAX_IMAGE = 3 * 1024 * 1024;
const MAX_PHOTOS = 6;
const staff = (user) => user && ['admin', 'moderator'].includes(user.role);

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const fail = (status, message) => { throw new RequestError(status, message); };
const missing = () => fail(404, 'Запись не найдена.');
const denied = () => fail(403, 'У вас нет доступа к этому действию.');
const json = (body, status = 200, headers = {}) => Response.json(body, {
  status,
  headers: { 'Cache-Control': 'no-store', ...headers }
});

function limitedBody(request, limit) {
  if (Number(request.headers.get('content-length')) > limit) fail(413, 'Слишком большой запрос.');
  let received = 0;
  return request.body?.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      received += chunk.byteLength;
      if (received > limit) fail(413, 'Слишком большой запрос.');
      controller.enqueue(chunk);
    }
  }));
}

function value(raw, label, min, max) {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (text.length < min || text.length > max) fail(400, `${label} — от ${min} до ${max} символов.`);
  return text;
}

function integer(raw, label, min, max) {
  const number = Number(raw);
  if (!Number.isInteger(number) || number < min || number > max) fail(400, `${label} — число от ${min} до ${max}.`);
  return number;
}

function listing(row, viewer, withPhone = false) {
  return {
    id: row.id, title: row.title, type: row.type, district: row.district, address: row.address,
    price: row.price, capacity: row.capacity, area: row.area, description: row.description,
    amenities: JSON.parse(row.amenities), photos: JSON.parse(row.photos).map((id) => `/media/${id}`),
    ownerName: row.owner_name, rating: row.rating ?? 0, reviewCount: row.review_count ?? 0,
    own: Boolean(viewer && viewer.id === row.owner_id), status: row.status, version: row.version,
    ...(withPhone ? { phone: row.phone } : {}),
    ...(staff(viewer) || viewer?.id === row.owner_id ? { moderatorNote: row.moderator_note } : {})
  };
}

const detailQuery = `SELECT l.*, u.name AS owner_name,
  (SELECT ROUND(AVG(rating), 1) FROM reviews WHERE listing_id = l.id) AS rating,
  (SELECT COUNT(*) FROM reviews WHERE listing_id = l.id) AS review_count
  FROM listings l JOIN users u ON u.id = l.owner_id`;

function imageType(bytes) {
  if (bytes.length > 10 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 &&
      bytes[bytes.length - 2] === 255 && bytes[bytes.length - 1] === 217) return 'image/jpeg';
  if (bytes.length > 32 && [137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => bytes[i] === b)) return 'image/png';
  if (bytes.length > 16 && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
      String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') return 'image/webp';
  fail(400, 'Загрузите фотографии в формате JPEG, PNG или WebP.');
}

async function saveListing(request, env, viewer, id) {
  const body = limitedBody(request, 20 * 1024 * 1024);
  const form = await new Response(body, { headers: { 'Content-Type': request.headers.get('content-type') ?? '' } })
    .formData().catch((error) => {
      if (error instanceof RequestError) throw error;
      fail(400, 'Не удалось прочитать данные объявления.');
    });
  const title = value(form.get('title'), 'Название', 4, 90);
  const type = value(form.get('type'), 'Тип помещения', 3, 30);
  if (!types.includes(type)) fail(400, 'Выберите тип помещения из списка.');
  const district = value(form.get('district'), 'Район', 2, 60);
  const address = value(form.get('address'), 'Адрес', 5, 150);
  const phone = value(form.get('phone'), 'Телефон', 7, 25);
  if (!/^\+?[\d\s()\-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, ''))) {
    fail(400, 'Укажите действительный номер телефона.');
  }
  const price = integer(form.get('price'), 'Цена за час', 1, 1000000);
  const capacity = integer(form.get('capacity'), 'Вместимость', 1, 500);
  const area = integer(form.get('area'), 'Площадь', 1, 10000);
  const description = value(form.get('description'), 'Описание', 20, 2500);
  const amenitiesRaw = value(form.get('amenities'), 'Оснащение', 0, 240);
  const amenities = JSON.stringify([...new Set(amenitiesRaw.split(',').map((item) => item.trim()).filter(Boolean))].slice(0, 12));
  const old = id ? await env.db.get('SELECT * FROM listings WHERE id = ?', id) : null;
  if (id && (!old || old.owner_id !== viewer.id)) missing();
  const previous = old ? JSON.parse(old.photos) : [];
  const keep = form.getAll('keep').filter((id) => previous.includes(id));
  const pictures = form.getAll('photos').filter((file) => file instanceof File && file.size > 0);
  if (new Set(keep).size !== keep.length || keep.length + pictures.length < 1 || keep.length + pictures.length > MAX_PHOTOS) {
    fail(400, 'Добавьте от 1 до 6 фотографий.');
  }
  const uploads = [];
  for (const picture of pictures) {
    if (picture.size > MAX_IMAGE) fail(400, 'Размер каждой фотографии должен быть до 3 МБ.');
    const bytes = new Uint8Array(await picture.arrayBuffer());
    uploads.push({ id: crypto.randomUUID(), bytes, type: imageType(bytes) });
  }
  const fields = [title, type, district, address, phone, price, capacity, area, description, amenities,
    JSON.stringify([...keep, ...uploads.map((image) => image.id)])];
  const now = Date.now();
  const listingId = id || crypto.randomUUID();
  try {
    for (const image of uploads) await env.media.put(image.id, image.bytes, image.type);
    if (old) {
      const version = integer(form.get('version'), 'Версия объявления', 1, 10000000);
      const changed = await env.db.run(`UPDATE listings SET title=?, type=?, district=?, address=?, phone=?,
        price=?, capacity=?, area=?, description=?, amenities=?, photos=?, status='pending',
        moderator_note='', updated=?, version=version+1 WHERE id=? AND owner_id=? AND version=?`,
      ...fields, now, id, viewer.id, version);
      if (!changed) fail(409, 'Объявление изменилось. Обновите страницу и повторите действие.');
    } else {
      await env.db.run(`INSERT INTO listings (id, owner_id, title, type, district, address, phone,
        price, capacity, area, description, amenities, photos, status, created, updated)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`, listingId, viewer.id, ...fields, now, now);
    }
  } catch (error) {
    await Promise.allSettled(uploads.map((image) => env.media.delete(image.id)));
    throw error;
  }
  await Promise.allSettled(previous.filter((id) => !keep.includes(id)).map((id) => env.media.delete(id)));
  return json({ id: listingId }, old ? 200 : 201);
}

async function openThread(env, person, id) {
  const row = await env.db.get(`SELECT owner_id FROM listings WHERE id=? AND status='published'`, id);
  if (!row) missing();
  if (row.owner_id === person.id) fail(400, 'Это ваше объявление.');
  await env.db.run(`INSERT INTO threads (id, listing_id, guest_id, created) VALUES (?, ?, ?, ?)
    ON CONFLICT(listing_id, guest_id) DO NOTHING`, crypto.randomUUID(), id, person.id, Date.now());
  const thread = await env.db.get('SELECT id FROM threads WHERE listing_id=? AND guest_id=?', id, person.id);
  return json(thread, 201);
}

const threadsQuery = `SELECT t.id, l.id AS "listingId", l.title, CASE WHEN l.owner_id = ? THEN guest.name ELSE owner.name END AS "otherName"
  FROM threads t JOIN listings l ON l.id=t.listing_id JOIN users guest ON guest.id=t.guest_id
  JOIN users owner ON owner.id=l.owner_id WHERE (l.owner_id=? OR t.guest_id=?)`;

export async function handleApi(request, env) {
  try {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;
    const origin = request.headers.get('origin');
    if (!['GET', 'HEAD'].includes(method) && (request.headers.get('sec-fetch-site') === 'cross-site' ||
        (origin && (!/^https?:\/\//.test(origin) || new URL(origin).host !== url.host)))) denied();
    const viewer = await env.auth.viewer(request);
    if (path === '/api/session' && method === 'GET') return json({ user: viewer, mode: env.auth.mode });
    if (env.auth.mode === 'local' && method === 'POST' && ['/api/login', '/api/register', '/api/logout'].includes(path)) {
      return await env.auth.action(request, path);
    }
    const requireUser = () => viewer || fail(401, 'Войдите в аккаунт, чтобы продолжить.');
    const parts = path.split('/').slice(1);
    if (parts[0] === 'media' && parts.length === 2 && method === 'GET') {
      if (!/^[\da-f-]{36}$/.test(parts[1])) missing();
      const parent = await env.db.get(`SELECT owner_id, status FROM listings WHERE photos::jsonb @> ?::jsonb`, JSON.stringify([parts[1]]));
      if (!parent || (parent.status !== 'published' && parent.owner_id !== viewer?.id && !staff(viewer))) missing();
      const file = await env.media.get(parts[1]);
      if (!file) missing();
      return new Response(file.body, { headers: { 'Content-Type': file.type, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
    }
    if (parts[1] === 'listings') {
      const id = parts[2];
      if (!id && method === 'GET') {
        const rows = await env.db.all(`${detailQuery} WHERE l.status='published' ORDER BY l.updated DESC`);
        return json([...rows.map((row) => listing(row, viewer)), ...demoListings]);
      }
      if (!id && method === 'POST') return await saveListing(request, env, requireUser());
      if (id && parts.length === 3 && method === 'PUT') return await saveListing(request, env, requireUser(), id);
      if (id && parts.length === 3 && method === 'GET') {
        const sample = demoListings.find((item) => item.id === id);
        if (sample) return json(sample);
        const row = await env.db.get(`${detailQuery} WHERE l.id=?`, id);
        if (!row || (row.status !== 'published' && row.owner_id !== viewer?.id && !staff(viewer))) missing();
        const reviews = await env.db.all(`SELECT u.name, r.body, r.rating, r.created, r.author_id = ? AS own
          FROM reviews r JOIN users u ON u.id=r.author_id WHERE r.listing_id=? ORDER BY r.created DESC`, viewer?.id ?? '', id);
        return json({ ...listing(row, viewer, Boolean(viewer)), reviews });
      }
      if (id && parts[3] === 'reviews' && method === 'POST') {
        const person = requireUser();
        const data = await readJson(request);
        const body = value(data.body, 'Отзыв', 5, 1500);
        const rating = integer(data.rating, 'Оценка', 1, 5);
        const changed = await env.db.run(`INSERT INTO reviews (listing_id, author_id, rating, body, created)
          SELECT id, ?, ?, ?, ? FROM listings WHERE id=? AND status='published' AND owner_id!=?
          ON CONFLICT(listing_id, author_id) DO UPDATE SET rating=excluded.rating, body=excluded.body, created=excluded.created`,
        person.id, rating, body, Date.now(), id, person.id);
        if (!changed) fail(403, 'Отзыв можно оставить к опубликованному объявлению другого владельца.');
        return json({ ok: true }, 201);
      }
      if (id && parts[3] === 'contact' && method === 'POST') return await openThread(env, requireUser(), id);
    }
    if (path === '/api/mine' && method === 'GET') {
      const person = requireUser();
      const rows = await env.db.all(`${detailQuery} WHERE l.owner_id=? ORDER BY l.updated DESC`, person.id);
      return json(rows.map((row) => listing(row, person, true)));
    }
    if (parts[1] === 'threads') {
      const person = requireUser();
      const id = parts[2];
      const args = [person.id, person.id, person.id];
      if (!id && method === 'GET') return json(await env.db.all(`${threadsQuery}
        ORDER BY COALESCE((SELECT MAX(created) FROM messages WHERE thread_id=t.id), t.created) DESC`, ...args));
      if (id && ['GET', 'POST'].includes(method)) {
        const thread = await env.db.get(`${threadsQuery} AND t.id=?`, ...args, id);
        if (!thread) missing();
        if (method === 'POST') {
          const data = await readJson(request);
          await env.db.run('INSERT INTO messages (thread_id, author_id, body, created) VALUES (?, ?, ?, ?)',
            id, person.id, value(data.body, 'Сообщение', 1, 3000), Date.now());
          return json({ ok: true }, 201);
        }
        const messages = await env.db.all(`SELECT m.id, m.body, m.created, u.name, m.author_id=? AS own
          FROM messages m JOIN users u ON m.author_id=u.id WHERE m.thread_id=? ORDER BY m.id DESC LIMIT 200`, person.id, id);
        return json({ ...thread, messages: messages.reverse() });
      }
    }
    if (parts[1] === 'moderation') {
      if (!staff(requireUser())) denied();
      const id = parts[2];
      if (!id && method === 'GET') {
        const rows = await env.db.all(`${detailQuery} WHERE l.status='pending' ORDER BY l.updated`);
        return json(rows.map((row) => listing(row, viewer, true)));
      }
      if (id && method === 'POST') {
        const data = await readJson(request);
        if (!['published', 'changes'].includes(data.status)) fail(400, 'Выберите решение модерации.');
        const note = data.status === 'changes' ? value(data.note, 'Причина возврата', 5, 500) : '';
        const version = integer(data.version, 'Версия объявления', 1, 10000000);
        const changed = await env.db.run(`UPDATE listings SET status=?, moderator_note=?, updated=?, version=version+1
          WHERE id=? AND status='pending' AND version=? AND EXISTS
          (SELECT 1 FROM users WHERE id=? AND role IN ('admin','moderator'))`,
        data.status, note, Date.now(), id, version, viewer.id);
        if (!changed) fail(409, 'Объявление уже изменено или недоступно вам для проверки.');
        return json({ ok: true });
      }
    }
    if (parts[1] === 'users') {
      if (requireUser().role !== 'admin') denied();
      if (method === 'GET' && parts.length === 2) {
        return json(await env.db.all('SELECT id, name, email, role FROM users ORDER BY name, email'));
      }
      if (method === 'POST' && parts.length === 3) {
        const data = await readJson(request);
        if (!['user', 'moderator'].includes(data.role)) fail(400, 'Выберите допустимую роль.');
        const changed = await env.db.run(`UPDATE users SET role=? WHERE id=? AND role!='admin'`, data.role, decodeURIComponent(parts[2]));
        if (!changed) missing();
        return json({ ok: true });
      }
    }
    missing();
  } catch (error) {
    if (error instanceof RequestError) return json({ error: error.message }, error.status);
    console.error(error);
    return json({ error: 'Ошибка сервера. Попробуйте ещё раз.' }, 500);
  }
}

export async function readJson(request) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) fail(415, 'Ожидались данные в формате JSON.');
  const text = await new Response(limitedBody(request, 32768)).text();
  const data = (() => { try { return JSON.parse(text); } catch { return null; } })();
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail(400, 'Не удалось прочитать данные.');
  return data;
}

export { fail, json, value };
