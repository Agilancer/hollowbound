// The level editor's server: serves the repository as `python3 -m http.server` does, and lets the editor's Save write
// src/data/edits.js (nothing else). Listens on this machine only.
//   node tools/editor_server.mjs [port]        then open http://localhost:8200/editor.html  (PORT=... works too)
import { createServer } from 'node:http';
import { readFile, writeFile, stat, rename } from 'node:fs/promises';
import { join, normalize, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = normalize(join(fileURLToPath(import.meta.url), '..', '..'));
const EDITS = join(ROOT, 'src', 'data', 'edits.js');
const PORT = +(process.argv[2] || process.env.PORT || 8200);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.glb': 'model/gltf-binary',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json' };

/** What the editor sends must be an edits.js: the one export, plain data after it. */
function valid(text) {
  if (text.length > 20 * 1024 * 1024) return 'too large';
  const i = text.indexOf('export const EDITS = '); if (i < 0) return 'not an edits.js (no "export const EDITS = ")';
  const body = text.slice(i + 'export const EDITS = '.length).trim().replace(/;\s*$/, '');
  try { const o = JSON.parse(body); if (!o || typeof o !== 'object' || Array.isArray(o)) return 'EDITS is not an object'; } catch (e) { return 'EDITS is not plain data: ' + e.message; }
  if (/^\s*(import|export (?!const EDITS))/m.test(text.slice(0, i))) return 'unexpected code before EDITS';
  return null;
}

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'), path = decodeURIComponent(url.pathname);
  try {
    if (path.endsWith('/__editor/ping')) { res.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' }); return res.end('hollowbound editor server'); }
    if (path.endsWith('/__editor/edits')) {
      if (req.method !== 'PUT' && req.method !== 'POST') { res.writeHead(405); return res.end('PUT the file'); }
      const chunks = []; for await (const c of req) chunks.push(c); const text = Buffer.concat(chunks).toString('utf8');
      const bad = valid(text); if (bad) { res.writeHead(400, { 'content-type': 'text/plain' }); return res.end(bad); }
      await writeFile(EDITS + '.tmp', text); await rename(EDITS + '.tmp', EDITS);
      console.log(new Date().toLocaleTimeString(), 'saved src/data/edits.js', text.length, 'bytes');
      res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok');
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    let file = normalize(join(ROOT, path)); if (file !== ROOT && !file.startsWith(ROOT + sep)) { res.writeHead(403); return res.end(); }
    let st = await stat(file).catch(() => null); if (st && st.isDirectory()) { file = join(file, 'index.html'); st = await stat(file).catch(() => null); }
    if (!st) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('not found'); }
    res.writeHead(200, { 'content-type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream', 'content-length': st.size, 'cache-control': 'no-store' });
    if (req.method === 'HEAD') return res.end();
    res.end(await readFile(file));
  } catch (e) { console.error(e); res.writeHead(500); res.end(String(e.message || e)); }
}).listen(PORT, '127.0.0.1', () => console.log(`Hollowbound editor: http://localhost:${PORT}/editor.html  (Save writes src/data/edits.js; Ctrl+C to stop)`));
