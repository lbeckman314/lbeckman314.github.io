/* Tiny Hood simulation.
 *
 * Everything here is a pure function of (seed, time): no stored state and no
 * networking. Any two browsers asking "where is resident 41 at 9:40?" get the
 * same answer, so visitors share a world without syncing positions.
 */
(function (root) {
  const D = root.HOOD, SEED = 1937; // the year Timberline Lodge was dedicated
  const N = D.n, M = root.MAP || { old: true, fx: (x) => x, fz: (z) => z }, two = (p) => [M.fx(p[0]), M.fz(p[1])];

  // ---- deterministic randomness (integer maths only) ----
  function h32(...k) {
    let h = SEED | 0;
    for (const v of k) {
      h = Math.imul(h ^ (v | 0), 0x9e3779b1);
      h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13;
    }
    return h >>> 0;
  }
  const rnd = (...k) => h32(...k) / 4294967296;
  const pick = (a, ...k) => a[h32(...k) % a.length];

  // ---- Portland clock ----
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
  const offs = new Map();
  function offset(t) {
    const q = Math.floor(t / 900000);
    if (!offs.has(q)) {
      const p = {}; for (const x of fmt.formatToParts(q * 900000)) p[x.type] = +x.value;
      offs.set(q, Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - q * 900000);
    }
    return offs.get(q);
  }
  function clock(t) {
    const l = t + offset(t), day = Math.floor(l / 864e5);
    return { day, min: (l - day * 864e5) / 60000, month: new Date(l).getUTCMonth(), date: new Date(l) };
  }
  /** Solar altitude and azimuth in radians at the lodge. Azimuth 0 = north, clockwise. */
  function sun(t) {
    const d = t / 864e5 + 2440587.5 - 2451545, r = Math.PI / 180;
    const g = r * (357.529 + 0.98560028 * d), q = 280.459 + 0.98564736 * d;
    const L = r * (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)), e = r * 23.436;
    const dec = Math.asin(Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
    const H = r * ((18.697374558 + 24.06570982441908 * d) * 15 - 121.71) - ra, la = r * 45.33;
    const alt = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H));
    return { alt, az: Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(H)) };
  }
  const SEASONS = ['winter', 'winter', 'winter', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'winter', 'winter'];
  const seasonOf = (t) => SEASONS[clock(t).month];

  // ---- places (grid units, 1 = 100 m) ----
  const P = {
    // nudged 350 m east: at toy scale the building needs elbow room from its lift stations
    lodge: { n: 'Timberline Lodge', x: 73, z: 84.6 },
    silcox: { n: 'Silcox Hut', x: 70.8, z: 68.4 },
    govy: { n: 'Government Camp', x: 33, z: 112.6 },
    trillium: { n: 'Trillium Lake', x: 50.6, z: 148.4 },
    meadows: { n: 'Mt. Hood Meadows', x: 106.6, z: 84.2 },
    skibowl: { n: 'Skibowl', x: 23, z: 116.4 },
    summit: { n: 'Summit, 11,249 ft', x: 81.5, z: 35.5 },
    mirror: { n: 'Mirror Lake', x: 7, z: 119.2 },
    cloudcap: { n: 'Cloud Cap', x: 113.9, z: 3 },
    river: { n: 'White River', x: 88, z: 98 }
  };
  // invented businesses, so invented drama never lands on a real one
  const SPOTS = {
    donut: ['the Doughnut Avalanche', 31, 111.2], brew: ['Slush Pile Brewing', 27.6, 112.2],
    cinema: ['the Marmot, one screen', 36.4, 113.4], books: ['Base Layer Books', 34.4, 111],
    park: ['Govy Park court', 38.5, 111.4], pizza: ['Glacier Slice', 29.4, 113.6]
  };

  // ---- road network ----
  // the same places on a true-scale map, where nothing needs elbow room
  const TRUE = { lodge: { x: 69.5, z: 82.55 }, silcox: { x: 70.84, z: 67.35 }, meadows: { x: 105.4, z: 81.75 }, skibowl: { x: 20.6, z: 115.4 }, govy: { x: 34.6, z: 112.25 } };
  if (!M.old) for (const k in P) { const p = Object.assign(P[k], TRUE[k] || {}); [p.x, p.z] = two([p.x, p.z]); if (TRUE[k]) Object.assign(TRUE[k], { x: p.x, z: p.z }); } if (!M.old) for (const k in SPOTS) SPOTS[k].splice(1, 2, ...two([SPOTS[k][1], SPOTS[k][2]]));
  let real = !M.old;
  const nodes = [], adj = [], key = new Map();
  function node(p) {
    const k = p[0] + ',' + p[1];
    if (!key.has(k)) { key.set(k, nodes.length); nodes.push(p); adj.push([]); }
    return key.get(k);
  }
  const link = (a, b) => { const d = Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]); adj[a].push([b, d]); adj[b].push([a, d]); };
  const ends = [];
  for (const [, pts] of D.roads) {
    const ids = pts.map(node); for (let i = 1; i < ids.length; i++) link(ids[i - 1], ids[i]);
    ends.push(ids[0], ids[ids.length - 1]);
  }
  for (const e of ends) for (let j = 0; j < nodes.length; j++)
    if (j !== e && Math.hypot(nodes[j][0] - nodes[e][0], nodes[j][1] - nodes[e][1]) < 0.95) link(e, j);
  // slip roads were left out of the extract, so bridge any remaining islands at their closest points
  for (;;) {
    const comp = Array(nodes.length).fill(-1); let c = 0;
    for (let i = 0; i < nodes.length; i++) if (comp[i] < 0) { const st = [i]; comp[i] = c; while (st.length) for (const [v] of adj[st.pop()]) if (comp[v] < 0) { comp[v] = c; st.push(v); } c++; }
    let b = null; for (let i = 0; i < nodes.length; i++) if (comp[i]) for (let j = 0; j < nodes.length; j++) if (!comp[j]) { const d = Math.hypot(nodes[i][0] - nodes[j][0], nodes[i][1] - nodes[j][1]); if (!b || d < b[0]) b = [d, i, j]; }
    if (!b) break; link(b[1], b[2]);
  }
  const near = (x, z) => { let b = 0, bd = 1e9; nodes.forEach((n, i) => { const d = (n[0] - x) ** 2 + (n[1] - z) ** 2; if (d < bd) { bd = d; b = i; } }); return b; };
  function measure(pts) {
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { pts, cum, len: cum[cum.length - 1] };
  }
  const routes = new Map();
  function route(a, b) {
    const k = a.x + ',' + a.z + '>' + b.x + ',' + b.z;
    if (routes.has(k)) return routes.get(k);
    const s = near(a.x, a.z), g = near(b.x, b.z), dist = Array(nodes.length).fill(1e9), prev = [], open = new Set([s]); dist[s] = 0;
    while (open.size) {
      let u = -1; for (const o of open) if (u < 0 || dist[o] < dist[u]) u = o;
      open.delete(u); if (u === g) break;
      for (const [v, w] of adj[u]) if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; prev[v] = u; open.add(v); }
    }
    const pts = [[b.x, b.z]];
    if (dist[g] < 1e9) for (let u = g; u !== undefined; u = prev[u]) pts.push(nodes[u]);
    pts.push([a.x, a.z]);
    const m = measure(pts.reverse()); m.ok = dist[g] < 1e9; routes.set(k, m); return m;
  }
  function along(m, d) {
    d = Math.max(0, Math.min(m.len, d)); let i = 1; while (i < m.cum.length - 1 && m.cum[i] < d) i++;
    const a = m.pts[i - 1], b = m.pts[i], f = (d - m.cum[i - 1]) / ((m.cum[i] - m.cum[i - 1]) || 1);
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2(b[0] - a[0], b[1] - a[1])];
  }

  const LIFTS = D.lifts.map((l) => ({ n: l[0], a: [l[1], l[2]], b: [l[3], l[4]], len: Math.hypot(l[3] - l[1], l[4] - l[2]) }));
  const lift = (n) => LIFTS.findIndex((l) => l.n === n);
  const AREAS = {
    lodge: ['Magic Mile', "Stormin' Norman", 'Pucci Express', 'Jeff Flood Express', "Molly's", "Bruno's"].map(lift),
    meadows: ['Mount Hood Express', 'Cascade Express', 'Daisy', 'Stadium Express', 'Vista Express', 'Easy Rider', 'Buttercup'].map(lift),
    skibowl: ['Lower Bowl Chair Lift', 'Upper Bowl Chair Lift', 'Multorpor', 'Cascade'].map(lift)
  };
  const TRAILS = D.trails.map((t) => ({ n: t[0], ...measure(t[1]) })).filter((t) => t.len > (M.old ? 9 : 3) && t.pts.every((p) => p[1] > M.fz(45)));
  // the classic south side route: lodge, Silcox, Palmer, Crater Rock, Hogsback, summit
  const CLIMB = measure([[69.6, 82.6], [70.4, 75], [70.8, 67], [72.5, 58], [74.4, 51], [77, 45.5], [79.4, 41.5], [80.4, 38.4], [81.4, 35.6]].map(two));

  // ---- residents ----
  const COUNT = 240;
  const FIRST = 'Juniper Moss Hazel Wren Otis Clementine Bo Fern Linus Marlow Pip Sorrel Tully Agnes Rufus Maple Ezra Dot Huck Iris Cedar Opal Finch Greta Amos Birdie Cass Dune Elio Flora Gus Hattie Ike Joss Kit Lark Milo Nell Olive Percy Quill Roan Sage Thea Uma Vern Willa Xochi Yuki Zeb Alder Bram Coral Della Ember Fitz Goldie Hollis Indigo Jasper'.split(' ');
  const LAST = 'Applegate Barlow Chinook Douglas Eliot Fogg Glisan Hawthorne Ives Jantzen Klick Lovejoy Multnomah Noon Overton Palmer Quimby Reid Skidmore Tilikum Underhill Vaughn Whittaker Yamhill Zigzag'.split(' ');
  const JOBS = [['lift operator', 'lodge'], ['ski patroller', 'meadows'], ['lodge cook', 'lodge'], ['doughnut engineer', 'govy'], ['brewer', 'govy'], ['snowcat driver', 'lodge'], ['bookseller', 'govy'], ['park ranger', 'trillium'], ['ski instructor', 'skibowl'], ['volcanologist', 'lodge'], ['projectionist', 'govy'], ['professional napper', 'govy'], ['wax technician', 'meadows'], ['cryptid blogger', 'govy'], ['fiddle player', 'lodge'], ['avalanche dog handler', 'meadows']];
  const TRAITS = ['shy', 'loud', 'sleepy', 'competitive', 'dreamy', 'superstitious', 'generous', 'grumpy before noon', 'always cold', 'never cold', 'extremely punctual', 'chronically lost'];
  const LOVES = ['fresh powder', 'fondue', 'old maps', 'ravens', 'crossword puzzles', 'yodelling', 'huckleberry pie', 'long gondola talks', 'bad sci-fi', 'knitting', 'pickup basketball', 'cloud names'];
  const WANTS = ['to see the Yeti once, just once', 'to be thanked by a raven', 'to ski every lift in one day', 'to open a tiny museum', 'to win the bake-off', 'to learn the banjo properly', 'to be braver on the steep bits', 'to finish the novel'];
  const people = Array.from({ length: COUNT }, (_, i) => {
    const r = rnd(i, 1), job = pick(JOBS, i, 2);
    const home = r < 0.5 ? 'govy' : r < 0.72 ? 'lodge' : r < 0.9 ? 'meadows' : 'skibowl';
    return {
      i, name: FIRST[(i % FIRST.length) * 7 % FIRST.length] + ' ' + LAST[(h32(i % FIRST.length, 4) + (i / FIRST.length | 0) * 7) % LAST.length], job: job[0], work: job[1], home,
      trait: pick(TRAITS, i, 5), love: pick(LOVES, i, 6), want: pick(WANTS, i, 7), board: rnd(i, 8) < 0.45,
      lark: rnd(i, 9), sporty: rnd(i, 10), coat: h32(i, 11) % 8, hat: h32(i, 12) % 8, skin: h32(i, 13) % 6, dog: rnd(i, 14) < 0.12,
      h: 0.86 + rnd(i, 15) * 0.28
    };
  });

  // ---- love stories: each pair moves through a long, looping arc ----
  const order = people.map((p) => p.i).sort((a, b) => h32(a, 77) - h32(b, 77));
  const first = (i) => people[i].name.split(' ')[0]; for (let k = 0; k < 80; k++) for (let j = 160; first(order[2 * k]) === first(order[2 * k + 1]); j++) [order[2 * k + 1], order[j]] = [order[j], order[2 * k + 1]];
  const PAIRS = 80, partner = Array(COUNT).fill(-1), pairOf = Array(COUNT).fill(-1);
  for (let k = 0; k < PAIRS; k++) { const a = order[2 * k], b = order[2 * k + 1]; partner[a] = b; partner[b] = a; pairOf[a] = pairOf[b] = k; }
  const ARC = [['strangers who keep sharing a chairlift', 0.12], ['friends', 0.14], ['quietly smitten', 0.12], ['dating', 0.22], ['in love', 0.24], ['not speaking, over a board game', 0.05], ['back together', 0.11]];
  function romance(i, t) {
    const k = pairOf[i]; if (!(k >= 0)) return null;
    const len = 60 + h32(k, 80) % 120, d = clock(t).day + h32(k, 81) % len, f = (d % len) / len;
    let acc = 0, s = 0; while (s < ARC.length - 1 && f >= acc + ARC[s][1]) acc += ARC[s++][1];
    return { who: partner[i], pair: k, stage: s, label: ARC[s][0], days: Math.floor((f - acc) * len) + 1 };
  }
  const DATES = [['lodge', 'sharing fondue by the big fireplace'], ['cinema', 'at a monster movie, holding hands'], ['trillium', 'looking at the mountain in the lake'], ['donut', 'splitting a maple bar'], ['brew', 'losing at trivia together'], ['silcox', 'watching the alpenglow']];

  // ---- a day in the life ----
  const place = (k) => (real && TRUE[k] ? { ...P[k], ...TRUE[k] } : P[k]) || { n: SPOTS[k][0], x: SPOTS[k][1], z: SPOTS[k][2] };
  const plans = new Map();
  function plan(i, day, season) {
    if (i >= COUNT) return root.SIM.planner(i, day, season);
    const id = i + '|' + day + '|' + season; if (plans.has(id)) return plans.get(id);
    if (plans.size > 4000) plans.clear();
    const p = people[i], r = (n) => rnd(i, day, n), S = [], snow = season === 'winter' || season === 'spring';
    const add = (from, act, where, x = {}) => S.push({ from, act, where, ...x });
    add(0, 'sleep', p.home);
    const wake = 330 + p.lark * 190 + r(1) * 30, off = r(2) < 0.45;
    if (p.sporty > 0.82 && r(3) < 0.45) {
      add(100 + r(4) * 80, 'climb', 'lodge'); add(690, 'eat', 'lodge');
    } else {
      add(wake, 'eat', p.home === 'govy' ? pick(['donut', 'govy', 'books'], i, day, 5) : p.home);
      const sport = (from, n) => {
        const u = r(n);
        if (snow && u < 0.74) { const a = p.home === 'govy' ? pick(['lodge', 'skibowl', 'meadows', 'lodge'], i, day, n + 1) : p.home; add(from, 'ski', a, { lift: pick(AREAS[a], i, day, n + 2) }); }
        else if (u < 0.87) add(from, 'hike', 'trail', { trail: h32(i, day, n + 3) % TRAILS.length });
        else add(from, snow ? 'skate' : 'paddle', 'trillium');
      };
      if (off) sport(wake + 60, 10); else add(wake + 60, 'work', p.work);
      add(705 + r(6) * 50, 'eat', off ? pick(['pizza', 'lodge', 'donut'], i, day, 7) : p.work);
      if (r(8) < 0.6) sport(790 + r(9) * 30, 20); else add(790, 'work', p.work);
    }
    const lv = romance(i, day * 864e5 + 72e6), k = pairOf[i]; let bed = 1260 + (1 - p.lark) * 110;
    if (lv && (lv.stage === 3 || lv.stage === 4 || lv.stage === 6) && rnd(k, day, 30) < 0.5) {
      const d = pick(DATES, k, day, 31); bed = 1290 + rnd(k, day, 37) * 60; add(1050 + rnd(k, day, 32) * 40, 'date', d[0], { note: d[1], other: lv.who });
    } else {
      const u = r(33);
      if (u < 0.28) { const a = pick(['skibowl', 'meadows'], i, day, 34); if (snow) add(1040, 'ski', a, { lift: pick(AREAS[a], i, day, 35), night: 1 }); else add(1040, 'hoops', 'park'); }
      else if (u < 0.42) add(1040, 'hoops', 'park');
      else if (u < 0.6) add(1050, 'film', 'cinema');
      else if (u < 0.8) add(1040, 'eat', pick(['brew', 'pizza', 'lodge'], i, day, 36));
      else add(1060, 'fire', p.home === 'lodge' ? 'lodge' : 'trillium');
    }
    add(bed, 'sleep', p.home);
    plans.set(id, S); return S;
  }

  /** Where is resident i at time t, and what are they up to? */
  function where(i, t, season = seasonOf(t)) {
    const c = clock(t), S = plan(i, c.day, season); let s = 0;
    while (s < S.length - 1 && S[s + 1].from <= c.min) s++;
    const g = S[s], sec = (c.min - g.from) * 60, ts = t / 1000;
    const out = { act: g.act, seg: g, x: 0, z: 0, dir: 0, up: 0, mode: 'stand', inside: false, idx: i };
    const spot = (o) => (o.act === 'hike' ? { x: TRAILS[o.trail].pts[0][0], z: TRAILS[o.trail].pts[0][1] } : o.act === 'ski' ? { x: LIFTS[o.lift].a[0], z: LIFTS[o.lift].a[1] } : place(o.where));
    let t0 = 0; const here = spot(g);
    if (s > 0) {
      const from = spot(S[s - 1]), dist = Math.hypot(from.x - here.x, from.z - here.z);
      if (dist > 0.1) {
        const far = dist > (M.old ? 9 : 4), m = far ? route(from, here) : measure([[from.x, from.z], [here.x, here.z]]), v = real ? (far ? 0.17 : 0.013) : far ? 1.25 : 0.4; t0 = m.len / v;
        if (sec < t0) { const [x, z, d] = along(m, sec * v); return Object.assign(out, { x, z, dir: d, mode: far ? 'drive' : 'walk', to: g }); }
      }
    }
    const e = sec - t0;
    if (g.act === 'sleep') return Object.assign(out, { x: here.x, z: here.z, inside: true, mode: 'sleep' });
    if (g.act === 'ski') {
      const L = LIFTS[g.lift], w0 = real ? 0.04 : 1, ride = 6 + L.len / (real ? 0.045 : 0.42), run = 5 + L.len / (real ? 0.075 : 0.8), cyc = ride + run + 7, q = e + rnd(i, 50) * cyc, n = Math.floor(q / cyc); let u = q - n * cyc;
      const dx = (L.b[0] - L.a[0]) / L.len, dz = (L.b[1] - L.a[1]) / L.len;
      if (u < ride) { const f = u / ride; return Object.assign(out, { x: L.a[0] + dx * L.len * f + dz * (real ? 0.03 : 0.32), z: L.a[1] + dz * L.len * f - dx * (real ? 0.03 : 0.32), dir: Math.atan2(dx, dz), mode: 'lift', f, lift: L }); }
      u -= ride; if (u > run) return Object.assign(out, { x: L.a[0] + (rnd(i, n, 52) - 0.5) * 1.6 * w0, z: L.a[1] + rnd(i, n, 53) * 1.2 * w0, dir: Math.atan2(dx, dz), mode: 'stand', lift: L });
      const pos = (f) => { const side = (rnd(i, n, 51) - 0.5) * Math.min(real ? 2.5 : 9, L.len * 0.6), w = Math.sin(f * L.len * (real ? 12 : 1.5) + i) * (real ? 0.04 : 0.55) * Math.sin(Math.PI * f), o = Math.sin(Math.PI * f) * side + w; return [L.b[0] - dx * L.len * f + dz * o, L.b[1] - dz * L.len * f - dx * o]; };
      const f = u / run, a = pos(f), b = pos(Math.min(1, f + 0.01));
      return Object.assign(out, { x: a[0], z: a[1], dir: Math.atan2(b[0] - a[0], b[1] - a[1]), mode: 'ski', lift: L, lean: Math.cos(f * L.len * (real ? 12 : 1.5) + i) });
    }
    if (g.act === 'hike') {
      const m = TRAILS[g.trail], q = (e * (real ? 0.012 : 0.22)) % (2 * m.len), back = q > m.len, [x, z, d] = along(m, back ? 2 * m.len - q : q);
      return Object.assign(out, { x, z, dir: back ? d + Math.PI : d, mode: 'walk', trail: m });
    }
    if (g.act === 'climb') { // real pace: leave in the dark, top out around sunrise, down by late morning
      const f = (c.min - g.from) / (690 - g.from), up = Math.min(1, f / 0.62), dn = Math.max(0, (f - 0.68) / 0.32), [x, z, d] = along(CLIMB, CLIMB.len * (up - dn));
      return Object.assign(out, { x: x + (rnd(i, 60) - 0.5) * (real ? 0.03 : 0.5), z, dir: dn ? d + Math.PI : d, mode: up === 1 && !dn ? 'stand' : 'walk', topped: up === 1 && !dn, climb: true });
    }
    if (g.act === 'skate' || g.act === 'paddle') {
      const a = ts * (real ? 0.02 : 0.12) + rnd(i, 61) * 6.28, r = 0.8 + rnd(i, 62) * 1.1;
      return Object.assign(out, { x: M.fx(47.6) + Math.cos(a) * r * 0.8, z: M.fz(149.8) + Math.sin(a) * r * (M.old ? 1.5 : 1), dir: -a, mode: g.act });
    }
    if (g.act === 'sled') { const T = 58, q = (ts + rnd(i, 61) * T) % T, dn = q > 45, k = dn ? 1 - (q - 45) / 13 : q / 45, a = [here.x - 0.75 - rnd(i, 62) * 0.3, here.z - 0.25], b = [a[0] - 0.1, a[1] - 0.5]; return Object.assign(out, { x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, dir: Math.atan2(b[0] - a[0], b[1] - a[1]) + (dn ? Math.PI : 0), mode: dn ? 'sled' : 'walk' }); }
    if (g.act === 'hoops') {
      const o1 = real ? 0.1 : 1, q = Math.floor(ts / 2.2), f = (ts / 2.2) % 1, w = (k) => [here.x + (rnd(i, q + k, 63) - 0.5) * 2.4 * o1, here.z + (rnd(i, q + k, 64) - 0.5) * 1.6 * o1], a = w(0), b = w(1);
      return Object.assign(out, { x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, dir: Math.atan2(b[0] - a[0], b[1] - a[1]), mode: 'walk', up: h32(i, q, 65) % 4 ? 0 : Math.sin(f * Math.PI) * 0.5 * (real ? 0.015 : 1) });
    }
    if (g.act === 'fire') { const a = rnd(i, 66) * 6.28, r = real ? 0.025 : 0.9, o = real ? 0.35 : 1; return Object.assign(out, { x: here.x + 1.8 * o + Math.cos(a) * r, z: here.z + o + Math.sin(a) * r, dir: Math.atan2(-Math.cos(a), -Math.sin(a)), mode: 'sit' }); }
    if (g.act === 'date') { const k = pairOf[i], sd = i < g.other ? -1 : 1, o = real ? 0.15 : 1, x = here.x + (rnd(k, 67) - 0.5) * 4 * o + sd * (real ? 0.005 : 0.27), z = here.z + rnd(k, 68) * 2.2 * o; return Object.assign(out, { x, z, dir: -sd * Math.PI / 2, mode: 'stand', heart: true }); }
    // everyone else potters about
    const o1 = real ? 0.09 : 1, pace = (14 + rnd(i, 69) * 10) * (real ? 4 : 1), q = Math.floor(ts / pace + rnd(i, 70)), f = Math.min(1, ((ts / pace + rnd(i, 70)) % 1) * 2.6);
    const w = (k) => { const a = rnd(i, q + k, 71) * 6.28, r = Math.min(1, e / 12) * (0.6 + rnd(i, q + k, 72) * (SPOTS[g.where] ? 2 : 4.6)) * o1; return [here.x + Math.cos(a) * r, here.z + 0.2 * o1 + Math.abs(Math.sin(a)) * r * 0.75]; }, a = w(0), b = w(1);
    return Object.assign(out, { x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, dir: Math.atan2(b[0] - a[0], b[1] - a[1]), mode: f < 1 ? 'walk' : 'stand', inside: rnd(i, Math.floor(ts / 300 + rnd(i, 74)), 73) < (g.act === 'film' ? 0.85 : 0.5) });
  }

  function doing(i, t, season) {
    const s = root.SIM.where(i, t, season), g = s.seg, pn = (k) => (k === 'trail' ? 'a trail' : place(k).n);
    if (s.mode === 'drive') return 'driving to ' + (s.to.act === 'sleep' ? 'bed' : s.to.act === 'ski' ? LIFTS[s.to.lift].n : pn(s.to.where));
    const b = people[i].board ? 'snowboarding' : 'skiing';
    const act = s.act === 'stroll' ? 'stroll' : g.act; return {
      sleep: 'asleep at ' + pn(g.where), eat: 'eating at ' + pn(g.where), work: 'working at ' + pn(g.where), film: 'at the pictures',
      ski: s.mode === 'lift' ? 'riding ' + (s.lift && s.lift.n) : b + ' off ' + (s.lift || LIFTS[g.lift] || {}).n + (g.night ? ' under the lights' : ''),
      hike: 'on ' + ((s.trail && s.trail.n) || 'an unnamed trail'), climb: s.topped ? 'standing on the summit' : 'climbing the south side',
      sled: s.mode === 'sled' ? 'sledding, screaming' : 'hauling a sled uphill', stroll: 'out for a wander in Government Camp', visit: 'having a chat', skate: 'skating on Trillium Lake', paddle: 'paddling on Trillium Lake', hoops: 'playing pickup basketball', fire: 'at a campfire', date: g.note
    }[act];
  }
  function thought(i, t, wx, season) {
    const p = people[i], s = root.SIM.where(i, t, season), l = romance(i, t), k = Math.floor(t / 20000), o = [];
    const them = l && people[l.who].name.split(' ')[0];
    if (s.mode === 'sleep') return pick(['zzz', 'zzz… no, YOU groom it…', 'zzz… huckleberries…'], i, k);
    if (s.mode === 'lift') o.push('Do not drop the glove. Do not drop the glove.', 'This is the best chair. Everyone else is wrong.', 'Is that a person or a very still tree?');
    if (s.mode === 'ski') o.push('Knees! Knees! Knees!', 'I hope somebody saw that turn.', 'I am the wind. I am also slightly out of control.');
    if (s.climb) o.push('One foot. Other foot. Snack.', s.topped ? 'I can see my car. I can see EVERYONE’S car.' : 'It smells like eggs. That means it’s working.');
    if (s.act === 'hike') o.push('That footprint was enormous.', 'I have been lost for a while and it’s lovely.');
    if (s.act === 'work') o.push('Being a ' + p.job + ' is mostly carrying things.', 'Four more hours, then ' + p.love + '.');
    if (s.act === 'date') o.push('Say something clever. “Nice… snow.” Nailed it.', them + ' laughed at my raven story!');
    if (s.act === 'fire') o.push('Marshmallow status: critical.', 'Something out there just hummed along.');
    if (s.mode === 'drive') o.push('Chains on. Playlist on.', 'Every car ahead of me is going to the same doughnut.');
    if (l) o.push(...[['Who is that person with the ' + pick(['red', 'blue', 'striped', 'enormous'], l.pair) + ' hat?'], ['I should save ' + them + ' a seat.'], ['Is it normal to memorise someone’s ski boots?'], [them + ' said “see you tomorrow”. Tomorrow!'], ['I’d share my last hand warmer with ' + them + '.'], ['It was CLEARLY my turn. ' + them + ' knows it.'], ['Fine. ' + them + ' can be the red pieces.']][l.stage]);
    if (wx) { if (wx.snow > 0.2) o.push('It’s dumping! Cancel everything!'); if (wx.temp < 22) o.push('My eyelashes have frozen. Fashion.'); if (wx.wind > 28) o.push('The wind has opinions today.'); }
    o.push('I want ' + p.want + '.', 'Thinking about ' + p.love + ' again.');
    return pick(o, i, k);
  }

  // ---- strange things, on the same shared clock ----
  const CRYPTIDS = [
    { id: 'yeti', n: 'the Yeti', near: 'the upper glaciers', path: measure([[88, 38], [92, 44], [90, 50], [84, 54], [80, 52], [86, 45], [88, 38]].map(two)), v: 0.3, win: [[0, 24]] },
    { id: 'bigfoot', n: 'Bigfoot', near: 'the woods above Trillium', path: measure([[58, 128], [62, 133], [60, 140], [54, 141], [52, 134], [58, 128]].map(two)), v: 0.35, win: [[5, 9], [16, 21]] },
    { id: 'nessie', n: 'Trilly the lake monster', near: 'Trillium Lake', path: measure([[46.6, 148.6], [48.6, 149.2], [48.6, 151], [47, 151], [46.6, 148.6]].map(two)), v: 0.2, win: [[0, 24]] },
    { id: 'ufo', n: 'a UFO', near: 'the summit', path: measure([[60, 60], [82, 35], [100, 60], [76, 78], [60, 60]].map(two)), v: 1.1, win: [[19, 24], [0, 5]] }
  ];
  function cryptid(k, t) {
    const c = CRYPTIDS[k], m = clock(t), hr = m.min / 60, slot = Math.floor(m.min / 20);
    const on = c.win.some(([a, b]) => hr >= a && hr < b) && rnd(k, m.day, slot, 90) < 0.16, [x, z, dir] = along(c.path, ((t / 1000) * c.v) % c.path.len);
    return { id: c.id, n: c.n, near: c.near, on, x, z, dir };
  }
  function nextSighting(t) {
    for (let q = 0; q < 432; q++) { const u = (Math.floor(t / 12e5) + q) * 12e5 + 1; for (let k = 0; k < 4; k++) if (cryptid(k, u).on) return { ...cryptid(k, u), at: Math.max(t, u) }; }
    return null;
  }

  /** What's worth gossiping about right now. */
  function gossip(t, season) {
    const o = [], f = (i) => people[i].name.split(' ')[0];
    for (let k = 0; k < 4; k++) { const c = cryptid(k, t); if (c.on) o.push({ x: c.x, z: c.z, s: 'Somebody just saw ' + c.n + ' near ' + c.near + '.' }); }
    for (const p of people) {
      if (p.none) continue; const s = root.SIM.where(p.i, t, season);
      if (s.act === 'date' && p.i < s.seg.other && s.mode === 'stand') o.push({ who: p.i, s: `${f(p.i)} and ${f(s.seg.other)} are ${s.seg.note}.` });
      else if (s.topped) o.push({ who: p.i, s: `${f(p.i)} is standing on top of Oregon.` });
      else if (s.climb && h32(p.i, 95) % 3 === 0) o.push({ who: p.i, s: `${f(p.i)} is climbing the south side.` });
      else if (!s.inside && s.act !== 'work' && s.act !== 'sleep' && h32(p.i, Math.floor(t / 6e5), 96) % 18 === 0) o.push({ who: p.i, s: `${f(p.i)} is ${doing(p.i, t, season)}.` });
    }
    const k = Math.floor(t / 6e5);
    return o.sort((a, b) => (h32(a.who | 0, k) - h32(b.who | 0, k)));
  }

  // ---- weather: the real forecast for the lodge ----
  function weather(t, src = D.wx) {
    const i = Math.floor((t / 1000 - src.t0) / 3600);
    if (i < 0 || i >= src.temp.length) return null;
    return { temp: src.temp[i], precip: src.precip[i], snow: src.snow[i], cloud: src.cloud[i] / 100, wind: src.wind[i], dir: src.dir[i], code: src.code[i] };
  }

  root.SIM = { COUNT,  get real() { return real; }, set real(v) { real = !!v; }, TRUE, CLIMB, N, P, SPOTS, LIFTS, TRAILS, CRYPTIDS, TRAITS, dayPlan: plan, people, clock, sun, seasonOf, where, doing, thought, romance, cryptid, nextSighting, gossip, weather, rnd, h32, pick, place, route, along };
})(typeof window === 'undefined' ? globalThis : window);
