/* The people you make. They take ids 240 to 263, keep a day plan like everybody else, and
 * build their own friendships, crushes and rows with the residents and with each other.
 * Everything is worked out from when they were made plus the advice you gave them, so they
 * carry on living while the page is shut. They exist on this device only.
 */
(function () {
  const S = SIM, G = SAGA, rnd = S.rnd, h32 = S.h32, BASE = 240, MAX = 24, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), PI = Math.PI;
  const TRAITS = [['Quiet', 'Outgoing'], ['Careful', 'Bold'], ['Sensible', 'Silly'], ['Blunt', 'Gentle']], LOVES = ['fresh powder', 'fondue', 'old maps', 'ravens', 'crossword puzzles', 'yodelling', 'huckleberry pie', 'long chairlift talks', 'bad sci-fi', 'knitting', 'cloud names', 'loud engines'];
  const DOES = [['just here for the winter', ''], ['ski instructor', 'skibowl'], ['lift operator', 'lodge'], ['lodge cook', 'lodge'], ['ski patroller', 'meadows'], ['doughnut engineer', 'donut'], ['brewer', 'brew'], ['bookseller', 'books'], ['mechanic', 'govy'], ['snowcat driver', 'lodge'], ['park ranger', 'trillium'], ['musician', 'govy']];
  const HOMES = [['govy', 'Government Camp'], ['lodge', 'Timberline'], ['meadows', 'Meadows'], ['skibowl', 'Skibowl']];
  let list = [], save = () => {}, W = null; const isMine = (i) => i >= BASE && i < BASE + MAX, get = (i) => (isMine(i) ? list.find((r) => r.slot === i - BASE) : null), live = () => list;
  // empty chairs until somebody sits in them, so everyone's number stays put
  for (let k = 0; k < MAX; k++) S.people.push({ i: BASE + k, name: 'Nobody', none: true, job: '', work: 'govy', home: 'govy', trait: 'shy', love: '', want: '', board: false, lark: 0.5, sporty: 0, coat: 0, hat: 0, skin: 0, dog: false, h: 1 });
  const traitWord = (r) => { const t = r.t, k = [0, 1, 2, 3].sort((a, b) => Math.abs(t[b] - 2) - Math.abs(t[a] - 2))[0]; return Math.abs(t[k] - 2) < 1 ? 'easy-going' : [['shy', 'outgoing'], ['careful', 'fearless'], ['level-headed', 'very silly'], ['blunt', 'soft-hearted']][k][t[k] > 2 ? 1 : 0]; };
  function seat() { for (let k = 0; k < MAX; k++) { const r = list.find((q) => q.slot === k), p = S.people[BASE + k]; if (!r) { Object.assign(p, { none: true, name: 'Nobody', look: undefined }); continue; } Object.assign(p, { none: false, name: r.n, look: r, job: DOES[r.does][0], work: DOES[r.does][1], home: HOMES[r.home][0], trait: traitWord(r), love: LOVES[r.love], want: ['to be remembered fondly', 'to know everybody’s name', 'to land one perfect turn', 'to be asked back'][h32(r.uid, 3) % 4], board: r.gear === 2, dog: false, temper: clamp(0.55 - (r.t[3] - 2) * 0.17 + (r.t[1] - 2) * 0.05, 0.05, 0.95), kind: r.t[3] / 4, doubt: 1 - r.t[2] / 4, skill: rnd(r.uid, 5) }); } }
  const load = (l, s) => { list = l.filter((r) => r && r.n); save = s; seat(); bonds.clear(); };
  function put(r) { if (r.slot === undefined) { const used = new Set(list.map((q) => q.slot)); let k = 0; while (used.has(k)) k++; if (k >= MAX) return -1; r.slot = k; r.uid = h32(Date.now() % 1e9, k) % 1e9; r.born = Date.now(); r.said = {}; list.push(r); } else { const i = list.findIndex((q) => q.slot === r.slot); list[i] = r; } save(list); seat(); bonds.clear(); plans.clear(); if (W) W.cast && W.cast.forget(r.slot); return BASE + r.slot; }
  function drop(i) { list = list.filter((r) => r.slot !== i - BASE); save(list); seat(); bonds.clear(); if (W) W.cast && W.cast.forget(i - BASE); }

  // ---- a day ----
  const plans = new Map();
  function plan(i, day, season) {
    const id = i + '|' + day + '|' + season; if (plans.has(id)) return plans.get(id); if (plans.size > 300) plans.clear(); const r = get(i), P = []; if (!r) { P.push({ from: 0, act: 'sleep', where: 'govy' }); plans.set(id, P); return P; }
    const p = S.people[i], q = (n) => rnd(r.uid, day, n), snow = season !== 'summer' && season !== 'autumn', add = (from, act, where, x = {}) => P.push({ from, act, where, ...x }), wake = 390 + q(1) * 70 - r.t[1] * 8, bed = 1290 + r.t[0] * 28 + q(2) * 30; add(0, 'sleep', p.home);
    const area = (k) => ['lodge', 'meadows', 'skibowl', 'lodge'][h32(r.uid, day, k) % 4], ski = (m, k) => { const a = k % 2 ? p.home === 'govy' ? 'skibowl' : p.home : area(k), L = { lodge: ['Magic Mile', 'Pucci Express', 'Jeff Flood Express', "Bruno's"], meadows: ['Mount Hood Express', 'Stadium Express', 'Daisy', 'Vista Express'], skibowl: ['Lower Bowl Chair Lift', 'Multorpor', 'Cascade'] }[a], l = L[h32(r.uid, day, k, 7) % L.length]; add(m, 'ski', a, { lift: Math.max(0, S.LIFTS.findIndex((e) => e.n === l)) }); };
    let m = wake, k = 0; const work = DOES[r.does][1] && (day % 7) > 1; if (r.gear === 5 && q(3) < 0.35) { add(110 + q(4) * 60, 'climb', 'lodge'); m = 700; } add(m, 'eat', S.pick(['donut', 'govy', 'books'], r.uid, day, 5)); m += 50;
    while (m < bed - 60) { k++; const u = q(10 + k), eve = m > 1020; if (work && m > 560 && m < 900 && k % 2) { add(m, 'work', DOES[r.does][1]); m += 130; continue; }
      if (!eve && snow && (r.gear === 1 || r.gear === 2) && u < 0.7) ski(m, k); else if (!eve && snow && r.gear === 3 && u < 0.6) add(m, 'sled', 'lodge'); else if (!eve && (r.gear === 4 || r.gear === 7) && u < 0.55) add(m, 'hike', 'trail', { trail: h32(r.uid, day, k) % S.TRAILS.length }); else if (eve && (r.gear === 6 ? u < 0.7 : u < 0.3)) add(m, 'fire', u < 0.15 ? 'lodge' : 'govy'); else if (eve && u < 0.5) add(m, 'eat', S.pick(['brew', 'pizza', 'lodge'], r.uid, day, k)); else if (eve && u < 0.62) add(m, 'film', 'cinema'); else if (u > 0.86) add(m, 'hoops', 'park'); else if (u > 0.76 && !eve) add(m, snow ? 'skate' : 'paddle', 'trillium'); else add(m, 'eat', S.pick(['donut', 'govy', 'books', 'pizza', 'lodge'], r.uid, day, k)); m += 55 + q(40 + k) * 60; }
    add(bed, 'sleep', p.home); plans.set(id, P); return P;
  }
  S.planner = plan;

  // ---- who they get to know ----
  const bonds = new Map(), key = (a, b) => (a < b ? a * 1e4 + b : b * 1e4 + a), single = []; for (let i = 0; i < 240; i++) if (!S.romance(i, 0)) single.push(i);
  /** how well two people would get on, -1 to 1 */
  function match(a, b) { const A = traitsOf(a), B = traitsOf(b); let d = 0; for (let k = 0; k < 4; k++) d += Math.abs(A[k] - B[k]); const like = S.people[a].love === S.people[b].love ? 0.35 : 0; return clamp(1 - d / 6.5 + like + (rnd(Math.min(a, b), Math.max(a, b), 9) - 0.5) * 0.7, -1, 1); }
  function traitsOf(i) { const r = get(i); return r ? r.t : [0, 1, 2, 3].map((k) => h32(i, 830 + k) % 5); }
  const circleOf = (r) => { const o = []; for (let k = 0; o.length < 7; k++) { const i = k % 2 ? h32(r.uid, k, 41) % 240 : single[h32(r.uid, k, 42) % single.length]; if (!o.includes(i)) o.push(i); } return o; };
  const heartFor = (r) => { if (!r.rom) return -1; const me = BASE + r.slot, C = [...list.filter((q) => q !== r && q.rom).map((q) => BASE + q.slot), ...circleOf(r).filter((i) => single.includes(i))]; return C.sort((a, b) => match(me, b) + (isMine(b) ? 0.25 : 0) - match(me, a) - (isMine(a) ? 0.25 : 0))[0] ?? -1; };
  const GAP = [30, 95, 240, 520, 1100, 2300, 4600, 8200];
  const first = (i) => S.people[i].name.split(' ')[0];
  function pairs() {
    if (bonds.size || !list.length) return bonds; list.forEach((r) => { const me = BASE + r.slot; circleOf(r).forEach((o, k) => add(me, o, r.born, k)); for (const q of list) if (q.slot > r.slot) add(me, BASE + q.slot, Math.max(r.born, q.born), 0.4); });
    function add(a, b, t0, k) { const A = Math.min(a, b), B = Math.max(a, b), ra = get(A), rb = get(B), sweet = (ra && heartFor(ra) === B && (!rb || heartFor(rb) === A)) || (rb && heartFor(rb) === A && (!ra || heartFor(ra) === B)), g = GAP[Math.floor(k)] || 9000; bonds.set(key(A, B), { r: { a: A, b: B, w: 0, n: 0, s: [0, 0], m: [], owe: null, grudge: null, fam: false, t0: 0, log: [], love: 0 }, n: 0, next: t0 + g * 1000 * (0.7 + rnd(A, B, 1) * 0.6), gap: g * 1.6 + 60, sweet, fit: match(A, B), wait: 0 }); }
    return bonds;
  }
  /** play every meeting that has come due */
  function advance(now) {
    for (const p of pairs().values()) while (p.next <= now) {
      const t = p.next, c = S.clock(t), r = p.r, a = r.a, b = r.b, own = get(b) || get(a), k = p.n++; p.gap = Math.min(p.gap * 1.45, 16000); p.next = t + p.gap * 1000 * (0.6 + rnd(a, b, k, 2) * 0.8);
      if (c.min > 90 && c.min < 380 && t - own.born > 36e5) continue; // asleep
      let ev = null; const say = (s, w, big = 1) => { r.w = clamp(r.w + w, -100, 100); ev = { t, a, b, s, w, big }; r.n++; r.log.push(ev); };
      if (p.sweet) { const id = `${a}-${b}-${r.love}-${p.wait}`, said = own.said || {}, advice = said[id];
        if (r.love === 0 && r.w > 14 && r.n > 2) { r.love = 1; const who = get(b) || isMine(b) ? b : a; r.crush = who; say(who === b ? '$b has started going quiet whenever $a walks in.' : '$a has started going quiet whenever $b walks in.', 6); }
        else if (r.love === 1) { if (advice === undefined && t - r.log[r.log.length - 1].t < 864e5) { p.ask = { id, t, who: r.crush, about: r.crush === a ? b : a }; p.gap = Math.min(p.gap, 600); } else if (advice === 'wait') { p.wait++; p.ask = null; say(r.crush === b ? '$b nearly told $a something, then talked about gloves instead.' : '$a nearly told $b something, then talked about gloves instead.', 4, 0); } else { p.ask = null; const yes = p.fit > -0.25 || r.w > 45, w = r.crush === b ? ['$b', '$a'] : ['$a', '$b']; if (yes) { r.love = 2; say(`${w[0]} asked ${w[1]} out. ${w[1]} said yes before the end of the question.`, 24); } else { r.love = -1; say(`${w[0]} asked ${w[1]} out. ${w[1]} was very kind about it. It was a no.`, -8); } } }
        else if (r.love === 2 && r.w > 60 && r.n > 7) { r.love = 3; say('$a told $b they love them, on the last chair of the day.', 14); }
        else if (r.love > 1 && !r.grudge && rnd(a, b, k, 3) < 0.09) { r.grudge = { w: S.pick(['a board game', 'whose turn it was to drive', 'the thermostat', 'the last cinnamon roll'], a, b, k), d: c.day }; say(`$a and $b are not speaking. It was ${r.grudge.w}.`, -22); } }
      if (!ev) { const e = c.min > 1000 ? 'fire' : ['eat', 'fire', 'shop', 'lift', 'stall'][h32(a, b, k, 4) % 5], x = G.play(r, a, b, { k: e, odd: '' }, t, c.day, k, p.fit); ev = x; }
      if (r.log.length > 40) r.log.shift(); p.last = ev;
    }
  }
  const mood = (r) => (!r || !r.n ? 'new' : r.grudge ? 'feud' : r.love > 1 ? 'love' : r.love === 1 ? 'crush' : r.w > 45 ? 'best' : r.w > 14 ? 'good' : r.w < -14 ? 'cold' : 'new');
  /** meetings on show right now: [{ a, b, t, k: seconds in, mood, ev }] */
  let sc = [], scAt = 0; function scenes(now) { if (now - scAt < 400 && now >= scAt) return sc; scAt = now; advance(now + 9000); sc = []; for (const p of bonds.values()) { const e = p.last; if (e && now - e.t < 75e3 && e.t - now < 9000 && S.clock(now).min > 1) sc.push({ a: p.r.a, b: p.r.b, t: e.t, k: (now - e.t) / 1000, ev: e, r: p.r, mood: p.r.grudge ? 'feud' : e.w < -2 ? 'cross' : p.r.love > 1 ? 'love' : p.r.love === 1 ? 'crush' : e.w > 5 ? 'laugh' : 'talk' }); } sc.sort((x, y) => y.t - x.t); const seen = new Set(); sc = sc.filter((q) => { if (seen.has(q.a) || seen.has(q.b)) return false; seen.add(q.a); seen.add(q.b); return true; }); return sc; }
  /** somebody of yours who would like a word of advice */
  const asking = () => { for (const p of bonds.values()) if (p.ask && !(get(p.ask.who) || { said: {} }).said[p.ask.id]) return p.ask; return null; };
  function advise(q, v) { const r = get(q.who); if (!r) return; r.said = r.said || {}; r.said[q.id] = v; save(list); const p = [...bonds.values()].find((e) => e.ask === q); bonds.clear(); pairs(); advance(Date.now()); const n = p && bonds.get(key(p.r.a, p.r.b)); if (n) n.next = Math.min(n.next, Date.now() + 6000); }

  // ---- where they are: like everybody else, but out on the streets a good deal more ----
  const where0 = S.where; let streets = null;
  const clear = (m) => { for (let u = 0; u < m.len; u += 0.03) { const p = S.along(m, u); if (W.town.some((b) => Math.abs(b.x - p[0]) < 1.2 && b.W.some((r) => INSIDE.inRect(r, p[0], p[1], 0.03)))) return false; } return true; };
  S.where = function (i, t, season) {
    if (!isMine(i)) return where0(i, t, season); const r = get(i); if (!r) return { act: 'sleep', seg: { act: 'sleep', where: 'govy' }, x: 1, z: 1, dir: 0, up: 0, mode: 'sleep', inside: true, idx: i };
    const o = where0(i, t, season), fresh = Date.now() - r.born < 27e5; if (!S.real || !W || (o.mode === 'drive' && !fresh)) return o; if (!streets) { const g = S.P.govy, P = CROWD.plan().streets.filter((m) => m.len > 1.2 && clear(m)); streets = P.filter((m) => m.pts.some((p) => Math.hypot(p[0] - g.x, p[1] - g.z) < 1.4)); if (!streets.length) streets = P; }
    const town = ['govy', 'donut', 'books', 'brew', 'pizza', 'cinema', 'park'].includes(o.seg.where), slot = Math.floor(t / 42e4 + rnd(r.uid, 6)); if (!fresh && !(town && o.act !== 'sleep' && rnd(r.uid, slot, 7) < 0.45 + r.t[0] * 0.1)) return o;
    const M = streets[h32(r.uid, fresh ? 0 : slot, 8) % streets.length], v = 0.0165, sec = t / 1000, u = (sec * v + rnd(r.uid, 9) * 9) % (2 * M.len), back = u > M.len, p = S.along(M, back ? 2 * M.len - u : u), sd = 0.03 * (back ? -1 : 1); return Object.assign(o, { x: p[0] + Math.cos(p[2]) * sd, z: p[1] - Math.sin(p[2]) * sd, dir: p[2] + (back ? PI : 0), up: 0, inside: false, mode: 'walk', act: 'stroll', heart: false });
  };
  /** bring two people face to face for as long as their meeting lasts */
  function meet(states, now, t) {
    for (const s of scenes(now)) { const m = isMine(s.b) ? s.b : s.a, o = m === s.a ? s.b : s.a, me = states[m], ot = states[o]; if (!me || !ot) continue; s.at = s.at || spot(me, m, s.t); if (!s.at) continue; const [x, z] = s.at, a = rnd(s.a, s.b, 11) * 6.28, wide = 0.0165; let q = 0; if (s.k < 0) q = -s.k / 9; else if (s.k > 62) q = (s.k - 62) / 13; for (const [i, sd] of [[m, -1], [o, 1]]) { const far = q * 0.13, X = x + Math.sin(a) * sd * (wide + far), Z = z + Math.cos(a) * sd * (wide + far), to = a + (sd > 0 ? PI : 0); states[i] = { ...states[i], x: X, z: Z, dir: s.k > 62 ? to + PI : to, up: 0, inside: false, mode: q ? 'walk' : s.mood === 'feud' || s.mood === 'cross' ? 'cross' : s.mood === 'laugh' && s.k > 30 ? 'dance' : 'chat', act: 'visit', heart: false, climb: false, with: i === m ? o : m }; } }
    return states;
  }
  function spot(me, m, t) { if (!W || !W.spots) return null; const outside = !me.inside && me.mode !== 'drive' && me.mode !== 'lift' && me.mode !== 'ski'; if (outside) return [me.x, me.z]; const L = W.spots.slice().sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z)).slice(0, 4), s = L[h32(m, Math.floor(t / 1000), 12) % (L.length || 1)]; if (!s) return null; const a = rnd(m, Math.floor(t / 1000), 13) * 6.28; return [s.x + Math.cos(a) * 0.1, s.z + Math.sin(a) * 0.1]; }

  // ---- everyone else's address book learns about them too ----
  const K = { circle: G.circle, bond: G.bond, history: G.history, news: G.news, cast: G.cast, label: G.label, known: G.known };
  const mineOf = (c) => { const o = []; for (const p of pairs().values()) if ((p.r.a === c || p.r.b === c) && p.r.n) o.push({ who: p.r.a === c ? p.r.b : p.r.a, r: p.r }); return o; };
  G.circle = (c) => [...mineOf(c), ...(isMine(c) ? [] : K.circle(c))]; G.bond = (a, b) => { if (!isMine(a) && !isMine(b)) return K.bond(a, b); const p = pairs().get(key(a, b)); return p && p.r.n ? p.r : null; };
  G.history = (c, t) => { const now = Date.now(); let m = []; for (const p of pairs().values()) if (p.r.a === c || p.r.b === c) m.push(...p.r.log.filter((e) => e.t <= now)); return [...m, ...(isMine(c) ? [] : K.history(c, t))].sort((x, y) => y.t - x.t).slice(0, 100); };
  G.news = (t, n = 12) => { const now = Date.now(), m = []; for (const p of pairs().values()) m.push(...p.r.log.filter((e) => e.t <= now && now - e.t < 6 * 36e5)); return [...m.sort((x, y) => y.t - x.t).slice(0, 6), ...K.news(t, n)].slice(0, n); };
  G.cast = () => [...list.map((r) => BASE + r.slot), ...K.cast().filter((c) => !isMine(c))]; G.known = (c) => (isMine(c) ? !!get(c) : K.known(c));
  G.label = (r) => (r && r.love && !r.grudge && r.love !== 0 ? { '-1': 'are friends, and one of them is over it', 1: `are friends. ${first(r.crush)} would like more than that`, 2: 'are dating', 3: 'are in love' }[r.love] : K.label(r));
  G.mood = (r) => { if (!r || !r.n) return 'new'; if (r.love !== undefined) return mood(r); if (r.grudge) return 'feud'; if (r.a < 240 && r.b < 240) { const l = S.romance(r.a, S.now || Date.now()); if (l && l.who === r.b) return l.stage === 5 ? 'feud' : l.stage > 2 ? 'love' : l.stage === 2 ? 'crush' : 'good'; } return r.w > 45 ? 'best' : r.w > 14 ? 'good' : r.w < -14 ? 'cold' : 'new'; };

  // ---- drawing them ----
  class Cast {
    constructor(w) { this.w = w; this.g = new Map(); this.cars = new Map(); W = w; streets = null; }
    forget(k) { for (const M of [this.g, this.cars]) { const o = M.get(k); if (o) { this.w.scene.remove(o); o.userData.dispose(); M.delete(k); } } }
    dispose() { for (const k of [...this.g.keys(), ...this.cars.keys()]) this.forget(k); if (W === this.w) W = null; }
    update(f) {
      const w = this.w, H = MAP.H, size = w.cu.size.value * 1.22, inRoom = w.room ? w.room.P.people : [], show = f.view < 30;
      for (const r of list) { const k = r.slot, i = BASE + k, s = f.people[i]; let g = this.g.get(k), c = this.cars.get(k); if (!s) continue;
        const p = inRoom.find((q) => q.cast === i && !q.gone0), near = show && (p || (!s.inside && s.mode !== 'drive')) && Math.abs(s.x - f.cx) + Math.abs(s.z - f.cz) < f.view * 9 + 3 || (show && p);
        if (g && g.userData.shape !== PERSON.shape) { this.w.scene.remove(g); g.userData.dispose(); this.g.delete(k); g = null; } if (near && !g) { g = PERSON.figure(r); this.g.set(k, g); w.scene.add(g); } if (g) { g.visible = !!near; if (near) { const y = p ? w.room.P.floor + p.up + 0.0014 : (w.pos[i] || [0, w.ground(s.x, s.z)])[1], x = p ? p.x : s.x, z = p ? p.z : s.z; g.position.set(x - H, y, z - H); g.scale.setScalar(size); g.rotation.set(0, p ? p.dir : s.dir, s.mode === 'ski' ? s.lean * 0.3 : 0); if (g.userData.face) g.userData.face(f.az, p ? p.dir : s.dir, f.pitch); if (PERSON.shape === 'paper') { g.scale.z = size * 0.16; g.rotation.set(-0.45 * Math.sin(Math.min(1.2, f.pitch)), f.az, f.people[i].mode === 'walk' ? Math.sin(f.sec * 9) * 0.1 : 0, 'YXZ'); } const m = s.mode, q = p ? ({ 7: 3, 11: 3, 8: 4, 9: 5, 10: 5 }[p.gear] || 0) : m === 'walk' || m === 'skate' ? 1 : m === 'ski' ? 2 : m === 'lift' || m === 'sit' ? 3 : m === 'sled' ? 6 : m === 'chat' ? 5 : m === 'cross' ? 8 : m === 'dance' ? 4 : s.act === 'ski' ? 9 : 7 * (Math.floor(f.sec / 7 + k) % 5 === 0); g.userData.pose(q, f.sec % 1000, i); } }
        // their own wheels: driven between places, parked by the kerb otherwise
        const drive = s.mode === 'drive', at = drive ? [s.x, s.z, s.dir] : this.kerb(r, s); if (r.ride && at && show && Math.abs(at[0] - f.cx) + Math.abs(at[1] - f.cz) < f.view * 9 + 3) { if (!c) { c = PERSON.vehicle(r.ride, r.rideC); this.cars.set(k, c); w.scene.add(c); } c.visible = true; c.position.set(at[0] - H, w.bil(at[0], at[1]) + 0.0035, at[1] - H); c.rotation.y = at[2]; c.scale.setScalar(size * 0.95); if (drive) w.pos[i] = [at[0], w.bil(at[0], at[1]), at[1]]; } else if (c) c.visible = false; }
    }
    kerb(r, s) { const w = this.w, h = S.P[HOMES[r.home][0]], t = s.inside || s.act === 'stroll' || Math.hypot(s.x - h.x, s.z - h.z) < 2 ? h : s; if (r.parkAt && r.parkAt[3] === t.x) return r.parkAt; if (!w.kerb || !w.kerb.length) return null; const L = w.kerb.filter((q) => Math.abs(q[0] - t.x) + Math.abs(q[1] - t.z) < 0.9); if (!L.length) return null; const j = h32(r.uid, 14) % L.length, q = L[j], n = L.reduce((b, e) => { const d = Math.hypot(e[0] - q[0], e[1] - q[1]); return d > 0.01 && d < b[0] ? [d, e] : b; }, [9, null])[1]; Object.defineProperty(r, 'parkAt', { value: [q[0], q[1], n ? Math.atan2(n[0] - q[0], n[1] - q[1]) : 0, t.x], enumerable: false, configurable: true, writable: true }); return r.parkAt; }
  }
  window.MINE = { BASE, MAX, TRAITS, LOVES, DOES, HOMES, load, put, drop, get, live, isMine, scenes, meet, asking, advise, match, traitWord, Cast, bonds: () => pairs(), advance };
})();
