/* What lies about on open ground: rocks, drifts, brush, tufts, logs, tracks. Nothing here is a real
 * object on a real map; it is what stops a field from being a blank. The same patch always holds the
 * same things. Three sizes of patch: big things from far off, small ones only once you are close.
 */
(function () {
  const T = THREE, S = SIM, HF = MAP.H, PI = Math.PI, rnd = S.rnd, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const SNOW = '#f4f7fb', LIL = '#d9e0ee', ROCK = '#8b8078', ROCK2 = '#a3988c', BARK = '#6d5140', CUT = '#d2ad7c';
  // one tall, more or less, and sitting on the ground
  const SHAPES = {
    drift: (b) => b.add('gem', 2.6, 0.62, 1.5, 0, 0.05, 0, SNOW, 0.2).add('gem', 1.5, 0.5, 1.1, 1, 0.03, 0.4, LIL, 0.9).add('gem', 1.2, 0.36, 0.9, -1.1, 0.02, -0.35, SNOW, 2.1),
    rock: (b) => b.add('gem', 1.2, 0.95, 1, 0, 0.3, 0, '#fff', 0.3, 0.2).add('gem', 0.7, 0.55, 0.65, 0.65, 0.15, 0.3, '#ece6df', 1.2).add('gem', 0.4, 0.3, 0.4, -0.55, 0.08, 0.45, '#fff', 2),
    cap: (b) => b.add('gem', 1.25, 0.8, 1.05, 0, 0.26, 0, ROCK, 0.3, 0.2).add('gem', 1.16, 0.42, 0.96, 0, 0.56, 0, SNOW, 0.3).add('gem', 0.72, 0.5, 0.65, 0.68, 0.12, 0.3, ROCK2, 1.2).add('gem', 0.66, 0.24, 0.6, 0.68, 0.32, 0.3, SNOW, 1.2),
    bush: (b) => { b.add('gem', 0.85, 0.7, 0.8, 0, 0.32, 0, '#fff', 0.4).add('gem', 0.62, 0.52, 0.6, 0.42, 0.22, 0.14, '#e4e0d4', 1.3).add('gem', 0.56, 0.46, 0.56, -0.36, 0.2, 0.22, '#f6f2e6', 2.2); },
    twigs: (b) => { for (let i = 0; i < 9; i++) { const a = i * 2.4, l = 0.7 + (i % 3) * 0.18; b.add('box', 0.035, l, 0.035, Math.sin(a) * 0.16, l * 0.45, Math.cos(a) * 0.16, i % 2 ? '#7d4f3e' : '#94624a', a, 0.42); } b.add('gem', 0.9, 0.16, 0.8, 0, 0.02, 0, SNOW); },
    fir: (b) => { b.add('box', 0.1, 0.3, 0.1, 0, 0.12, 0, BARK); for (let i = 0; i < 3; i++) b.add('spike', 0.82 - i * 0.2, 0.5, 0.82 - i * 0.2, 0, 0.42 + i * 0.28, 0, ['#55704f', '#5f7c55', '#6a8a5c'][i], i); },
    snowfir: (b) => { b.add('box', 0.1, 0.3, 0.1, 0, 0.1, 0, BARK); for (let i = 0; i < 3; i++) b.add('spike', 0.86 - i * 0.2, 0.36, 0.86 - i * 0.2, 0, 0.34 + i * 0.28, 0, '#5b7560', i).add('spike', 0.74 - i * 0.19, 0.32, 0.74 - i * 0.19, 0, 0.43 + i * 0.28, 0, SNOW, i + 0.3); },
    log: (b) => b.add('cyl', 0.26, 2, 0.26, 0, 0.13, 0, BARK, 0, 0, PI / 2).add('cyl', 0.2, 0.03, 0.2, 1.01, 0.13, 0, CUT, 0, 0, PI / 2).add('cyl', 0.2, 0.03, 0.2, -1.01, 0.13, 0, CUT, 0, 0, PI / 2).add('cyl', 0.09, 0.4, 0.09, 0.3, 0.3, 0.1, BARK, 0, 0.5, 0.3),
    stump: (b) => b.add('cyl', 0.55, 0.42, 0.55, 0, 0.2, 0, BARK).add('cyl', 0.47, 0.03, 0.47, 0, 0.42, 0, CUT).add('gem', 0.3, 0.16, 0.24, 0.3, 0.06, 0.12, '#7f8f56'),
    tuft: (b) => { for (let i = 0; i < 7; i++) { const a = i * 2.4, l = 0.6 + (i % 3) * 0.2; b.add('spike', 0.13, l, 0.13, Math.sin(a) * 0.15, l * 0.42, Math.cos(a) * 0.15, i % 2 ? '#fff' : '#e8dfc4', a, 0.35); } },
    bloom: (b) => { for (let i = 0; i < 6; i++) { const a = i * 2.4, r = 0.12 + (i % 3) * 0.14, h = 0.4 + (i % 2) * 0.22, x = Math.sin(a) * r, z = Math.cos(a) * r; b.add('box', 0.03, h, 0.03, x, h / 2, z, '#7c9a55').add('gem', 0.17, 0.13, 0.17, x, h, z, '#fff'); } },
    stones: (b) => { for (let i = 0; i < 6; i++) { const a = i * 2.4, r = 0.15 * i; b.add('gem', 0.26 - i * 0.02, 0.16, 0.22, Math.sin(a) * r, 0.05, Math.cos(a) * r, i % 2 ? '#fff' : '#ded6cc', a); } },
    prints: (b) => { for (let i = 0; i < 9; i++) for (const [x, z] of [[-0.05, 0], [0.05, 0.03], [0, 0.14]]) b.add('disc', 0.055, 0.012, 0.08, x + Math.sin(i * 0.5) * 0.14, 0.006, z + (i - 4) * 0.34, '#b9c3d8'); }
  };
  class Scatter {
    constructor(w) {
      this.w = w; this.trash = []; this.cells = new Map(); this.at = null; this.set = {}; const m = w.mat({ vertexColors: true }), { Build } = WORLD, cap = w.small ? 600 : 1500;
      for (const k in SHAPES) { const b = new Build(); SHAPES[k](b); const g = b.geo(), low = k === 'prints'; const o = w.inst(g, m, cap, !low, true); o.count = 0; o.castShadow = !low && k !== 'drift'; o.setColorAt(0, new T.Color('#fff')); o.name = 'scatter-' + k; this.set[k] = o; } this.cap = cap;
    }
    /** what one patch holds: nothing, or [kind, x, y, z, size, turn, tint, flatten] */
    cell(l, i, j) {
      const key = (l * 4096 + i) * 8192 + j; let q = this.cells.get(key); if (q !== undefined) return q; if (this.cells.size > 40000) this.cells.clear(); const D = [0.27, 0.088, 0.036][l], r = (n) => rnd(i * 7919 + j, 700 + l * 10 + n), x = (i + r(1)) * D, z = (j + r(2)) * D, w = this.w, G = VISTA.G; q = null;
      if (x > 1.2 && z > 1.2 && x < HF * 2 - 1.2 && z < HF * 2 - 1.2) {
        const c = Math.floor(z * 10) * G.n + Math.floor(x * 10), sn = w.snowAt(x, z), cv = G.cover[c], run = (G.pi[c] & 7) > 0, h = G.H[c], win = w.season === 'winter', clump = G.noise(x * 6, z * 6), near = (m) => !w.space || w.space.clear(x, z, m);
        if (!(G.wr[c] & 7) && !((G.wr[c + 1] | G.wr[c - 1] | G.wr[c + G.n] | G.wr[c - G.n]) & 7)) {
          const slope = Math.abs(w.bil(x + 0.08, z) - w.bil(x - 0.08, z)) + Math.abs(w.bil(x, z + 0.08) - w.bil(x, z - 0.08)), white = sn > 0.55, p = r(3), s = r(4), T3 = (l) => l[Math.floor(r(5) * l.length)]; let k = null, z0 = 0.03, tint = '#ffffff', flat = 1;
          if (l === 0 && p < 0.36 + clump * 0.6) {
            if (white) { if (run) { if (s < 0.3) { k = 'drift'; z0 = 0.05; flat = 0.5; } } else if (s < 0.5) { k = 'drift'; z0 = 0.06 + r(6) * 0.07; flat = 0.7; } else if (s < 0.72 || h > 2050) { k = 'cap'; z0 = 0.03 + r(6) ** 2 * 0.07; } else { k = 'snowfir'; z0 = 0.05 + r(6) * 0.08; } }
            else if (cv !== 1) { if (s < 0.28) { k = 'rock'; z0 = 0.022 + r(6) ** 2 * 0.05; tint = T3([ROCK, ROCK2, '#96897a']); } else if (s < 0.62) { k = 'bush'; z0 = 0.035 + r(6) * 0.03; tint = win ? T3(['#8d7a52', '#7d8354', '#8f5e44', '#6f7a4c']) : T3(['#7f9a52', '#92a858', '#6d8a4c']); } else if (s < 0.84) { k = 'fir'; z0 = 0.05 + r(6) * 0.09; } else { k = 'log'; z0 = 0.024 + r(6) * 0.012; } }
            if (k && !near(z0 * (k === 'drift' ? 1.7 : 1) + 0.03)) k = null;
          } else if (l === 1 && p < 0.34 + clump * 0.6) {
            if (white) { if (!run) { if (s < 0.3) { k = 'twigs'; z0 = 0.02 + r(6) * 0.014; } else if (s < 0.56) { k = 'cap'; z0 = 0.01 + r(6) * 0.012; } else if (s < 0.8) { k = 'prints'; z0 = 0.05; } else { k = 'drift'; z0 = 0.018 + r(6) * 0.016; flat = 0.6; } } else if (s < 0.12) { k = 'drift'; z0 = 0.018; flat = 0.4; } }
            else if (s < 0.4) { k = 'tuft'; z0 = 0.013 + r(6) * 0.011; tint = win ? T3(['#cdb878', '#b9a765', '#a4a45e']) : T3(['#9db85e', '#b3c169', '#88a655']); } else if (s < 0.58) { k = 'bush'; z0 = 0.015 + r(6) * 0.014; tint = win ? T3(['#9a6b4a', '#84854e', '#7a7f50']) : T3(['#86a254', '#74914c']); } else if (s < 0.74) { k = 'rock'; z0 = 0.007 + r(6) * 0.012; tint = T3([ROCK, ROCK2, '#7f8570']); } else if (s < 0.84) { k = 'stump'; z0 = 0.016; } else if (s < 0.92) { k = 'log'; z0 = 0.012; } else if (!win) { k = 'bloom'; z0 = 0.018; tint = T3(['#f0c93f', '#e8745a', '#8f7fd6', '#ffffff']); } else { k = 'stones'; z0 = 0.024; tint = ROCK2; }
            if (k && !near(z0 + 0.012)) k = null;
          } else if (l === 2 && p < 0.3 + clump * 0.6) {
            if (white) { if (!run && s < 0.3) { k = 'stones'; z0 = 0.008; tint = ROCK2; } else if (!run && s < 0.42) { k = 'twigs'; z0 = 0.008; } }
            else if (s < 0.74) { k = 'tuft'; z0 = 0.006 + r(6) * 0.007; tint = win ? T3(['#d8c486', '#bfae6c', '#a9a964', '#c9b06a']) : T3(['#a8c266', '#bccb72', '#93ae5a']); } else if (s < 0.9 || win) { k = 'stones'; z0 = 0.011; tint = T3([ROCK, ROCK2]); } else { k = 'bloom'; z0 = 0.01; tint = T3(['#f0c93f', '#e8745a', '#8f7fd6', '#ffffff']); }
            if (k && !near(z0 + 0.004)) k = null;
          }
          if (k && slope * (k === 'prints' || k === 'log' ? 1.6 : 1) < 0.16) q = [k, x, w.bil(x, z) - slope * z0 * 1.2, z, z0, r(7) * 6.283, new T.Color(tint).multiplyScalar(0.92 + r(8) * 0.16), flat];
        }
      }
      this.cells.set(key, q); return q;
    }
    update(f) {
      const v = f.view, a = this.at; if (a && Math.hypot(a[0] - f.cx, a[1] - f.cz) < v * 0.3 && Math.abs(Math.log(a[2] / v)) < 0.06) return; this.at = [f.cx, f.cz, v]; const n = {}; for (const k in this.set) n[k] = 0;
      // [cell, seen until this view, how far out], each shrinking away before it goes
      [[0.27, 9, Math.min(9, v * 3 + 1.4)], [0.088, 2.3, Math.min(3, v * 2.1 + 0.4)], [0.036, 0.62, Math.min(1.05, v * 2 + 0.2)]].forEach(([D, far, R], l) => {
        const see = 1 - sm(far * 0.6, far, v); if (see <= 0) return; if (this.w.small) R *= 0.75; const i0 = Math.floor((f.cx - R) / D), i1 = Math.floor((f.cx + R) / D), j0 = Math.floor((f.cz - R) / D), j1 = Math.floor((f.cz + R) / D);
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const q = this.cell(l, i, j); if (!q) continue; const [k, x, y, z, s0, t, c, fl] = q, d = Math.hypot(x - f.cx, z - f.cz) / R; if (d > 1 || n[k] >= this.cap) continue; const s = s0 * see * (1 - sm(0.8, 1, d)); if (s < 1e-4) continue; const o = this.set[k], m = o.instanceMatrix.array, e = n[k] * 16, C = Math.cos(t) * s, N = Math.sin(t) * s; m[e] = C; m[e + 1] = 0; m[e + 2] = -N; m[e + 3] = 0; m[e + 4] = 0; m[e + 5] = s * fl; m[e + 6] = 0; m[e + 7] = 0; m[e + 8] = N; m[e + 9] = 0; m[e + 10] = C; m[e + 11] = 0; m[e + 12] = x - HF; m[e + 13] = y; m[e + 14] = z - HF; m[e + 15] = 1; o.setColorAt(n[k]++, c); }
      });
      for (const k in this.set) { const o = this.set[k]; o.count = n[k]; o.visible = n[k] > 0; o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; } this.n = n;
    }
  }
  window.SCATTER = { Scatter };
})();
