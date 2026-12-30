// node tools/bake_visitors.cjs - photograph the world's own saucer, driver and ravens for the loading screen (visitors.webp)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', (e) => { console.log(e.message); process.exitCode = 1; }); await p.setContent('<body></body>'); for (const f of ['vendor/three.min.js', 'brush.js', 'visitors.js']) await p.addScriptTag({ path: path.join(root, f) }).catch((e) => console.log(f, e.message));
  const url = await p.evaluate(() => {
    const T = THREE, C = 288, out = document.createElement('canvas'), g = out.getContext('2d'); out.width = C * 4; out.height = C * 2; const R = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); R.setSize(C, C); R.setClearColor(0, 0);
    const shot = (n, o, half, cy, tip) => { const s = new T.Scene(), c = new T.OrthographicCamera(-half, half, half, -half, 0.1, 50), k = new T.DirectionalLight('#fff3dc', 2.6); k.position.set(-3, 5, 4); s.add(k, new T.HemisphereLight('#dfeaff', '#6d6a9c', 1.7), o); c.position.set(0, cy + Math.sin(tip) * 10, Math.cos(tip) * 10); c.lookAt(0, cy, 0); R.render(s, c); g.drawImage(R.domElement, (n % 4) * C, Math.floor(n / 4) * C); s.remove(o); };
    // 0 hull, 1 dome, 2 driver, 3 driver with two fingers up; all in the same frame, so they stack
    const u = VISITORS.ufo(), d = u.userData, F = [2, 0.35, 0.3]; d.open(0, 0, 0, 0); d.hinge.visible = false; d.seat.visible = false; shot(0, u, ...F); d.hinge.visible = true; for (const c of u.children) if (c !== d.hinge) c.visible = false; shot(1, u, ...F); shot(2, VISITORS.card(0, 1.45), 2, 0.35, 0); shot(3, VISITORS.card(1, 1.45), 2, 0.35, 0);
    const [m] = BRUSH.sheet([2, 3].map((f) => BRUSH.beast('raven', 1, f, 'winter')), 1, 256); [0, 1].forEach((k) => { const q = new T.PlaneGeometry(1.8, 1.8), a = q.attributes.uv; for (let i = 0; i < 4; i++) a.setX(i, (a.getX(i) + k) / 8); q.translate(0, 0.74, 0); shot(4 + k, new T.Mesh(q, new T.MeshBasicMaterial({ map: m, alphaTest: 0.42 })), 0.9, 0.62, 0); });
    return out.toDataURL('image/webp', 0.9);
  }); const buf = Buffer.from(url.split(',')[1], 'base64'); fs.writeFileSync(path.join(root, 'visitors.webp'), buf); console.log('visitors.webp', buf.length); await b.close();
})();
