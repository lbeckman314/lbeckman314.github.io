/* Tiny Hood renderer. One World = one look at the shared simulation.
 * A look picks a terrain builder, a tree, a kind of person, a palette and a
 * fragment of GLSL that runs over the finished frame.
 */
(function () {
  const T = THREE, S = SIM, D = HOOD, N = D.n, HALF = N / 2, PI = Math.PI, rnd = S.rnd;
  T.ColorManagement.enabled = false;
  const col = (c) => new T.Color(c), mix = (a, b, f) => col(a).lerp(col(b), f);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), at = (i, j) => clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1);
  const noise = (x, z, s) => { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); const a = rnd(i, j, s), b = rnd(i + 1, j, s), c = rnd(i, j + 1, s), d = rnd(i + 1, j + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };

  // ---- what covers each cell ----
  const K = { water: 0, ice: 1, snow: 2, rock: 3, forest: 4, meadow: 5, piste: 6, road: 7, sand: 8, frost: 9 };
  const roadCell = new Uint8Array(N * N), clear = new Uint8Array(N * N), river = new Uint8Array(N * N);
  const trace = (pts, f) => { for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [c, d] = pts[i], n = Math.ceil(Math.hypot(c - a, d - b) * 3) || 1; for (let k = 0; k <= n; k++) f(Math.floor(a + (c - a) * k / n), Math.floor(b + (d - b) * k / n)); } };
  for (const [w, pts] of D.roads) trace(pts, (i, j) => { clear[at(i, j)] = 1; if (w > 1) roadCell[at(i, j)] = 1; });
  trace(S.route(S.P.govy, S.P.lodge).pts, (i, j) => { roadCell[at(i, j)] = 1; });
  for (const l of S.LIFTS) trace([l.a, l.b], (i, j) => { for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) clear[at(i + a, j + b)] = 1; });
  for (const s of D.streams) trace(s, (i, j) => { river[at(i, j)] = 1; });
  for (const k in S.P) { const p = S.P[k]; if (k !== 'river') for (let a = -3; a < 4; a++) for (let b = -3; b < 4; b++) if (a * a + b * b < 11) clear[at(Math.floor(p.x) + a, Math.floor(p.z) + b)] = 1; }
  if (MAP.old) for (let a = 43; a < 53; a++) for (let b = 145; b < 156; b++) clear[at(a, b)] = 1; // open views across Trillium Lake
  if (MAP.old) for (let a = 23; a < 41; a++) for (let b = 109; b < 116; b++) if (rnd(a, b, 7) < 0.8) clear[at(a, b)] = 1;
  const SNOWLINE = { winter: 1640, spring: 1520, summer: 2520, autumn: 2050 };
  function covers(season, line) {
    const out = new Uint8Array(N * N), cold = season === 'winter' || season === 'spring';
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const c = j * N + i, h = D.h[c], f = +D.f[c], n = noise(i / 9, j / 9, 21), sl = line + (n - 0.5) * 420, tree = 1830 + (noise(i / 6, j / 6, 22) - 0.5) * 340;
      let k;
      if (f & 1) k = season === 'winter' ? K.ice : K.water; // the skaters need it frozen
      else if (f & 2) k = K.ice; else if (roadCell[c]) k = K.road;
      else if (f & 4) k = cold || h > sl ? K.piste : K.meadow; // groomed runs keep their snow
      else if (h > tree) k = h > sl + 260 + (D.h[at(i, j - 1)] - D.h[at(i, j + 1)]) * 1.1 ? K.snow : K.rock;
      else if (i > 82 && i < 93 && h < 1700 && river[c]) k = K.sand;
      else if (clear[c] || noise(i / 5, j / 5, 23) > 0.72) k = h > sl ? K.snow : K.meadow;
      else k = h > sl ? K.frost : K.forest;
      out[c] = k;
    }
    return out;
  }

  // ---- little geometry builder ----
  const PRIM = {
    box: new T.BoxGeometry(1, 1, 1), cone: new T.ConeGeometry(0.5, 1, 6), cone4: new T.ConeGeometry(0.5, 1, 4), spike: new T.ConeGeometry(0.5, 1, 6, 1, true), spike4: new T.ConeGeometry(0.5, 1, 4, 1, true), cyl: new T.CylinderGeometry(0.5, 0.5, 1, 8), ball: new T.IcosahedronGeometry(0.5, 1), orb: new T.SphereGeometry(0.5, 14, 10),
    coin: new T.CircleGeometry(0.5, 12).rotateX(-Math.PI / 2).translate(0, 0.5, 0), mound: new T.SphereGeometry(0.5, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), disc: new T.CylinderGeometry(0.5, 0.5, 1, 14), cyl6: new T.CylinderGeometry(0.5, 0.5, 1, 6), gem: new T.IcosahedronGeometry(0.5, 0), oct: new T.OctahedronGeometry(0.5, 0),
    arch: (() => { const s = new T.Shape(); s.absarc(0, 0, 0.5, 0, Math.PI); s.lineTo(0.5, 0); const g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 7 }); g.scale(1, 2, 1); g.translate(0, 0, -0.5); return g; })(), // a half-round, one wide and one tall
    roof: (() => { const s = new T.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1); const g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5); return g; })(),
    meeple: (() => { const s = new T.Shape(); [[-0.42, 0], [-0.1, 0], [0, 0.2], [0.1, 0], [0.42, 0], [0.24, 0.42], [0.5, 0.56], [0.44, 0.7], [0.16, 0.72], [0.19, 0.9], [0.1, 1], [-0.1, 1], [-0.19, 0.9], [-0.16, 0.72], [-0.44, 0.7], [-0.5, 0.56], [-0.24, 0.42]].forEach((p, i) => (i ? s.lineTo(...p) : s.moveTo(...p))); const g = new T.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false }); g.translate(0, 0, -0.15); return g; })()
  };
  for (const k in PRIM) if (PRIM[k].index) PRIM[k] = PRIM[k].toNonIndexed();
  const BM = new T.Matrix4(), BN = new T.Matrix3(), BP = new T.Vector3(), BS = new T.Vector3(), BQ = new T.Quaternion(), BE = new T.Euler(), BC = new T.Color();
  class Build {
    constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.done = null; }
    /** big builders are packed away as they grow: plain lists cost twice the memory, and more again each time they stretch */
    pack() { const f = (a) => Float32Array.from(a), n = new Int8Array(this.n.length / 3 * 4); for (let i = 0, j = 0; i < this.n.length; i += 3, j += 4) for (let k = 0; k < 3; k++) n[j + k] = Math.round(this.n[i + k] * 127); (this.done = this.done || []).push([f(this.p), n, f(this.c), f(this.u)]); this.p = []; this.n = []; this.c = []; this.u = []; }
    add(prim, w, h, d, x, y, z, c, ry = 0, rx = 0, rz = 0) { // called tens of thousands of times per world, so no allocation
      const g = PRIM[prim], A = g.attributes, m = BM.compose(BP.set(x, y, z), BQ.setFromEuler(BE.set(rx, ry, rz, 'YXZ')), BS.set(w, h, d)).elements, k = BN.getNormalMatrix(BM).elements, P = A.position.array, N = A.normal.array, U = A.uv && A.uv.array, { p, n, c: C, u } = this, { r, g: G, b } = c && c.isColor ? c : BC.set(c === undefined ? '#ffffff' : c); // no colour means white
      for (let i = 0, q = 0; i < P.length; i += 3, q += 2) {
        const X = P[i], Y = P[i + 1], Z = P[i + 2], I = N[i], J = N[i + 1], K = N[i + 2], e = k[0] * I + k[3] * J + k[6] * K, f = k[1] * I + k[4] * J + k[7] * K, o = k[2] * I + k[5] * J + k[8] * K, l = Math.sqrt(e * e + f * f + o * o) || 1;
        p.push(m[0] * X + m[4] * Y + m[8] * Z + m[12], m[1] * X + m[5] * Y + m[9] * Z + m[13], m[2] * X + m[6] * Y + m[10] * Z + m[14]); n.push(e / l, f / l, o / l); C.push(r, G, b); u.push(U ? U[q] : 0, U ? U[q + 1] : 0);
      }
      if (this.p.length > 180000 && !this.whole) this.pack(); return this;
    }
    quad(a, b, c, d, n, cs, uv) { for (const i of [0, 1, 2, 0, 2, 3]) { this.p.push(...[a, b, c, d][i]); this.n.push(...n); const k = cs.length ? cs[i] : cs; this.c.push(k.r, k.g, k.b); this.u.push(...uv[i]); } }
    tri(a, b, c, k, n) {
      if (!n) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const l = Math.hypot(...n) || 1; n = n.map((q) => q / l); }
      this.p.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) { this.n.push(...n); this.c.push(k.r, k.g, k.b); this.u.push(0, 0); }
    }
    /** hands the shape over; the builder is empty afterwards */
    geo() { this.pack(); const g = new T.BufferGeometry(), d = this.done, all = (k, A) => { if (d.length === 1) return d[0][k]; const o = new A(d.reduce((a, q) => a + q[k].length, 0)); let i = 0; for (const q of d) { o.set(q[k], i); i += q[k].length; q[k] = null; } return o; }; g.setAttribute('position', new T.BufferAttribute(all(0, Float32Array), 3)); g.setAttribute('normal', new T.BufferAttribute(all(1, Int8Array), 4, true)); g.setAttribute('color', new T.BufferAttribute(all(2, Float32Array), 3)); g.setAttribute('uv', new T.BufferAttribute(all(3, Float32Array), 2)); this.done = null; return g; }
  }

  /** once a shape is on the graphics card the page's own copy is let go (anything that moves keeps its copy) */
  function lean(g) { if (!g.boundingSphere) g.computeBoundingSphere(); const drop = function () { this.array = new this.array.constructor(0); }; for (const k in g.attributes) { const a = g.attributes[k]; if (a.isInstancedBufferAttribute || a.isInterleavedBufferAttribute || a.usage !== T.StaticDrawUsage || a.count < 500) continue; a.onUpload(drop); } if (g.index && g.index.count > 500 && g.index.usage === T.StaticDrawUsage) g.index.onUpload(drop); }
  const BASE = {
    ex: 1.5, terrain: 'voxel', step: 1, q: 0.5, tree: 'block', density: 1, folk: 'block', folkScale: 1, mat: 'lambert', shadows: true, clouds: 'block', res: 1, pitch: 0.6, az: 0.62, base: 5, ambient: 0.62, sunPower: 1,
    pal: {
      water: ['#5aa9c9', '#63b2d0'], ice: ['#d3ecf6', '#c3e3f1', '#e2f3f9'], snow: ['#f7f8fb', '#eef2f8'], rock: ['#8b7f83', '#7c7178', '#988c8c'], forest: ['#5f8f5a', '#568652', '#6a9a60'], meadow: ['#a8c46c', '#9dbb63', '#b5cd78'], piste: ['#ffffff', '#f6f9fd'], road: ['#6d6a75'], sand: ['#c9bba4', '#bfb097'], frost: ['#dfe8e4', '#cfdcd6', '#e9efec'],
      side: { water: '#4a8fae', ice: '#a9d0e4', snow: '#cfd8e6', rock: '#6b6068', forest: '#7a5f4b', meadow: '#8b6b4f', piste: '#d5deea', road: '#5a5662', sand: '#a3937c', frost: '#94826f' }, earth: ['#8a6750', '#755544', '#614639', '#4e3a33'],
      tree: ['#3f7350', '#356646', '#4a8059'], trunk: '#6b4b38', dust: '#f4f8fa', wall: '#8a5f43', roof: '#5b4a4f', stone: '#8f8a8c', trim: '#e9d8b5', window: '#ffd98a', dark: '#3a3f55',
      coats: ['#e4572e', '#f3a712', '#2e86ab', '#8f3985', '#3bb273', '#e15a97', '#29335c', '#f0e14a'], skins: ['#f6d3b8', '#e5b48e', '#c98d63', '#9c6644', '#70452e', '#fbe3cf'], tower: '#59606e', cloud: '#ffffff', shops: ['#c8553d', '#e0a458', '#588b8b', '#8e6c88', '#f2d0a4', '#6a8d73']
    },
    sky: { day: ['#8fc7ea', '#e6f3f5'], dusk: ['#6b6aa8', '#ffbe98'], night: ['#141b3c', '#39477a'], sun: '#fff3d6', dusky: '#ffab73', moon: '#8ea6e8', amb: '#dfe9ff', ambNight: '#5f6fb0' },
    glsl: 'vec3 look(vec2 uv, vec3 c, float d){ return c; }'
  };
  const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] ? merge(a[k], b[k]) : b[k]; return o; };

  const HELP = `
  precision highp float; varying vec2 vUv; uniform sampler2D tC; uniform sampler2D tD; uniform vec2 res; uniform float time, night, dusk, zoom, dpr, stormy; uniform vec3 skyA, skyB; uniform mat4 inv; uniform vec3 center;
  float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
  float fbm(vec2 p){ return .5*noise(p)+.25*noise(p*2.1)+.125*noise(p*4.3)+.06*noise(p*8.7); }
  float luma(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
  vec3 tex(vec2 uv){ return texture2D(tC,uv).rgb; }
  float dep(vec2 uv){ return texture2D(tD,uv).x*699.; }
  vec3 wpos(vec2 uv,float d){ vec4 p=inv*vec4(uv*2.-1.,d/699.*2.-1.,1.); return p.xyz/p.w; }
  // how sharply the surface folds here: outlines and creases, but not plain slopes
  float edge(vec2 uv,float w){ vec2 o=w/res; float c=dep(uv); float a=abs(dep(uv+vec2(o.x,0))+dep(uv-vec2(o.x,0))-2.*c), b=abs(dep(uv+vec2(0,o.y))+dep(uv-vec2(0,o.y))-2.*c); return max(a,b)/(zoom*.02*w); }
  float cedge(vec2 uv,float w){ vec2 o=w/res; vec3 c=tex(uv); return length(tex(uv+vec2(o.x,0))-c)+length(tex(uv+vec2(0,o.y))-c); }
  float bayer(vec2 p){ p=mod(floor(p),8.); float r=0.; for(int i=0;i<3;i++){ vec2 q=mod(p,2.); r=r*4.+ (q.x<.5?(q.y<.5?0.:3.):(q.y<.5?2.:1.)); p=floor(p/2.);} return (r+.5)/64.; }
  vec2 rot(vec2 p,float a){ float s=sin(a),c=cos(a); return vec2(c*p.x-s*p.y,s*p.x+c*p.y); }
  float dots(vec2 p,float a,float s,float v){ p=rot(p,a)/s; vec2 q=fract(p)-.5; return smoothstep(.06,-.06,length(q)-.72*sqrt(clamp(v,0.,1.))); }
  bool isSky(float d){ return d>690.; }
  `;

  class World {
    constructor(look, tweak = {}, season = 'winter', small = false, slow = false) {
      const L = this.look = merge(BASE, look); if (tweak.ex) L.ex *= tweak.ex; if (tweak.folk) L.folkScale *= tweak.folk; if (tweak.trees !== undefined) L.density *= tweak.trees;
      this.season = season; this.small = small; this.scene = new T.Scene(); this.dyn = {}; this.trash = [];
      this.u = { uBend: { value: L.bend || 0 }, uC: { value: new T.Vector2() }, uTime: { value: 0 }, uNight: { value: 0 } };
      this.snowT = tweak.snow ?? 1; this.cover = covers(season, this.snowline()); this.mask = L.disc ? (x, z) => Math.hypot(x - HALF, z - HALF) < L.disc : () => true;
      this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 1, 700);
      this.sun = new T.DirectionalLight(0xffffff, 1); this.amb = new T.HemisphereLight(0xffffff, 0x888888, 1); this.scene.add(this.sun, this.sun.target, this.amb);
      if (L.shadows) { this.sun.castShadow = true; const s = this.sun.shadow; s.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); s.camera.near = 1; s.camera.far = 500; s.bias = -0.0012; s.normalBias = 0.05; s.radius = 2; }
      const todo = [() => this.terrain(), () => this.trees(), () => this.ribbons(), () => this.buildings(), () => this.lifts(), () => this.actors(), () => this.air(), () => L.extra && L.extra(this, T, Build), () => this.quad()];
      const run = function* () { for (const f of todo) { const g = f(); if (g && g.next) yield* g; yield; } }; this.making = run(); if (!slow) { while (!this.making.next().done); this.making = null; }
    }
    /** built a slice at a time, so the page never stops answering; `alive` says whether anybody still wants it */
    async grow(alive) { let t = performance.now(); while (!this.making.next().done) if (performance.now() - t > 24) { await new Promise((r) => setTimeout(r, 6)); if (!alive()) { this.dispose(); return false; } t = performance.now(); } this.making = null; this.shy = []; this.scene.traverse((o) => { if (o.geometry) { this.shy.push([o, o.layers.mask, o.frustumCulled]); o.layers.mask = 0; o.frustumCulled = false; } }); return true; }
    /** the graphics card is handed a few things a frame while the clouds are still closed */
    wake(R) { if (!this.compiled) { this.compiled = 1; const done = () => { this.compiled = 2; }; R.setRenderTarget(this.rt); try { R.compileAsync(this.scene, this.cam).then(done, done); } catch { done(); } R.setRenderTarget(null); setTimeout(done, 2500); } if (this.compiled < 2) return; const took = this.wokeAt || 30; this.batch = clamp((this.batch || 4) * (took < 45 ? 1.7 : took > 120 ? 0.4 : 1), 1, 400); this.seen = this.seen || []; for (const [o, c] of this.seen) o.frustumCulled = c; this.seen = this.shy.splice(0, Math.ceil(this.batch)).map(([o, m, c]) => { o.layers.mask = m; return [o, c]; }); if (!this.seen.length) this.shy = this.seen = null; }

    snowline() { return SNOWLINE[this.season] + (1 - this.snowT) * 620; }
    // ---- materials ----
    mat(o = {}, hook) {
      const L = this.look, kind = o.kind || L.mat, room = o.room, grain = L.grain && !o.plain && (kind === 'lambert' || !kind); delete o.kind; delete o.plain; delete o.room; let m;
      if (kind === 'basic') m = new T.MeshBasicMaterial(o);
      else if (kind === 'toon') { if (!this.grad) { const s = L.toonSteps || [110, 200, 255]; this.grad = new T.DataTexture(new Uint8Array(s), s.length, 1, T.RedFormat); this.grad.needsUpdate = true; } m = new T.MeshToonMaterial({ gradientMap: this.grad, ...o }); }
      else if (kind === 'phong') m = new T.MeshPhongMaterial({ shininess: L.shine || 60, specular: L.spec || 0x555555, ...o });
      else m = new T.MeshLambertMaterial(o);
      const bend = !!L.bend;
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, this.u, grain ? GRAIN.uniforms() : null);
        s.vertexShader = 'uniform float uBend; uniform vec2 uC; varying vec3 vW; varying vec3 vN2; varying vec2 vU;\n' + s.vertexShader.replace('#include <project_vertex>', `
          vec4 w4=vec4(transformed,1.); vec3 nn=normal;
          #ifdef USE_INSTANCING
          w4=instanceMatrix*w4; nn=mat3(instanceMatrix)*nn;
          #endif
          w4=modelMatrix*w4; vW=w4.xyz; vN2=normalize(mat3(modelMatrix)*nn); vU=uv;
          ${bend ? 'vec2 q=w4.xz-uC; float l=length(q)+1e-4, th=min(l/uBend,3.); q/=l; w4.xyz=vec3(q.x*sin(th)*(uBend+w4.y)+uC.x,cos(th)*(uBend+w4.y)-uBend,q.y*sin(th)*(uBend+w4.y)+uC.y);' : ''}
          vec4 mvPosition=viewMatrix*w4; gl_Position=projectionMatrix*mvPosition;`);
        s.fragmentShader = 'uniform float uTime,uNight; varying vec3 vW; varying vec3 vN2; varying vec2 vU;\n' + s.fragmentShader;
        if (hook) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + hook); if (grain) s.fragmentShader = GRAIN.HEAD + s.fragmentShader.replace('#include <alphamap_fragment>', GRAIN.BUILT(room && 'room') + '\n#include <alphamap_fragment>');
      };
      m.customProgramCacheKey = () => (hook || '') + bend + kind + grain; this.trash.push(m); return m;
    }
    bend(x, y, z) { const R = this.look.bend; if (!R) return [x, y, z]; const c = this.u.uC.value, a = x - c.x, b = z - c.y, l = Math.hypot(a, b) + 1e-4, th = Math.min(l / R, 3); return [a / l * Math.sin(th) * (R + y) + c.x, Math.cos(th) * (R + y) - R, b / l * Math.sin(th) * (R + y) + c.y]; }
    mesh(g, m, cast = true, recv = true) { const o = new T.Mesh(g, m); o.castShadow = cast; o.receiveShadow = recv; o.frustumCulled = false; this.trash.push(g); lean(g); this.scene.add(o); return o; }
    inst(g, m, n, cast = true, dyn = false) { const o = new T.InstancedMesh(g, m, n); o.castShadow = cast; o.receiveShadow = true; o.frustumCulled = false; if (dyn) o.instanceMatrix.setUsage(T.DynamicDrawUsage); this.trash.push(g, o); this.scene.add(o); return o; }

    // ---- ground ----
    // taller towards the top, so the summit rules the map while the valleys stay walkable
    raw(i, j) { return Math.pow((D.h[at(i, j)] - 866) / 2542, 1.32) * 38 * this.look.ex; }
    bil(x, z) { x = clamp(x - 0.5, 0, N - 1.001); z = clamp(z - 0.5, 0, N - 1.001); const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j; return (this.raw(i, j) * (1 - f) + this.raw(i + 1, j) * f) * (1 - g) + (this.raw(i, j + 1) * (1 - f) + this.raw(i + 1, j + 1) * f) * g; }
    block(i, j) { const s = this.look.step, q = this.look.q; if (!this.hc) this.hc = new Map(); const k = j * 512 + i; if (!this.hc.has(k)) { let a = 0; for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) a += this.raw(i * s + x, j * s + y); this.hc.set(k, Math.round(a / s / s / q) * q); } return this.hc.get(k); }
    ground(x, z) {
      const L = this.look, s = L.step;
      if (L.terrain === 'voxel') return this.block(Math.floor(x / s), Math.floor(z / s)) + (L.lift || 0);
      if (L.terrain === 'hex') { const [a, b] = this.hexAt(x, z); return this.hexH(a, b); }
      if (L.terrain === 'contour') return Math.max(0, Math.floor(this.bil(x, z) / L.q)) * L.q;
      return this.bil(x, z);
    }
    coverAt(i, j) { const s = this.look.step; if (s === 1) return this.cover[at(i, j)]; const n = {}; let b = 0, bk = 0; for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const k = this.cover[at(i * s + x, j * s + y)]; n[k] = (n[k] || 0) + (k === K.water || k === K.road ? 1.6 : 1); if (n[k] > b) { b = n[k]; bk = k; } } return bk; }
    tint(k, i, j) { const nm = this.names || (this.names = Object.keys(K)), a = this.look.pal[nm[k]]; return this.c(a[S.h32(i, j, 31) % a.length]); }
    c(h) { if (!this.cc) this.cc = new Map(); if (!this.cc.has(h)) this.cc.set(h, col(h)); return this.cc.get(h); }
    terrain() {
      const L = this.look, k = L.terrain, m = () => this.mat({ vertexColors: true }, L.ground);
      if (k === 'voxel') { this.mesh(this.voxels(), m()); if (L.studs) this.studs(); if (L.balls) this.balls(); }
      if (k === 'smooth') this.mesh(this.smooth(L.step), m());
      if (k === 'contour') this.mesh(this.contours(), m());
      if (k === 'hex') this.hexes();
      if (k === 'lines') this.lines();
      if (k === 'points') this.points();
    }
    earth(y) { const e = this.look.pal.earth, b = this.look.band || 3; return this.c(e[((Math.floor(-y / b) % e.length) + e.length) % e.length]); }
    voxels() {
      const L = this.look, s = L.step, n = Math.floor(N / s), B = new Build(), nm = Object.keys(K), side = L.pal.side, on = (i, j) => i >= 0 && j >= 0 && i < n && j < n && this.mask((i + 0.5) * s, (j + 0.5) * s);
      const H = (i, j) => (on(i, j) ? this.block(i, j) : -L.base), sh = (c, f) => ({ r: c.r * f, g: c.g * f, b: c.b * f }), wl = L.wall || 0;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        if (!on(i, j)) continue;
        const h = H(i, j), k = this.coverAt(i, j), c = this.tint(k, i, j), x = i * s - HALF, z = j * s - HALF, X = x + s, Z = z + s;
        const ao = (a, b) => 1 - 0.085 * ((H(i + a, j) > h) + (H(i, j + b) > h) + (H(i + a, j + b) > h));
        B.quad([x, h, Z], [X, h, Z], [X, h, z], [x, h, z], [0, 1, 0], [sh(c, ao(-1, 1)), sh(c, ao(1, 1)), sh(c, ao(1, -1)), sh(c, ao(-1, -1))], [[0, 0], [1, 0], [1, 1], [0, 1]]);
        const sc = this.c(side[nm[k]]);
        for (const [a, b, p, q, nr] of [[1, 0, [X, Z], [X, z], [1, 0, 0]], [-1, 0, [x, z], [x, Z], [-1, 0, 0]], [0, 1, [x, Z], [X, Z], [0, 0, 1]], [0, -1, [X, z], [x, z], [0, 0, -1]]]) {
          const g = H(i + a, j + b); if (g >= h) continue; const rim = !on(i + a, j + b);
          let y = h;
          while (y > g + 1e-6) {
            let to = g, cc = sc;
            if (rim || L.strata) { const cap = h - (L.cap || 0.5); if (y > cap + 1e-6) { to = Math.max(g, cap); cc = L.strata ? c : sc; } else { const bd = L.band || 3; to = Math.max(g, (Math.ceil(y / bd - 1e-6) - 1) * bd); cc = this.earth(-(to + 0.01) - 1e-3 + 0); } }
            B.quad([p[0], to, p[1]], [q[0], to, q[1]], [q[0], y, q[1]], [p[0], y, p[1]], nr, [sh(cc, 0.86 - wl), sh(cc, 0.86 - wl), cc, cc], [[0, to / s], [1, to / s], [1, y / s], [0, y / s]]); y = to;
          }
        }
      }
      return B.geo();
    }
    smooth(s) {
      const B = new Build(), n = Math.floor(N / s), H = (i, j) => this.bil(i * s, j * s), L = this.look, ok = (i, j) => this.mask(i * s, j * s);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        if (!ok(i + 0.5, j + 0.5)) continue;
        const x = i * s - HALF, z = j * s - HALF, a = [x, H(i, j), z], b = [x, H(i, j + 1), z + s], c = [x + s, H(i + 1, j + 1), z + s], d = [x + s, H(i + 1, j), z], k = this.coverAt(i, j), t = this.tint(k, i, j), t2 = this.tint(k, i, j + 999);
        if ((i + j) & 1) { B.tri(a, b, c, t); B.tri(a, c, d, t2); } else { B.tri(a, b, d, t); B.tri(b, c, d, t2); }
      }
      const e = this.earth(1), y = -L.base, E = N / s, w = (p, q, nr) => B.quad([p[0], y, p[2]], [q[0], y, q[2]], q, p, nr, [e, e, e, e], [[0, 0], [1, 0], [1, 1], [0, 1]]);
      if (!L.disc) for (let i = 0; i < n; i++) { const v = (a, b) => [a * s - HALF, H(a, b), b * s - HALF]; w(v(i, E), v(i + 1, E), [0, 0, 1]); w(v(E, i + 1), v(E, i), [1, 0, 0]); w(v(i + 1, 0), v(i, 0), [0, 0, -1]); w(v(0, i), v(0, i + 1), [-1, 0, 0]); }
      return B.geo();
    }
    contours() { // stacked sheets, each cut along a real elevation contour
      const L = this.look, q = L.q, B = new Build(), top = Math.ceil(this.raw(81, 35) / q), ramp = L.ramp, th = L.sheet || q;
      for (let l = 0; l <= top; l++) {
        const y = l * q, c = col(ramp[Math.min(ramp.length - 1, Math.floor(l / (top + 1) * ramp.length))]), c2 = c.clone().multiplyScalar(L.cut || 0.9);
        for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
          const P = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]], h = P.map((p) => this.raw(...p) - (l ? y : -99)), lo = Math.min(...h), hi = Math.max(...h);
          if (hi < 0 || (lo >= q && l)) continue; if (!l && Math.min(...P.map((p) => this.raw(...p))) >= q) continue;
          const poly = [], cut = [];
          for (let k = 0; k < 4; k++) { const a = h[k], b = h[(k + 1) % 4], p = P[k], r = P[(k + 1) % 4]; if (a >= 0) poly.push(p); if ((a >= 0) !== (b >= 0)) { const f = a / (a - b), m = [p[0] + (r[0] - p[0]) * f, p[1] + (r[1] - p[1]) * f]; poly.push(m); cut.push([m, a >= 0]); } }
          const V = (p, yy = y) => [p[0] + 0.5 - HALF, yy, p[1] + 0.5 - HALF]; for (let k = 2; k < poly.length; k++) B.tri(V(poly[0]), V(poly[k - 1]), V(poly[k]), c, [0, 1, 0]);
          for (let k = 0; k + 1 < cut.length; k += 2) { let [a, b] = [cut[k], cut[k + 1]]; if (!a[1]) [a, b] = [b, a]; const A = V(a[0]), C = V(b[0]), A2 = V(a[0], y - th), C2 = V(b[0], y - th); B.tri(A, A2, C2, c2); B.tri(A, C2, C, c2); }
        }
      }
      const y = -L.base, a = 0.5 - HALF, b = HALF - 0.5, e = this.earth(1); // side walls stepped like the sheets
      const wall = (p, r, h, n) => B.quad([p[0], y, p[1]], [r[0], y, r[1]], [r[0], h, r[1]], [p[0], h, p[1]], n, [e, e, e, e], [[0, 0], [1, 0], [1, 1], [0, 1]]), lv = (i, j) => Math.max(0, Math.floor(this.raw(i, j) / q)) * q;
      for (let i = 0; i < N - 1; i++) { const x = i + a; wall([x, b], [x + 1, b], lv(i, N - 1), [0, 0, 1]); wall([b, x + 1], [b, x], lv(N - 1, i), [1, 0, 0]); wall([x + 1, a], [x, a], lv(i, 0), [0, 0, -1]); wall([a, x], [a, x + 1], lv(0, i), [-1, 0, 0]); }
      return B.geo();
    }
    hexAt(x, z) { const r = this.look.hex || 1.5, w = r * Math.sqrt(3), v = r * 1.5; let best = 1e9, o = [0, 0]; const b0 = Math.round(z / v); for (let b = b0 - 1; b <= b0 + 1; b++) { const off = b & 1 ? w / 2 : 0, a = Math.round((x - off) / w), d = (a * w + off - x) ** 2 + (b * v - z) ** 2; if (d < best) { best = d; o = [a, b]; } } return o; }
    hexPos(a, b) { const r = this.look.hex || 1.5, w = r * Math.sqrt(3); return [a * w + (b & 1 ? w / 2 : 0), b * r * 1.5]; }
    hexH(a, b) { const [x, z] = this.hexPos(a, b), q = this.look.q; return Math.round(this.bil(x, z) / q) * q; }
    hexes() {
      const L = this.look, r = L.hex || 1.5, l = [], nm = Object.keys(K), g = new T.CylinderGeometry(r * (L.gap || 0.95), r * (L.gap || 0.95), 1, 6).toNonIndexed(); g.computeVertexNormals();
      for (let b = 0; b * r * 1.5 < N; b++) for (let a = 0; a * r * 1.733 < N; a++) { const [x, z] = this.hexPos(a, b); if (x < N && this.mask(x, z)) l.push([a, b, x, z]); }
      const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const f = g.attributes.normal.getY(i) > 0.9 ? 1 : L.hexSide || 0.72; c.fill(f, i * 3, i * 3 + 3); } g.setAttribute('color', new T.BufferAttribute(c, 3));
      const o = this.inst(g, this.mat({ vertexColors: true }, L.ground), l.length), m = new T.Matrix4();
      l.forEach(([a, b, x, z], i) => { const h = this.hexH(a, b) + L.base; m.makeScale(1, h, 1).setPosition(x - HALF, h / 2 - L.base, z - HALF); o.setMatrixAt(i, m); o.setColorAt(i, this.tint(this.vote(x, z), a, b)); });
    }
    vote(x, z) { const n = {}; let b = 0, k0 = 0; for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) { const k = this.cover[at(Math.floor(x) + a, Math.floor(z) + c)]; n[k] = (n[k] || 0) + (k === K.water ? 2.4 : 1); if (n[k] > b) { b = n[k]; k0 = k; } } return k0; }
    studs() { const s = this.look.step, n = N / s, g = new T.CylinderGeometry(0.3 * s, 0.3 * s, 0.16 * s, 10), o = this.inst(g, this.mat({}), n * n, false), m = new T.Matrix4(); let c = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { m.makeTranslation((i + 0.5) * s - HALF, this.block(i, j) + 0.08 * s, (j + 0.5) * s - HALF); o.setMatrixAt(c, m); o.setColorAt(c++, this.tint(this.coverAt(i, j), i, j)); } }
    balls() { const s = this.look.step, n = N / s, g = new T.IcosahedronGeometry(0.78 * s, 2), o = this.inst(g, this.mat({}, this.look.ground), n * n), m = new T.Matrix4(); let c = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const r = 0.9 + rnd(i, j, 41) * 0.25; m.makeScale(r, r * 0.7, r).setPosition((i + 0.5 + (rnd(i, j, 42) - 0.5) * 0.3) * s - HALF, this.block(i, j) - 0.25 * s, (j + 0.5 + (rnd(i, j, 43) - 0.5) * 0.3) * s - HALF); o.setMatrixAt(c, m); o.setColorAt(c++, this.tint(this.coverAt(i, j), i, j)); } }
    lines() {
      const L = this.look, fill = new Build(), ln = new Build(), st = L.gapz || 2, k0 = col(L.pal.void || '#000'), w = L.line || 0.3;
      for (let j = 0; j <= N; j += st) { const z = j - HALF; for (let i = 0; i < N; i += 0.5) {
        const jit = (x) => (this.bil(x, j) > 14 ? (noise(x * 1.3, j, 44) - 0.5) * 0.8 : 0), y0 = this.bil(i, j) + jit(i), y1 = this.bil(i + 0.5, j) + jit(i + 0.5), x = i - HALF, X = x + 0.5, kd = this.cover[at(Math.floor(i), Math.min(N - 1, j))], c = this.tint(kd, i | 0, j), n = [0, 1, 0], uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
        fill.quad([x, -L.base, z], [X, -L.base, z], [X, y1, z], [x, y0, z], n, [k0, k0, k0, k0], uv); ln.quad([x, y0 - w / 2, z + 0.02], [X, y1 - w / 2, z + 0.02], [X, y1 + w / 2, z + 0.02], [x, y0 + w / 2, z + 0.02], n, [c, c, c, c], uv);
      } }
      this.mesh(fill.geo(), this.mat({ kind: 'basic', vertexColors: true, side: T.DoubleSide }), false, false); this.mesh(ln.geo(), this.mat({ kind: 'basic', vertexColors: true, side: T.DoubleSide }), false, false);
    }
    points() {
      const L = this.look, r = L.pal.ramp.map(col), p = [], c = [], sub = this.small ? 2 : 3; const gm = this.smooth(1); this.mesh(gm, this.mat({ kind: 'basic', color: L.pal.void }), false, false);
      for (let j = 0; j < N * sub; j++) for (let i = 0; i < N * sub; i++) { const x = (i + rnd(i, j, 45)) / sub, z = (j + rnd(i, j, 46)) / sub, k = this.cover[at(Math.floor(x), Math.floor(z))]; let y = this.bil(x, z) + 0.12; if ((k === K.forest || k === K.frost) && rnd(i, j, 47) < 0.5) y += rnd(i, j, 48) * 1.7; const f = clamp(y / this.raw(81, 35), 0, 0.999) * (r.length - 1), a = r[Math.floor(f)].clone().lerp(r[Math.floor(f) + 1], f % 1).multiplyScalar(0.55 + rnd(i, j, 49) * 0.6); p.push(x - HALF, y, z - HALF); c.push(a.r, a.g, a.b); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
      this.cloudMat = new T.ShaderMaterial({ uniforms: { px: { value: 2 }, uTime: this.u.uTime }, vertexShader: 'attribute vec3 color; varying vec3 v; uniform float px,uTime; void main(){ float s=mod(uTime*14.,300.)-60.; float b=smoothstep(7.,0.,abs(position.x*.7+position.z*.7+90.-s)); v=color+b*vec3(.5,.75,.7); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=px*(1.+b*.7); }', fragmentShader: 'varying vec3 v; void main(){ gl_FragColor=vec4(v,1.); }' });
      const o = new T.Points(g, this.cloudMat); o.frustumCulled = false; this.scene.add(o); this.trash.push(g, this.cloudMat);
    }

    // ---- things on the ground ----
    trees() {
      const L = this.look, p = L.pal; if (L.tree === 'none') return; const kinds = {
        block: (B, w) => { B.add('box', 0.22, 0.5, 0.22, 0, 0.2, 0, p.trunk); [[0.95, 0.42, 0.55], [0.7, 0.4, 0.95], [0.42, 0.38, 1.32]].forEach(([s, h, y], i) => { B.add('box', s, h, s, 0, y, 0, i ? p.tree[1] : p.tree[0]); if (w && i) B.add('box', s * 0.8, 0.09, s * 0.8, 0, y + h / 2 + 0.03, 0, p.dust); }); },
        cone: (B, w) => { B.add('cyl', 0.16, 0.5, 0.16, 0, 0.2, 0, p.trunk); [[1, 0.8, 0.7], [0.78, 0.75, 1.1], [0.52, 0.65, 1.5]].forEach(([s, h, y], i) => B.add('cone', s, h, s, 0, y, 0, w && i ? mix(p.tree[i % 3], p.dust, [0, 0.18, 0.6][i]) : p.tree[i % p.tree.length], i)); },
        toy: (B, w) => { B.add('cyl', 0.34, 0.4, 0.34, 0, 0.2, 0, p.trunk); [[1.25, 0.5, 0.6], [0.95, 0.5, 1.05], [0.6, 0.5, 1.5]].forEach(([s, h, y], i) => B.add('cyl', s, h, s, 0, y, 0, w && i === 2 ? p.dust : p.tree[i % p.tree.length])); },
        card: (B) => { for (const r of [0, PI / 2]) { B.add('roof', 0.95, 1.7, 0.05, 0, 0.12, 0, p.tree[r ? 1 : 0], r); B.add('box', 0.12, 0.3, 0.05, 0, 0.1, 0, p.trunk, r); } },
        pom: (B, w) => { B.add('cyl', 0.16, 0.6, 0.16, 0, 0.3, 0, p.trunk); B.add('ball', 1.15, 1.1, 1.15, 0, 0.95, 0, p.tree[0]); if (w) B.add('ball', 0.7, 0.4, 0.7, 0, 1.4, 0, p.dust); },
        clay: (B, w) => { B.add('orb', 0.3, 0.6, 0.3, 0, 0.2, 0, p.trunk); B.add('orb', 1.1, 0.8, 1.1, 0, 0.65, 0, p.tree[0]); B.add('orb', 0.8, 0.75, 0.8, 0.05, 1.1, 0, p.tree[1]); B.add('orb', 0.48, 0.6, 0.48, 0, 1.5, 0, w ? p.dust : p.tree[2]); },
        sprinkle: (B) => { B.add('cyl', 0.26, 1.1, 0.26, 0, 0.45, 0, '#fff', 0, 0.25, 0.2); },
        cube: (B) => { B.add('box', 0.6, 1.1, 0.6, 0, 0.55, 0, p.tree[0]); },
        kelp: (B) => { for (let i = 0; i < 6; i++) { B.add('ball', 0.3, 0.6, 0.3, Math.sin(i * 1.1) * 0.22, 0.2 + i * 0.42, 0, p.tree[i % 3]); if (i % 2) B.add('ball', 0.55, 0.16, 0.22, Math.sin(i * 1.1) * 0.22 + 0.25 * (i % 4 === 1 ? 1 : -1), 0.3 + i * 0.42, 0, p.tree[2]); } },
        stroke: (B) => { B.add('cone4', 0.6, 1.7, 0.6, 0, 0.85, 0, p.tree[0]); }
      };
      const l = [], w = [], st = Math.max(1, L.step), dens = L.density * (this.small ? 0.7 : 1) * (L.treeGap || 1);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = this.cover[j * N + i]; if ((k === K.forest || k === K.frost) && rnd(i, j, 51) < 0.62 * dens * clamp(noise(i / 4.5, j / 4.5, 29) * 2.6 - 0.55, 0, 1)) { const x = i + 0.25 + rnd(i, j, 52) * 0.5, z = j + 0.25 + rnd(i, j, 53) * 0.5; if (this.mask(x + 1, z + 1) && this.mask(x - 1, z - 1)) (k === K.frost ? w : l).push([x, z, i, j]); } }
      const jitter = L.treeTint || [0.86, 1.12];
      for (const [list, snowy] of [[l, false], [w, true]]) {
        if (!list.length) continue; const B = new Build(); kinds[L.tree](B, snowy); const o = this.inst(B.geo(), this.mat({ vertexColors: true }, L.treeHook), list.length), m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
        list.forEach(([x, z, i, j], n) => { const s = (0.8 + rnd(i, j, 54) * 0.65) * (L.treeSize || 1); q.setFromAxisAngle(up, L.tree === 'block' || L.tree === 'cube' ? 0 : rnd(i, j, 55) * 6.28); m.compose(new T.Vector3(x - HALF, this.ground(x, z) - 0.05, z - HALF), q, new T.Vector3(s, s * (0.85 + rnd(i, j, 56) * 0.4), s)); o.setMatrixAt(n, m); const f = jitter[0] + rnd(i, j, 57) * (jitter[1] - jitter[0]); o.setColorAt(n, L.sprinkles ? col(L.sprinkles[S.h32(i, j, 58) % L.sprinkles.length]) : new T.Color(f, f, f)); });
      }
    }
    ribbons() { // roads and rivers for looks whose ground isn't made of cells
      const L = this.look; if (!L.roads) return; const B = new Build();
      const strip = (pts, w, c, y) => { const cc = col(c), P = []; for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [d, e] = pts[i], n = Math.max(1, Math.ceil(Math.hypot(d - a, e - b) / 0.6)); for (let k = i > 1 ? 1 : 0; k <= n; k++) P.push([a + (d - a) * k / n, b + (e - b) * k / n]); }
        const E = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * w, nz = (b[0] - a[0]) / l * w, h = Math.max(this.ground(...p), this.ground(p[0] + nx, p[1] + nz), this.ground(p[0] - nx, p[1] - nz)) + y; return [[p[0] + nx - HALF, h, p[1] + nz - HALF], [p[0] - nx - HALF, h, p[1] - nz - HALF], p]; });
        for (let i = 1; i < E.length; i++) if (this.mask(...E[i][2])) { B.tri(E[i - 1][0], E[i][0], E[i][1], cc, [0, 1, 0]); B.tri(E[i - 1][0], E[i][1], E[i - 1][1], cc, [0, 1, 0]); } };
      if (L.roads.river) for (const s of D.streams) strip(s, 0.16, L.roads.river, 0.07);
      for (const [w, p] of D.roads) strip(p, w > 1 ? 0.42 : 0.2, L.roads.color, 0.12);
      if (L.roads.lake) for (const [x, z, a, b] of [[47.7, 149.8, 1.5, 2.5], [5.5, 120, 1.4, 1]]) for (let i = 0; i < 20; i++) { const f = (k) => [x + Math.cos(k / 20 * 6.283) * a - HALF, this.ground(x, z) + 0.14, z + Math.sin(k / 20 * 6.283) * b - HALF]; B.tri([x - HALF, this.ground(x, z) + 0.14, z - HALF], f(i + 1), f(i), col(L.roads.lake), [0, 1, 0]); }
      this.mesh(B.geo(), this.mat({ vertexColors: true, side: T.DoubleSide }), false);
    }
    buildings() {
      const L = this.look, p = L.pal, B = new Build(), W = new Build(), U = L.unit || 1, line = this.snowline(); let snow; this.glows = [];
      const put = (x, z, ry, f) => { if (!this.mask(x, z)) return; const y = Math.max(this.ground(x, z), this.ground(x + 0.7 * U, z), this.ground(x - 0.7 * U, z)), c = Math.cos(ry), s = Math.sin(ry), tr = (O) => (k, w, h, d, a, b, e, cc, r = 0) => O.add(k, w * U, h * U, d * U, x - HALF + (a * c + e * s) * U, y + b * U, z - HALF + (e * c - a * s) * U, cc, ry + r); snow = D.h[at(Math.floor(x), Math.floor(z))] > line; f(tr(B), tr(W)); };
      const house = (b, w, W0, H, D0, x, z, wall, roof, r = 0, rh = 0.7) => {
        b('box', W0, H + 1.6, D0, x, H / 2 - 0.8, z, wall, r); b('roof', W0 + 0.3, rh, D0 + 0.3, x, H, z, roof, r); if (snow) b('roof', (W0 + 0.3) * 0.72, rh * 0.72, D0 + 0.12, x, H + rh * 0.28 + 0.07, z, p.dust, r);
        const c = Math.cos(r), s = Math.sin(r); for (let i = -1; i < 2; i += 2) { w('box', 0.2, 0.24, 0.04, x + i * W0 * 0.22 * c + (D0 / 2 + 0.01) * s, H * 0.55, z - i * W0 * 0.22 * s + (D0 / 2 + 0.01) * c, '#fff', r); w('box', 0.04, 0.24, 0.2, x + (W0 / 2 + 0.01) * c * i, H * 0.55, z - (W0 / 2 + 0.01) * s * i, '#fff', r); }
      };
      const glow = (x, z, h, s) => this.glows.push([x, z, h, s]);
      // Timberline Lodge: stone base, two long wings and the six-sided headhouse
      put(73, 82.6 + (1 - U) * 1.6, 0, (b, w) => {
        b('box', 7.4, 2.2, 1.5, 0, -0.6, 0, p.stone); house(b, w, 1.5, 1.15, 3.3, -2.35, 0.15, p.wall, p.roof, PI / 2 + 0.18, 1.15); house(b, w, 1.5, 1.15, 3.3, 2.35, 0.15, p.wall, p.roof, PI / 2 - 0.18, 1.15);
        b('cyl', 2.5, 3.4, 2.5, 0, 0.3, 0, p.stone); b('cone', 3.1, 2.3, 3.1, 0, 3.05, 0, p.roof); if (snow) b('cone', 1.75, 1.35, 1.75, 0, 3.62, 0, p.dust); b('box', 0.55, 1.6, 0.55, 0, 4.1, 0, p.stone); b('box', 0.08, 0.7, 0.08, 0, 5.2, 0, p.dark); b('box', 0.6, 0.07, 0.07, 0.12, 5.55, 0, p.trim); b('box', 0.16, 0.24, 0.07, 0.4, 5.55, 0, p.trim);
        for (let i = 0; i < 6; i++) w('box', 0.26, 0.5, 0.06, Math.sin(i * PI / 3) * 1.24, 1.15, Math.cos(i * PI / 3) * 1.24, '#fff', i * PI / 3); for (let i = -4; i < 5; i++) if (Math.abs(i) > 1) w('box', 0.22, 0.26, 0.05, i * 0.8, 0.55, 0.95, '#fff');
      }); for (const [dx, s] of [[0, 5], [-3, 3], [3, 3]]) glow(73 + dx * U, 82.6 + (1 - U) * 1.6 + 1.3 * U, 1, s);
      put(70.8, 67.1, 0.2, (b, w) => house(b, w, 1.2, 0.6, 0.9, 0, 0, p.stone, p.roof)); glow(70.8, 67.8, 0.6, 2);
      // Meadows, Skibowl
      put(105.5, 82.6 + (1 - U) * 1.3, 0, (b, w) => { house(b, w, 1.8, 1.3, 3.2, -1.4, 0, p.wall, p.roof, PI / 2, 1); house(b, w, 1.8, 1.3, 2.6, 1.8, 0.3, p.wall, p.roof, PI / 2, 0.8); b('box', 6, 0.14, 1.2, 0, 0.1, 1.5, p.trim); }); glow(105, 84, 1, 4);
      put(22.6, 115, 0.3, (b, w) => { house(b, w, 1.7, 1, 2.2, 0, 0, p.wall, p.roof, PI / 2, 0.9); b('box', 2.6, 0.12, 0.9, 0, 0.1, 1.2, p.trim); }); glow(22.6, 116, 1, 3);
      put(113.9, 1.9, 0.4, (b, w) => house(b, w, 1.6, 0.8, 1, 0, 0, p.wall, p.roof));
      put(108.9, 18.2, 0, (b) => { b('box', 0.7, 0.5, 0.6, 0, 0.2, 0, p.stone); });
      // Government Camp: one of each invented business, then houses
      const sh = p.shops; Object.keys(S.SPOTS).forEach((k, i) => { if (k === 'park') return; const [, x, z] = S.SPOTS[k]; put(x, z - 1, 0, (b, w) => {
        house(b, w, 1.5, 1, 1.2, 0, 0, sh[i % sh.length], p.roof, 0, 0.7);
        if (k === 'donut') { for (let a = 0; a < 10; a++) b('box', 0.3, 0.3, 0.3, Math.cos(a * 0.628) * 0.5, 2.2 + Math.sin(a * 0.628) * 0.5, 0.2, a % 3 ? '#f08bb4' : '#ffe0ee', 0); }
        if (k === 'cinema') { b('box', 1.7, 0.36, 0.3, 0, 1.05, 0.78, p.trim); w('box', 1.4, 0.2, 0.05, 0, 1.05, 0.95, '#fff'); b('box', 0.18, 1.5, 0.2, 0.85, 1.7, 0.7, sh[0]); } if (k === 'brew') { b('cyl', 0.6, 1.4, 0.6, 1.1, 0.6, 0, p.stone); } if (k === 'books') b('box', 0.7, 0.1, 0.5, 0, 1.95, 0.1, p.trim, 0.3); if (k === 'pizza') b('cone', 0.6, 0.8, 0.16, 0, 2.05, 0.3, '#f2b441'); }); glow(x, z, 0.7, 2.6); });
      put(38.5, 111.4, 0, (b) => { b('box', 3.2, 0.1, 2, 0, 0.03, 0, '#c46a4a'); b('box', 0.06, 0.12, 2, 0, 0.04, 0, p.trim); for (const i of [-1, 1]) { b('box', 0.08, 1.1, 0.08, i * 1.5, 0.5, 0, p.dark); b('box', 0.06, 0.4, 0.6, i * 1.44, 1.1, 0, p.trim); b('box', 0.24, 0.05, 0.24, i * 1.28, 0.98, 0, '#f26b21'); } }); glow(38.5, 111.4, 1.2, 3);
      for (let i = 0; i < 26; i++) { const x = 24 + rnd(i, 60) * 17, z = 109.6 + rnd(i, 61) * 6; if (Object.values(S.SPOTS).some((s) => Math.hypot(s[1] - x, s[2] - 0.6 - z) < 1.7) || roadCell[at(Math.floor(x), Math.floor(z))]) continue; put(x, z, 0, (b, w) => house(b, w, 0.95, 0.6, 0.85, 0, 0, sh[S.h32(i, 62) % sh.length], p.roof, rnd(i, 63) < 0.5 ? 0 : PI / 2, 0.6)); if (i % 3 === 0) glow(x, z + 0.6, 0.5, 1.4); }
      // Trillium: pier, tents
      put(49.8, 149.6, 0, (b) => { b('box', 1.8, 0.1, 0.45, -0.4, 0.2, 0, p.wall); }); for (let i = 0; i < 5; i++) put(51 + i * 0.95, 146.6 + rnd(i, 64) * 1.4, rnd(i, 65) * 2, (b) => b('roof', 0.7, 0.55, 0.8, 0, 0, 0, p.coats[i]));
      put(81.5, 35.5, 0, (b) => { b('box', 0.05, 1.2, 0.05, 0, 0.6, 0, p.dark); b('box', 0.5, 0.28, 0.04, 0.27, 1.05, 0, p.coats[0]); }); // summit flag
      this.mesh(B.geo(), this.mat({ vertexColors: true })); this.win = this.mat({ kind: 'basic' }); this.mesh(W.geo(), this.win, false, false);
    }
    lifts() {
      const L = this.look, p = L.pal, B = new Build(), chairs = [], U = L.unit || 1, r2 = Math.sqrt(U); if (!this.wires) this.wires = [];
      S.LIFTS.forEach((l) => {
        const n = Math.max(3, Math.round(l.len / 2.6 / r2)), g = [], Y = []; for (let i = 0; i <= n; i++) { const f = i / n; g.push([l.a[0] + (l.b[0] - l.a[0]) * f, l.a[1] + (l.b[1] - l.a[1]) * f]); Y.push(this.ground(...g[i]) + 1.75 * U); }
        for (let i = 1; i < n; i++) Y[i] = Math.max(Y[i], (Y[i - 1] + Y[i + 1]) / 2 - 0.2 * U); l.y = l.y || {}; this.wires.push(Y); const dx = (l.b[0] - l.a[0]) / l.len, dz = (l.b[1] - l.a[1]) / l.len, ry = Math.atan2(dx, dz);
        g.forEach(([x, z], i) => { if (!this.mask(x, z)) return; const y = this.ground(x, z), h = Y[i] - y; B.add('box', 0.12 * U, h, 0.12 * U, x - HALF, y + h / 2, z - HALF, p.tower); B.add('box', 0.8, 0.08 * U, 0.1 * U, x - HALF, Y[i], z - HALF, p.tower, ry); if (i) { const [a, b] = g[i - 1], len = Math.hypot(l.len / n, Y[i] - Y[i - 1]); for (const s of [-0.32, 0.32]) B.add('box', 0.035 * r2, 0.035 * r2, len, (a + x) / 2 - HALF + dz * s, (Y[i] + Y[i - 1]) / 2, (b + z) / 2 - HALF - dx * s, p.dark, ry, -Math.atan2(Y[i] - Y[i - 1], l.len / n)); } });
        for (let d = 0; d < l.len * 2; d += 2.1 * r2) chairs.push([l, d, Y]);
        for (const e of [l.a, l.b]) if (this.mask(...e)) B.add('box', 0.62 * r2, 0.34 * U, 0.8 * U, e[0] - HALF, this.ground(...e) + 1.78 * U, e[1] - HALF, p.stone, ry);
      });
      this.mesh(B.geo(), this.mat({ vertexColors: true })); const C = new Build(); C.add('box', 0.42, 0.06, 0.2, 0, -0.62, 0, p.dark).add('box', 0.42, 0.26, 0.05, 0, -0.48, -0.1, p.dark).add('box', 0.04, 0.62, 0.04, 0, -0.3, -0.1, p.dark);
      this.dyn.chairs = this.inst(C.geo(), this.mat({ vertexColors: true }), chairs.length, false, true); this.chairList = chairs;
    }
    wireY(Y, f) { const q = clamp(f, 0, 0.9999) * (Y.length - 1), i = Math.floor(q); return Y[i] + (Y[i + 1] - Y[i]) * (q - i); }

    actors() {
      const L = this.look, p = L.pal, n = S.people.length, g = (f) => { const b = new Build(); f(b); return b.geo(); }, M = () => this.mat({ vertexColors: true }), k = L.folk;
      const sets = {
        block: { legs: (b) => b.add('box', 0.13, 0.3, 0.16, -0.09, 0.15, 0, p.dark).add('box', 0.13, 0.3, 0.16, 0.09, 0.15, 0, p.dark), body: (b) => b.add('box', 0.38, 0.38, 0.25, 0, 0.49, 0, '#fff').add('box', 0.1, 0.32, 0.14, -0.24, 0.5, 0, '#ddd').add('box', 0.1, 0.32, 0.14, 0.24, 0.5, 0, '#ddd'), head: (b) => b.add('box', 0.3, 0.27, 0.27, 0, 0.82, 0, '#fff').add('box', 0.05, 0.06, 0.02, -0.07, 0.83, 0.14, '#222').add('box', 0.05, 0.06, 0.02, 0.07, 0.83, 0.14, '#222'), hat: (b) => b.add('box', 0.33, 0.12, 0.3, 0, 0.98, 0, '#fff').add('box', 0.1, 0.1, 0.1, 0, 1.08, 0, '#fff') },
        meeple: { body: (b) => b.add('meeple', 0.8, 1.05, 0.9, 0, 0, 0, '#fff') },
        ball: { legs: (b) => b.add('orb', 0.17, 0.3, 0.2, -0.1, 0.12, 0, p.dark).add('orb', 0.17, 0.3, 0.2, 0.1, 0.12, 0, p.dark), body: (b) => b.add('orb', 0.48, 0.52, 0.42, 0, 0.42, 0, '#fff'), head: (b) => b.add('orb', 0.38, 0.38, 0.38, 0, 0.8, 0, '#fff').add('orb', 0.06, 0.08, 0.05, -0.08, 0.82, 0.18, '#222').add('orb', 0.06, 0.08, 0.05, 0.08, 0.82, 0.18, '#222'), hat: (b) => b.add('orb', 0.4, 0.22, 0.4, 0, 0.94, -0.01, '#fff').add('orb', 0.13, 0.13, 0.13, 0, 1.08, 0, '#fff') },
        toy: { legs: (b) => b.add('box', 0.17, 0.3, 0.22, -0.1, 0.15, 0, p.dark).add('box', 0.17, 0.3, 0.22, 0.1, 0.15, 0, p.dark), body: (b) => b.add('cone4', 0.72, 0.9, 0.5, 0, 0.62, 0, '#fff', PI / 4), head: (b) => b.add('cyl', 0.3, 0.27, 0.3, 0, 0.88, 0, '#fff').add('cyl', 0.14, 0.08, 0.14, 0, 1.04, 0, '#fff'), hat: (b) => b.add('cyl', 0.35, 0.13, 0.35, 0, 1, 0, '#fff') },
        candle: { body: (b) => b.add('cyl', 0.3, 0.8, 0.3, 0, 0.4, 0, '#fff'), head: (b) => b.add('orb', 0.36, 0.36, 0.36, 0, 0.92, 0, '#fff'), hat: (b) => b.add('orb', 0.16, 0.3, 0.16, 0, 1.18, 0, '#ffb13d') }
      }, F = sets[k];
      for (const part in F) this.dyn[part] = this.inst(g(F[part]), M(), n, true, true);
      this.dyn.skis = this.inst(g((b) => b.add('box', 0.09, 0.04, 1, -0.11, 0.02, 0.05, '#fff').add('box', 0.09, 0.04, 1, 0.11, 0.02, 0.05, '#fff')), M(), n, false, true);
      this.dyn.board = this.inst(g((b) => b.add('box', 0.26, 0.04, 0.95, 0, 0.02, 0, '#fff')), M(), n, false, true);
      this.dyn.car = this.inst(g((b) => { b.add('box', 0.56, 0.3, 1.1, 0, 0.27, 0, '#fff').add('box', 0.5, 0.26, 0.6, 0, 0.53, -0.08, '#cfe6ee').add('box', 0.5, 0.05, 0.56, 0, 0.68, -0.08, '#fff').add('box', 0.1, 0.07, 0.95, 0, 0.74, -0.05, '#d8b27a'); for (const x of [-0.27, 0.27]) for (const z of [-0.33, 0.33]) b.add('box', 0.1, 0.2, 0.2, x, 0.12, z, '#2a2a30'); }), M(), 60, true, true);
      this.dyn.dog = this.inst(g((b) => b.add('box', 0.2, 0.2, 0.42, 0, 0.26, 0, '#fff').add('box', 0.2, 0.2, 0.2, 0, 0.42, 0.27, '#fff').add('box', 0.06, 0.1, 0.06, -0.08, 0.55, 0.25, '#777').add('box', 0.06, 0.1, 0.06, 0.08, 0.55, 0.25, '#777').add('box', 0.06, 0.2, 0.06, 0, 0.4, -0.24, '#fff').add('box', 0.16, 0.18, 0.06, 0, 0.09, 0.13, '#fff').add('box', 0.16, 0.18, 0.06, 0, 0.09, -0.13, '#fff')), M(), 40, true, true);
      this.dyn.heart = this.inst(g((b) => b.add('box', 0.16, 0.16, 0.12, -0.09, 0.1, 0, '#ff5d7d').add('box', 0.16, 0.16, 0.12, 0.09, 0.1, 0, '#ff5d7d').add('box', 0.26, 0.12, 0.12, 0, 0, 0, '#ff5d7d').add('box', 0.12, 0.1, 0.12, 0, -0.1, 0, '#ff5d7d')), this.mat({ kind: 'basic', vertexColors: true }), 60, false, true);
      this.dyn.cat = this.inst(g((b) => b.add('box', 0.9, 0.3, 1.3, 0, 0.25, 0, '#2b2b33').add('box', 0.7, 0.55, 0.7, 0, 0.62, 0.05, '#e2442f').add('box', 1.2, 0.35, 0.1, 0, 0.25, 0.8, '#f3a712')), M(), 4, true, true);
      this.dyn.fire = this.inst(g((b) => b.add('box', 0.7, 0.14, 0.16, 0, 0.07, 0, p.trunk, 0.6).add('box', 0.7, 0.14, 0.16, 0, 0.09, 0, p.trunk, -0.7).add('cone4', 0.5, 0.75, 0.5, 0, 0.45, 0, '#ff9a3d').add('cone4', 0.28, 0.5, 0.28, 0, 0.38, 0.1, '#ffe27a')), this.mat({ kind: 'basic', vertexColors: true }), 24, false, true);
      this.dyn.snowman = this.inst(g((b) => b.add('orb', 0.95, 0.85, 0.95, 0, 0.38, 0, '#fff').add('orb', 0.7, 0.65, 0.7, 0, 0.95, 0, '#fff').add('orb', 0.5, 0.5, 0.5, 0, 1.4, 0, '#fff').add('cone', 0.12, 0.35, 0.12, 0, 1.42, 0.36, '#f08a24', 0, PI / 2).add('cyl', 0.5, 0.05, 0.5, 0, 1.6, 0, '#30303a').add('cyl', 0.32, 0.3, 0.32, 0, 1.75, 0, '#30303a')), M(), 40, true, true);
      this.dyn.lantern = this.inst(g((b) => b.add('box', 0.5, 0.65, 0.5, 0, 0, 0, '#ffc36b').add('box', 0.56, 0.08, 0.56, 0, -0.34, 0, '#c8553d')), this.mat({ kind: 'basic', vertexColors: true }), 40, false, true);
      this.dyn.ball = this.inst(g((b) => b.add('ball', 0.4, 0.4, 0.4, 0, 0, 0, '#fff')), M(), 90, true, true);
      const pet = L.coats || p.coats, cc = (o, f) => { for (let i = 0; i < n; i++) o.setColorAt(i, col(f(S.people[i]))); };
      cc(this.dyn.body, (q) => pet[q.coat % pet.length]); if (this.dyn.head) cc(this.dyn.head, (q) => p.skins[q.skin]); if (this.dyn.hat) cc(this.dyn.hat, (q) => (k === 'candle' ? '#fff' : pet[(q.hat + 3) % pet.length])); cc(this.dyn.skis, (q) => pet[(q.hat + 5) % pet.length]); cc(this.dyn.board, (q) => pet[(q.hat + 1) % pet.length]);
      for (let i = 0; i < 60; i++) this.dyn.car.setColorAt(i, col(pet[i % pet.length])); for (let i = 0; i < 40; i++) this.dyn.dog.setColorAt(i, col(['#c98d53', '#f2ead9', '#4a3b35', '#a8a29b'][i % 4]));
      this.ys = new Float32Array(n).fill(NaN); this.beasts(g);
    }
    beasts(g) {
      const M = () => this.mat({ vertexColors: true }), mk = (f) => { const o = this.mesh(g(f), M()); o.visible = false; return o; }, ape = (b, c, c2, f) => { b.add('box', 0.9, 1, 0.6, 0, 1.15, 0, c).add('box', 0.62, 0.55, 0.55, 0, 1.9, 0.05, c).add('box', 0.44, 0.34, 0.06, 0, 1.88, 0.34, f).add('box', 0.08, 0.1, 0.04, -0.1, 1.95, 0.39, '#111').add('box', 0.08, 0.1, 0.04, 0.1, 1.95, 0.39, '#111'); for (const s of [-1, 1]) b.add('box', 0.26, 1.15, 0.3, s * 0.6, 1.05, 0.05, c2).add('box', 0.36, 0.7, 0.42, s * 0.23, 0.32, 0, c2); };
      this.beast = {
        yeti: mk((b) => { ape(b, '#f4f9ff', '#dbe8f5', '#7fa9d6'); b.add('cone4', 0.14, 0.3, 0.14, -0.25, 2.28, 0, '#d9b98a').add('cone4', 0.14, 0.3, 0.14, 0.25, 2.28, 0, '#d9b98a'); }),
        bigfoot: mk((b) => ape(b, '#6b442b', '#5a3824', '#a87854')),
        nessie: mk((b) => { b.add('ball', 1.1, 0.9, 0.8, -1, 0.1, 0, '#3f8f7a').add('ball', 0.9, 0.7, 0.7, -1.9, 0.05, 0, '#3f8f7a').add('cyl', 0.36, 1.6, 0.36, 0, 0.7, 0, '#3f8f7a', 0, 0, -0.12).add('ball', 0.75, 0.45, 0.5, 0.3, 1.55, 0, '#4aa38b').add('box', 0.08, 0.12, 0.06, 0.4, 1.68, 0.24, '#111'); }),
        ufo: mk((b) => { b.add('orb', 3.4, 0.7, 3.4, 0, 0, 0, '#b9c4d2').add('orb', 1.5, 1.2, 1.5, 0, 0.3, 0, '#9ff0d8'); for (let i = 0; i < 8; i++) b.add('ball', 0.3, 0.3, 0.3, Math.cos(i * 0.785) * 1.45, -0.12, Math.sin(i * 0.785) * 1.45, i % 2 ? '#ffe27a' : '#ff7a9a'); })
      };
      const c = new T.ConeGeometry(2.2, 9, 20, 1, true); c.translate(0, -4.7, 0); this.beam = this.mesh(c, this.mat({ kind: 'basic', color: '#b8ffe9', transparent: true, opacity: 0.28, depthWrite: false, side: T.DoubleSide }), false, false); this.beam.visible = false;
    }
    air() {
      const L = this.look, p = L.pal, g = new Build(); this.cl = [];
      if (L.clouds === 'ball') g.add('orb', 6, 2.6, 4, 0, 0, 0, '#fff').add('orb', 4, 2.8, 3.4, 2.6, 0.7, 0.4, '#fff').add('orb', 4, 2, 3, -2.8, -0.1, -0.3, '#fff'); else if (L.clouds === 'flat') g.add('cyl', 9, 0.3, 5, 0, 0, 0, '#fff').add('cyl', 6, 0.3, 4, 3, 0.6, 0.5, '#fff').add('cyl', 5, 0.3, 3, -3, 0.7, -0.5, '#fff'); else g.add('box', 7, 1.5, 4, 0, 0, 0, '#fff').add('box', 4, 1.5, 3, 1, 1.2, 0.4, '#fff').add('box', 4, 1.2, 3, -3.2, -0.3, -0.8, '#fff').add('box', 3, 1.2, 2, 4, -0.2, 1, '#fff');
      if (L.clouds !== 'none') { this.cloudM = this.mat({ vertexColors: true, color: p.cloud, transparent: true, opacity: L.unit ? 0.8 : 0.94 }); this.dyn.cloud = this.inst(g.geo(), this.cloudM, 16, false, true); }
      const pg = new Build(); pg.add(L.clouds === 'ball' ? 'orb' : 'box', 1, 1, 1, 0, 0, 0, '#fff'); this.dyn.puff = this.inst(pg.geo(), this.mat({ vertexColors: true, color: p.cloud }), 30, false, true);
      // snow, rain or whatever this look rains
      const n = this.small ? 900 : 1800, sd = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) sd[i] = rnd(i, 70); const pg2 = new T.BufferGeometry(); pg2.setAttribute('position', new T.BufferAttribute(sd, 3));
      this.fall = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: this.u.uTime, box: { value: 100 }, c: { value: new T.Vector3() }, px: { value: 3 }, wind: { value: 0.3 }, amt: { value: 0 }, v: { value: 0.1 }, tint: { value: col(L.flake || '#ffffff') }, rain: { value: 0 }, up: { value: L.bubbles ? -1 : 1 } }, vertexShader: `uniform float uTime,box,px,wind,amt,v,up; uniform vec3 c; varying float a; void main(){ vec3 p=position; float k=fract(p.x*37.+p.z*91.); p.y=fract(p.y-up*uTime*v*(.6+k*.8)); p.x=fract(p.x+uTime*v*wind+sin(uTime*.7+k*40.)*.006); vec3 w=(p-.5)*box+c; vec4 e=viewMatrix*vec4(w,1.); a=step(k,amt)*${L.always ? '1.' : 'mix(.35,1.,smoothstep(5.,17.,w.y))*smoothstep(-.12,.3,(c.y*viewMatrix[1][2]+c.x*viewMatrix[0][2]+c.z*viewMatrix[2][2]+viewMatrix[3][2]-e.z)/box)'}; gl_Position=projectionMatrix*e; gl_PointSize=step(.03,a)*px*(.6+k); }`, fragmentShader: `uniform vec3 tint; uniform float rain; varying float a; void main(){ if(a<.03) discard; vec2 q=gl_PointCoord-.5; ${L.bubbles ? 'float r=length(q); if(r>.5||r<.34) discard;' : L.squareFlakes ? '' : 'if(length(q)>.5) discard;'} if(rain>.5&&abs(q.x)>.12) discard; gl_FragColor=vec4(tint,${L.always ? '.85' : '.6*a'}); }` });
      this.fallPts = new T.Points(pg2, this.fall); this.fallPts.frustumCulled = false; this.fallPts.renderOrder = 5; this.scene.add(this.fallPts); this.trash.push(pg2, this.fall);
      // lights that glow after dark
      const m = 200, gg = new T.BufferGeometry(); gg.setAttribute('position', new T.BufferAttribute(new Float32Array(m * 3), 3).setUsage(T.DynamicDrawUsage)); gg.setAttribute('s', new T.BufferAttribute(new Float32Array(m), 1).setUsage(T.DynamicDrawUsage));
      this.glowM = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { ppu: { value: 1 }, fpK: { value: 0 }, fpR: { value: 1 }, tint: { value: col(L.glow || '#ffb45e') }, k: { value: 1 } }, vertexShader: 'attribute float s; uniform float ppu,fpK,fpR; void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=s*ppu*mix(1.,min(5.,fpR/max(.02,gl_Position.w)),fpK); gl_Position.z-=.004; }', fragmentShader: 'uniform vec3 tint; uniform float k; void main(){ float r=length(gl_PointCoord-.5)*2.; if(r>1.) discard; gl_FragColor=vec4(tint*k*pow(1.-r,2.2),1.); }' });
      this.glowPts = new T.Points(gg, this.glowM); this.glowPts.frustumCulled = false; this.glowPts.renderOrder = 4; this.scene.add(this.glowPts); this.trash.push(gg, this.glowM);
    }
    quad() {
      this.pu = { tC: { value: null }, tD: { value: null }, res: { value: new T.Vector2() }, time: this.u.uTime, night: this.u.uNight, dusk: { value: 0 }, stormy: { value: 0 }, zoom: { value: 1 }, dpr: { value: 1 }, skyA: { value: col('#fff') }, skyB: { value: col('#fff') }, inv: { value: new T.Matrix4() }, center: { value: new T.Vector3() } };
      const m = new T.ShaderMaterial({ uniforms: this.pu, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: HELP + this.look.glsl + '\nvoid main(){ float d=dep(vUv); vec3 c=tex(vUv); gl_FragColor=vec4(look(vUv,c,d),1.); }' });
      const bg = new T.ShaderMaterial({ uniforms: this.pu, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }', fragmentShader: HELP + (this.look.skyFn || '') + `void main(){ vec3 c=mix(skyB,skyA,smoothstep(0.,1.,vUv.y)); ${this.look.skyGlsl || 'vec2 q=vUv*res/dpr/3.; float s=step(.9972,hash(floor(q)))*night*(1.-stormy); c+=s*(.4+.6*hash(floor(q)+7.));'} gl_FragColor=vec4(c,1.); }` });
      const g = new T.PlaneGeometry(2, 2); this.post = new T.Scene(); const pm = new T.Mesh(g, m); pm.frustumCulled = false; this.post.add(pm); const b = new T.Mesh(g, bg); b.frustumCulled = false; b.renderOrder = -10; this.scene.add(b); this.pcam = new T.Camera(); this.trash.push(m, bg, g);
    }

    // ---- per frame ----
    set(o, i, x, y, z, ry, s, rx = 0, rz = 0, sy = s) { const m = World.m; World.e.set(rx, ry, rz, 'YXZ'); World.q.setFromEuler(World.e); m.compose(World.v.set(x - HALF, y, z - HALF), World.q, World.s.set(s, sy, s)); o.setMatrixAt(i, m); }
    update(f) { // f: { t, sec, view, cx, cz, az, pitch, env, people, objs, beasts, held }
      const L = this.look, e = f.env, d = this.dyn; let sec = f.sec; if (L.fps) sec = Math.floor(sec * L.fps) / L.fps; const u = this.u; u.uTime.value = sec % 10000; u.uNight.value = e.night; u.uC.value.set(f.cx - HALF, f.cz - HALF);
      const zs = this.zs = (L.zs ? L.zs(f.view) : clamp(f.view / 26, 1, 1.9)) * L.folkScale, U = L.unit || 1, gk = U < 1 ? zs * 1.3 : 1, r2 = Math.sqrt(U), far = f.view > 60, tick = L.fps ? S.h32(Math.floor(sec * L.fps), 3) % 100 / 100 : 0;
      let cars = 0, dogs = 0, hearts = 0, fires = 0, men = 0, lan = 0; const G = this.glowPts.geometry.attributes; let gl = 0; const glow = (x, y, z, s) => { if (gl < 200) { G.position.setXYZ(gl, ...this.bend(x - HALF, y, z - HALF)); G.s.setX(gl++, s); } };
      this.pos = this.pos || [];
      f.people.forEach((s, i) => {
        const p = S.people[i]; let hide = s.inside || s.mode === 'drive' || !this.mask(s.x, s.z), x = s.x, z = s.z, gy = this.ground(x, z), rx = 0, rz = 0, bob = 0;
        if (s.mode === 'lift') { gy = this.wireY(this.wires[S.LIFTS.indexOf(s.lift)], s.f) - (U < 1 ? 0.94 * zs : 0.62 + 0.32 * zs); rx = 0; }
        else if (s.mode === 'walk') bob = Math.abs(Math.sin(sec * 7 + i)) * 0.09; else if (s.mode === 'ski') { rz = s.lean * 0.32; rx = 0.18; } else if (s.mode === 'sit') bob = -0.14; else if (s.mode === 'skate') rz = Math.sin(sec * 3 + i) * 0.18; else bob = Math.max(0, Math.sin(sec * 2.2 + i * 2)) * 0.03;
        const o = this.ys[i]; let y = !(o === o) || Math.abs(o - gy) > 5 || L.fps ? gy : o + (gy - o) * 0.3; this.ys[i] = y; if (f.held === i) { y += (1.6 + Math.sin(sec * 5) * 0.1) * zs; rz = Math.sin(sec * 9) * 0.3; }
        y += bob * zs + s.up; const k = hide || L.snug || p.none ? 0 : zs * p.h, ry = s.dir + (tick - 0.5) * (L.fps ? 0.25 : 0); this.pos[i] = hide ? null : [x, y, z];
        for (const q of ['legs', 'body', 'head', 'hat']) if (d[q]) this.set(d[q], i, x, y, z, ry, k, rx, rz);
        const on = s.mode === 'ski' || s.mode === 'lift' || (s.act === 'ski' && s.mode === 'stand'); this.set(d.skis, i, x, y, z, ry, on && !p.board ? k : 0, rx, rz); this.set(d.board, i, x, y, z, ry + (s.mode === 'ski' ? 0.5 : 0), on && p.board ? k : 0, rx, rz);
        if (s.mode === 'drive' && i < 240 && cars < 60 && this.mask(x, z)) { this.set(d.car, cars++, x, y, z, s.dir, zs * 0.9); glow(x + Math.sin(s.dir) * 1.1 * zs, y + 0.3 * zs, z + Math.cos(s.dir) * 1.1 * zs, 2.6 * zs * e.night); this.pos[i] = [x, y, z]; }
        if (p.dog && dogs < 40 && !hide && s.mode !== 'lift') { const a = s.dir + 2.4, r = 0.55 * zs, dx = x + Math.sin(a) * r, dz = z + Math.cos(a) * r; this.set(d.dog, dogs++, dx, this.ground(dx, dz) + Math.abs(Math.sin(sec * 9 + i)) * 0.08 * Math.min(1, zs), dz, s.dir + Math.sin(sec + i) * 0.4, zs * 0.95); }
        if (s.heart && hearts < 60 && s.mode === 'stand' && i % 2 === (f.people[s.seg.other] ? (i < s.seg.other ? i % 2 : 2) : 0)) { const q = (sec * 0.5 + i * 0.37) % 1; this.set(d.heart, hearts++, x + 0.3 * Math.min(1, zs), y + zs * (1.15 + q * 0.8), z, f.az, zs * (0.5 + Math.sin(q * PI) * 0.7)); }
        if (s.climb && !hide) glow(x, y + 0.9 * zs, z, 2.2 * zs * e.night); if (s.act === 'fire' && !hide && fires < 2) { /* fires are placed below */ }
      });
      const campfire = (x, z, s = 1) => { if (fires < 24 && this.mask(x, z)) { const y = this.ground(x, z), w = 1 + Math.sin(sec * 13 + x) * 0.12; this.set(d.fire, fires++, x, y, z, 0, s * zs, 0, 0, s * zs * w); glow(x, y + 0.5 * zs, z, 7 * gk * w * (0.35 + 0.65 * e.night)); } };
      const m = S.clock(f.t).min; if (m > 1030 || m < 60) { for (const k of ['trillium', 'lodge']) { const q = S.place(k), o = L.real ? 0.35 : 1; campfire(q.x + 1.8 * o, q.z + o); } }
      let balls = 0; for (const o of f.objs) {
        if (o.k === 'fire') campfire(o.x, o.z, 1.1); if (o.k === 'snowman' && men < 40) this.set(d.snowman, men++, o.x, this.ground(o.x, o.z), o.z, o.r || 0, zs * 1.1 * Math.min(1, (f.sec - (o.s || -9)) * 3 + 0.1));
        if (o.k === 'lantern' && lan < 40) { const a = (f.t - o.t) / 1000; const y = this.ground(o.x, o.z) + 1 + a * 0.55, x = o.x + Math.sin(a * 0.3) * 1.5; if (a < 150) { this.set(d.lantern, lan++, x, y, o.z, a * 0.2, zs); glow(x, y, o.z, 5 * gk * (0.3 + 0.7 * e.night)); } }
        if (o.k === 'ball' && balls < 90) { const a = f.sec - o.s, D0 = 0.55; if (a < D0) { const q = a / D0; this.set(d.ball, balls++, o.x0 + (o.x - o.x0) * q, o.y0 + (o.y - o.y0) * q + Math.sin(q * PI) * f.view * 0.12, o.z0 + (o.z - o.z0) * q, 0, zs); } else if (a < D0 + 0.5) for (let i = 0; i < 7 && balls < 90; i++) { const q = a - D0, w = i * 0.9; this.set(d.ball, balls++, o.x + Math.cos(w) * q * 3 * zs, o.y + q * 2.6 - q * q * 7 + 0.2, o.z + Math.sin(w) * q * 3 * zs, 0, zs * (0.5 - q) * 1.3); } }
      }
      // snowcats groom the runs after closing
      let cats = 0; if (this.season !== 'summer' && (m > 1080 || m < 420)) for (const [i, n] of [[0, 'Magic Mile'], [1, 'Palmer'], [2, 'Cascade Express'], [3, "Molly's"]]) { const l = S.LIFTS.find((q) => q.n === n), q = (sec * (L.real ? 0.0018 : 0.012) + i * 0.3) % 2, g = q > 1 ? 2 - q : q, x = l.a[0] + (l.b[0] - l.a[0]) * g + (L.real ? 0.12 : 1.6), z = l.a[1] + (l.b[1] - l.a[1]) * g; if (!this.mask(x, z)) continue; const y = this.ground(x, z), dr = Math.atan2(l.b[0] - l.a[0], l.b[1] - l.a[1]) + (q > 1 ? PI : 0); this.set(d.cat, cats++, x, y, z, dr, zs * 0.9); glow(x + Math.sin(dr) * 1.6 * zs, y + 0.4 * zs, z + Math.cos(dr) * 1.6 * zs, 5 * gk * e.night); }
      if (e.night > 0.05) for (const [x, z, h, s] of this.glows) if (this.mask(x, z)) glow(x, this.ground(x, z) + h * U, z, s * 1.8 * U * e.night);
      this.chairList.forEach(([l, o, Y], i) => { const w = (o + sec * 0.42) % (l.len * 2), up = w < l.len, q = up ? w / l.len : 2 - w / l.len, dx = (l.b[0] - l.a[0]) / l.len, dz = (l.b[1] - l.a[1]) / l.len, sd = up ? 0.32 : -0.32, x = l.a[0] + dx * l.len * q + dz * sd, z = l.a[1] + dz * l.len * q - dx * sd; this.set(d.chairs, i, x, this.wireY(Y, q), z, Math.atan2(dx, dz) + (up ? 0 : PI), this.mask(x, z) ? (U < 1 ? zs * 1.15 : 1.15) : 0); });
      const cnt = { car: cars, dog: dogs, heart: hearts, fire: fires, snowman: men, lantern: lan, ball: balls, cat: cats }; for (const k in cnt) d[k].count = cnt[k];
      // clouds and steam from the crater
      if (d.cloud) { const n = f.view < 26 ? 0 : Math.round(3 + e.cloud * 9); d.cloud.count = n; for (let i = 0; i < n; i++) { const x = ((rnd(i, 71) * 260 + sec * (0.25 + e.wind * 0.015) * (0.6 + rnd(i, 72))) % 260) - 46, z = rnd(i, 73) * 190 - 11, s = (0.8 + rnd(i, 74) * 1.1) * clamp((130 - Math.abs(x - HALF)) / 30, 0, 1); this.set(d.cloud, i, x, 40 * L.ex / 1.5 + rnd(i, 75) * 14 + (L.disc ? -6 : 0), z, L.clouds === 'block' ? 0 : f.az + (rnd(i, 76) - 0.5) * 0.7, this.mask(x, z) ? s : 0); } }
      let pf = 0; const puff = (x, z, h, n, s) => { const y = this.ground(x, z) + h * U; if (this.mask(x, z)) for (let i = 0; i < n; i++) { const q = (sec * 0.12 + i / n) % 1; this.set(d.puff, pf++, x + (q * (1 + e.wind * 0.08) + Math.sin(i * 3 + sec) * 0.2) * r2, y + q * 3.4 * r2, z + Math.sin(i * 7) * 0.3 * r2, q * 2, s * U * (0.3 + q) * (1 - q * q)); } }; puff(78, 43, 0, 10, 1.7); if (L.real) puff(69.44, 82.11, 4.4, 8, 0.8); else { puff(73, 82.6, 4.7, 8, 0.8); puff(27.6, 111.4, 1.5, 5, 0.6); } d.puff.count = pf;
      if (this.fish) { for (let i = 0; i < 150; i++) { const s = Math.floor(i / 25), a = sec * 0.09 * (s % 2 ? 1 : -1) + s * 1.05, r = 34 + s * 7, x = HALF + Math.cos(a) * r + (rnd(i, 81) - 0.5) * 11 + Math.sin(sec * 0.8 + i) * 0.5, z = HALF + 8 + Math.sin(a) * r * 0.8 + (rnd(i, 82) - 0.5) * 9; this.set(this.fish, i, x, this.bil(clamp(x, 0, N), clamp(z, 0, N)) + 7 + rnd(i, 83) * 6, z, -a - PI / 2 * (s % 2 ? 1 : -1) + Math.sin(sec * 6 + i) * 0.2, 0.9 + rnd(i, 84) * 0.8); } this.fish.instanceMatrix.needsUpdate = true; }
      // things that should not exist
      this.beam.visible = false; this.bpos = []; for (const k in this.beast) this.beast[k].visible = false;
      for (const c of f.beasts) { const o = this.beast[c.id]; if (!c.on || !this.mask(c.x, c.z)) continue; let y = this.ground(c.x, c.z), s = U < 1 ? zs * 2 : 1.15 * clamp(f.view / 40, 1, 1.9); o.rotation.set(0, c.dir, Math.sin(sec * 4) * (c.id === 'ufo' || c.id === 'nessie' ? 0 : 0.07)); if (c.id === 'ufo') { y = (U < 1 ? y + (c.low ? 8.6 * s : 3.4 * Math.max(1, s)) : Math.max(y + 9, 34 * L.ex / 1.5)) + Math.sin(sec) * 0.6; o.rotation.y = sec; this.beam.visible = true; this.beam.position.set(c.x - HALF, y, c.z - HALF); this.beam.scale.setScalar(s); glow(c.x, y - s, c.z, 9 * gk); } if (c.id === 'nessie') { y += (Math.sin(sec * 0.8) * 0.35 - 0.1) * (U < 1 ? s : 1); o.rotation.y = c.dir - PI / 2; s *= 1.05; } if (c.id !== 'ufo') glow(c.x + Math.sin(c.dir) * 0.5 * Math.min(1, s), y + 2 * s, c.z + Math.cos(c.dir) * 0.5 * Math.min(1, s), 2.2 * gk * e.night); o.position.set(c.x - HALF, y, c.z - HALF); o.scale.setScalar(s); o.visible = true; this.bpos.push([c.id, c.x, y + 1.2 * s, c.z]); }
      for (const k in d) { d[k].instanceMatrix.needsUpdate = true; } G.position.needsUpdate = G.s.needsUpdate = true; this.glowPts.geometry.setDrawRange(0, gl);

      // light
      const K2 = L.sky, day = 1 - e.night, el = Math.max(e.night > 0.6 ? 0.8 : L.minSun || 0.52, Math.abs(e.alt)), az = e.night > 0.6 ? 2.4 : e.az, over = e.cloud * 0.55 * day;
      const sc = col(K2.sun).lerp(col(K2.dusky), e.dusk * 0.8).lerp(col(K2.moon), e.night), pw = (2.15 * (1 - over) * (1 - 0.72 * e.night) * L.sunPower + 0.12) * 1.05;
      this.sun.color.copy(sc); this.sun.intensity = pw; const ac = col(K2.amb).lerp(col(K2.dusky), e.dusk * 0.35).lerp(col(K2.ambNight), e.night); this.amb.color.copy(ac); this.amb.groundColor.copy(ac).multiplyScalar(0.72); this.amb.intensity = PI * (L.ambient + over * 0.24) * (1 + (L.nightLift || 0.12) * e.night);
      const tx = f.cx - HALF, tz = f.cz - HALF, ty = L.bend ? this.ground(f.cx, f.cz) * clamp(1 - f.view / 60, 0, 1) : this.bil(clamp(f.cx, 0, N), clamp(f.cz, 0, N)) * clamp(1.25 - f.view / 80, 0, 1) + (L.disc ? 12 : L.bend ? -27 : 14) * clamp(f.view / 80, 0, 1);
      const r = clamp(f.view * 1.7, U < 1 ? 4 : 22, 130); this.sun.target.position.set(tx, ty, tz); this.sun.position.set(tx + Math.sin(az) * Math.cos(el) * 220, ty + Math.sin(el) * 220, tz - Math.cos(az) * Math.cos(el) * 220); const sh = this.sun.shadow.camera; if (sh.right !== r) { sh.left = sh.bottom = -r; sh.right = sh.top = r; sh.updateProjectionMatrix(); }
      const g3 = (a) => { const q = K2[a]; return q; }, sky = (i) => { const c = col(g3('day')[i]).lerp(col(g3('dusk')[i]), e.dusk).lerp(col(g3('night')[i]), e.night); if (!L.fixedSky) c.lerp(col(K2.grey || '#aab4c2').multiplyScalar(1 - 0.72 * e.night), e.cloud * 0.5 * (1 - e.dusk * 0.5)); return c; }; this.pu.skyA.value.copy(sky(0)); this.pu.skyB.value.copy(sky(1));
      if (!L.fixedWindows) this.win.color.copy(col(L.pal.dark)).lerp(col(L.pal.window), clamp(e.night * 1.4 + e.dusk * 0.6 + e.cloud * 0.35, 0, 1)); else this.win.color.set(L.pal.window); this.glowM.uniforms.k.value = L.glowK ?? 0.75;
      const W = f.fall ?? Math.max(e.snow, e.rain); this.fall.uniforms.amt.value = L.always ? 1 : W > 0 ? clamp(0.12 + W * 0.4, 0, 1) : 0; this.fall.uniforms.rain.value = !L.always && e.rain > e.snow ? 1 : 0; this.fall.uniforms.v.value = (e.rain > e.snow && !L.always ? 0.6 : 0.07) * (L.fallSpeed || 1); this.fall.uniforms.wind.value = 0.3 + e.wind * 0.04;
      this.pu.dusk.value = e.dusk; this.pu.stormy.value = e.cloud; Object.assign(this.view_ || (this.view_ = {}), { fp: f.fp, v: f.view, tx, ty, tz, az: f.az + (L.azFix ?? 0), pitch: f.pitch });
    }
    camera(w, h) {
      const v = this.view_, a = w / h, hh = a < 1 ? v.v / Math.max(a, 0.62) * 0.8 : v.v, hw = hh * a, c = this.cam, p = clamp(v.pitch + (this.look.pitch - 0.6), 0.12, 1.5); c.left = -hw; c.right = hw; c.top = hh; c.bottom = -hh; const R = 330; c.position.set(v.tx + Math.sin(v.az) * Math.cos(p) * R, v.ty + Math.sin(p) * R, v.tz + Math.cos(v.az) * Math.cos(p) * R); c.lookAt(v.tx, v.ty, v.tz); c.updateProjectionMatrix(); c.updateMatrixWorld(); this.hh = hh; return c;
    }
    project(x, y, z, w, h) { const v = World.v; v.set(...this.bend(x - HALF, y, z - HALF)).project(this.cam); return [(v.x * 0.5 + 0.5) * w, (0.5 - v.y * 0.5) * h, v.z]; }
    /** which bit of the map is under this pixel? works for every look, bent or not */
    pick(px, py, w, h) { let b = null; const st = this.hh < 30 ? 1 : 2, tol = Math.max(5, h / this.hh / 2 * st * 0.75); for (let j = 0; j < N; j += st) for (let i = 0; i < N; i += st) { if (!this.mask(i, j)) continue; const q = this.project(i + 0.5, this.ground(i + 0.5, j + 0.5), j + 0.5, w, h); if (Math.abs(q[0] - px) < tol && Math.abs(q[1] - py) < tol && (!b || q[2] < b[2])) b = [i + 0.5, j + 0.5, q[2]]; } return b; }
    render(R, x, y, w, h, dpr, clipX, clipW, shadows) { // css pixels, y from the bottom
      const t0 = performance.now(), shy = this.shy; if (shy) { if (this.rt) this.wake(R); dpr *= 0.15; }
      const L = this.look, k = dpr / (L.res > 1 ? L.res * dpr : 1), rw = Math.max(1, Math.round(w * k)), rh = Math.max(1, Math.round(h * k));
      if (!this.rt || this.rt.width !== rw || this.rt.height !== rh) { if (this.rt) this.rt.dispose(); const nf = L.res > 1 ? T.NearestFilter : T.LinearFilter, dt = new T.DepthTexture(rw, rh, T.UnsignedIntType); this.rt = new T.WebGLRenderTarget(rw, rh, { samples: L.res > 1 || L.noAA ? 0 : rw * rh > 1.7e6 ? 2 : 4, minFilter: nf, magFilter: nf, depthTexture: dt }); }
      const c = this.camera(w, h), p = this.pu; this.inv = this.inv || new T.Matrix4(); p.inv.value.multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse); p.res.value.set(rw, rh); p.zoom.value = this.hh; p.dpr.value = k; p.tC.value = this.rt.texture; p.tD.value = this.rt.depthTexture; p.center.value.set(...this.project(HALF, this.look.disc ? 20 : 0, HALF, 1, 1));
      const ppu = rh / this.hh / 2; this.glowM.uniforms.ppu.value = ppu; this.fall.uniforms.px.value = L.always ? clamp(ppu * 0.32, 2 * k, 9 * k) : clamp(ppu * 0.16, 1.6 * k, 4 * k); this.fall.uniforms.box.value = this.hh * 4.4; this.fall.uniforms.c.value.set(this.view_.tx, this.view_.ty, this.view_.tz); if (this.cloudMat) this.cloudMat.uniforms.px.value = Math.max(1.2 * k, ppu * 0.3);
      R.shadowMap.needsUpdate = shadows && L.shadows; R.setRenderTarget(this.rt); R.setScissorTest(false); R.setViewport(0, 0, rw, rh); R.clear(); R.render(this.scene, c); R.setRenderTarget(null); if (shy) { this.wokeAt = performance.now() - t0; return; }
      R.setViewport(x, y, w, h); R.setScissor(clipX, y, clipW, h); R.setScissorTest(true); R.render(this.post, this.pcam); R.setScissorTest(false);
    }
    dispose() { this.trash.forEach((o) => o.dispose && o.dispose()); if (this.grad) this.grad.dispose(); if (this.rt) { this.rt.depthTexture.dispose(); this.rt.dispose(); } this.sun.dispose(); this.gone = true; for (const o of this.trash) { if (o.isBufferGeometry) { o.attributes = {}; o.index = null; } else if (o.isInstancedMesh) o.instanceMatrix = o.instanceColor = null; } this.trash.length = 0; this.scene.clear(); for (const k of Object.keys(this)) if (typeof this[k] === 'object' && k !== 'look') this[k] = null; } // whoever still holds it holds next to nothing
  }
  World.m = new T.Matrix4(); World.q = new T.Quaternion(); World.e = new T.Euler(); World.v = new T.Vector3(); World.s = new T.Vector3();
  window.WORLD = { World, K, HALF, Build };
})();
