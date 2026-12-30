/* Tiny Hood app: camera, clock, gestures, panels and the compare wipe. */
{
  const S = SIM, N = S.N, $ = (i) => document.getElementById(i), byId = (i) => LOOKS.find((l) => l.id === i), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const I = { hand: 'M8 12V5a1.5 1.5 0 0 1 3 0v6-7.500a1.500 1.500 0 0 1 3 0V11V5.500a1.500 1.500 0 0 1 3 0V14c0 4-2 7-6 7-3 0-4.500-1.500-6-4l-2-3.500c-.6-1.200 1-2.200 2-1.200z', eye: 'M2 12s4-6.500 10-6.500S22 12 22 12s-4 6.500-10 6.500S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', ball: 'M15 9a5 5 0 1 0 0 .1M4 20l3-3M3 14l2-1M10 21l1-2', fire: 'M12 3c1 4 5 5.500 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .5 1.500 1 2 2 2 .5-3-1-5 1-8zM4 21h16', man: 'M12 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 9a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM12 13v.01M12 17v.01', lamp: 'M8 4h8l1.500 11h-11zM9 19h6M12 15v4', l: 'M15 5l-7 7 7 7', r: 'M9 5l7 7-7 7', heart: 'M12 20S4 15 4 9a4 4 0 0 1 8-1.500A4 4 0 0 1 20 9c0 6-8 11-8 11z', cmp: 'M12 3v18M4 6h5v12H4zM15 6h5v12h-5z', x: 'M6 6l12 12M18 6L6 18', lr: 'M8 7l-5 5 5 5M16 7l5 5-5 5', tl: 'M4 5v5h5M4.500 10a8 8 0 1 1-.5 5', tr: 'M20 5v5h-5M19.500 10a8 8 0 1 0 .5 5', tilt: 'M3 18h18M5 18L17 7M12 18a7 7 0 0 0-2-5', shake: 'M7 14a6 6 0 1 1 10 0zM6 18h12M2 7v5M22 7v5' };
  const svg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[k]}"/></svg>`;
  for (const [i, k] of [['prev', 'l'], ['next', 'r'], ['love', 'heart'], ['cmp', 'cmp'], ['cardX', 'x'], ['panelX', 'x'], ['wipeGrip', 'lr'], ['shake', 'shake'], ['tl', 'tl'], ['tr', 'tr'], ['tilt', 'tilt']]) $(i).innerHTML = svg(k);
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('tinyhood-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('tinyhood-' + k, JSON.stringify(v)); } catch { /* private mode */ } } };

  let R; try { R = new THREE.WebGLRenderer({ canvas: $('map'), antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: /shots/.test(location.hash) }); } catch { $('fail').hidden = false; }
  const small = matchMedia('(pointer: coarse)').matches || innerWidth < 700, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const st = { looks: [null, null], worlds: [null, null], side: 0, cmp: false, wipe: 0.5, off: 0, wx: 'real', season: null, tool: 'eye', follow: -1, sel: -1, held: -1, shake: -9, labels: true, summon: {}, tweaks: store.get('tweaks', {}), picks: store.get('picks', {}), objs: store.get('objs', []) };
  const cam = { cx: 82, cz: 86, view: 74, az: 0.62, pitch: 0.6 }, goal = { ...cam }, moved = new Map(), say = new Map();
  let W = innerWidth, H = innerHeight, live = null, frame = 0, hush = 0;
  const fit = () => (W / H < 1 ? 78 : 76 * Math.max(1, 1.5 / (W / H))), nowT = () => Date.now() + st.off, seasonAt = (t) => st.season || S.seasonOf(t);

  if (R) { R.outputColorSpace = THREE.LinearSRGBColorSpace; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.shadowMap.autoUpdate = false; R.autoClear = false; }
  let quality = 1, slow = 0; // drops when frames run long, so older phones stay smooth
  const dpr = () => Math.min(devicePixelRatio || 1, small ? 1.6 : 2) * quality;
  function size() { W = innerWidth; H = innerHeight; if (R) { R.setPixelRatio(dpr()); R.setSize(W, H, false); } }
  addEventListener('resize', size); size(); goal.view = cam.view = fit();

  // ---- weather and light ----
  async function fetchLive() {
    try {
      const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=45.331&longitude=-121.711&hourly=temperature_2m,precipitation,snowfall,cloud_cover,wind_speed_10m,wind_direction_10m,weather_code&forecast_days=3&timeformat=unixtime&wind_speed_unit=mph&temperature_unit=fahrenheit'), w = (await r.json()).hourly;
      live = { t0: w.time[0], temp: w.temperature_2m, precip: w.precipitation, snow: w.snowfall, cloud: w.cloud_cover, wind: w.wind_speed_10m, dir: w.wind_direction_10m, code: w.weather_code };
    } catch { live = null; }
    source();
  }
  function source() {
    const baked = new Date(HOOD.wx.baked * 1000).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'America/Los_Angeles' });
    $('src').textContent = (live ? 'Weather is live from Open-Meteo.' : `Weather is the hourly Timberline forecast saved on ${baked}, from Open-Meteo; this page can’t reach the live feed.`) + ' Elevation: USGS and partners via AWS Terrain Tiles. Land cover in the 10 m looks: © ESA WorldCover project 2021, contains modified Copernicus Sentinel data. Lifts, runs, roads and trails: © OpenStreetMap contributors. The residents and shops are invented.';
  }
  function wxAt(t) {
    const w = (live && S.weather(t, live)) || S.weather(t) || { temp: { winter: 27, spring: 38, summer: 62, autumn: 45 }[seasonAt(t)], precip: 0, snow: 0, cloud: 0.3, wind: 8, none: true };
    if (st.wx === 'clear') return { ...w, snow: 0, precip: 0, cloud: 0.12 }; if (st.wx === 'snow') return { ...w, snow: 1.2, precip: 1, cloud: 0.85 }; if (st.wx === 'rain') return { ...w, snow: 0, precip: 2, cloud: 0.9 }; return w;
  }
  function env(t) { const s = S.sun(t), a = s.alt * 57.3, w = wxAt(t), snow = Math.min(1, w.snow / 1.8), rain = w.snow > 0.05 ? 0 : Math.min(1, w.precip / 2); return { alt: s.alt, az: s.az, night: sm(1, -9, a), dusk: Math.max(0, 1 - Math.abs(a - 0.5) / 8.5), cloud: w.cloud, wind: w.wind, snow, rain, w }; }
  const wxWord = (w) => (w.snow > 0.05 ? (w.snow > 1.5 ? 'heavy snow' : 'snow') : w.precip > 0.1 ? 'rain' : w.cloud > 0.8 ? 'overcast' : w.cloud > 0.4 ? 'some cloud' : 'clear');

  // ---- looks ----
  const fonts = new Set(); function font(l) { if (!l.ui.css || fonts.has(l.ui.css)) return; fonts.add(l.ui.css); const e = document.createElement('link'); e.rel = 'stylesheet'; e.href = 'https://fonts.googleapis.com/css2?family=' + l.ui.css + '&display=swap'; document.head.append(e); }
  { const e = document.createElement('link'); e.rel = 'stylesheet'; e.href = 'https://fonts.googleapis.com/css2?family=Nunito+Sans:wght@400;600;800&display=swap'; document.head.append(e); }
  function build(side) { if (!R) return; if (st.worlds[side]) st.worlds[side].dispose(); const l = byId(st.looks[side]); st.worlds[side] = new (l.vista ? VISTA.Vista : WORLD.World)(l, st.tweaks[l.id], seasonAt(nowT()), small); st.worlds[side].built = seasonAt(nowT()); R.renderLists.dispose(); }
  let asked = [0, 0];
  async function wear(id, side = st.side) {
    const me = ++asked[side], l = byId(id); if (l.vista && !VISTA.ready) { $('gossip').textContent = 'Unfolding the big map, 1.7 MB…'; hush = 1e9; try { await VISTA.load(); } catch { $('gossip').textContent = 'The big map didn’t load. Check the connection and try again.'; hush = performance.now() / 1000 + 8; if (!st.worlds[0]) wear('storybook', 0); return; } hush = 0; if (me !== asked[side] || (side && !st.cmp)) return; }
    st.looks[side] = id; build(side); goal.view = Math.max(goal.view, minView()); dress(); if (side === 0 && !/shots/.test(location.hash)) history.replaceState(null, '', '#' + id); }
  function dress() {
    const l = byId(st.looks[st.side]), r = document.documentElement.style; font(l); r.setProperty('--paper', l.ui.paper); r.setProperty('--ink', l.ui.ink); r.setProperty('--accent', l.ui.accent); r.setProperty('--show', l.ui.font);
    $('lName').textContent = l.name; $('lBlurb').textContent = l.blurb; $('love').setAttribute('aria-pressed', !!st.picks[l.id]); $('shake').hidden = !st.looks.some((q, i) => q && (i === 0 || st.cmp) && byId(q).shake); const t = st.tweaks[l.id] || {}; $('ex').value = t.ex || 1; $('folk').value = t.folk || 1; $('trees').value = t.trees ?? 1; $('snow').value = t.snow ?? 1; $('cmp').setAttribute('aria-pressed', st.cmp); $('wipe').hidden = !st.cmp; if (st.cmp) for (const [i, b] of [$('sideA'), $('sideB')].entries()) { b.textContent = byId(st.looks[i]).name; b.setAttribute('aria-pressed', st.side === i); }
  }
  const minView = () => Math.max(...st.looks.map((q, i) => (q && (!i || st.cmp) ? byId(q).minView || 4.5 : 0))), minPitch = () => Math.max(...st.looks.map((q, i) => (q && (!i || st.cmp) ? byId(q).minPitch || 0.25 : 0))), big = () => !!(st.looks[0] && byId(st.looks[0]).vista);
  $('tl').onclick = () => { goal.az -= Math.PI / 4; }; $('tr').onclick = () => { goal.az += Math.PI / 4; }; $('tilt').onclick = () => { const p = [0.6, big() ? 0.24 : 0.36, 1.2], i = p.findIndex((q) => Math.abs(q - goal.pitch) < 0.07); goal.pitch = p[(i + 1) % 3]; };
  const step = (d) => wear(LOOKS[(LOOKS.findIndex((l) => l.id === st.looks[st.side]) + d + LOOKS.length) % LOOKS.length].id);
  $('prev').onclick = () => step(-1); $('next').onclick = () => step(1); $('lookName').onclick = $('all').onclick = () => sheet(true);
  const love = (id) => { st.picks[id] = !st.picks[id]; if (!st.picks[id]) delete st.picks[id]; store.set('picks', st.picks); dress(); }; $('love').onclick = () => love(st.looks[st.side]);
  $('shake').onclick = () => { st.shake = performance.now() / 1000; chime(2); };
  $('cmp').onclick = () => { st.cmp = !st.cmp; if (st.cmp) { st.side = 1; const i = LOOKS.findIndex((l) => l.id === st.looks[0]); if (!st.looks[1] || st.looks[1] === st.looks[0]) st.looks[1] = LOOKS[(i + 1) % LOOKS.length].id; wear(st.looks[1], 1); } else { st.side = 0; if (st.worlds[1]) st.worlds[1].dispose(); st.worlds[1] = null; dress(); } };
  { const g = $('wipeGrip'); g.onpointerdown = (e) => { g.setPointerCapture(e.pointerId); }; g.onpointermove = (e) => { if (g.hasPointerCapture(e.pointerId)) st.wipe = clamp(e.clientX / W, 0.06, 0.94); }; g.onkeydown = (e) => { if (/Left|Right/.test(e.key)) { st.wipe = clamp(st.wipe + (e.key === 'ArrowLeft' ? -0.05 : 0.05), 0.06, 0.94); e.stopPropagation(); } }; }
  $('sideA').onclick = () => { st.side = 0; dress(); }; $('sideB').onclick = () => { st.side = 1; dress(); };
  let gridUp = false;
  function sheet(on) {
    $('sheet').hidden = !on; if (!on) return; if (!gridUp) { gridUp = true; LOOKS.forEach(font); $('grid').innerHTML = LOOKS.map((l) => `<div class="cell"><button class="t" data-id="${l.id}"><img src="shots/${l.id}.jpg" alt="" loading="lazy"><b style='font-family:${l.ui.font},system-ui'>${l.name}</b><span>${l.blurb}</span></button><button class="ic" data-love="${l.id}" aria-label="Love ${l.name}">${svg('heart')}</button></div>`).join(''); }
    for (const b of $('grid').querySelectorAll('[data-love]')) b.setAttribute('aria-pressed', !!st.picks[b.dataset.love]); for (const b of $('grid').querySelectorAll('.t')) b.classList.toggle('on', b.dataset.id === st.looks[0] || (st.cmp && b.dataset.id === st.looks[1])); $('sheetX').focus({ preventScroll: true });
  }
  $('grid').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.love) { love(b.dataset.love); b.setAttribute('aria-pressed', !!st.picks[b.dataset.love]); } else { sheet(false); wear(b.dataset.id); } };
  $('sheetX').onclick = () => sheet(false);
  $('copy').onclick = async () => { const p = Object.keys(st.picks), tw = Object.entries(st.tweaks).map(([k, v]) => `${byId(k)?.name}: ${Object.entries(v).map(([a, b]) => ({ ex: 'height', folk: 'people', trees: 'trees', snow: 'snow' }[a]) + ' ×' + b).join(', ')}`), s = `Tiny Hood picks: ${p.length ? p.map((i) => byId(i)?.name).join(', ') : 'none yet'}.` + (tw.length ? ' Tweaks: ' + tw.join('; ') + '.' : ''); try { await navigator.clipboard.writeText(s); $('sheetSay').textContent = 'Copied: ' + s; } catch { $('sheetSay').textContent = s; } };

  // ---- panel ----
  const panel = (on) => { $('panel').hidden = !on; $('status').setAttribute('aria-expanded', on); }; $('status').onclick = () => panel($('panel').hidden); $('panelX').onclick = () => panel(false);
  const chips = (id, list, on, f) => { const draw = () => { $(id).innerHTML = list.map(([k, n]) => `<button class="b" data-k="${k}" aria-pressed="${on(k)}">${n}</button>`).join(''); }; $(id).onclick = (e) => { const b = e.target.closest('button'); if (b) { f(b.dataset.k); draw(); } }; draw(); };
  const fly = (x, z, v) => { st.follow = -1; if (big() && v < 40) v *= 0.42; Object.assign(goal, { cx: x, cz: z, view: v }); if (calm) Object.assign(cam, goal); };
  chips('places', [['all', 'Whole mountain'], ...Object.entries(S.P).filter(([k]) => k !== 'river').map(([k, p]) => [k, p.n.replace(/,.*/, '')])], () => false, (k) => { if (k === 'all') fly(82, 86, fit()); else fly(S.P[k].x, S.P[k].z, k === 'summit' ? 16 : 13); if (W < 700) panel(false); });
  chips('weather', [['real', 'Real'], ['clear', 'Clear'], ['snow', 'Snow'], ['rain', 'Rain']], (k) => st.wx === k, (k) => { st.wx = k; });
  chips('season', [['', 'Real'], ['winter', 'Winter'], ['spring', 'Spring'], ['summer', 'Summer'], ['autumn', 'Autumn']], (k) => (st.season || '') === k, (k) => { st.season = k || null; build(0); if (st.cmp) build(1); });
  chips('summon', S.CRYPTIDS.map((c) => [c.id, c.n.replace(/^(the|a) /, '').replace(/ the lake monster/, '')]), (k) => !!st.summon[k], (k) => { st.summon[k] = !st.summon[k]; if (st.summon[k]) { const c = beastAt(S.CRYPTIDS.findIndex((q) => q.id === k), nowT()); fly(c.x, c.z, k === 'ufo' ? 34 : 14); if (W < 700) panel(false); } });
  $('time').oninput = () => { const c = S.clock(Date.now() + st.off); st.off += (+$('time').value - c.min) * 60000; }; $('now').onclick = () => { st.off = 0; };
  for (const k of ['ex', 'folk', 'trees', 'snow']) $(k).onchange = () => { const id = st.looks[st.side], t = (st.tweaks[id] = st.tweaks[id] || {}); t[k] = +$(k).value; if (t[k] === 1) delete t[k]; if (!Object.keys(t).length) delete st.tweaks[id]; store.set('tweaks', st.tweaks); build(st.side); };
  $('labelsB').onclick = () => { st.labels = !st.labels; $('labelsB').setAttribute('aria-pressed', st.labels); };

  // ---- sound: wind and little bells, all synthesised ----
  let ac, windG; $('sound').onclick = () => { if (!ac) { ac = new AudioContext(); const b = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate), d = b.getChannelData(0); let v = 0; for (let i = 0; i < d.length; i++) { v = v * 0.98 + (Math.random() * 2 - 1) * 0.02; d[i] = v * 6; } const s = ac.createBufferSource(); s.buffer = b; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 0.07; lg.gain.value = 220; l.connect(lg).connect(f.frequency); l.start(); windG = ac.createGain(); s.connect(f).connect(windG).connect(ac.destination); s.start(); st.sound = true; } else st.sound = !st.sound; windG.gain.value = st.sound ? 0.09 : 0; $('sound').setAttribute('aria-pressed', st.sound); if (st.sound) chime(3); };
  function chime(n = 1) { if (!st.sound) return; for (let i = 0; i < n; i++) { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.11; o.type = 'triangle'; o.frequency.value = [523, 587, 659, 784, 880, 1047][Math.floor(Math.random() * 6)]; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t + 1.1); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 1.2); } }

  // ---- visitor tools ----
  const TOOLS = [['eye', 'eye', 'Meet people'], ['hand', 'hand', 'Pick someone up'], ['ball', 'ball', 'Throw a snowball'], ['fire', 'fire', 'Light a campfire'], ['snowman', 'man', 'Build a snowman'], ['lantern', 'lamp', 'Release a sky lantern']];
  const toolbar = () => { $('tools').innerHTML = TOOLS.map(([k, i, n]) => `<button data-k="${k}" aria-label="${n}" aria-pressed="${st.tool === k}">${svg(i)}</button>`).join(''); $('map').classList.toggle('act', st.tool !== 'eye'); }; toolbar();
  $('tools').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; st.tool = b.dataset.k; toolbar(); const n = $('tools').querySelector(`[data-k="${st.tool}"]`); n.classList.add('say'); setTimeout(() => n.classList.remove('say'), 1400); };
  const front = (x) => (st.cmp && st.worlds[1] && x > st.wipe * W ? st.worlds[1] : st.worlds[0]);
  function personAt(px, py, r = 26) { const w = front(px); let b = -1, bd = r * r; if (!w) return b; (w.pos || []).forEach((p, i) => { if (!p) return; const q = w.project(p[0], p[1] + 0.6 * w.zs, p[2], W, H), d = (q[0] - px) ** 2 + (q[1] - py) ** 2; if (d < bd) { bd = d; b = i; } }); return b; }
  const speak = (i, s, ms = 5000) => say.set(i, [s, performance.now() + ms]);
  const near = (x, z, n, r) => states.map((s, i) => [Math.hypot(s.x - x, s.z - z), i]).filter(([d, i]) => d < r && !states[i].inside && states[i].mode !== 'drive' && !states[i].climb).sort((a, b) => a[0] - b[0]).slice(0, n).map((q) => q[1]);
  function use(px, py) {
    const w = front(px), t = nowT(), sec = performance.now() / 1000, i = personAt(px, py); if (!w) return;
    if (st.tool === 'eye' || st.tool === 'hand') {
      for (const [id, x, y, z] of w.bpos || []) { const q = w.project(x, y, z, W, H); if (Math.hypot(q[0] - px, q[1] - py) < 40) { $('gossip').textContent = { yeti: 'The Yeti waves back. Nobody will believe you.', bigfoot: 'Bigfoot politely asks you not to post this.', nessie: 'Trilly blows a bubble at you.', ufo: 'The UFO is only here for the fondue.' }[id]; hush = sec + 7; chime(4); return; } }
      if (i >= 0) { select(i); chime(); } else { st.follow = -1; $('card').hidden = true; st.sel = -1; } return;
    }
    const g = w.pick(px, py, W, H); if (!g) return; const [x, z] = g; chime();
    if (st.tool === 'ball') { const y = w.ground(x, z), a = cam.az, r = cam.view * 0.9; st.objs.push({ k: 'ball', x, z, y, s: sec, x0: x + Math.sin(a) * r, z0: z + Math.cos(a) * r, y0: y + r * 0.35 }); const v = near(x, z, 3, 2.6 + cam.view * 0.05); setTimeout(() => v.forEach((q, n) => speak(q, n ? S.pick(['Ha! Got you!', 'I saw nothing.', 'It came from the sky…'], q, n) : S.pick(['HEY! Who threw that?!', 'Right in the hood. Great.', 'This means war.'], q, Math.floor(sec)))), 600); }
    else { const o = { k: st.tool, x, z, t, s: sec, r: cam.az }; st.objs.push(o); while (st.objs.filter((q) => q.k === o.k).length > 20) st.objs.splice(st.objs.findIndex((q) => q.k === o.k), 1); store.set('objs', st.objs.filter((q) => q.k === 'fire' || q.k === 'snowman').slice(-30).map((q) => ({ ...q, s: -9 }))); if (o.k === 'fire') { const v = near(x, z, 6, 16); v.forEach((q, n) => { const a = n / v.length * 6.28, rr = Math.min(1.3, w.zs * 1.3); moved.set(q, { x0: states[q].x, z0: states[q].z, x: x + Math.cos(a) * rr, z: z + Math.sin(a) * rr, s: sec, go: 4, until: sec + 90, mode: 'sit' }); }); if (v[0] !== undefined) setTimeout(() => speak(v[0], 'Ooh. Budge up, budge up.'), 4500); } }
  }
  function select(i) { st.sel = i; const p = S.people[i], l = S.romance(i, nowT()); $('card').hidden = false; $('cName').textContent = p.name; $('cJob').textContent = `${p.job[0].toUpperCase() + p.job.slice(1)}. ${p.trait[0].toUpperCase() + p.trait.slice(1)}. Loves ${p.love}${p.dog ? ' and one very good dog' : ''}.`; $('cPartner').hidden = !l; $('cLove').hidden = !l; if (l) { const q = S.people[l.who].name.split(' ')[0]; $('cLove').textContent = `${q} and ${p.name.split(' ')[0]}: ${l.label}, day ${l.days}.`; $('cPartner').textContent = 'Find ' + q; } card(); }
  function card() { if (st.sel < 0) return; const t = nowT(), d = S.doing(st.sel, t, seasonAt(t)); $('cDo').textContent = 'Now ' + d + '.'; const s = say.get(st.sel); $('cSay').textContent = '“' + (s ? s[0] : S.thought(st.sel, t, wxAt(t), seasonAt(t))) + '”'; $('cFollow').textContent = st.follow === st.sel ? 'Stop following' : 'Follow'; }
  $('cardX').onclick = () => { $('card').hidden = true; st.sel = st.follow = -1; }; $('cFollow').onclick = () => { if (st.follow === st.sel) st.follow = -1; else { st.follow = st.sel; goal.view = Math.min(goal.view, big() ? 4 : 12); } card(); }; $('cPartner').onclick = () => { const l = S.romance(st.sel, nowT()); select(l.who); st.follow = l.who; goal.view = Math.min(goal.view, big() ? 4 : 12); card(); };

  // ---- pointer, wheel and keys ----
  const map = $('map'), pts = new Map(); let drag = 0, lastPinch = null, down = null;
  const pan = (dx, dy) => { const w = st.worlds[0]; if (!w || !w.hh) return; const u = 2 * w.hh / H, s = Math.sin(clamp(cam.pitch + w.look.pitch - 0.6, 0.2, 1.5)), a = cam.az + (w.look.azFix || 0), rx = Math.cos(a), rz = -Math.sin(a), fx = -Math.sin(a), fz = -Math.cos(a), x = -dx * u, y = dy * u / s; goal.cx = clamp(goal.cx + rx * x + fx * y, 2, N - 2); goal.cz = clamp(goal.cz + rz * x + fz * y, 2, N - 2); cam.cx = goal.cx; cam.cz = goal.cz; };
  const zoom = (f) => { goal.view = clamp(goal.view * f, minView(), fit() * 1.35); };
  map.onpointerdown = (e) => { map.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); drag = 0; down = [e.clientX, e.clientY]; lastPinch = null; if (st.tool === 'hand' && pts.size === 1) { const i = personAt(e.clientX, e.clientY, 34); if (i >= 0 && states[i].mode !== 'drive') { st.held = i; moved.delete(i); st.hx = states[i].x; st.hz = states[i].z; speak(i, S.pick(['Oh! Oh no. Oh, this is quite nice.', 'Put me down! …Slower.', 'I can see my house!'], i, frame)); } } };
  map.onpointermove = (e) => { const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]); drag = Math.max(drag, Math.hypot(e.clientX - down[0], e.clientY - down[1]));
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), an = Math.atan2(a[1] - b[1], a[0] - b[0]); if (lastPinch) { zoom(lastPinch[0] / d); cam.view = goal.view; let q = an - lastPinch[1]; if (q > Math.PI) q -= 6.2832; if (q < -Math.PI) q += 6.2832; goal.az = cam.az = cam.az + q; } lastPinch = [d, an]; pan(dx / 2, dy / 2); drag = 99; return; }
    if (st.held >= 0) { const g = front(e.clientX).pick(e.clientX, e.clientY + 18, W, H); if (g) { st.hx = g[0]; st.hz = g[1]; } return; }
    if (e.shiftKey || e.buttons === 2) { goal.az = cam.az = cam.az - dx * 0.006; goal.pitch = cam.pitch = clamp(cam.pitch + dy * 0.004, minPitch(), 1.35); return; }
    if (drag > 5) { st.follow = -1; pan(dx, dy); } };
  const up = (e) => { if (!pts.delete(e.pointerId)) return; lastPinch = null; if (st.held >= 0) { const i = st.held; st.held = -1; if (drag > 5) { moved.set(i, { x0: st.hx, z0: st.hz, x: st.hx, z: st.hz, s: performance.now() / 1000, go: 0.01, until: performance.now() / 1000 + 20, mode: 'stand' }); speak(i, S.pick(['Well. I live here now.', 'I had somewhere to be, you know.', 'Again! Again!'], i, frame)); } else use(e.clientX, e.clientY); return; } if (drag <= 6 && e.type === 'pointerup' && pts.size === 0) use(e.clientX, e.clientY); };
  map.onpointerup = up; map.onpointercancel = up; map.oncontextmenu = (e) => e.preventDefault(); map.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY, -80, 80) * 0.0032)); }, { passive: false });
  addEventListener('keydown', (e) => { if (/INPUT/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key; if (k === 'Escape') { if (!$('sheet').hidden) sheet(false); else { panel(false); $('cardX').click(); } } if (!$('sheet').hidden) return; const s = 40; if (k === 'ArrowLeft') step(-1); if (k === 'ArrowRight') step(1); if (k === 'a') pan(s, 0); if (k === 'd') pan(-s, 0); if (k === 'w') pan(0, s); if (k === 's') pan(0, -s); if (k === 'q') goal.az -= 0.3927; if (k === 'e') goal.az += 0.3927; if (k === '+' || k === '=') zoom(0.8); if (k === '-') zoom(1.25); if (k === 'c') $('cmp').click(); });

  // ---- labels ----
  const LB = Object.entries(S.P).filter(([k]) => k !== 'river' && k !== 'cloudcap').map(([k, p]) => { const b = document.createElement('button'); b.textContent = p.n; b.onclick = () => fly(p.x, p.z, 13); $('labels').append(b); return { b, p, main: ['lodge', 'summit', 'govy', 'trillium', 'meadows'].includes(k) }; }), bubble = [0, 1, 2].map(() => { const i = document.createElement('i'); i.hidden = true; $('labels').append(i); return i; });
  function labels() {
    if (!st.worlds[0]) return; // the big map is still arriving
    const now = performance.now(); for (const l of LB) { const w = st.worlds[st.cmp && st.worlds[1] && l.x > st.wipe * W ? 1 : 0], show = st.labels && (l.main || cam.view < 45) && w.mask(l.p.x, l.p.z); let q; if (show) q = w.project(l.p.x, w.ground(l.p.x, l.p.z) + (l.p.n[0] === 'S' && l.p.n[1] === 'u' ? 2 : 4) * (w.look.unit || 1), l.p.z - 2 * (w.look.unit || 1), W, H); const ok = show && q[2] < 1 && q[0] > -60 && q[0] < W + 60 && q[1] > 20 && q[1] < H - 90; l.b.hidden = !ok; if (ok) { l.x = q[0]; l.b.style.transform = `translate(${q[0]}px,${q[1]}px) translate(-50%,-150%)`; } }
    let n = 0; for (const [i, [s, u]] of say) { if (u < now) { say.delete(i); continue; } if (n > 2) continue; const w = st.worlds[0], p = w.pos && w.pos[i]; if (!p) continue; const q = w.project(p[0], p[1] + 1.6 * w.zs, p[2], W, H), e = bubble[n++]; e.hidden = false; if (e.textContent !== s) e.textContent = s; e.style.transform = `translate(${clamp(q[0], 4, W - 214)}px,${q[1]}px) translateY(-100%)`; } for (; n < 3; n++) bubble[n].hidden = true;
  }

  // ---- the loop ----
  let states = [], last = 0, gos = null, lastSlow = 0;
  const beastAt = (k, t) => { const c = S.cryptid(k, t); return st.summon[c.id] ? { ...c, on: true } : c; };
  const shots = /shots/.test(location.hash); // captures drive the clock by hand
  function tick(ms, force) {
    if (shots && !force) return; if (!force) requestAnimationFrame(tick); if (!R || (!force && (ms - last < 31 || document.hidden || !$('sheet').hidden))) return; const dt = Math.min(0.1, (ms - last) / 1000 || 0.03); if (!force && frame > 20) { slow = slow * 0.95 + (ms - last) * 0.05; if (slow > 52 && quality > 0.5 && frame % 40 === 0) { quality -= 0.15; slow = 34; size(); } } last = ms; frame++;
    const t = nowT(), sec = performance.now() / 1000, se = seasonAt(t), e = env(t);
    states = S.people.map((_, i) => S.where(i, t, se));
    for (const [i, m] of moved) { const s = states[i], a = sec - m.s, back = sec - m.until; if (back > 6) { moved.delete(i); continue; } const go = Math.min(1, a / m.go), b = clamp(back / 6, 0, 1); states[i] = { ...s, x: m.x0 + (m.x - m.x0) * go + (s.x - m.x) * b, z: m.z0 + (m.z - m.z0) * go + (s.z - m.z) * b, up: 0, inside: b >= 1 && s.inside, mode: go < 1 || b > 0 ? 'walk' : m.mode, act: m.mode === 'sit' ? 'fire' : 'visit', dir: b > 0 ? Math.atan2(s.x - m.x, s.z - m.z) : s.dir, heart: false, climb: false }; }
    if (st.held >= 0) states[st.held] = { ...states[st.held], x: st.hx, z: st.hz, up: 0, inside: false, mode: 'stand', act: 'visit', heart: false, climb: false };
    if (st.follow >= 0) { const s = states[st.follow]; goal.cx = s.x; goal.cz = s.z; }
    const k = calm || force ? 1 : 1 - Math.exp(-dt * 5.5); for (const q in cam) cam[q] += (goal[q] - cam[q]) * k;
    st.objs = st.objs.filter((o) => (o.k === 'ball' ? sec - o.s < 1.2 : o.k === 'lantern' ? t - o.t < 15e4 && t >= o.t : true));
    const sh = sec - st.shake, f = { ...cam, t, sec: t / 1000, env: e, people: states, objs: st.objs.map((o) => ({ ...o, s: o.s + t / 1000 - sec })), beasts: S.CRYPTIDS.map((_, i) => beastAt(i, t)), held: st.held };
    const two = st.cmp && st.worlds[1]; st.worlds.forEach((w, i) => { if (!w || (i && !two)) return; w.sync = !!force; w.thrift = quality; const g = sh < 6 && w.look.shake ? { ...f, cx: f.cx + Math.sin(sec * 31) * Math.max(0, 1 - sh) * 3 } : f; w.update(g); if (w.look.shake) { w.fall.uniforms.amt.value = sh < 14 ? clamp(1.1 - sh / 16, 0.25, 1) : 0.25; } });
    R.setViewport(0, 0, W, H); const cut = Math.round(st.wipe * W); if (st.worlds[0]) st.worlds[0].render(R, 0, 0, W, H, dpr(), 0, two ? cut : W, frame % 3 === 0 || force); if (two) st.worlds[1].render(R, 0, 0, W, H, dpr(), cut, W - cut, frame % 3 === 1 || force); if (two) $('wipe').style.left = cut + 'px';
    labels();
    if (ms - lastSlow > 1000 || force) { lastSlow = ms; const c = S.clock(t), hh = Math.floor(c.min / 60), mm = String(Math.floor(c.min % 60)).padStart(2, '0'), clk = `${hh % 12 || 12}:${mm} ${hh < 12 ? 'am' : 'pm'}`; $('when').textContent = (Math.abs(st.off) < 6e4 ? 'Portland, ' : 'Pretending it’s ') + clk; $('wx').textContent = `${Math.round(e.w.temp)}°F, ${wxWord(e.w)}, ${se}`; $('tOut').textContent = clk; if (document.activeElement !== $('time')) $('time').value = Math.floor(c.min); card(); if (sec > hush) { const g = S.gossip(t, se); if (g.length) { gos = g[Math.floor(sec / 9) % Math.min(8, g.length)]; $('gossip').textContent = gos.s; } } if (st.worlds[0] && st.worlds[0].built !== se) build(0); }
  }
  $('gossip').onclick = () => { if (!gos) return; if (gos.who !== undefined) { select(gos.who); st.follow = gos.who; goal.view = big() ? 4 : 12; } else fly(gos.x, gos.z, 16); };
  const first = location.hash.slice(1); if (R && !shots) { wear(byId(first) ? first : 'bigcountry', 0); requestAnimationFrame(tick); } source(); fetchLive(); setInterval(fetchLive, 18e5);
  addEventListener('hashchange', () => { const h = location.hash.slice(1); if (byId(h) && h !== st.looks[0]) { st.side = 0; wear(h, 0); } });
  window.__hood = { st, cam, goal, moved, wear, tick, fly, use, select, build, sheet, get states() { return states; }, clockTo: (min) => { const c = S.clock(Date.now()); st.off = (min - c.min) * 60000; } };
}
