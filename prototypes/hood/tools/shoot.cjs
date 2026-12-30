// node tools/shoot.cjs OUT_DIR [ids|all] [min=870] [wx=clear] [place=all] [w=960] [h=720] [season]
// Renders looks in headless Chromium. Runs a few pages at once to stay quick.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), [out, ids = 'all', min = '870', wx = 'clear', place = 'all', w = '960', h = '720', season = ''] = process.argv.slice(2);
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', jpg: 'image/jpeg' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': types[f.split('.').pop()] || 'text/plain' }); r.end(b); }); });
srv.listen(0, async () => {
  fs.mkdirSync(out, { recursive: true }); const b = await chromium.launch(), url = `http://localhost:${srv.address().port}/index.html`;
  const src = ['scale.js', 'hollow.js', 'vista.js', 'looks.js'].map((f) => fs.readFileSync(path.join(root, f), 'utf8')).join('\n'), all = [...src.matchAll(/^    \{ (?:\.\.\.base, )?id: '(\w+)'|\.\.\.VISTA\.base, id: '(\w+)'/gm)].map((m) => m[1] || m[2]), list = ids === 'all' ? all : ids.split(','); let bad = 0;
  const work = async () => {
    const p = await b.newPage({ viewport: { width: +w, height: +h } }); let cur = ''; const err = new Set(); p.on('pageerror', (e) => err.add(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load|CORS|ERR_/.test(m.text())) err.add(m.text().slice(0, 1500)); });
    await p.goto(url + (/^trainsetxl$/.test(ids) ? '#shots' : '#old'), { waitUntil: 'load' });
    while (list.length) {
      cur = list.shift(); const t0 = Date.now();
      try {
        const data = await p.evaluate(async ([id, min, wx, place, season, id2, angle]) => { const H = window.__hood; H.st.wx = wx; H.st.season = season || null; H.clockTo(min); if (id2) H.st.summon = { yeti: 1, bigfoot: 1, nessie: 1, ufo: 1 }; await H.wear(id, 0); const bk = SIM.CRYPTIDS.findIndex((c) => c.id === place); if (bk >= 0) { const c = SIM.cryptid(bk, Date.now() + H.st.off); Object.assign(H.goal, { cx: c.x, cz: c.z, view: place === 'ufo' ? 34 : 11 }); } else if (/^in:/.test(place)) { const w = H.st.worlds[0], q = place.split(':')[1].replace(/_/g, ' '), i = /^\d+$/.test(q) ? +q : w.town.findIndex((b) => b.n.startsWith(q)); H.enter(i); if (place.split(':')[2]) H.goal.view = +place.split(':')[2]; } else if (/^(train|party|light):/.test(place)) { const w = H.st.worlds[0], v = +place.split(':')[1]; const q = place[0] === 't' ? (() => { const p = w.rail.pose(w.rail.train(+place.split(':')[2] || 0, Date.now() + H.st.off).d - 0.25); return [p[0], p[2]]; })() : w[place.split(':')[0]]; Object.assign(H.goal, { cx: q[0], cz: q[1], view: v }); } else if (place !== 'all') { const [x, z, v] = SIM.P[place] ? [SIM.P[place].x, SIM.P[place].z, 13] : place.split(':').map(Number).map((v, i) => (i === 0 ? MAP.fx(v) : i === 1 ? MAP.fz(v) : v)); Object.assign(H.goal, { cx: x, cz: z, view: v }); } else if (H.goal.view < 40) Object.assign(H.goal, { cx: MAP.H, cz: MAP.H, view: 100 * MAP.N / 168 }); const [az, pt] = angle.split(',').map(Number); Object.assign(H.goal, { az, pitch: pt }); H.tick(performance.now(), true); if (/^in:/.test(place)) H.tick(performance.now(), true); const im = document.getElementById('map'); return im.toDataURL('image/jpeg', 0.86); }, [cur, +min, wx, place, season, !!process.env.BEASTS, process.env.ANGLE || '0.62,0.6']);
        fs.writeFileSync(path.join(out, cur + '.jpg'), Buffer.from(data.split(',')[1], 'base64'));
      } catch (e) { err.add(e.message.slice(0, 600)); }
      console.log(cur, ((Date.now() - t0) / 1000).toFixed(1) + 's', err.size ? 'ERRORS ' + [...err].join('\n') : 'ok'); bad += err.size; err.clear();
    }
  };
  await Promise.all([work(), work(), work()]); await b.close(); srv.close(); process.exitCode = bad ? 1 : 0;
});
