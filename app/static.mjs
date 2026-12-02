const MIME_TYPES = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8',
  jpg: 'image/jpeg', woff2: 'font/woff2'
};

export function staticPath(path) {
  if (path === '/' || /^\/(?:rooms\/[\w-]+|account(?:\/chat(?:\/[\w-]+)?)?|add|edit\/[\w-]+|moderation|users|signin)\/?$/.test(path)) return '/index.html';
  if (['/styles.css', '/app.js', '/icons.js'].includes(path) || /^\/images\/(?:hero|room-[1-6])\.jpg$/.test(path) || /^\/fonts\/[\w-]+\.woff2$/.test(path)) return path;
  return null;
}

export function staticResponse(path, data, head) {
  if (!data) return new Response('Страница не найдена', { status: 404 });
  const extension = path.split('.').at(-1);
  return new Response(head ? null : data, { headers: {
    'Content-Type': MIME_TYPES[extension],
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cache-Control': extension === 'html' ? 'no-cache' : 'public, max-age=3600',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' blob: data:; style-src 'self'; script-src 'self'; base-uri 'none'; form-action 'self'; object-src 'none'"
  } });
}
