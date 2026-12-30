/* Folding the map. The real mountain is 16.8 km across and mostly trees, so the walk between
 * places is long and empty. Here the places keep their full size and the wild parts in between
 * are drawn in, like pleats in a skirt: nothing is moved past anything else, only closer.
 * Runs before everything else, on the raw data, so the rest of the code never knows.
 * An address that names one of the older looks (#storybook, #hollowxl…) leaves the map unfolded.
 */
(function () {
  const D = window.HOOD, old = /^#(?!trainsetxl$|shots$)./.test(location.hash), N0 = 168, N = old ? N0 : 72, H = N / 2;
  // stretches that keep their real width, west to east and north to south
  const KEEP = [[[19.4, 22.4], [26.4, 38], [41.2, 43.2], [47, 49.4], [68.2, 71.8], [103.6, 107]], [[34.6, 36.6], [66.4, 68], [80.6, 83.6], [110.6, 116.2], [148.2, 151.4]]];
  const bend = (keep) => {
    const M = N0 * 10, w = new Float64Array(M + 1), soft = 1.6, k = new Float64Array(M + 1); for (let i = 0; i <= M; i++) { let d = 99; for (const [a, b] of keep) d = Math.min(d, i / 10 < a ? a - i / 10 : i / 10 > b ? i / 10 - b : 0); const u = Math.max(0, 1 - d / soft); k[i] = u * u * (3 - 2 * u); }
    let a = 0, b = 0; for (let i = 0; i < M; i++) { a += k[i] / 10; b += (1 - k[i]) / 10; } const s = (N - a) / b, C = new Float64Array(M + 1); for (let i = 0; i <= M; i++) { w[i] = old ? 1 : s + (1 - s) * k[i]; if (i) C[i] = C[i - 1] + w[i - 1] / 10; } const end = C[M], q = N / end; for (let i = 0; i <= M; i++) { C[i] *= q; w[i] *= q; }
    const to = (x) => { if (old) return x; if (x <= 0) return x * w[0]; if (x >= N0) return N + (x - N0) * w[M]; const i = Math.min(M - 1, Math.floor(x * 10)); return C[i] + (C[i + 1] - C[i]) * (x * 10 - i); };
    const from = (x) => { if (old) return x; if (x <= 0) return x / w[0]; if (x >= N) return N0 + (x - N) / w[M]; let a = 0, b = M; while (b - a > 1) { const m = (a + b) >> 1; if (C[m] <= x) a = m; else b = m; } return (a + (x - C[a]) / (C[b] - C[a])) / 10; };
    return { to, from, at: (x) => (old ? 1 : w[Math.max(0, Math.min(M, Math.round(x * 10)))]) };
  };
  const X = bend(KEEP[0]), Z = bend(KEEP[1]), fx = X.to, fz = Z.to, pt = (p) => [fx(p[0]), fz(p[1])], line = (l) => l.map(pt);
  const un = (a) => { const o = []; let x = 0, z = 0; for (let i = 0; i < a.length; i += 2) o.push([(x += a[i]) / 1000, (z += a[i + 1]) / 1000]); return o; }, re = (p) => { const o = []; let x = 0, z = 0; for (const [a, b] of p) { const i = Math.round(a * 1000), j = Math.round(b * 1000); o.push(i - x, j - z); x = i; z = j; } return o; }, thin = (p, m) => p.filter((q, i) => !i || i === p.length - 1 || Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) > m || true);
  window.MAP = { old, N, H, fx, fz, ux: X.from, uz: Z.from, kx: X.at, kz: Z.at, pt };
  if (old) { MAP.town = MAP.detail = MAP.rail = () => {}; return; }
  // these two arrive later, as scripts of their own: fold them the moment they land
  for (const [k, f] of [['TOWN', 'town'], ['RAILPATH', 'rail']]) { let v; Object.defineProperty(window, k, { configurable: true, get: () => v, set: (x) => { MAP[f](x); v = x; } }); }

  // the light data every look shares
  { const h = new Array(N * N), f = new Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const c = Math.min(167, Math.floor(Z.from(j + 0.5))) * N0 + Math.min(167, Math.floor(X.from(i + 0.5))); h[j * N + i] = D.h[c]; f[j * N + i] = D.f[c]; } D.h = h; D.f = f.join(''); D.n = N; }
  D.roads.forEach((r) => { r[1] = line(r[1]).filter((q, i, a) => !i || i === a.length - 1 || Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) > 0.02); }); D.trails.forEach((r) => { r[1] = line(r[1]); }); D.streams = D.streams.map(line); D.lifts.forEach((l) => { [l[1], l[2]] = pt([l[1], l[2]]); [l[3], l[4]] = pt([l[3], l[4]]); }); D.places.forEach((p) => { [p[2], p[3]] = pt([p[2], p[3]]); });

  /** the baked town: buildings travel whole, everything long and thin is folded along its length */
  MAP.town = (K) => {
    if (K.folded) return; K.folded = true; K.b.forEach((b) => { let x = 0, z = 0, t = 0; for (const q of b[3]) { const a = q[2] * q[3]; x += q[0] * a; z += q[1] * a; t += a; } if (!t) return; x /= t * 1000; z /= t * 1000; const dx = fx(x) - x, dz = fz(z) - z; b[4] = [dx, dz]; for (const q of b[3]) { q[0] += dx * 1000; q[1] += dz * 1000; } });
    K.p.forEach((l) => { const p = un(l[1]); l[2] = [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length]; l[1] = re(line(p)); });
    K.l.forEach((l) => { const a = [l[2] / 1000, l[3] / 1000], b = [a[0] + l[4] / 1000, a[1] + l[5] / 1000], A = pt(a), B = pt(b), len = Math.hypot(B[0] - A[0], B[1] - A[1]); l[7] = a; let last = 0; l[6] = l[6].map((q) => q / 1000).filter((f) => { const p = pt([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]), g = Math.hypot(p[0] - A[0], p[1] - A[1]) / len; if ((g - last) * len < 0.5 || (1 - g) * len < 0.3) return false; last = g; return true; }).map((f) => Math.hypot(...pt([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]).map((v, i) => v - A[i])) / len * 1000); [l[2], l[3]] = A.map((v) => v * 1000); [l[4], l[5]] = [(B[0] - A[0]) * 1000, (B[1] - A[1]) * 1000]; });
    for (const k of ['r', 'w']) K[k].forEach((r) => { r[1] = re(line(un(r[1]))); }); K.s.forEach((r) => { r[2] = re(line(un(r[2]))); });
  };
  /** the railway keeps a post every 10 m, so re-space it after folding and ease the tighter bends */
  MAP.rail = (R) => {
    if (R.folded) return; R.folded = true; let P = line(un(R.p)); const n = P.length, hold = new Set(R.stops.map((s) => s[1])), near = (i) => { let d = 1e9; for (const s of hold) d = Math.min(d, Math.min((i - s + n) % n, (s - i + n) % n)); return d; }; for (let k = 0; k < 60; k++) P = P.map((q, i) => (near(i) < 5 ? q : [0, 1].map((a) => q[a] / 2 + (P[(i + n - 1) % n][a] + P[(i + 1) % n][a]) / 4)));
    const cum = [0]; for (let i = 1; i <= n; i++) cum.push(cum[i - 1] + Math.hypot(P[i % n][0] - P[i - 1][0], P[i % n][1] - P[i - 1][1])); const len = cum[n], m = Math.round(len * 10), out = []; for (let q = 0, i = 0; q < m; q++) { const d = q * len / m; while (cum[i + 1] < d) i++; const f = (d - cum[i]) / (cum[i + 1] - cum[i] || 1), a = P[i], b = P[(i + 1) % n]; out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); } R.stops.forEach((s) => { s[1] = Math.round(cum[s[1]] / len * m) % m; }); R.p = re(out);
  };
  /** the 10 m map: heights blend; roads, rivers and runs take the strongest cell they cover, so nothing thin gets lost in a pleat */
  MAP.detail = (g) => {
    const n0 = g.n, n = N * 10, a = Array.from({ length: n + 1 }, (_, i) => X.from(i / 10) * 10), b = Array.from({ length: n + 1 }, (_, i) => Z.from(i / 10) * 10), H = new Float32Array(n * n), cover = new Uint8Array(n * n), wr = new Uint8Array(n * n), pi = new Uint8Array(n * n);
    for (let j = 0; j < n; j++) { const z = Math.min(n0 - 1.001, Math.max(0, (b[j] + b[j + 1]) / 2 - 0.5)), J = z | 0, v = z - J, j0 = Math.floor(b[j] + 0.02), j1 = Math.max(j0 + 1, Math.min(n0, Math.floor(b[j + 1] + 0.02))); for (let i = 0; i < n; i++) { const x = Math.min(n0 - 1.001, Math.max(0, (a[i] + a[i + 1]) / 2 - 0.5)), I = x | 0, u = x - I, c = J * n0 + I, o = j * n + i; H[o] = (g.H[c] * (1 - u) + g.H[c + 1] * u) * (1 - v) + (g.H[c + n0] * (1 - u) + g.H[c + n0 + 1] * u) * v; cover[o] = g.cover[Math.round(z) * n0 + Math.round(x)];
      const i0 = Math.floor(a[i] + 0.02), i1 = Math.max(i0 + 1, Math.min(n0, Math.floor(a[i + 1] + 0.02))); let w = 0, r = 0, p = 0, e = 0, wet = 0; for (let q = j0; q < j1; q++) for (let k = i0; k < i1; k++) { const s = g.wr[q * n0 + k], t = g.pi[q * n0 + k]; w = Math.max(w, s & 7); wet += s & 7; r = Math.max(r, s >> 3); p = Math.max(p, t & 7); e = Math.max(e, t >> 3); } wr[o] = Math.round(Math.max(wet / (j1 - j0) / (i1 - i0), w * 0.42)) | r << 3; pi[o] = p | e << 3; } }
    Object.assign(g, { n, H, cover, wr, pi });
  };
})();
