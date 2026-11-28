// Render halaman HTML mandiri (window.ready + window.renderFrame(t)) jadi deretan JPEG.
// node tools/render_page.js --page projects/petrichor/index.html --out frames --duration 47.95 --fps 30 --shard 0 --shards 8 [--step 3] [--max N] [--only 1,5,9]
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const page_ = arg('page', 'projects/petrichor/index.html'), outDir = arg('out', 'frames');
const fps = +arg('fps', 30), dur = +arg('duration', 47.95), shard = +arg('shard', 0), shards = +arg('shards', 1);
const step = +arg('step', 1), maxN = +arg('max', 0), only = arg('only', ''), W = +arg('w', 720), H = +arg('h', 1280);
const root = path.resolve(__dirname, '..');
const mime = { '.html': 'text/html', '.json': 'application/json', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.wav': 'audio/wav' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { console.log('[404]', req.url); res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': mime[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const t0 = Date.now(), since = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
  page.on('pageerror', e => console.error('PAGEERROR', e.message));
  page.on('console', m => { const t = m.text(); if (!/GPU stall|ReadPixels|Download the/i.test(t)) console.log(`[page ${since()}]`, m.type(), t.slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/${page_}`);
  await page.waitForFunction('window.__ready === true || window.__error', null, { timeout: 600000, polling: 500 });
  const err = await page.evaluate('window.__error'); if (err) { console.error('GAGAL INIT:', err); process.exit(1); }
  fs.mkdirSync(outDir, { recursive: true });
  const total = Math.ceil(dur * fps / step);
  const list = only ? only.split(',').map(Number) : Array.from({ length: total }, (_, k) => k).filter(k => k % shards === shard);
  console.log(`siap ${since()} | ${list.length} frame, shard ${shard}/${shards}`);
  let n = 0;
  for (const k of list) {
    if (maxN && n >= maxN) break;
    const f = path.join(outDir, String(k).padStart(6, '0') + '.jpg');
    if (fs.existsSync(f)) { n++; continue; }
    await page.evaluate(t => window.renderFrame(t), k * step / fps);
    await page.screenshot({ path: f, type: 'jpeg', quality: 93, timeout: 300000 });
    if (++n % 10 === 0) console.log(`  ${n}/${list.length} (k=${k}) ${since()}`);
  }
  console.log('selesai', n, 'frame', since()); await browser.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
