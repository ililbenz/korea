// Build the site: content/ → dist/
//   node src/build.mjs           build once (fails on content errors)
//   node src/build.mjs --serve   build, serve on :4321, rebuild on change
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIST = path.join(ROOT, 'dist');

async function build() {
  const t0 = Date.now();
  // fresh imports so edits to src/ are picked up in --serve mode
  const { load } = await import(`./load.mjs?t=${t0}`);
  const { render } = await import(`./render.mjs?t=${t0}`);
  const model = load();
  const css = fs.readFileSync(path.join(ROOT, 'src/style.css'), 'utf8');
  const js = fs.readFileSync(path.join(ROOT, 'src/client.js'), 'utf8');
  const builtAt = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jerusalem' }).format(new Date());
  const html = render(model, { css, js, builtAt });

  fs.rmSync(DIST, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'public'), DIST, { recursive: true });
  fs.writeFileSync(path.join(DIST, 'index.html'), html);

  const { totals, days, bookings, timeline } = model;
  console.log(`✓ נבנה ב-${Date.now() - t0}ms · ${days.length} ימים · ${bookings.length} הזמנות · ${timeline.length} תאריכים בלוח · נעול ₪${totals.locked.toLocaleString()} · צפי ₪${totals.forecast.toLocaleString()}`);
}

async function safeBuild() {
  try { await build(); return true; } catch (e) { console.error('\n✗ ' + (e.contentErrors ? e.message : e.stack) + '\n'); return false; }
}

if (process.argv.includes('--serve')) {
  safeBuild();
  let timer;
  for (const dir of ['content', 'src', 'public'])
    fs.watch(path.join(ROOT, dir), { recursive: true }, () => { clearTimeout(timer); timer = setTimeout(safeBuild, 150); });
  const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
  const port = Number(process.env.PORT) || 4321;
  http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') p = '/index.html';
    let f = path.join(DIST, p);
    if (!path.extname(f) && fs.existsSync(f + '.html')) f += '.html';
    if (!f.startsWith(DIST) || !fs.existsSync(f)) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  }).listen(port, () => console.log(`→ http://localhost:${port}`));
} else if (!(await safeBuild())) process.exit(1);
