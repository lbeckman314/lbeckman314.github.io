// node tools/test_touch.cjs two|one - real two-finger input on a phone-sized page: tip, pinch, twist, throw
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), ty = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => fs.readFile(path.join(root, q.url === '/' ? 'index.html' : q.url.split('?')[0]), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': ty[q.url.split('.').pop()] || 'text/html' }); r.end(b); }));
srv.listen(0, async () => {
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 390, height: 720 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), p = await c.newPage(), errs = []; p.on('console', (m) => m.type() === 'error' && /shader|GL_|WebGL/i.test(m.text()) && errs.push(m.text().slice(0, 300))); p.on('pageerror', (e) => errs.push(e.message)); p.setDefaultTimeout(25000);
  try {
    await p.route(/open-meteo|weather\.gov|googleapis/, (r) => r.abort()); await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction('window.__hood && __hood.st.worlds[0] && __hood.st.worlds[0].crowd');
    const cdp = await c.newCDPSession(p), T0 = Date.now() / 1000; let clock = 0; const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, timestamp: T0 + (clock += 0.016), touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    const goal = () => p.evaluate(() => { const g = __hood.goal; return { cx: g.cx, cz: g.cz, view: g.view, az: g.az, pitch: g.pitch }; }), reset = () => p.evaluate(() => { __hood.st.follow = -1; Object.assign(__hood.goal, { cx: 20, cz: 47, view: 0.8, az: 0.6, pitch: 0.7 }); Object.assign(__hood.cam, __hood.goal); });
    const move = async (f, n = 8) => { await send('touchStart', f(0)); for (let i = 1; i <= n; i++) await send('touchMove', f(i / n)); const g = await goal(); await send('touchEnd', []); return g; };
    const near = (a, b, d, what) => assert(Math.abs(a - b) < d, `${what} moved from ${b} to ${a}`);
    await reset(); let a = await goal(), z;
    if (process.argv[2] !== 'one') {
    z = await move((t) => [[140, 420 - t * 120], [250, 420 - t * 120]]); assert(Math.abs(z.pitch - a.pitch) > 0.15, 'two fingers up did not tip: ' + z.pitch); near(z.view, a.view, a.view * 0.05, 'zoom while tipping'); near(z.az, a.az, 0.05, 'turn while tipping'); console.log('tip up', a.pitch.toFixed(2), '->', z.pitch.toFixed(2)); const up = Math.sign(z.pitch - a.pitch);
    await reset(); z = await move((t) => [[140, 300 + t * 120], [250, 300 + t * 120]]); assert(Math.sign(z.pitch - a.pitch) === -up, 'two fingers down did not tip back'); console.log('tip down', z.pitch.toFixed(2));
    await reset(); z = await move((t) => [[170 - t * 80, 400], [220 + t * 80, 400]]); assert(z.view < a.view * 0.5, 'spreading did not zoom in ' + z.view); near(z.pitch, a.pitch, 0.05, 'tip while pinching'); console.log('spread', a.view, '->', z.view.toFixed(2));
    await reset(); z = await move((t) => [[195, 400 - 30 - (1 - t) * 90], [195, 400 + 30 + (1 - t) * 90]]); assert(z.view > a.view * 1.5, 'pinching did not zoom out ' + z.view); near(z.pitch, a.pitch, 0.05, 'tip while pinching upright'); console.log('pinch', z.view.toFixed(2));
    await reset(); z = await move((t) => [[195 - 90 * Math.cos(t), 400 - 90 * Math.sin(t)], [195 + 90 * Math.cos(t), 400 + 90 * Math.sin(t)]], 12); assert(Math.abs(z.az - a.az) > 0.5, 'twist did not turn ' + z.az); console.log('twist', a.az, '->', z.az.toFixed(2));
    } if (process.argv[2] !== 'two') {
    await reset(); z = await move((t) => [[195, 520 - t * 200]], 9); const lift = Math.hypot(z.cx - a.cx, z.cz - a.cz); await p.waitForTimeout(3500); const e = await goal(), far = Math.hypot(e.cx - a.cx, e.cz - a.cz); assert(far > lift * 1.4, `no throw: ${lift} then ${far}`); console.log('one swipe: finger', lift.toFixed(2), 'then coasts to', far.toFixed(2));
    await reset(); await move((t) => [[195, 520 - t * 200]], 9); await send('touchStart', [[195, 400]]); const s0 = await goal(); await p.waitForTimeout(600); const s1 = await goal(); await send('touchEnd', []); near(s1.cx, s0.cx, 0.02, 'map held still by a finger');
    console.log('a finger stops it');
    }
  } catch (e) { errs.push(e.message); }
  console.log(errs.length ? 'FAIL ' + errs.join('\n') : 'touch ok'); await b.close(); srv.close(); process.exitCode = errs.length ? 1 : 0;
});
