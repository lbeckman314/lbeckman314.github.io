/* The minimap: a little illustrated trail map, inked and washed in each look's own colours. */
(function () {
  const S = SIM, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), hx = (h) => { const c = new THREE.Color(h); return [c.r * 255, c.g * 255, c.b * 255]; }, mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f), css = (c, a = 1) => `rgba(${c.map(Math.round)},${a})`;

  function draw(w, px, G) {
    const L = w.look, p = L.pal, cv = document.createElement('canvas'); cv.width = cv.height = px; const g = cv.getContext('2d'), n = G.n, q = n / px, big = px > 600, im = g.createImageData(px, px), D = im.data, paper = hx(L.ui.paper), ink = hx(L.ui.ink), snow = mix(paper, [255, 255, 255], 0.75), wood = mix(paper, hx(p.forest[0]), 0.62), field = mix(paper, hx(p.meadow[0]), 0.5), rock = mix(paper, hx(p.rock[0]), 0.4), blue = mix(paper, hx(p.water[0]), 0.72), H = G.H, u = px / MAP.N;
    const at = (i, j) => Math.min(n - 1, (j + 0.5) * q | 0) * n + Math.min(n - 1, (i + 0.5) * q | 0), step = big ? 100 : 250;
    for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
      const c = at(i, j), e = at(Math.min(px - 1, i + 1), j), s = at(i, Math.min(px - 1, j + 1)), h = H[c], sn = w.snowy[c] / 255, k = G.cover[c], nz = G.noise(i * 0.9, j * 0.9) - 0.5; let v = k === 1 ? wood : k === 2 ? field : rock; if (sn > 0.45 + nz * 0.3) v = snow; else if (sn > 0.2) v = mix(v, snow, 0.4);
      const o = 6 * q | 0, a = c - o - o * n, b = c + o + o * n, sh = a >= 0 && b < n * n ? (H[a] - H[b]) / (o * 28) : 0, lit = sh > 0.33 ? 2 : sh > 0.12 ? 1 : 0; v = mix(v, ink, lit * 0.13 + nz * 0.05); // two flat washes of shade, like a brush would lay them
      if (Math.floor(h / step) !== Math.floor(H[e] / step) || Math.floor(h / step) !== Math.floor(H[s] / step)) v = mix(v, ink, big ? 0.2 : 0.13); if ((G.wr[c] & 7) >= 4) v = blue; else if ((G.wr[e] & 7) >= 4 || (G.wr[s] & 7) >= 4) v = mix(ink, blue, 0.4); const d = (j * px + i) * 4; D[d] = v[0]; D[d + 1] = v[1]; D[d + 2] = v[2]; D[d + 3] = 255;
    } g.putImageData(im, 0, 0); g.lineCap = g.lineJoin = 'round';
    // a scatter of inked trees, thicker where the forest is
    const gap = big ? 15 : 12, sz = big ? 6.5 : 4.6, dark = css(mix(hx(p.tree[0]), ink, 0.35)), leaf = css(mix(hx((p.leaf || p.tree)[0]), paper, 0.12)), fir = css(mix(hx(p.tree[1]), paper, 0.18)); for (let j = 0; j < px / gap; j++) for (let i = 0; i < px / gap; i++) { const x = (i + 0.2 + S.rnd(i, j, 1) * 0.7) * gap, y = (j + 0.2 + S.rnd(i, j, 2) * 0.7) * gap; if (x > px - 4 || y > px - 4 || G.cover[at(x | 0, y | 0)] !== 1 || S.rnd(i, j, 3) < 0.25) continue; const r = S.rnd(i, j, 4) < 0.12 * (L.round || 1), s = sz * (0.8 + S.rnd(i, j, 5) * 0.5); g.beginPath(); if (r) g.arc(x, y - s * 0.6, s * 0.5, 0, 7); else { g.moveTo(x, y - s * 1.5); g.lineTo(x + s * 0.5, y); g.lineTo(x - s * 0.5, y); g.closePath(); } g.fillStyle = r ? leaf : fir; g.fill(); g.lineWidth = big ? 0.9 : 0.6; g.strokeStyle = dark; g.stroke(); }
    const path = (pts, wd, c, dash = []) => { g.beginPath(); pts.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](x * u, z * u)); g.lineWidth = wd; g.strokeStyle = c; g.setLineDash(dash); g.stroke(); g.setLineDash([]); }, un = (a) => { const o = []; let x = 0, z = 0; for (let i = 0; i < a.length; i += 2) o.push([(x += a[i]) / 1000, (z += a[i + 1]) / 1000]); return o; }, k = big ? 1.9 : 1;
    for (const [, r] of TOWN.w) { path(un(r), 3.4 * k, css(ink, 0.85)); path(un(r), 1.9 * k, css(mix(paper, [255, 214, 120], 0.45))); } if (big) for (const [wd, r] of TOWN.r) if (wd < 9) path(un(r), 1.2, css(ink, 0.55));
    if (w.rail) { const P = [...w.rail.P, w.rail.P[0]]; path(P, 2.6 * k, css(paper)); path(P, 1.5 * k, css(ink)); path(P, 4 * k, css(ink), [1 * k, 5 * k]); }
    for (const l of S.LIFTS) { path([l.a, l.b], 1.1 * k, css(hx(L.ui.accent), 0.9), [3 * k, 2 * k]); } g.strokeStyle = css(ink); g.lineWidth = 3 * k; g.strokeRect(1.5 * k, 1.5 * k, px - 3 * k, px - 3 * k); if (big) { g.lineWidth = 1; g.strokeRect(11, 11, px - 22, px - 22); }
    { const x = px - 24 * k, y = px - 26 * k, s = 11 * k; g.beginPath(); g.arc(x, y, s, 0, 7); g.fillStyle = css(paper); g.fill(); g.lineWidth = k; g.strokeStyle = css(ink); g.stroke(); g.beginPath(); g.moveTo(x, y - s * 1.25); g.lineTo(x + s * 0.35, y); g.lineTo(x, y + s * 0.7); g.lineTo(x - s * 0.35, y); g.closePath(); g.fillStyle = L.ui.accent; g.fill(); g.stroke(); } // north
    return cv;
  }

  /** little inked landmarks, drawn live so they stay crisp at any size */
  const ART = {
    lodge: (g) => { g.moveTo(-9, 5); g.lineTo(-9, -1); g.lineTo(-4, -5); g.lineTo(0, -10); g.lineTo(4, -5); g.lineTo(9, -1); g.lineTo(9, 5); g.closePath(); }, govy: (g) => { for (const x of [-6, 1]) { g.moveTo(x - 3, 5); g.lineTo(x - 3, 0); g.lineTo(x + 1.5, -5); g.lineTo(x + 6, 0); g.lineTo(x + 6, 5); g.closePath(); } },
    summit: (g) => { g.moveTo(-9, 5); g.lineTo(-1, -9); g.lineTo(9, 5); g.closePath(); g.moveTo(-4, -4); g.lineTo(-1, -1); g.lineTo(1, -4); g.lineTo(3, -2); }, meadows: (g) => { g.moveTo(-7, 6); g.lineTo(6, -7); g.lineTo(8, -7); g.moveTo(7, 6); g.lineTo(-6, -7); g.lineTo(-8, -7); }, skibowl: (g) => { g.moveTo(-8, -5); g.quadraticCurveTo(0, 13, 8, -5); g.closePath(); },
    trillium: (g) => { g.moveTo(-8, 0); g.quadraticCurveTo(0, -8, 6, 0); g.lineTo(9, -4); g.lineTo(9, 4); g.lineTo(6, 0); g.quadraticCurveTo(0, 8, -8, 0); }, mirror: (g) => { g.ellipse(0, 0, 8, 4, 0, 0, 7); }, silcox: (g) => { g.moveTo(-5, 4); g.lineTo(-5, -1); g.lineTo(0, -6); g.lineTo(5, -1); g.lineTo(5, 4); g.closePath(); }
  };
  function icon(g, k, x, y, s, ink, fill) { g.save(); g.translate(x, y); g.scale(s, s); g.beginPath(); (ART[k] || ART.silcox)(g); g.lineJoin = 'round'; g.lineWidth = 4.5; g.strokeStyle = fill; g.stroke(); if (k !== 'meadows') { g.fillStyle = fill; g.fill(); } g.lineWidth = 1.7; g.strokeStyle = ink; g.stroke(); g.restore(); }
  window.TRAILMAP = { draw, icon };
})();
