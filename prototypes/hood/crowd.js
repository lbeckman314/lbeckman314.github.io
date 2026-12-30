/* Everyone else on the mountain: a head count built from published figures.
 *
 * One "party" per mapped parking stall, plus village guests and climbers. Like
 * the residents, each is a pure function of the clock, so all visitors see the
 * same crowd. Figures and their sources are in README.md; the ones marked
 * "guess" have no published source.
 */
(function () {
  const HF = MAP.H, FX = MAP.fx, FZ = MAP.fz; 
  const S = SIM, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), rnd = S.rnd, h32 = S.h32;
  const FACTS = {
    meadows: 393000 / 150, // skier visits a year (Forest Service) over a 150 day season
    lodge: 350000 / 200, // Timberline skiers a year; it runs longer, so fewer a day
    skibowl: 900, summit: 150, // guess: no published count, sized to their car parks
    residents: 179, homes: 470, // Government Camp, 2020 census and housing estimate
    climbers: 10000, // a year, most of them April to June
    us26: 16769, // cars on an average January Saturday, 2020, near Rhododendron (Portland Monthly; assumed both directions)
    or35: 6000, timberlineRd: 5000 // guess
  };
  const DAY = [1.7, 0.6, 0.6, 0.6, 0.6, 1, 2]; // Sunday first; averages out at one
  const CLIMB_MONTH = [0.02, 0.02, 0.05, 0.13, 0.28, 0.28, 0.12, 0.03, 0.02, 0.02, 0.015, 0.015];
  const TOWNS = ['Portland', 'Gresham', 'Sandy', 'Hood River', 'Beaverton', 'Vancouver', 'Bend', 'Salem', 'The Dalles', 'Hillsboro', 'Oregon City', 'Welches', 'Seattle', 'Madras'];

  /** What sort of day is it up here? */
  function busy(t) {
    const c = S.clock(t), d = c.date, m = d.getUTCMonth(), n = d.getUTCDate(), w = d.getUTCDay();
    const hol = (m === 11 && n > 25) || (m === 0 && n < 3) || (w === 1 && n > 14 && n < 22 && m < 2);
    return { k: hol ? Math.max(1.9, DAY[w]) : DAY[w], hol, w, month: m, day: c.day, min: c.min };
  }

  // ---- the ground plan: stalls, lifts, runs ----
  const un = (a) => { const o = []; let x = 0, z = 0; for (let i = 0; i < a.length; i += 2) o.push([(x += a[i]) / 1000, (z += a[i + 1]) / 1000]); return o; };
  const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
  const measure = (pts) => { const cum = new Float32Array(pts.length); for (let i = 1; i < pts.length; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return { pts, cum, len: cum[cum.length - 1] }; };
  const out = [0, 0, 0];
  function along(m, d) { d = clamp(d, 0, m.len); let a = 0, b = m.cum.length - 1; while (b - a > 1) { const q = (a + b) >> 1; if (m.cum[q] <= d) a = q; else b = q; } const p = m.pts[a], q = m.pts[b], f = (d - m.cum[a]) / ((m.cum[b] - m.cum[a]) || 1); out[0] = p[0] + (q[0] - p[0]) * f; out[1] = p[1] + (q[1] - p[1]) * f; out[2] = Math.atan2(q[0] - p[0], q[1] - p[1]); return out; }

  let G = null; // built once, shared by every world
  function plan() {
    if (G) return G; const K = TOWN, area = (x, z) => (x > 67 && x < 74 && z > 81 && z < 87 ? 'lodge' : x > 103 && x < 134 && z > 80 && z < 92.4 && x !== 0 && !(x > 112 && x < 123) ? 'meadows' : z > 113.5 && x < 36 && (x < 24 || z > 116) ? 'skibowl' : x > 42 && x < 46 && z > 113 && z < 116 ? 'summit' : x > 24 && x < 41 && z > 109 && z < 114.5 ? 'govy' : z > 145 && z < 156 ? 'lake' : x > 90 && z < 10 ? 'far' : 'snopark');
    const lots = K.p.map(([n, p, at0]) => { const q = un(p); let a = 0, th = 0, best = 0, cx = 0, cz = 0; q.forEach((v, i) => { const u = q[(i + 1) % q.length], d = Math.hypot(u[0] - v[0], u[1] - v[1]); a += v[0] * u[1] - u[0] * v[1]; cx += v[0] / q.length; cz += v[1] / q.length; if (d > best) { best = d; th = Math.atan2(u[1] - v[1], u[0] - v[0]); } }); return { n, p: q, th, x: cx, z: cz, a: Math.abs(a) / 2, area: area(at0 ? at0[0] : cx, at0 ? at0[1] : cz) }; });
    const lifts = K.l.map((l) => { const a = [l[2] / 1000, l[3] / 1000], b = [a[0] + l[4] / 1000, a[1] + l[5] / 1000], len = Math.hypot(l[4], l[5]) / 1000, fast = /Express|Mile|Palmer|Norman/.test(l[0]) || l[1] > 3 && !/Buttercup|Molly/.test(l[0]), v = fast ? 0.05 : 0.023, pph = l[1] === 6 ? 2400 : l[1] === 4 ? (fast ? 2400 : 1800) : 1200; return { n: l[0], seats: l[1], a, b, len, v, pph, gap: v * l[1] * 3600 / pph, towers: l[6].map((q) => q / 1000), dx: (b[0] - a[0]) / len, dz: (b[1] - a[1]) / len, runs: [], area: (l[7] || a)[0] > 95 ? 'meadows' : /Multorpor|Bowl|^Cascade$/.test(l[0]) ? 'skibowl' : l[0] === 'Summit' ? 'summit' : 'lodge' }; });
    for (const [i, j, p] of K.s) { const m = measure(un(p)); lifts[i].runs.push({ to: j, ...m }); }
    const base = { lodge: MAP.pt([69.6, 82.7]), meadows: MAP.pt([105.4, 81.8]), skibowl: MAP.pt([20.6, 115.5]), summit: MAP.pt([42.5, 113.4]) };
    // stalls: two rows and an aisle, which comes out close to Meadows' reported 3,526 spaces
    const E = []; for (const l of lots) { const c = Math.cos(l.th), s = Math.sin(l.th), b = base[l.area] || [l.x, l.z], L = []; for (let v = -6; v < 6; v += 0.195) for (const [o, r] of [[0, 0], [0.056, PI2]]) for (let u = -6; u < 6; u += 0.0295) { const x = l.x + u * c - (v + o) * s, z = l.z + u * s + (v + o) * c; if (inside(l.p, x + 0.03 * s, z - 0.03 * c) && inside(l.p, x - 0.03 * s, z + 0.03 * c) && inside(l.p, x + 0.014 * c, z + 0.014 * s)) L.push([x, z, -l.th + r]); } for (const [x, z, r] of L) E.push({ kind: 'car', area: l.area, lot: l, x, z, r, b, d: Math.hypot(x - b[0], z - b[1]) }); }
    // share each car park between skiers (all day) and sightseers (an hour or two)
    const by = {}; E.forEach((e, i) => { (by[e.area] = by[e.area] || []).push(e); e.h = h32(i, 201) & 0xffffff; });
    for (const k in by) { by[k].sort((a, b) => a.d - b.d); by[k].forEach((e, i) => { e.rank = (i + 0.5) / by[k].length; e.kind = k === 'lodge' ? (e.h % 100 < 58 ? 'ski' : 'see') : base[k] ? 'ski' : k === 'govy' ? 'town' : 'play'; }); }
    const homes = K.b.filter((b) => b[3].length && b[3][0][0] > FX(24) * 1000 && b[3][0][0] < FX(42) * 1000 && b[3][0][1] > FZ(108) * 1000 && b[3][0][1] < FZ(117) * 1000).map((b) => [b[3][0][0] / 1000, b[3][0][1] / 1000]), streets = K.r.filter((r) => r[0] < 9).map((r) => measure(un(r[1]))).filter((m) => m.len > 0.8 && m.pts.every((p) => p[0] > FX(24) && p[0] < FX(42) && p[1] > FZ(109) && p[1] < FZ(116)));
    for (let i = 0; i < 700; i++) E.push({ kind: 'town', area: 'govy', j: i, street: streets[h32(i, 211) % streets.length], home: homes[h32(i, 212) % homes.length], x: 0, z: 0, foot: true, rank: (i + 0.5) / 700, h: h32(i, 213) & 0xffffff });
    for (let i = 0; i < 260; i++) E.push({ kind: 'climb', area: 'climb', foot: true, rank: (i + 0.5) / 260, h: h32(i, 214) & 0xffffff });
    let n = 0; E.forEach((e, i) => { const u = (e.h >> 4) % 100; e.i = i; e.size = e.kind === 'climb' ? 1 : u < 25 ? 1 : u < 65 ? 2 : u < 80 ? 3 : 4; e.first = n; n += e.size; e.u = (e.h % 1009) / 1009; e.w = ((e.h >> 8) % 997) / 997; e.on = false; e.state = 'away'; }); // average 2.3 to a car
    const roads = K.w.map(([nm, p]) => ({ n: nm, ...measure(un(p)) })), owner = new Int32Array(n); E.forEach((e) => { for (let q = 0; q < e.size; q++) owner[e.first + q] = e.i; });
    const count = {}; for (const e of E) if (e.kind === 'ski') count[e.area] = (count[e.area] || 0) + 1;
    return (G = { streets, E, lots, lifts, roads, n, owner, count, base, climb: measure(S.CLIMB.pts), stalls: E.filter((e) => !e.foot).length });
  }
  const PI2 = Math.PI, WALK = 0.024; // everybody walks with purpose: about twice a real stroll

  class Crowd {
    constructor(world, season) { const g = plan(); this.g = g; this.w = world; this.season = season; this.snow = season === 'winter' || season === 'spring'; this.A = new Float32Array(g.n * 4); this.B = new Float32Array(g.n * 2); this.st = g.E.map(() => ({ key: -1, leg: 0, t0: 0, lift: 0, run: 0, wait: 0 })); this.on = new Uint8Array(g.E.length); this.cars = new Uint8Array(g.E.length); this.carsDirty = true; this.q = 0; this.last = 0; this.by = {}; this.total = 0; this.trips = []; this.seg = g.E.map((e, i) => i); }
    /** how full each place is today, 0 to 1, from visitor figures and capped by its car park */
    fill(t, wx) {
      const b = busy(t), wet = (wx.precip > 0.4 && !(wx.snow > 0.05) ? 0.55 : 1) * (wx.wind > 45 ? 0.6 : 1), s = this.season, f = this.f = { b, wet }, open = s === 'summer' || s === 'autumn' ? 0 : this.season === S.seasonOf(t) ? [1, 1, 0.9, 0.6, 0.1, 0, 0, 0, 0, 0, 0.3, 1][b.month] : 0.8;
      for (const k of ['meadows', 'lodge', 'skibowl', 'summit']) f[k] = clamp(FACTS[k] * b.k * wet * (k === 'lodge' ? Math.max(open, s === 'autumn' ? 0 : 0.25) : open) / 2.3 / this.g.count[k], 0, 1);
      f.see = clamp((s === 'summer' ? 0.9 : 0.75) * b.k * wet, 0.1, 0.96); f.play = clamp((this.snow ? 0.42 : 0.3) * b.k * wet, 0.03, 0.95); f.lake = clamp((this.snow ? 0.12 : 0.5) * b.k * wet, 0.02, 0.97);
      const guests = FACTS.residents + (FACTS.homes - 90) * 3.4 * (b.hol ? 0.85 : b.w === 5 || b.w === 6 ? 0.65 : 0.25); f.village = Math.round(guests); const days = 30.4, we = b.w === 0 || b.w === 6 ? 2.2 : 0.52; f.climb = clamp(FACTS.climbers * CLIMB_MONTH[b.month] / days * we * wet / 260, 0, 1); return f;
    }
    put(i, x, z, dir, up, gear, lean = 0, y) { if (!(x > 0.2 && z > 0.2 && x < HF * 2 - 0.2 && z < HF * 2 - 0.2)) { this.B[i * 2] = -1; return; } const A = this.A, B = this.B; A[i * 4] = x - HF; A[i * 4 + 1] = (y === undefined ? this.w.ground(x, z) : y) + up; A[i * 4 + 2] = z - HF; A[i * 4 + 3] = dir; B[i * 2] = gear; B[i * 2 + 1] = lean; }
    hide(e) { for (let q = 0; q < e.size; q++) this.B[(e.first + q) * 2] = -1; }
    group(e, x, z, dir, sec, gear) { const wide = (this.w.look && this.w.look.folkScale) || 1; if (gear === 9 && e.size > 1) { for (let q = 0; q < e.size; q++) { const a = q * 6.283 / e.size + e.u * 6; this.put(e.first + q, x + Math.sin(a) * 0.012 * wide, z + Math.cos(a) * 0.012 * wide, a + PI2, 0, 9); } return; } if (gear === 9) gear = 0; for (let q = 0; q < e.size; q++) { const a = q * 2.4 + e.u * 6, r = q ? 0.011 * wide : 0; this.put(e.first + q, x + Math.cos(a) * r, z + Math.sin(a) * r, dir, 0, gear, 0); } }
    walk(e, x0, z0, x1, z1, f, gear = 0) { this.group(e, x0 + (x1 - x0) * f, z0 + (z1 - z0) * f, Math.atan2(x1 - x0, z1 - z0), 0, gear || 1); }
    /** drifting about at a stroll between random points near a centre */
    roam(e, cx, cz, r, sec) { const T = 17 + e.w * 22, q = Math.floor(sec / T + e.u), f = Math.min(1, (sec / T + e.u - q) * 1.7), p = (k) => { const a = rnd(e.i, k, 221) * 6.28, d = Math.sqrt(rnd(e.i, k, 222)) * r; return [cx + Math.cos(a) * d, cz + Math.sin(a) * d]; }, a = p(q), b = p(q + 1); this.group(e, a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2(b[0] - a[0], b[1] - a[1]), sec, f < 1 ? 1 : 9); }
    /** a party gathered at a fire or a stall, facing the middle of things */
    meet(e, k, near) { const L = this.near(near), s = L[h32(e.i, k, 581) % L.length]; for (let q = 0; q < e.size; q++) { const fire = s.k === 'fire', a = fire ? Math.floor((e.u * 4 + (e.i % 4)) % 4) * 1.5708 + (q - (e.size - 1) / 2) * 0.32 + (h32(e.i, 582) % 3 - 1) * 0.2 : e.u * 6.28 + q * 6.28 / e.size, r = fire ? s.r + (e.i % 3 ? 0.02 : 0) : s.r + rnd(e.i, 583) * 0.03; this.put(e.first + q, s.x + Math.sin(a) * r, s.z + Math.cos(a) * r, a + PI2, 0, fire && !(e.i % 3) ? 7 : 9); } e.talk = s.k; }
    near(k) { const c = (this.spotsBy = this.spotsBy || {}), b = k === 'govy' ? [FX(33), FZ(112.2), 9] : [...(this.g.base[k] || [0, 0]), 2]; return c[k] || (c[k] = (this.w.spots || []).filter((s) => Math.hypot(s.x - b[0], s.z - b[1]) < b[2])); }

    /** place party e; returns true if it is here at all, indoors included */
    one(e, t, sec) {
      const f = this.f, m = f.b.min, d = f.b.day, u = rnd(e.i, d, 231); e.state = 'away';
      if (e.kind === 'ski') {
        const F = f[e.area]; if (e.rank * 0.5 + u * 0.5 > (F < 0.5 ? Math.sqrt(F / 2) : 1 - Math.sqrt((1 - F) / 2))) return false; // near stalls fill first
        const night = (e.area === 'skibowl' || (e.area === 'meadows' && (f.b.w > 2 || f.b.w === 0))) && this.snow && rnd(e.i, d, 232) < 0.2, a = night ? 880 + e.u * 150 : 470 + e.rank * 110 + e.u * 60, z = night ? a + 170 + e.w * 90 : Math.min(965 + e.w * 25, a + 250 + rnd(e.i, d, 233) * 190); if (m < a || m > z) return false;
        const far = e.d > (MAP.old ? 9 : 5), wk = Math.min(e.d, 8) / WALK / 60, into = m - a, left = z - m; e.till = z;
        if (into < 5 || left < 4) { e.state = 'at their car'; this.group(e, e.x + 0.02 * Math.cos(e.r), e.z, e.u * 6, sec, 3); return true; }
        if (into < 5 + wk || left < 4 + wk) { e.state = far ? 'on the shuttle' : 'walking in from the car park'; if (far) { this.hide(e); return true; } const go = into < 5 + wk, k = go ? (into - 5) / wk : (left - 4) / wk; if (go) this.walk(e, e.x, e.z, e.b[0], e.b[1], k, 3); else { e.state = 'walking back to the car'; this.walk(e, e.b[0], e.b[1], e.x, e.z, 1 - k, 3); } return true; }
        const s0 = (into - 5 - wk) * 60, br = z - a > 240 ? (0.36 + e.w * 0.2) * (z - a) * 60 : 1e9, bl = 1800 + e.u * 2400; if (s0 > br && s0 < br + bl) { e.state = 'having lunch'; if (rnd(e.i, d, 234) < 0.42) { if (e.w < 0.6 && this.near(e.area).length) this.meet(e, d, e.area); else this.roam(e, e.b[0] + 0.1, e.b[1] + 0.2, 0.25, sec); e.state = 'eating lunch outside'; } else this.hide(e); return true; }
        this.ski(e, s0 > br ? s0 - bl : s0, d, sec); return true;
      }
      if (e.kind === 'climb') { if (e.rank > f.climb + (u - 0.5) * 0.02) return false; const a = 60 + e.u * 150, up = 380 + e.w * 80, dn = 210; if (m < a || m > a + up + 20 + dn) return false; const k = m < a + up ? (m - a) / up : m < a + up + 20 ? 1 : 1 - (m - a - up - 20) / dn, c = this.g.climb, p = along(c, c.len * k); e.state = k === 1 ? 'on the summit' : m < a + up ? 'climbing the south side' : 'heading down from the summit'; this.put(e.first, p[0] + (e.w - 0.5) * 0.03, p[1], p[2] + (m > a + up ? PI2 : 0), 0, 5); return true; }
      if (e.kind === 'town') {
        if (!e.foot) { if (u > (m > 420 && m < 1380 ? 0.72 : 0.45) * Math.min(1.3, 0.6 + f.b.k * 0.3)) return false; e.state = 'indoors in Government Camp'; this.hide(e); return true; }
        const c = Math.floor((m + e.u * 24) / 24), hr = m / 60, k = hr > 7 && hr < 22 ? (hr > 11 && hr < 21 ? 0.8 : 0.7) : hr >= 22 && hr < 24 ? 0.12 : 0.012, on = e.rank * 700 * 2.3 < f.village; if (!on) return false;
        if (rnd(e.i, d, c, 235) > k * f.wet) { e.state = 'indoors in Government Camp'; this.hide(e); return true; } if (rnd(e.i, d, c, 238) < 0.62 && this.near('govy').length) { this.meet(e, c, 'govy'); e.state = e.talk === 'fire' ? 'by the fire in Government Camp' : 'at a market stall in Government Camp'; return true; } const M = e.street, q = (sec * WALK + e.w * 40) % (2 * M.len), back = q > M.len, p = along(M, back ? 2 * M.len - q : q), s = 0.035 * (back ? -1 : 1); e.state = 'out for a walk in Government Camp'; this.group(e, p[0] + Math.cos(p[2]) * s, p[1] - Math.sin(p[2]) * s, p[2] + (back ? PI2 : 0), sec, 1); return true;
      }
      // sightseers and snow players turn over through the day, so a stall sees several cars
      const see = e.kind === 'see', L = see ? 95 : 150, c = Math.floor((m + e.u * L) / L), into = m + e.u * L - c * L, hr = m / 60, lv = see ? f.see : e.area === 'lake' ? f.lake : e.area === 'far' ? (this.snow ? 0.04 : 0.4) : f.play;
      const sh = see ? clamp(Math.min((hr - 8) / 2.5, (21 - hr) / 4), 0.05, 1) : clamp(Math.min((hr - 8.5) / 2, (17.5 - hr) / 2.5), this.snow ? 0.01 : 0.06, 1); if (rnd(e.i, d, c, 236) > lv * sh) return false;
      if (into < 3 || into > L - 3) { e.state = 'at their car'; this.group(e, e.x + 0.02, e.z, e.u * 6, sec, 1); return true; }
      if (see) { const wk = Math.min(20, e.d / WALK / 60), b = e.b; if (into < 3 + wk) { e.state = 'walking up to the lodge'; this.walk(e, e.x, e.z, b[0], b[1], (into - 3) / wk); } else if (into > L - 3 - wk) { e.state = 'walking back to the car'; this.walk(e, b[0], b[1], e.x, e.z, 1 - (L - 3 - into) / wk); } else if (rnd(e.i, d, c, 237) < 0.55) { e.state = 'inside Timberline Lodge'; this.hide(e); } else if (rnd(e.i, d, c, 239) < 0.4 && this.near('lodge').length) { this.meet(e, c, 'lodge'); e.state = 'warming up outside Timberline Lodge'; } else { e.state = 'admiring the view at Timberline'; this.roam(e, b[0] - 0.2, b[1] + 0.12, 0.55, sec); } return true; }
      const a = e.u * 6.28, X = e.lot.x + Math.cos(a) * (0.7 + e.w), Z = e.lot.z + Math.sin(a) * (0.7 + e.w);
      if (this.snow && e.area !== 'lake' && e.w < 0.6) { // sledding: trudge up, whoosh down
        const w = this.w, gx = w.bil(X + 0.2, Z) - w.bil(X - 0.2, Z), gz = w.bil(X, Z + 0.2) - w.bil(X, Z - 0.2), g = Math.hypot(gx, gz) + 1e-6, D = 0.45, T = 62, q = (sec + e.u * 90) % T, dn = q > 50, k = dn ? 1 - ((q - 50) / 12) : q / 50, dir = Math.atan2(gx, gz) + (dn ? PI2 : 0); e.state = dn ? 'sledding, screaming' : 'hauling a sled uphill'; this.group(e, X + gx / g * D * k, Z + gz / g * D * k, dir, sec, dn ? 6 : 1); return true;
      }
      const R = (this.snow ? 3 : 1.5) * (MAP.old ? 1 : 0.6), v = this.snow ? 0.02 : 0.012, th = sec * v / R + e.u * 6.28, px = (h) => e.lot.x + Math.cos(e.w * 6.28) * R + Math.cos(h) * R, pz = (h) => e.lot.z + Math.sin(e.w * 6.28) * R + Math.sin(h) * R * 0.8; e.state = this.snow ? 'cross-country skiing' : 'out on a stroll'; this.group(e, px(th), pz(th), Math.atan2(px(th + 0.01) - px(th), pz(th + 0.01) - pz(th)), sec, this.snow ? 3 : 1); return true;
    }
    /** queue, chair, run, repeat: a chain that depends only on the party and the day */
    ski(e, s, d, sec) {
      const c = this.st[e.i], Ls = this.g.lifts, key = d * 4 + (this.season === 'summer' ? 1 : 0); if (c.key !== key || s < c.t0) { c.key = key; c.leg = 0; c.t0 = 0; const mine = Ls.map((l, i) => [l, i]).filter(([l]) => l.area === e.area && (this.season !== 'summer' || /Mile|Palmer/.test(l.n)) && (this.season === 'summer' || l.n !== 'Palmer')); let tot = 0; for (const [l] of mine) tot += l.pph; let r = rnd(e.i, d, 241) * tot; c.lift = mine[0][1]; for (const [l, i] of mine) { r -= l.pph; if (r <= 0) { c.lift = i; break; } } this.leg(e, c, d); }
      while (s >= c.t0 + c.T) { c.t0 += c.T; const to = Ls[c.lift].runs[c.run].to; c.lift = to; c.leg++; this.leg(e, c, d); }
      let u = s - c.t0; const l = Ls[c.lift], n = Math.max(l.seats, e.size);
      if (u < c.wait) { // shuffle forward, a chairload every few seconds
        const row = Math.floor((c.wait - u) * l.pph / 3600 / l.seats), lane = Math.floor(row / 18), k = lane % 2 ? 17 - row % 18 : row % 18; e.state = 'queueing for ' + l.n; for (let q = 0; q < e.size; q++) { const x = 0.06 + k * 0.016, o = lane * l.seats * 0.009 + ((q + (e.h >> 5) % l.seats) % n) * 0.0075; this.put(e.first + q, l.a[0] - l.dx * x + l.dz * o, l.a[1] - l.dz * x - l.dx * o, Math.atan2(l.dx, l.dz), 0, 3); } return; }
      u -= c.wait; const ride = l.len / l.v;
      if (u < ride) { const w = (sec * l.v) % l.gap, p = clamp(Math.round((u * l.v - w) / l.gap) * l.gap + w, 0, l.len), y = this.w.wireY(this.w.wires2[c.lift], p / l.len); e.state = 'riding ' + l.n; for (let q = 0; q < e.size; q++) { const o = 0.03 + (((q + (e.h >> 5)) % l.seats) - (l.seats - 1) / 2) * 0.0055; this.put(e.first + q, l.a[0] + l.dx * p + l.dz * o, l.a[1] + l.dz * p - l.dx * o, Math.atan2(l.dx, l.dz), -0.033, 4, 0, y); } return; }
      u -= ride; const r = l.runs[c.run], v = c.v; e.state = (e.h & 16 ? 'snowboarding' : 'skiing') + ' off ' + l.n;
      for (let q = 0; q < e.size; q++) { const s2 = clamp((u - q * 2.2) * v, 0, r.len), p = along(r, s2), k = 9 + e.u * 9, a = Math.sin(s2 * k + q), edge = Math.min(1, s2 * 3, (r.len - s2) * 3), o = ((e.w - 0.5) * 0.24 + (q % 2 ? 0.03 : -0.02) + a * 0.035) * edge, x = p[0] + Math.cos(p[2]) * o, z = p[1] - Math.sin(p[2]) * o; this.put(e.first + q, x, z, p[2] + Math.cos(s2 * k + q) * 0.65 * edge, 0, 2, Math.cos(s2 * k + q) * 0.35 * edge); }
    }
    leg(e, c, d) {
      const l = this.g.lifts[c.lift], summer = this.season === 'summer'; let i = h32(e.i, d, c.leg, 242) % l.runs.length; if (summer || this.f.b.k) for (let q = 0; q < 6 && (/Palmer/.test(this.g.lifts[l.runs[i].to].n) !== /Palmer/.test(l.n) || (summer && !/Mile|Palmer/.test(this.g.lifts[l.runs[i].to].n))); q++) i = (i + 1) % l.runs.length;
      c.run = i; c.v = 0.05 + e.w * 0.05 + rnd(e.i, 243) * 0.02; const full = this.f[e.area] || 0.5; c.wait = 25 + full * this.f.b.k * 130 * (0.4 + rnd(c.lift, 244)) * (0.8 + rnd(e.i, d, c.leg, 245) * 0.4) * (l.pph > 2000 ? 1 : 0.7); c.T = c.wait + l.len / l.v + l.runs[i].len / c.v + e.size * 2.2 + 6;
    }

    /** advance the crowd: everyone after a jump, otherwise a slice plus whoever is close */
    step(t, wx, cx, cz, near, force) {
      const sec = t / 1000, E = this.g.E, all = force || Math.abs(t - this.last) > 4000 || !this.f || this.last === 0; this.last = t; const f = this.fill(t, wx), slices = 10, k0 = this.q = (this.q + 1) % slices, r2 = near * near; if (all) this.A.fill(0);
      const A = this.A; for (let i = 0; i < E.length; i++) { const e = E[i]; if (!all && i % slices !== k0) { if (!this.on[i] || !near) continue; const a = e.first * 4, dx = A[a] + HF - cx, dz = A[a + 2] + HF - cz; if (dx * dx + dz * dz > r2) continue; }
        const on = this.one(e, t, sec) ? 1 : 0; if (!on) this.hide(e); this.on[i] = on; this.seg[i] = e.state; const car = !e.foot && on ? 1 : 0; if (car !== this.cars[i]) { this.cars[i] = car; this.carsDirty = true; } }
      if (all || k0 === 0) { const by = { meadows: 0, lodge: 0, skibowl: 0, govy: 0, snopark: 0, climb: 0 }; let n = 0, parked = 0; for (let i = 0; i < E.length; i++) if (this.on[i]) { const e = E[i], k = by[e.area] === undefined ? 'snopark' : e.area === 'summit' ? 'snopark' : e.area; by[k] += e.size; n += e.size; parked += this.cars[i]; } this.by = by; this.total = n; this.parked = parked; }
    }
    /** cars on the move, from the daily counts spread over a day */
    traffic(t, wx, put) {
      const f = this.f, m = f.b.min / 60, bell = (h, c, w) => Math.exp(-((h - c) ** 2) / 2 / w / w), up = 0.012 + 0.1 * bell(m, 8.7, 1.6) + 0.045 * bell(m, 14, 3), dn = 0.012 + 0.1 * bell(m, 16.2, 1.7) + 0.045 * bell(m, 12, 3), sec = t / 1000; let n = 0;
      this.g.roads.forEach((r, w) => { const day = [FACTS.us26, FACTS.or35, FACTS.timberlineRd][w] * f.b.k / 2 * f.wet, kmh = [72, 72, 50][w], v = kmh / 360, gap = 0.3; for (const d of [0, 1]) { const flow = day / 2 * (d ? dn : up), p = clamp(flow / kmh * gap / 10, 0, 0.95), k0 = Math.ceil(-sec * v / gap), k1 = Math.floor((r.len - sec * v) / gap); for (let k = k0; k <= k1; k++) { if (rnd(k, w, d, 251) > p) continue; const s = clamp(k * gap + sec * v + (rnd(k, w, d, 252) - 0.5) * 0.2, 0, r.len), q = along(r, d ? r.len - s : s), dir = q[2] + (d ? PI2 : 0); put(n++, q[0] - Math.cos(dir) * 0.02, q[1] + Math.sin(dir) * 0.02, dir, h32(k, w, 253)); } } }); this.moving = n; return n;
    }
    person(i) { const e = this.g.E[this.g.owner[i]], F = S.people.slice(0, 240), a = F[h32(i, 261) % F.length].name.split(' ')[0], b = F[h32(e.i, 262) % F.length].name.split(' ')[1]; const reg = window.SAGA && e.j < SAGA.REG; return { name: (reg && SAGA.name(1000 + i)) || a + ' ' + b, reg, from: reg && e.j < SAGA.LOCALS ? 'Government Camp' : TOWNS[h32(e.i, 264) % TOWNS.length], size: e.size, state: e.state, on: this.B[i * 2] >= 0, love: S.pick(['fresh powder', 'fondue', 'old maps', 'ravens', 'huckleberry pie', 'long chairlift talks', 'cloud names', 'the drive home'], i, 265) }; }
  }
  window.CROWD = { Crowd, plan, busy, FACTS };
})();
