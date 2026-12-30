/* The big-country renderer: the same residents on a 10 m map, seen through a
 * perspective camera. Ground and forest are cut into 196 chunks, each built at
 * the detail its size on screen deserves, a few milliseconds per frame.
 */
(function () {
  const T = THREE, S = SIM, { World } = WORLD, PI = Math.PI, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const C = 120, U0 = 0.1; let G = null, pending = null; // C cells per chunk, U0 world units per cell

  function load() {
    return pending || (pending = (async () => {
      const get = (f) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = f; s.onload = ok; s.onerror = () => no(new Error(f + ' did not load')); document.head.append(s); }); await Promise.all([window.DETAIL || get('detail.js'), window.TOWN || get('town.js')]);
      const D = window.DETAIL, un = async (b) => { const s = atob(b), a = new Uint8Array(s.length); for (let i = 0; i < a.length; i++) a[i] = s.charCodeAt(i); return new Uint8Array(await new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); };
      const [h, f, cover, wr, pi] = await Promise.all(D.parts.map(un)), wide = (b, n) => { const o = new Int32Array(n * n), m = n * n; for (let i = 0; i < m; i++) { const z = b[i] | (b[i + m] << 8); o[i] = z & 1 ? -((z + 1) >> 1) : z >> 1; } for (let j = 1; j < n; j++) for (let i = 0; i < n; i++) o[j * n + i] += o[(j - 1) * n + i]; for (let j = 0; j < n; j++) for (let i = 1; i < n; i++) o[j * n + i] += o[j * n + i - 1]; return o; };
      const n = D.n, hi = wide(h, n), H = new Float32Array(n * n); for (let i = 0; i < H.length; i++) H[i] = hi[i] / 2;
      // ridges catch light and gullies hold shade: height against a blurred copy
      const blur = new Float32Array(H), tmp = new Float32Array(n * n), r = 9; for (const [a, b, st, ln] of [[blur, tmp, 1, n], [tmp, blur, n, 1]]) for (let j = 0; j < n; j++) { let q = 0; const o = j * ln, g = (i) => a[o + clamp(i, 0, n - 1) * st]; for (let i = -r; i <= r; i++) q += g(i); for (let i = 0; i < n; i++) { b[o + i * st] = q / (2 * r + 1); q += g(i + r + 1) - g(i - r); } }
      const M = 512, nz = new Float32Array(M * M); for (const [p, w] of [[8, 0.5], [16, 0.25], [32, 0.15], [128, 0.1]]) for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const x = i / M * p, y = j / M * p, a = x | 0, b = y | 0, u = sm(0, 1, x - a), v = sm(0, 1, y - b), R = (q, s) => S.rnd(q % p, s % p, p); nz[j * M + i] += w * ((R(a, b) * (1 - u) + R(a + 1, b) * u) * (1 - v) + (R(a, b + 1) * (1 - u) + R(a + 1, b + 1) * u) * v); }
      delete window.DETAIL; G = { n, H, blur, cover, wr, pi, F: wide(f, D.r + 1), r: D.r, rc: D.rc, noise: (x, y) => nz[((y | 0) & 511) * M + ((x | 0) & 511)] };
      return G;
    })().catch((e) => { pending = null; throw e; }));
  }

  // a cheap per-cell random number: thousands of trees per chunk need one
  const hash = (i, s) => { let h = Math.imul(i ^ 0x5bd1e995, 0x9e3779b1) ^ Math.imul(s, 0x85ebca6b); h ^= h >>> 15; h = Math.imul(h, 0xc2b2ae35); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

  class Vista extends World {
    terrain() {
      const L = this.look, n = G.n, ex = 38 * L.ex, Y = this.Y = new Float32Array(n * n); this.high = L.real ? (h) => (h - 866) / 100 * L.ex : (h) => (h > 866 ? Math.pow((h - 866) / 2542, 1.32) * ex : (h - 866) / 2542 * ex * 0.3);
      const far = new Float32Array((G.r + 1) ** 2); for (let i = 0; i < far.length; i++) far[i] = this.high(G.F[i]); this.far = far; const o = G.r / 2 * G.rc, w1 = G.r + 1;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const c = j * n + i, e = L.slab ? 99 : Math.min(i, j, n - 1 - i, n - 1 - j); Y[c] = this.high(G.H[c]); if (e < 90) { // ease into the coarse landscape so there is no cliff at the edge
        const x = ((i + 0.5) * U0 - 84 + o) / G.rc, z = ((j + 0.5) * U0 - 84 + o) / G.rc, a = x | 0, b = z | 0, f = x - a, g = z - b, k = b * w1 + a; const y = (far[k] * (1 - f) + far[k + 1] * f) * (1 - g) + (far[k + w1] * (1 - f) + far[k + w1 + 1] * f) * g; Y[c] = y + (Y[c] - y) * sm(0, 90, e); } }
      // level a little ground under the big buildings
      if (L.real) this.grade(Y, n); else for (const [x, z, r] of [[73, 84.9, 2.9], [105.5, 84.6, 2.6], [22.6, 116, 1.8], [70.8, 67.6, 1.1], [32, 111.6, 3], [37.5, 112, 2]]) { const y = this.bil(x, z), i0 = x / U0 | 0, j0 = z / U0 | 0, q = Math.ceil(r * 16); for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { const c = (j0 + j) * n + i0 + i; Y[c] = y + (Y[c] - y) * sm(0.8, 1.6, Math.hypot(i, j) * U0 / r); } }
      this.paint(); if (L.slab) this.slab(); else this.horizon(); this.focus = 100; this.chunks = []; this.queue = []; this.age = 0; this.step = 1; this.geoCache = {};
      const k = n / C; for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) { let lo = 1e9, hi = -1e9; for (let j = 0; j <= C; j += 6) for (let i = 0; i <= C; i += 6) { const y = Y[Math.min(n - 1, b * C + j) * n + Math.min(n - 1, a * C + i)]; lo = Math.min(lo, y); hi = Math.max(hi, y); } const w = C * U0; this.chunks.push({ a, b, g: {}, t: {}, s: new T.Sphere(new T.Vector3((a + 0.5) * w - 84, (lo + hi) / 2, (b + 0.5) * w - 84), Math.hypot(w * 0.71, (hi - lo) / 2) + 1) }); }
      for (const c of this.chunks) this.ground8(c, 8);
    }
    /** soft shade under the trees and round the houses, baked into the ground so it costs nothing to draw */
    roots() {
      const n = G.n, a = new Float32Array(n * n), b = new Float32Array(n * n), o = new Uint8Array(n * n); for (let i = 0; i < a.length; i++) a[i] = G.cover[i] === 1 && !(this.bare && this.bare[i]) ? 1 : 0;
      for (let j = 0; j < n; j++) for (let i = 2; i < n - 2; i++) { const c = j * n + i; b[c] = (a[c - 2] + a[c - 1] * 2 + a[c] * 3 + a[c + 1] * 2 + a[c + 2]) / 9; } for (let c = 2 * n; c < a.length - 2 * n; c++) o[c] = (b[c - 2 * n] + b[c - n] * 2 + b[c] * 3 + b[c + n] * 2 + b[c + 2 * n]) / 9 * 72;
      for (const t of this.town || []) for (const [x, z, w, d, th] of t.w) { const r = Math.hypot(w, d) / 2 + 0.3, cs = Math.cos(th), si = Math.sin(th); for (let j = Math.max(0, (z - r) / U0 | 0); j < Math.min(n, (z + r) / U0); j++) for (let i = Math.max(0, (x - r) / U0 | 0); i < Math.min(n, (x + r) / U0); i++) { const X = (i + 0.5) * U0 - x, Z = (j + 0.5) * U0 - z, u = Math.max(0, Math.abs(X * cs + Z * si) - w / 2), v = Math.max(0, Math.abs(-X * si + Z * cs) - d / 2), c = j * n + i; o[c] = Math.max(o[c], 88 * (1 - sm(0, 0.26, Math.hypot(u, v)))); } }
      return o;
    }
    /** colour, slope and road maps for the whole region, from cover, height and season */
    paint() {
      const L = this.look, p = L.pal, n = G.n, A = new Uint8Array(n * n * 4), B = new Uint8Array(n * n * 4), sn = this.snowy = new Uint8Array(n * n), roots = L.real && this.roots(), Y = this.Y, H = G.H, rgb = (h) => { const c = new T.Color(h); return [c.r * 255, c.g * 255, c.b * 255]; };
      const cool = L.dormant && this.season === 'winter' ? new T.Color(L.dormant) : null, P = {}; for (const k of ['forest', 'meadow', 'rock', 'snow', 'ice', 'sand', 'dirt']) P[k] = p[k].map((h) => rgb(cool && (k === 'meadow' || k === 'forest') ? new T.Color(h).lerp(cool, k === 'meadow' ? 0.72 : 0.4) : h)); const line = this.snowline(), cold = this.season === 'winter' || this.season === 'spring', o = [0, 0, 0], two = (a, f) => { for (let k = 0; k < 3; k++) o[k] = a[0][k] + (a[1][k] - a[0][k]) * f; };
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const c = j * n + i, l = i ? c - 1 : c, r = i < n - 1 ? c + 1 : c, u = j ? c - n : c, d = j < n - 1 ? c + n : c, h = H[c], gx = (H[r] - H[l]) / 20, gz = (H[d] - H[u]) / 20, slope = Math.hypot(gx, gz), w = G.cover[c], n1 = G.noise(i * 0.7, j * 0.7), n2 = G.noise(i * 3.1 + 90, j * 3.1), pist = G.pi[c] & 7, ice = G.pi[c] >> 3;
        let s = sm(-110, 110, h - line - (n1 - 0.5) * 520 - (n2 - 0.5) * 160 + clamp(-gz, -0.8, 0.8) * 190); s *= 1 - 0.8 * sm(0.75, 1.5, slope + (n2 - 0.5) * 0.7);
        if (cold && (pist > 2 || (this.white && this.white[c]))) s = Math.max(s, 0.96); if (w === 5) s = Math.max(s, this.season === 'summer' ? 0.55 : 0.8);
        if (w === 1) two(P.forest, n2); else if (w === 2) two(P.meadow, n1 * 0.6 + n2 * 0.4); else if (w === 3) two(P.dirt, n2); else if (w === 4 && slope < 0.3 && h < 1900) two(P.sand, n2); else two(P.rock, clamp(n2 * 0.8 + ((h * 0.021) % 1) * 0.35, 0, 1));
        if (roots) s = s * 0.45 + sm(0.3, 0.7, s + (hash(c, 31) - 0.5) * 0.3 + (n2 - 0.5) * 0.5) * 0.55; // melt goes in patches
        const q = w === 1 ? s * 0.86 : s, S2 = P.snow[0], I = P.ice[0], iq = ice > 3 ? 0.5 * (1 - n2 * 0.7) : 0, ao = clamp(1 + (h - G.blur[c]) * 0.0075, 0.74, 1.12) * (roots ? 1 - roots[c] / 255 * (1 - q * 0.75) : 1); for (let k = 0; k < 3; k++) A[c * 4 + k] = clamp((o[k] + (S2[k] + (I[k] - S2[k]) * iq - o[k]) * q) * ao, 0, 255);
        A[c * 4 + 3] = (G.wr[c] & 7) * 36; sn[c] = s * 255; const nx = -(Y[r] - Y[l]) / 0.2, nz = -(Y[d] - Y[u]) / 0.2, m = 1 / Math.hypot(nx, 1, nz); B[c * 4] = (nx * m * 0.5 + 0.5) * 255; B[c * 4 + 1] = (m * 0.5 + 0.5) * 255; B[c * 4 + 2] = (nz * m * 0.5 + 0.5) * 255; B[c * 4 + 3] = (G.wr[c] >> 3) * 36;
      }
      { // the minimap: the same colours, shaded from the north-west
        const m = 420, q = n / m, cv = (this.mini = document.createElement('canvas')); cv.width = cv.height = m; const g = cv.getContext('2d'), im = g.createImageData(m, m), D = im.data, wc = rgb(this.season === 'winter' ? '#b9d6e2' : p.water[0]), rc = rgb(L.ui.ink); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { let r = 0, a = 0, b = 0, sh = 0, wet = 0, road = 0; for (let y = 0; y < q; y += 2) for (let x = 0; x < q; x += 2) { const c = ((j * q + y) * n + i * q + x) * 4; r += A[c]; a += A[c + 1]; b += A[c + 2]; sh += (B[c] - 127) * -0.7 + (B[c + 2] - 127) * -0.7; if (A[c + 3] > 125) wet++; if (B[c + 3] > 125) road++; } const o = (j * m + i) * 4, f = clamp(1.04 + sh / 4 / 190, 0.55, 1.4) / 4; let v = [r * f, a * f, b * f]; if (wet > 1) v = wc; if (road) v = v.map((e, k) => e + (rc[k] - e) * 0.5); D[o] = v[0]; D[o + 1] = v[1]; D[o + 2] = v[2]; D[o + 3] = 255; } g.putImageData(im, 0, 0);
      }
      const tx = (d) => { const t = new T.DataTexture(d, n, n, T.RGBAFormat); t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; this.trash.push(t); return t; }, cube = L.cubes, u = { mapA: { value: tx(A) }, mapN: { value: tx(B) }, cRoad: { value: new T.Color(p.road[0]) }, cWater: { value: this.season === 'winter' ? new T.Color(p.ice[0]).lerp(new T.Color(p.water[0]), 0.25) : new T.Color(p.water[0]) }, frozen: { value: this.season === 'winter' ? 1 : 0 }, cEarth: { value: new T.Color(p.earth[0]) }, uTime: this.u.uTime };
      this.gm = new T.MeshLambertMaterial(); this.trash.push(this.gm); this.gm.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, u); s.vertexShader = `varying vec3 vP; ${cube ? 'attribute vec2 cuv; varying vec2 vC; varying vec3 vNN;' : ''}\n` + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n vP=position; ${cube ? 'vC=cuv; vNN=normal;' : ''}`);
        s.fragmentShader = `uniform sampler2D mapA,mapN; uniform vec3 cRoad,cWater,cEarth; uniform float uTime,frozen; varying vec3 vP; ${cube ? 'varying vec2 vC; varying vec3 vNN;' : ''}
          float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }\n` + s.fragmentShader.replace('#include <color_fragment>', `
          vec2 uvw=${cube ? 'vC' : '(vP.xz+84.)/168.'}; vec4 A=texture2D(mapA,uvw), M=texture2D(mapN,uvw); float px=length(fwidth(vP.xz)), nr=smoothstep(.05,.004,px);
          float a1=vn(vP.xz*9.), a2=vn(vP.xz*37.), a3=vn(vP.xz*140.); vec3 g=A.rgb; ${cube ? 'g*=.94+.12*h2(floor(uvw*1680.));' : 'g*=1.+nr*' + (L.calm || 1).toFixed(2) + '*((a1-.5)*.16+(a2-.5)*.22+(a3-.5)*.2);'}
          float road=smoothstep(.4,.6,M.a)${this.look.real ? '*smoothstep(.02,.06,px)' : ''}, wet=smoothstep(.45,.6,A.a); g=mix(g,cRoad*(.92+.16*a2),road); float rip=vn(vP.xz*22.+uTime*.35)*.6+vn(vP.xz*41.-uTime*.3)*.4; vec3 wc=mix(cWater*(.8+.4*rip)+pow(rip,7.)*.5*smoothstep(.09,.02,px),cWater*(.9+.12*a1+.08*step(.93,1.-abs(a2-.5)*2.)*smoothstep(.05,.01,px)),frozen); g=mix(g,wc,wet);
          ${cube ? 'if(abs(vNN.y)<.5&&wet<.5) g=mix(g*.9,mix(g,cEarth,.45)*.85,1.-smoothstep(.62,.85,dot(g,vec3(.33))));' : ''} diffuseColor.rgb=g;`).replace('#include <normal_fragment_maps>', cube ? '' : `vec3 nw=M.rgb*2.-1.; nw.x+=nr*(vn(vP.xz*30.)-.5)*.3; nw.z+=nr*(vn(vP.zx*30.+9.)-.5)*.3; ${this.look.facet ? 'vec3 fn=normalize(cross(dFdx(vP),dFdy(vP))); nw=mix(nw,fn*sign(fn.y),' + this.look.facet.toFixed(2) + ');' : ''} nw=mix(nw,vec3(0.,1.,0.),wet); normal=normalize((viewMatrix*vec4(nw,0.)).xyz);`);
      }; this.gm.customProgramCacheKey = () => 'vista' + !!cube + !!L.real + (L.facet || 0) + (L.calm || 1);
    }
    horizon() { // 208 km of Oregon and Washington at 800 m, so there is something to look out at
      const n = G.r + 1, p = [], c = [], ix = [], pal = this.look.pal, F = pal.forest.map((h, i) => new T.Color(h).lerp(new T.Color(pal.tree[i]), 0.55)), M = new T.Color(pal.meadow[1]), R = new T.Color(pal.rock[0]), W = new T.Color(pal.snow[0]), q = new T.Color(), line = this.snowline(), o = G.r / 2 * G.rc;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const h = Math.max(0, G.F[j * n + i]), x = i * G.rc - o, z = j * G.rc - o, nn = G.noise(i * 9, j * 9); p.push(x, this.far[j * n + i] - 0.03, z); q.copy(F[0]).lerp(F[1], nn); if (x > 330 || h < 120) q.lerp(M, x > 330 ? 0.75 : 0.45); if (h > 1900) q.lerp(R, 0.7); q.lerp(W, sm(-150, 250, h - line - 80 - (nn - 0.5) * 300)); c.push(q.r, q.g, q.b); }
      for (let j = 0; j < G.r; j++) for (let i = 0; i < G.r; i++) { const x = (i + 0.5) * G.rc - o, z = (j + 0.5) * G.rc - o; if (Math.abs(x) < 84 && Math.abs(z) < 84) continue; const a = j * n + i; ix.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals(); const hm = new T.MeshLambertMaterial({ vertexColors: true, flatShading: !!this.look.cubes }); this.trash.push(hm);
      hm.onBeforeCompile = (s) => { s.vertexShader = 'varying vec3 vP;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vP=position;'); s.fragmentShader = 'varying vec3 vP; float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n float fw=length(fwidth(vP.xz)); diffuseColor.rgb*=.62+.3*vn(vP.xz*.21)+.24*vn(vP.xz*.7)+(vn(vP.xz*3.7)-.5)*.5*smoothstep(.4,.05,fw)+.17;'); }; this.mesh(g, hm, false, false);
    }
    bil(x, z) { const n = G.n; x = clamp(x / U0 - 0.5, 0, n - 1.001); z = clamp(z / U0 - 0.5, 0, n - 1.001); const i = x | 0, j = z | 0, f = x - i, g = z - j, c = j * n + i, Y = this.Y; return (Y[c] * (1 - f) + Y[c + 1] * f) * (1 - g) + (Y[c + n] * (1 - f) + Y[c + n + 1] * f) * g; }
    cube(i, j, s) { const n = G.n, q = U0 * s * 0.5; return Math.round(this.Y[clamp(j * s + (s >> 1), 0, n - 1) * n + clamp(i * s + (s >> 1), 0, n - 1)] / q) * q; }
    ground(x, z) { if (!this.look.cubes) return this.bil(x, z); const s = this.step || 1; return this.cube(Math.floor(x / U0 / s), Math.floor(z / U0 / s), s); }
    snowAt(x, z) { return this.snowy[clamp(z / U0 | 0, 0, G.n - 1) * G.n + clamp(x / U0 | 0, 0, G.n - 1)] / 255; }

    ground8(c, s) {
      if (c.g[s]) return c.g[s]; const g = this.look.cubes ? this.cubesGeo(c, s) : this.skin(c, s), m = new T.Mesh(g, this.gm); g.boundingSphere = c.s; m.castShadow = m.receiveShadow = true; m.frustumCulled = true; m.visible = false; this.scene.add(m); return (c.g[s] = { m, at: this.age });
    }
    skin(c, s) {
      const k = C / s, w = k + 1, n = G.n, Y = this.Y, p = new Float32Array((w * w + 4 * w) * 3); let q = 0; const v = (i, j, dy) => { const a = Math.min(n - 1, c.a * C + i * s), b = Math.min(n - 1, c.b * C + j * s); p[q++] = (a + 0.5) * U0 - 84; p[q++] = Y[b * n + a] - dy; p[q++] = (b + 0.5) * U0 - 84; };
      for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) v(i, j, 0); const sk = 0.25 * s; for (let i = 0; i < w; i++) v(i, 0, sk); for (let i = 0; i < w; i++) v(i, k, sk); for (let j = 0; j < w; j++) v(0, j, sk); for (let j = 0; j < w; j++) v(k, j, sk);
      if (!this.geoCache[s]) { const ix = []; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const a = j * w + i; ix.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); } const e = w * w; for (let i = 0; i < k; i++) for (const [o, f, r] of [[0, (t) => t, 0], [w, (t) => k * w + t, 1], [2 * w, (t) => t * w, 1], [3 * w, (t) => t * w + k, 0]]) { const a = f(i), b = f(i + 1), d = e + o + i, h = d + 1; if (r) ix.push(a, d, b, b, d, h); else ix.push(a, b, d, b, h, d); } this.geoCache[s] = new T.BufferAttribute(new Uint16Array(ix), 1); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); if (!this.flat || this.flat.count < p.length / 3) { const f = new Float32Array(p.length); for (let i = 1; i < f.length; i += 3) f[i] = 1; this.flat = new T.BufferAttribute(f, 3); } g.setAttribute('normal', this.flat.count === p.length / 3 ? this.flat : new T.BufferAttribute(this.flat.array.slice(0, p.length), 3)); g.setIndex(this.geoCache[s]); return g;
    }
    cubesGeo(c, s) {
      const k = C / s, w = U0 * s, i0 = c.a * k, j0 = c.b * k, P = [], N = [], V = [], I = [], n = G.n / s; let q = 0; const H = new Float32Array((k + 2) * (k + 2)), at = (i, j) => H[(j + 1) * (k + 2) + i + 1]; for (let j = -1; j <= k; j++) for (let i = -1; i <= k; i++) H[(j + 1) * (k + 2) + i + 1] = this.cube(i0 + i, j0 + j, s);
      const quad = (a, b, d, e, x, y, z, u, v) => { P.push(...a, ...b, ...d, ...e); N.push(x, y, z, x, y, z, x, y, z, x, y, z); V.push(u, v, u, v, u, v, u, v); I.push(q, q + 1, q + 2, q, q + 2, q + 3); q += 4; };
      for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
        const y = at(i, j), x = (i0 + i) * w - 84, z = (j0 + j) * w - 84, X = x + w, Z = z + w, u = (i0 + i + 0.5) / n, v = (j0 + j + 0.5) / n; quad([x, y, Z], [X, y, Z], [X, y, z], [x, y, z], 0, 1, 0, u, v); const e = 0.5 * s, r = i === k - 1, l = !i, f = j === k - 1, b = !j; let h;
        if ((h = at(i + 1, j) - (r ? e : 0)) < y) quad([X, h, Z], [X, h, z], [X, y, z], [X, y, Z], 1, 0, 0, u, v); if ((h = at(i - 1, j) - (l ? e : 0)) < y) quad([x, h, z], [x, h, Z], [x, y, Z], [x, y, z], -1, 0, 0, u, v); if ((h = at(i, j + 1) - (f ? e : 0)) < y) quad([x, h, Z], [X, h, Z], [X, y, Z], [x, y, Z], 0, 0, 1, u, v); if ((h = at(i, j - 1) - (b ? e : 0)) < y) quad([X, h, z], [x, h, z], [x, y, z], [X, y, z], 0, 0, -1, u, v);
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(N), 3)); g.setAttribute('cuv', new T.BufferAttribute(new Float32Array(V), 2)); g.setIndex(new T.BufferAttribute(new Uint32Array(I), 1)); return g;
    }

    trees() { // three tree models, from a proper little fir down to a speck
      const cube = this.look.cubes, B = WORLD.Build, k = (f) => { const b = new B(); f(b); return b.geo(); }, g = (v) => new T.Color(v, v, v);
      this.treeGeo = cube ? [k((b) => { b.add('box', 0.62, 0.3, 0.62, 0, 0.26, 0, g(0.82)).add('box', 0.44, 0.3, 0.44, 0, 0.54, 0, g(0.95)).add('box', 0.24, 0.3, 0.24, 0, 0.84, 0, g(1.1)); }), k((b) => { b.add('box', 0.6, 0.5, 0.6, 0, 0.26, 0, g(0.86)).add('box', 0.3, 0.5, 0.3, 0, 0.74, 0, g(1.05)); }), k((b) => { b.add('box', 0.55, 0.9, 0.55, 0, 0.4, 0, g(0.95)); })]
        : [k((b) => { b.add('spike', 0.56, 0.5, 0.56, 0, 0.3, 0, g(0.72)).add('spike', 0.44, 0.44, 0.44, 0, 0.55, 0, g(0.92), 0.5).add('spike', 0.29, 0.4, 0.29, 0, 0.82, 0, g(1.12), 1); }), k((b) => { b.add('spike4', 0.56, 0.66, 0.56, 0, 0.34, 0, g(0.8)).add('spike4', 0.36, 0.6, 0.36, 0, 0.72, 0, g(1.08), 0.8); }), k((b) => { b.add('spike4', 0.56, 1, 0.56, 0, 0.5, 0, g(0.95)); })]; this.treeGeo.forEach((q) => this.trash.push(q));
      this.tm = new T.MeshLambertMaterial({ vertexColors: true }); this.trash.push(this.tm); this.cut = { value: 0 }; this.tm.onBeforeCompile = (s) => { s.uniforms.uTime = this.u.uTime; s.uniforms.cut = this.cut; s.fragmentShader = 'uniform float cut;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if(vViewPosition.z<cut*(.8+.2*fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5))) discard;'); // trees step aside for close-ups
        s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n transformed.xz+=sin(uTime*1.4+instanceMatrix[3].xz*1.7)*.022*position.y*position.y;\n#endif'); };
      this.keepClear = [...Object.entries(S.P).filter(([q]) => q !== 'river' && q !== 'summit').map(([, q]) => [q.x, q.z, 1.9]), ...Object.values(S.SPOTS).map((q) => [q[1], q[2] - 0.4, 0.9])];
    }
    /** a chunk's 16 blocks, made the first time the camera comes close */
    blocks(c) {
      if (c.sub) return c.sub; const Y = this.Y, n = G.n, m = C / 4, w = m * U0; c.sub = []; for (let b = c.b * 4; b < c.b * 4 + 4; b++) for (let a = c.a * 4; a < c.a * 4 + 4; a++) { let lo = 1e9, hi = -1e9; for (let j = 0; j <= m; j += 5) for (let i = 0; i <= m; i += 5) { const y = Y[Math.min(n - 1, b * m + j) * n + Math.min(n - 1, a * m + i)]; lo = Math.min(lo, y); hi = Math.max(hi, y); } c.sub.push({ a, b, m, t: {}, s: new T.Sphere(new T.Vector3((a + 0.5) * w - 84, (lo + hi) / 2 + 0.15, (b + 0.5) * w - 84), Math.hypot(w * 0.71, (hi - lo) / 2 + 0.2) + 0.1) }); } return c.sub;
    }
    wood(c, tier) {
      if (c.t[tier] !== undefined) return c.t[tier]; const m = c.m || C, wd = m * U0, L = this.look, n = G.n, p = [0.42, 0.15, 0.06][tier] * L.density * (this.small ? 0.6 : 1) * (L.cubes ? 0.75 : 1), up = [1, 1.35, 1.95][tier], M = [], K = [], g = L.pal.tree.map((h) => new T.Color(h)), W = new T.Color(L.pal.dust), q = new T.Color(), box = this.keepClear.filter(([x, z, r]) => Math.abs(x - (c.a + 0.5) * wd) < wd / 2 + r && Math.abs(z - (c.b + 0.5) * wd) < wd / 2 + r);
      for (let j = c.b * m; j < (c.b + 1) * m; j++) for (let i = c.a * m; i < (c.a + 1) * m; i++) {
        const k = j * n + i; if (G.cover[k] !== 1 || hash(k, 1) > p || G.wr[k] & 63 || (this.bare && this.bare[k]) || (G.pi[k] & 7) > 2) continue; const x = (i + hash(k, 2)) * U0, z = (j + hash(k, 3)) * U0; if (box.some(([a, b, r]) => (a - x) ** 2 + (b - z) ** 2 < r * r)) continue;
        const h = G.H[k], s = (0.17 + hash(k, 4) * 0.17) * up * (1 - 0.45 * sm(1550, 1950, h)) * (L.treeSize || 1), a = L.cubes ? 0 : hash(k, 5) * 6.28, sl = L.slim || 1, cs = Math.cos(a) * s * sl, sn = Math.sin(a) * s * sl, y = (L.cubes && !tier ? this.cube(i, j, 1) : this.Y[k]) - 0.015; M.push(cs, 0, -sn, 0, 0, s * (0.9 + hash(k, 6) * 0.45), 0, 0, sn, 0, cs, 0, x - 84, y, z - 84, 1);
        const f = 0.8 + hash(k, 7) * 0.4; q.copy(g[hash(k, 8) * g.length | 0]).multiplyScalar(f * (0.86 + G.noise(i * 0.5, j * 0.5) * 0.3)).lerp(W, this.snowy[k] / 255 * (0.3 + hash(k, 9) * 0.4)); K.push(q.r, q.g, q.b);
      }
      if (!M.length) return (c.t[tier] = null); const o = new T.InstancedMesh(this.treeGeo[tier], this.tm, 1); o.instanceMatrix = new T.InstancedBufferAttribute(new Float32Array(M), 16); o.instanceColor = new T.InstancedBufferAttribute(new Float32Array(K), 3); o.count = M.length / 16; o.boundingSphere = c.s; o.castShadow = tier < 2; o.receiveShadow = tier < 2; o.visible = false; this.scene.add(o); return (c.t[tier] = { m: o, at: this.age });
    }
    ribbons() { // the forest carries on past the map, thinning with distance
      if (this.look.slab) return;
      const L = this.look, n = Math.round((this.small ? 14000 : 46000) * Math.min(1.5, L.density)), o = new T.InstancedMesh(this.treeGeo[2], this.tm, n), g = L.pal.tree.map((h) => new T.Color(h)), m = new T.Matrix4(), q = new T.Color(), w = G.r + 1, off = G.r / 2 * G.rc; let k = 0;
      for (let i = 0; k < n && i < n * 2; i++) { const d = 84 + Math.pow(hash(i, 21), 1.7) * 85, t = (hash(i, 22) * 2 - 1) * d, sd = hash(i, 23) * 4 | 0, x = sd < 2 ? t : sd === 2 ? d : -d, z = sd < 2 ? (sd ? d : -d) : t, a = (x + off) / G.rc, b = (z + off) / G.rc, c = (b | 0) * w + (a | 0), f = a % 1, e = b % 1, F = this.far, y = f + e < 1 ? F[c] + (F[c + 1] - F[c]) * f + (F[c + w] - F[c]) * e : F[c + w + 1] + (F[c + w] - F[c + w + 1]) * (1 - f) + (F[c + 1] - F[c + w + 1]) * (1 - e); if (G.noise(x * 6 + 900, z * 6 + 900) > 0.62) continue; const s = 0.42 + hash(i, 24) * 0.4; m.makeScale(s, s * (0.9 + hash(i, 25) * 0.5), s).setPosition(x, y - 0.05, z); o.setMatrixAt(k, m); q.copy(g[i % g.length]).multiplyScalar(0.75 + hash(i, 26) * 0.4); o.setColorAt(k++, q); }
      o.count = k; o.frustumCulled = false; this.trash.push(o); this.scene.add(o);
    }
 quad() { super.quad(); this.cam = new T.PerspectiveCamera(L_FOV, 1, 1, 1500); Object.assign(this.pu, { eye: { value: new T.Vector3() }, far: { value: 100 }, sunV: { value: new T.Vector3(0, 1, 0) }, sunC: { value: new T.Color() } }); }

    camera(w, h) {
      const v = this.view_, a = w / h, c = this.cam, t = Math.tan(L_FOV * PI / 360), hh = a < 1 ? v.v / Math.max(a, 0.62) * 0.8 : v.v, R = hh / t, near = 1 - sm(3, 45, v.v), p = clamp(v.pitch + (this.look.pitch - 0.6) - near * 0.16, 0.05, 1.5), up = this.look.real ? clamp(R * 0.12, 0.025, 0.35) : 0.35;
      c.aspect = a; c.near = Math.max(0.004, R * 0.06); c.far = R + 1500; c.position.set(v.tx + Math.sin(v.az) * Math.cos(p) * R, v.ty + Math.sin(p) * R, v.tz + Math.cos(v.az) * Math.cos(p) * R);
      if (Math.abs(c.position.x) < 84 && Math.abs(c.position.z) < 84) c.position.y = Math.max(c.position.y, this.bil(c.position.x + 84, c.position.z + 84) + up); // never under the snow
      c.lookAt(v.tx, v.ty, v.tz); c.updateProjectionMatrix(); c.updateMatrixWorld(); this.hh = hh; this.R = R; return c;
    }
    render(R, x, y, w, h, dpr, cx, cw, shadows) {
      const c = this.camera(w, h), f = Vista.f, m = Vista.m, L2 = this.look, k = h * dpr / 2 / Math.tan(L_FOV * PI / 360), t0 = performance.now(); this.age++; f.setFromProjectionMatrix(m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); const want = [];
      this.pu.eye.value.copy(c.position); this.pu.far.value = this.R; this.pu.sunV.value.copy(this.sun.position).sub(this.sun.target.position).normalize(); this.pu.sunC.value.copy(this.sun.color); this.sun.shadow.normalBias = (this.sun.shadow.camera.right || 100) / 1024 * 0.9;
      for (const q of this.chunks) {
        for (const s in q.g) q.g[s].m.visible = false; for (const s in q.t) if (q.t[s]) q.t[s].m.visible = false; if (q.sub) for (const o of q.sub) for (const s in o.t) if (o.t[s]) o.t[s].m.visible = false;
        const near = Math.max(0.5, c.position.distanceTo(q.s.center) - q.s.radius * 0.6), ppu = k / near * (this.thrift || 1) * (this.small ? 0.62 : 1), seen = f.intersectsSphere(Vista.s.set(q.s.center, q.s.radius + 2)); if (!seen && near > this.R * 1.1) continue;
        const s = ppu > 78 ? 1 : ppu > 34 ? 2 : ppu > 15 ? 4 : 8, t = ppu > 105 ? 0 : ppu > 38 ? 1 : 2; let g = q.g[s]; if (!g && this.sync) g = this.ground8(q, s); if (!g) { want.push([near + (seen ? 0 : 500), q, s, 0]); g = [2, 4, 8, 1].map((o) => q.g[o]).find(Boolean); } g.m.visible = true; g.at = this.age;
        if (t < 2) { // close enough to matter: choose per block
          let all = true; const pick = []; for (const o of this.blocks(q)) { const d = Math.max(0.3, c.position.distanceTo(o.s.center) - o.s.radius * 0.7), p = k / d * (this.thrift || 1) * (this.small ? 0.62 : 1), e = p > (L2.near0 || 105) ? 0 : p > 38 ? 1 : 2, vis = f.intersectsSphere(o.s), dark = d < this.R * 1.7; if (!vis && !dark) continue; let g = o.t[e]; if (g === undefined && this.sync) g = this.wood(o, e); if (g === undefined) { want.push([d + 2 + (vis ? 0 : 300), o, e, 1]); g = [1, 2, 0].map((b) => o.t[b]).find((v) => v !== undefined); } if (g === undefined) { if (vis) all = false; } else if (g) pick.push(g); }
          if (all) { for (const g of pick) { g.m.visible = true; g.at = this.age; } continue; } // until the first set is ready, the coarse forest stands in
        }
        let o = q.t[t]; if (t < 2) { o = q.t[2]; if (o === undefined) o = this.wood(q, 2); } if (o === undefined && this.sync) o = this.wood(q, t); if (o === undefined) { want.push([near + 5 + (seen ? 0 : 500), q, t, 1]); o = [1, 2, 0].map((b) => q.t[b]).find(Boolean); } if (o) { o.m.visible = true; o.at = this.age; }
      }
      want.sort((a, b) => a[0] - b[0]); for (const [, q, s, tree] of want) { if (tree) this.wood(q, s); else this.ground8(q, s); if (performance.now() - t0 > 7) break; } this.step = (() => { const p = k / this.R * (this.thrift || 1) * (this.small ? 0.62 : 1); return p > 78 ? 1 : p > 34 ? 2 : p > 15 ? 4 : 8; })();
      if (this.age % 90 === 0) for (const q of this.chunks) { for (const s in q.g) if (+s < 8 && this.age - q.g[s].at > 240) { this.scene.remove(q.g[s].m); q.g[s].m.geometry.dispose(); delete q.g[s]; } for (const s in q.t) if (+s < 2 && q.t[s] && this.age - q.t[s].at > 240) { this.scene.remove(q.t[s].m); q.t[s].m.dispose(); delete q.t[s]; } if (q.sub) for (const o of q.sub) for (const s in o.t) if (o.t[s] && this.age - o.t[s].at > 240) { this.scene.remove(o.t[s].m); o.t[s].m.dispose(); delete o.t[s]; } }
      this.sync = false; super.render(R, x, y, w, h, dpr, cx, cw, shadows);
    }
    /** the patch of ground on screen, as four map corners */
    patch() { const c = this.cam, y = this.view_.ty, o = c.position; return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const d = new T.Vector3(a, b, 0.5).unproject(c).sub(o).normalize(), t = d.y < -0.02 ? Math.min((y - o.y) / d.y, this.R * 3) : this.R * 3; return [o.x + d.x * t + 84, o.z + d.z * t + 84]; }); }
    /** walk the ray under this pixel until it meets the ground */
    pick(px, py, w, h) { const c = this.cam, d = new T.Vector3(px / w * 2 - 1, 1 - py / h * 2, 0.5).unproject(c).sub(c.position).normalize(), p = c.position.clone(); let t = 0, st = this.R * 0.01; for (let i = 0; i < 900; i++) { t += st; const x = p.x + d.x * t + 84, z = p.z + d.z * t + 84; if (x > 0 && z > 0 && x < 168 && z < 168 && p.y + d.y * t < this.bil(x, z)) { let a = t - st, b = t; for (let q = 0; q < 12; q++) { const m = (a + b) / 2; if (p.y + d.y * m < this.bil(p.x + d.x * m + 84, p.z + d.z * m + 84)) b = m; else a = m; } return [p.x + d.x * b + 84, p.z + d.z * b + 84, 0]; } st = Math.max(st, t * 0.004); } return null; }
    dispose() { for (const q of this.chunks) { for (const s in q.g) q.g[s].m.geometry.dispose(); for (const s in q.t) if (q.t[s]) q.t[s].m.dispose(); if (q.sub) for (const o of q.sub) for (const s in o.t) if (o.t[s]) o.t[s].m.dispose(); } super.dispose(); }
  }
  const L_FOV = 26; Vista.f = new T.Frustum(); Vista.m = new T.Matrix4(); Vista.s = new T.Sphere();

  // ---- the looks ----
  const SKY = `vec4 q4=inv*vec4(vUv*2.-1.,1.,1.); vec3 dir=normalize(q4.xyz/q4.w-eye); c=airTint(dir); float st=step(.9975,hash(floor(vUv*res/dpr/2.5)))*night*(1.-stormy)*smoothstep(0.,.2,dir.y); c+=st*(.4+.6*hash(floor(vUv*res/dpr/2.5)+7.));`;
  const AIR = `uniform vec3 eye,sunV,sunC; uniform float far; vec3 airTint(vec3 dir){ float h=max(dir.y,0.); vec3 c=mix(skyB,skyA,smoothstep(0.,.55,pow(h,.7))); float g=max(dot(dir,sunV),0.); return c+sunC*(pow(g,6.)*.16+pow(g,60.)*.22)*(1.-stormy*.7)*(1.-night*.75); }`;
  const POST = (grade) => AIR + `vec3 look(vec2 uv,vec3 c,float d){ float z=texture2D(tD,uv).x; if(z<.99999){ vec4 p=inv*vec4(uv*2.-1.,z*2.-1.,1.); vec3 w=p.xyz/p.w, v=w-eye; float l=length(v), ex=max(0.,l-far*1.05); vec3 dir=v/l; float f=1.-exp(-ex/mix(mix(300.,150.,smoothstep(0.,-.4,dir.y)),100.,stormy)); float low=exp(-max(w.y,0.)*.16)*smoothstep(0.,70.,ex)*.35; f=clamp(max(f,low),0.,.97); c=mix(c,airTint(vec3(dir.x,max(dir.y,.0)+.02,dir.z)),f); } ${grade} return c; }`;
  const base = { vista: true, nightLift: 0.75, unit: 0.36, zs: (v) => 0.2 * clamp(Math.pow(v / 7, 0.75), 1, 4), minView: 1.5, maxView: 7, home: 5, minPitch: 0.06, minSun: 0.34, pitch: 0.52, clouds: 'ball', glowK: 0.8, skyGlsl: SKY, skyFn: AIR };
  LOOKS.unshift(
    { ...base, id: 'bigcountry', name: 'Big country', blurb: '10× finer: a 10 m map with real forest cover, haze and a true horizon. Tilt down and look around.', tags: 'immersive, natural', ex: 1.3, ambient: 0.47, sunPower: 1.2, folk: 'block', ui: { paper: '#f7f1e3', ink: '#24382f', accent: '#c2562d', font: '"Fraunces"', css: 'Fraunces:opsz,wght@9..144,600;9..144,700' },
      pal: { forest: ['#566a40', '#687749'], meadow: ['#8f9a55', '#b3a765'], rock: ['#75695f', '#94867a'], snow: ['#e6ebf2'], ice: ['#a9d2e4'], sand: ['#b5a78f', '#a09078'], dirt: ['#8c8270', '#a09680'], road: ['#5b5a5e'], water: ['#2f6f86'], earth: ['#6b5340'], tree: ['#3a5f3f', '#476d45', '#355748', '#567646'], dust: '#eaf0f4', cloud: '#ffffff' }, sky: { day: ['#4f93cc', '#cfe2ec'], dusk: ['#5a68a6', '#ffc9a0'], night: ['#0e1634', '#34447a'], sun: '#fff0d2', dusky: '#ff9f63', amb: '#cfe0f4' },
      glsl: POST('c=mix(c,1.-exp(-c*1.45),smoothstep(.25,1.,luma(c))); c=mix(vec3(luma(c)),c,1.16); c=mix(c,c*c*(3.-2.*c),.35)*1.05; c*=mix(1.02,.86,smoothstep(.45,.95,length(uv-.5)));') },
    { ...base, id: 'bigvoxels', name: 'Storybook, 10×', blurb: 'The same tiny cubes, a thousandth of the size: 10 m blocks and a forest you can get lost in.', tags: 'immersive, voxel', cubes: true, ex: 1.4, ambient: 0.55, sunPower: 1.1, density: 0.9, treeSize: 1.15, clouds: 'block', ui: { paper: '#fff8ea', ink: '#3c3550', accent: '#e4572e', font: '"Fredoka"', css: 'Fredoka:wght@500;600' },
      pal: { forest: ['#6c9355', '#7ca160'], meadow: ['#a8c46c', '#c6cf7c'], rock: ['#8b7f83', '#a19498'], snow: ['#eef1f7'], ice: ['#b5dff0'], sand: ['#d3c4a8', '#c2b295'], dirt: ['#b8a88c', '#c9ba9e'], road: ['#6d6a75'], water: ['#4aa3c9'], earth: ['#7a5f4b'], tree: ['#3f7a50', '#4b8a58', '#356b4a', '#5c9a5c'] }, sky: { day: ['#74b9e8', '#e3f2f6'] },
      glsl: POST('c=mix(c,1.-exp(-c*1.95),smoothstep(.35,1.,luma(c))); c=mix(vec3(luma(c)),c,1.12);') }
  );
  window.VISTA = { load, Vista, base, POST, AIR, get G() { return G; }, get ready() { return !!G; } };
})();
