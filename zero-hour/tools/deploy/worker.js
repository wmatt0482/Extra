// ZERO HOUR static host on Cloudflare Workers.
// Files live in a SQLite-backed Durable Object and are published as immutable versions: an upload goes to a
// new version id, and "commit" switches the live pointer in one step, so visitors never see a half-deployed site.
// Deploy endpoints need the x-deploy-key header (the DEPLOY_KEY var set at deploy time).
const CHUNK = 1024 * 1024;
const TEXTUAL = /^(text\/|application\/(javascript|json|manifest\+json)|image\/svg)/;

export class AssetStore {
  constructor(ctx) {
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS files (ver TEXT, path TEXT, type TEXT, size INTEGER, etag TEXT, n INTEGER, PRIMARY KEY (ver, path));
      CREATE TABLE IF NOT EXISTS chunks (ver TEXT, path TEXT, i INTEGER, data BLOB, PRIMARY KEY (ver, path, i));
      CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);`);
  }
  current() { const r = this.sql.exec("SELECT v FROM meta WHERE k = 'current'").toArray(); return r[0]?.v || null; }

  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/__deploy/file' && req.method === 'PUT') {
      const ver = url.searchParams.get('ver'), path = url.searchParams.get('path'), type = url.searchParams.get('type') || 'application/octet-stream', etag = url.searchParams.get('etag') || '';
      if (!ver || !path) return new Response('ver and path required', { status: 400 });
      const buf = new Uint8Array(await req.arrayBuffer());
      const n = Math.max(1, Math.ceil(buf.length / CHUNK));
      this.sql.exec('DELETE FROM chunks WHERE ver = ? AND path = ?', ver, path);
      for (let i = 0; i < n; i++) this.sql.exec('INSERT INTO chunks (ver, path, i, data) VALUES (?, ?, ?, ?)', ver, path, i, buf.slice(i * CHUNK, (i + 1) * CHUNK).buffer);
      this.sql.exec('INSERT OR REPLACE INTO files (ver, path, type, size, etag, n) VALUES (?, ?, ?, ?, ?, ?)', ver, path, type, buf.length, etag, n);
      return Response.json({ ok: true, path, size: buf.length, chunks: n });
    }
    if (url.pathname === '/__deploy/commit' && req.method === 'POST') {
      const ver = url.searchParams.get('ver');
      const count = this.sql.exec('SELECT COUNT(*) AS c FROM files WHERE ver = ?', ver).one().c;
      if (!count) return new Response('no files in that version', { status: 400 });
      this.sql.exec("INSERT OR REPLACE INTO meta (k, v) VALUES ('current', ?)", ver);
      this.sql.exec('DELETE FROM chunks WHERE ver != ?', ver);
      this.sql.exec('DELETE FROM files WHERE ver != ?', ver);
      return Response.json({ ok: true, current: ver, files: count });
    }
    if (url.pathname === '/__deploy/status') {
      const ver = this.current();
      const row = ver ? this.sql.exec('SELECT COUNT(*) AS c, SUM(size) AS s FROM files WHERE ver = ?', ver).one() : { c: 0, s: 0 };
      return Response.json({ current: ver, files: row.c, bytes: row.s || 0 });
    }

    // ---- serve --------------------------------------------------------------
    const ver = this.current();
    if (!ver) return new Response('ZERO HOUR is being deployed. Try again in a minute.', { status: 503, headers: { 'retry-after': '60' } });
    let path = decodeURIComponent(url.pathname);
    if (path.endsWith('/')) path += 'index.html';
    let rows = this.sql.exec('SELECT type, size, etag, n FROM files WHERE ver = ? AND path = ?', ver, path).toArray();
    if (!rows.length && !/\.[a-z0-9]+$/i.test(path)) { path += '/index.html'; rows = this.sql.exec('SELECT type, size, etag, n FROM files WHERE ver = ? AND path = ?', ver, path).toArray(); }
    if (!rows.length) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
    const f = rows[0];
    const headers = {
      'content-type': f.type,
      'etag': `"${f.etag}"`,
      // code and pages revalidate every time (cheap 304s); media can sit in caches for an hour
      'cache-control': TEXTUAL.test(f.type) ? 'public, max-age=0, must-revalidate' : 'public, max-age=3600',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'x-zh-version': ver,
    };
    if (req.headers.get('if-none-match') === `"${f.etag}"`) return new Response(null, { status: 304, headers });
    if (req.method === 'HEAD') return new Response(null, { headers: { ...headers, 'content-length': String(f.size) } });
    const sql = this.sql; let i = 0;
    const body = new ReadableStream({
      pull(c) {
        if (i >= f.n) { c.close(); return; }
        const r = sql.exec('SELECT data FROM chunks WHERE ver = ? AND path = ? AND i = ?', ver, path, i++).toArray();
        if (!r.length) { c.error(new Error('missing chunk')); return; }
        c.enqueue(new Uint8Array(r[0].data));
      },
    });
    return new Response(body, { headers: { ...headers, 'content-length': String(f.size) } });
  }
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const store = env.STORE.get(env.STORE.idFromName('main'));
    if (url.pathname.startsWith('/__deploy/')) {
      if (!env.DEPLOY_KEY || req.headers.get('x-deploy-key') !== env.DEPLOY_KEY) return new Response('forbidden', { status: 403 });
      return store.fetch(req);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('method not allowed', { status: 405 });
    // media is cached at the edge, keyed by URL; a new deploy changes nothing for at most an hour on those
    const cacheable = req.method === 'GET' && !req.headers.get('range');
    const cache = caches.default;
    if (cacheable) { const hit = await cache.match(req); if (hit) return hit; }
    const res = await store.fetch(req);
    if (cacheable && res.status === 200 && /max-age=[1-9]/.test(res.headers.get('cache-control') || '')) ctx.waitUntil(cache.put(req, res.clone()));
    return res;
  },
};
