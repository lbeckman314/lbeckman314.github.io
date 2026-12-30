// node tools/test_zoom.cjs [FROM TO] [FOLDER] - zoom from inside a pub to the whole mountain in 0.6% steps, small enough that motion can't hide a pop, on a frozen clock; nothing may jump
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert'); const ty = { html: 'text/html', js: 'text/javascript', css: 'text/css' }, A = +process.argv[2] || 0.3, B = +process.argv[3] || 70, root = process.argv[4] || path.join(__dirname, '..');
const s = http.createServer((q, r) => fs.readFile(path.join(root, q.url === '/' ? 'index.html' : q.url.split('?')[0]), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': ty[q.url.split('.').pop()] || 'text/html' }); r.end(d); }));
s.listen(0, async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 200, height: 150 } }); await p.route(/googleapis|open-meteo/, (r) => r.abort()); await p.goto(`http://localhost:${s.address().port}/#shots`);
  const r = await p.evaluate(async ([A, B]) => {
    const T0 = Date.parse('2026-12-30T21:30:00Z'); Date.now = () => T0; let ms = 1e5; performance.now = () => ms; const H = __hood; H.st.wx = 'clear'; H.st.labels = false; await H.wear('trainsetxl', 0); const w = H.st.worlds[0], b = w.town.find((q) => q.n === 'Mount Hood Brewery'), cv = document.getElementById('map'), gl = cv.getContext('webgl2'), W = cv.width, Q = cv.height, o = []; let last = null;
    const pic = (v) => { Object.assign(H.goal, { cx: b.x, cz: b.z, view: v, az: 0.62, pitch: 0.7 }); H.tick(ms, true); const a = new Uint8Array(W * Q * 4); gl.readPixels(0, 0, W, Q, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
    for (let i = 0; i < 45; i++) pic(A); /* let the roof finish lifting before measuring */ for (let v = A; v < B; v *= 1.006) { const a = pic(v); if (last) { let d = 0; for (let i = 0; i < a.length; i += 4) d += Math.abs(a[i] - last[i]) + Math.abs(a[i + 1] - last[i + 1]) + Math.abs(a[i + 2] - last[i + 2]); o.push([v, d / (W * Q * 3)]); } last = a; } return o;
  }, [A, B]);
  const j = r.map(([v, d], i) => { const near = r.slice(Math.max(0, i - 5), i + 6).map((q) => q[1]).sort((a, b) => a - b); return [v, d / near[near.length >> 1], d]; }).sort((a, b) => b[1] - a[1]);
  console.log(r.length, 'steps. Biggest jumps, as a multiple of the steps around them:', j.slice(0, 6).map((q) => `×${q[1].toFixed(2)} at ${q[0].toFixed(2)}`).join(', ')); await b.close(); s.close(); if (!process.argv[4]) { assert(j[0][1] < 1.6, 'something pops at ' + j[0][0].toFixed(2)); console.log('zoom ok'); }
});
