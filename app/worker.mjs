import { handleApi } from './api.mjs';
import { staticPath, staticResponse } from './static.mjs';

async function siteViewer(request, env, db) {
  const identity = request.headers.get('oai-authenticated-user-id');
  const email = request.headers.get('oai-authenticated-user-email')?.trim().toLowerCase();
  if (!identity || !email) return null;
  const id = `sites:${identity}`;
  const fullName = request.headers.get('oai-authenticated-user-full-name');
  let name = fullName || email.split('@')[0];
  if (fullName && request.headers.get('oai-authenticated-user-full-name-encoding') === 'percent-encoded-utf-8') {
    try { name = decodeURIComponent(fullName); } catch { name = email.split('@')[0]; }
  }
  await db.run(`INSERT INTO users (id,name,email) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE
    SET name=excluded.name, email=excluded.email WHERE name!=excluded.name OR email!=excluded.email`, id, name, email);
  if (env.CATALOG_ADMIN_EMAIL?.trim().toLowerCase() === email) {
    await db.run(`UPDATE users SET role='admin' WHERE id=? AND role!='admin' AND NOT EXISTS
      (SELECT 1 FROM users WHERE role='admin')`, id);
  }
  return db.get('SELECT id,name,email,role FROM users WHERE id=?', id);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/media/')) {
      const db = {
        get: (query, ...values) => env.DB.prepare(query).bind(...values).first(),
        all: async (query, ...values) => (await env.DB.prepare(query).bind(...values).all()).results,
        run: async (query, ...values) => (await env.DB.prepare(query).bind(...values).run()).meta.changes
      };
      const media = {
        put: (id, body, type) => env.BUCKET.put(id, body, { httpMetadata: { contentType: type } }),
        async get(id) {
          const item = await env.BUCKET.get(id);
          return item && { body: item.body, type: item.httpMetadata.contentType };
        },
        delete: (id) => env.BUCKET.delete(id)
      };
      return handleApi(request, { db, media, auth: { mode: 'hosted', viewer: () => siteViewer(request, env, db) } });
    }
    const path = staticPath(url.pathname);
    const data = ['GET', 'HEAD'].includes(request.method) && packedAssets[path];
    return staticResponse(path, data && Uint8Array.from(atob(data), (character) => character.charCodeAt(0)), request.method === 'HEAD');
  }
};
