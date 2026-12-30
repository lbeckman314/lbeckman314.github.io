// Everything that gets drawn. Each layer is a Three.js object with an origin
// (metres), a unit (metres), and a range of scales in which it is visible.
// Layers are painted far to near, so no single depth buffer spans the universe.
import * as T from "three";
import { Body } from "astronomy-engine";
import { json2satrec, propagate, type OMMJsonObject } from "satellite.js";
import { buildModel } from "./galaxy-model.ts";
import { AU, EARTH_R, GAL_X, PC, band, clamp, earthSpin, helio, moonAt, ramp, type V3, type View } from "./space.ts";
import type { Evidence } from "./stops.ts";

T.ColorManagement.enabled = false; // colours are display values throughout
export const FOV = 45;
export const PAPER = new T.Color("#efe9dc"), INK = new T.Color("#16202c");
export const EVIDENCE: Record<Evidence, string> = { measured: "#74dcb8", inferred: "#8ab6ff", modelled: "#ff8f66", empty: "#9a9aa2" };

export interface Frame { view: View; look: string; date: Date; sun: V3; px: number; dpr: number; /** 0..1, how far time mode is on */ time: number; /** metres light has come since the chosen time */ reach: number }
export interface Layer {
  object: T.Object3D; origin: () => V3; metres: number; show: (t: number) => number; evidence: Evidence;
  pass: number; update?: (f: Frame, alpha: number) => void;
}
const DATA = "./data/";
export const getJSON = async (f: string) => (await fetch(DATA + f)).json();
export const getBuffer = async (f: string) => { const r = await fetch(DATA + f); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.arrayBuffer(); };
const loader = new T.TextureLoader();
export async function texture(f: string) {
  const t = await loader.loadAsync(DATA + f);
  t.colorSpace = T.NoColorSpace; // shaders work directly in display colour
  t.anisotropy = 8;
  return t;
}

// --- points -------------------------------------------------------------
const POINT_V = /* glsl */ `
attribute vec4 data;
uniform float uMode, uSize, uAlpha, uMag, uDpr, uPx, uDepth, uTime, uShell;
uniform vec3 uLit;
uniform vec3 uTint; uniform float uTintBy, uInk;
varying vec4 vColor; varying float vPx;
void main() {
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  float r = length(p.xyz);
  float px = uSize, a = uAlpha;
  if (uMode < 0.5) {            // stars: brightness from absolute magnitude and distance
    float m = data.a * 30.0 - 10.0 + 5.0 * log(r) / 2.302585 + uMag;
    float f = pow(10.0, -0.4 * (m - 5.2));
    px = clamp(1.25 * pow(f, 0.21) * uSize, 1.0, 7.0 * uSize);
    a *= clamp(f, 0.0, 1.0) * (uInk > 0.5 ? 1.0 : 1.0 + min(f, 40.0) * 0.06);
  } else if (uMode < 1.5) {     // same size everywhere; data.a varies it a little
    px = uSize * (0.6 + 0.8 * data.a);
  } else {                      // galaxies: true diameter once it is big enough to see
    float kpc = pow(10.0, data.a * 3.0 - 1.0);
    float real = kpc * 0.001 * length(modelMatrix[0].xyz) / r * uPx / uDpr;
    px = clamp(real, uSize * (0.55 + data.a), 46.0);
    a *= clamp(5.0 / px, 0.12, 1.0) * clamp(pow(1.6 / r, 1.5), 0.1, 1.0); // nearer is brighter
  }
  // Light shell: in time mode, points whose light left at the chosen time shine; the rest dim.
  float lit = 0.0;
  if (uTime > 0.0) {
    if (uShell > 0.0) { float q = log(max(length(position), 1e-9) / uShell) / 0.1; lit = exp(-q * q); }
    if (uMode < 0.5) { a = mix(a, max(a, 0.3), lit * uTime); px = mix(px, max(px, 1.6), lit * uTime); }
    a *= mix(1.0, mix(uShell <= 0.0 ? 0.34 : uInk > 0.5 ? 0.22 : 0.13, uInk > 0.5 ? 1.6 : 2.4, lit), uTime);
    px *= mix(1.0, mix(0.9, 1.6, lit), uTime);
  }
  gl_Position = projectionMatrix * p;
  if (uDepth < 0.5) gl_Position.z = 0.0; // painted in order: never clipped, never depth tested
  gl_PointSize = max(px * uDpr, 1.0);
  a *= min(1.0, px * uDpr);
  if (a < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vec3 c = mix(data.rgb, uTint, uTintBy);
  if (uInk > 0.5) c = mix(vec3(0.086, 0.125, 0.173), c * 0.45, 0.35);
  c = mix(c, uLit, lit * uTime * 0.7);
  vColor = vec4(c, a); vPx = px;
}`;
const POINT_F = /* glsl */ `
uniform float uSoft;
varying vec4 vColor; varying float vPx;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float hard = smoothstep(1.0, 0.55, r);
  float soft = exp(-r * r * 4.5) * (1.0 - smoothstep(0.7, 1.0, r));
  float a = vColor.a * (vPx < 1.8 && uSoft < 0.5 ? 1.0 - 0.5 * r : mix(hard, soft, uSoft));
  if (a < 0.003) discard;
  gl_FragColor = vec4(vColor.rgb, a);
}`;
export interface PointStyle { mode: 0 | 1 | 2; size: number; alpha: number; soft?: number; depth?: boolean; ring?: boolean; inkAlpha?: number; /** Joins the light shell: true if centred on the Sun, "dim" if only the rest of it fades. */ light?: true | "dim" }
export function points(buffer: ArrayBuffer, style: PointStyle) {
  const g = new T.BufferGeometry();
  const f = new T.InterleavedBuffer(new Float32Array(buffer), 4);
  g.setAttribute("position", new T.InterleavedBufferAttribute(f, 3, 0));
  // The colour bytes share the same memory through a second view.
  const u = new T.InterleavedBuffer(new Uint8Array(buffer), 16);
  g.setAttribute("data", new T.InterleavedBufferAttribute(u, 4, 12, true));
  const material = new T.ShaderMaterial({
    vertexShader: POINT_V,
    fragmentShader: style.ring ? POINT_F.replace("float hard = smoothstep(1.0, 0.55, r);", "float hard = smoothstep(1.0, 0.85, r) * smoothstep(0.5, 0.7, r);") : POINT_F,
    uniforms: { uMode: { value: style.mode }, uSize: { value: style.size }, uAlpha: { value: 1 }, uMag: { value: 0 }, uDpr: { value: 1 }, uPx: { value: 1 },
      uDepth: { value: style.depth ? 1 : 0 }, uTint: { value: new T.Color() }, uTintBy: { value: 0 }, uInk: { value: 0 }, uSoft: { value: style.soft ?? 0 }, uTime: { value: 0 }, uShell: { value: 0 }, uLit: { value: new T.Color() } },
    transparent: true, depthWrite: false, depthTest: !!style.depth, blending: T.AdditiveBlending,
  });
  const o = new T.Points(g, material);
  const update = (fr: Frame, alpha: number, evidence: Evidence, metres = 1) => {
    const m = material.uniforms, ink = fr.look === "chart";
    m.uAlpha.value = alpha * (ink ? style.inkAlpha ?? Math.min(1, style.alpha * 1.5) : style.alpha);
    m.uTime.value = style.light ? fr.time : 0; m.uShell.value = style.light === true ? fr.reach / metres : 0; m.uLit.value.set(ink ? "#b3261e" : "#ffe2a0");
    m.uDpr.value = fr.dpr; m.uPx.value = fr.px; m.uInk.value = ink ? 1 : 0;
    m.uTintBy.value = fr.look === "evidence" ? 0.85 : 0; m.uTint.value.set(EVIDENCE[evidence]);
    // Apparent magnitude at the camera. Past 6 parsecs the exposure opens up as we leave.
    const pc = fr.view.d / PC;
    m.uMag.value = 5 * Math.log10(pc) - 5 - 3.6 * Math.max(0, Math.log10(pc / 6)) - 4.5 * band(16.4, 17, 17.6, 18.3, fr.view.t);
    material.blending = ink ? T.NormalBlending : T.AdditiveBlending;
  };
  return { object: o, update };
}

// --- lines --------------------------------------------------------------
export function line(pts: V3[], color: string, alpha: number, closed = true) {
  const g = new T.BufferGeometry().setFromPoints(pts.map((p) => new T.Vector3(...p)));
  const m = new T.LineBasicMaterial({ color, transparent: true, depthWrite: false, depthTest: false });
  const o = closed ? new T.LineLoop(g, m) : new T.Line(g, m);
  const c = new T.Color(color);
  return { object: o, update(f: Frame, a: number, e: Evidence) {
    m.opacity = a * alpha * (f.look === "chart" ? 1.4 : 1);
    if (f.look === "chart") m.color.copy(INK); else if (f.look === "evidence") m.color.set(EVIDENCE[e]); else m.color.copy(c);
  } };
}

// --- textured spheres ---------------------------------------------------
const GRADE = /* glsl */ `
uniform float uLook; uniform vec3 uEvidence;
vec3 grade(vec3 c) {
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  if (uLook > 1.5) return mix(uEvidence * (0.12 + l * 1.25), c, 0.12);
  if (uLook > 0.5) return mix(vec3(0.086, 0.125, 0.173), vec3(0.937, 0.914, 0.863), clamp(l * 1.35 + 0.08, 0.0, 1.0)) * mix(vec3(1.0), c / max(l, 0.05), 0.14);
  return c;
}`;
const lookId = (l: string) => (l === "photo" ? 0 : l === "chart" ? 1 : 2);
const SPHERE_V = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vP;
void main() { vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
/** Sphere with z toward the pole and u running eastward from longitude -180. */
function geoSphere(w = 160, h = 80) {
  const g = new T.SphereGeometry(1, w, h);
  g.rotateX(Math.PI / 2);
  // three starts u at -x and runs toward +z before the turn; that lands longitude 0 at u = 0.5
  return g;
}
export function globe(maps: Record<string, T.Texture>, night: T.Texture) {
  const m = new T.ShaderMaterial({
    uniforms: { uDay: { value: maps.marble }, uNight: { value: night }, uSun: { value: new T.Vector3() }, uLight: { value: 1 }, uAlpha: { value: 1 }, uLook: { value: 0 }, uEvidence: { value: new T.Color(EVIDENCE.measured) } },
    vertexShader: SPHERE_V, transparent: true,
    fragmentShader: /* glsl */ `
      uniform sampler2D uDay, uNight; uniform vec3 uSun; uniform float uLight, uAlpha; ${GRADE}
      varying vec2 vUv; varying vec3 vN, vP;
      void main() {
        vec3 n = normalize(vN); float s = dot(n, uSun);
        vec3 day = texture2D(uDay, vUv).rgb; day = pow(day, vec3(0.86)) * 1.06;
        vec3 night = texture2D(uNight, vUv).rgb; night = night * night * 3.2 + day * vec3(0.10, 0.12, 0.17);
        float lit = mix(1.0, smoothstep(-0.12, 0.16, s), uLight);
        vec3 c = mix(night, day * mix(1.0, 0.55 + 0.5 * clamp(s, 0.0, 1.0), uLight), lit);
        float rim = pow(1.0 - clamp(dot(n, normalize(-vP)), 0.0, 1.0), 3.2);
        c += vec3(0.28, 0.52, 0.95) * rim * mix(0.06, 0.9, lit) * (1.0 - step(0.5, uLook));
        gl_FragColor = vec4(grade(c), uAlpha);
      }`,
  });
  return { object: new T.Mesh(geoSphere(), m), material: m };
}
/** The thin glow outside the limb. */
export function atmosphere() {
  const m = new T.ShaderMaterial({
    uniforms: { uSun: { value: new T.Vector3() }, uAlpha: { value: 1 } }, vertexShader: SPHERE_V, transparent: true, depthWrite: false, side: T.BackSide, blending: T.AdditiveBlending,
    fragmentShader: /* glsl */ `uniform vec3 uSun; uniform float uAlpha; varying vec3 vN, vP;
      void main() { vec3 n = normalize(vN); float e = clamp(-dot(n, normalize(-vP)), 0.0, 1.0);
        float g = pow(smoothstep(0.0, 0.3, e), 2.4) * smoothstep(-0.3, 0.35, dot(n, uSun));
        gl_FragColor = vec4(vec3(0.32, 0.58, 1.0) * g, g * uAlpha); }`,
  });
  return { object: new T.Mesh(new T.SphereGeometry(1.045, 96, 48), m), material: m };
}
export function ball(map: T.Texture, lit: boolean) {
  const m = new T.ShaderMaterial({
    uniforms: { uMap: { value: map }, uSun: { value: new T.Vector3() }, uLit: { value: lit ? 1 : 0 }, uLook: { value: 0 }, uEvidence: { value: new T.Color(EVIDENCE.measured) } }, vertexShader: SPHERE_V,
    fragmentShader: /* glsl */ `uniform sampler2D uMap; uniform vec3 uSun; uniform float uLit; ${GRADE} varying vec2 vUv; varying vec3 vN, vP;
      void main() { float s = smoothstep(-0.05, 0.25, dot(normalize(vN), uSun)); vec3 c = texture2D(uMap, vUv).rgb;
        gl_FragColor = vec4(grade(c * mix(1.0, 0.03 + 0.97 * s, uLit)), 1.0); }`,
  });
  return { object: new T.Mesh(geoSphere(64, 32), m), material: m };
}

/** All-sky images: a full sphere seen from inside, east to the left. */
export function skySphere(map: T.Texture, kind: "sky" | "cmb") {
  map.wrapS = T.RepeatWrapping;
  const m = new T.ShaderMaterial({
    uniforms: { uMap: { value: map }, uAlpha: { value: 1 }, uInk: { value: 0 }, uOut: { value: 0 } },
    vertexShader: /* glsl */ `varying vec3 vD, vP; void main() { vD = position; vec4 p = modelViewMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * p; ${kind === "sky" ? "gl_Position.z = 0.0;" : ""} }`,
    fragmentShader: /* glsl */ `uniform sampler2D uMap; uniform float uAlpha, uInk, uOut; varying vec3 vD, vP;
      void main() {
        vec3 d = normalize(vD);
        vec2 uv = vec2(0.5 - atan(d.y, d.x) / 6.2831853, asin(d.z) / 3.14159265 + 0.5);
        vec3 t = textureLod(uMap, uv, 0.0).rgb;
        ${kind === "sky"
          ? `float l = dot(t, vec3(0.333)); vec3 c = pow(mix(vec3(l), max(t - 0.14, 0.0), 0.6) * 1.05, vec3(1.8));
             gl_FragColor = uInk > 0.5 ? vec4(0.086, 0.125, 0.173, smoothstep(0.3, 1.0, l) * 0.5 * uAlpha) : vec4(c, uAlpha);`
          : `float v = clamp((t.r - 0.5) * 1.5 + 0.5, 0.0, 1.0);
             vec3 c = v < 0.5 ? mix(vec3(0.03, 0.08, 0.20), vec3(0.20, 0.23, 0.27), v * 2.0) : mix(vec3(0.20, 0.23, 0.27), vec3(0.52, 0.27, 0.13), v * 2.0 - 1.0);
             float a = gl_FrontFacing ? uOut : 1.0;
             if (uInk > 0.5) { c = mix(vec3(0.62, 0.58, 0.52), vec3(0.94, 0.91, 0.86), v); }
             gl_FragColor = vec4(c, a * uAlpha);`}
      }`,
    side: T.DoubleSide, transparent: true, depthTest: false, depthWrite: false,
    blending: kind === "sky" ? T.AdditiveBlending : T.NormalBlending,
  });
  return { object: new T.Mesh(new T.SphereGeometry(1, 128, 64), m), material: m };
}

// --- the ground ---------------------------------------------------------
interface Meta { id: string; name: string; region: string; lat: number; lon: number; height: number; span: number; grid: number; levels: { z: number; x0: number; y0: number }[] }
const RAD = Math.PI / 180;
const tileLat = (y: number, z: number) => Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z)));
/** Earth-fixed metres on the sphere the globe is drawn on. */
const ecef = (lat: number, lon: number, h: number): V3 => { const r = EARTH_R + h; return [r * Math.cos(lat) * Math.cos(lon), r * Math.cos(lat) * Math.sin(lon), r * Math.sin(lat)]; };

export class Ground {
  object = new T.Group();
  meta!: Meta;
  levels: { mesh: T.Mesh; mat: T.ShaderMaterial; width: number; ready: boolean; asked: boolean; fade: number }[] = [];
  constructor(public id: string) {}
  async load() { this.meta = await getJSON(`${this.id}/meta.json`); return this; }
  private async loadLevel(i: number) {
    const { grid: n, span, levels, lat, lon, height } = this.meta, { z, x0, y0 } = levels[i];
    const [map, hs] = await Promise.all([texture(`${this.id}/${z}.jpg`), getBuffer(`${this.id}/${z}.bin`)]);
    const h = new Int16Array(hs), o = ecef(lat * RAD, lon * RAD, height);
    const pos = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), idx: number[] = [];
    for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
      const u = k / (n - 1), v = j / (n - 1), q = j * n + k;
      const p = ecef(tileLat(y0 + v * span, z), ((x0 + u * span) / 2 ** z) * 2 * Math.PI - Math.PI, h[q] / 4);
      pos.set([p[0] - o[0], p[1] - o[1], p[2] - o[2]], q * 3); uv.set([u, 1 - v], q * 2);
      if (j < n - 1 && k < n - 1) idx.push(q, q + n, q + 1, q + 1, q + n, q + n + 1);
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(pos, 3)); g.setAttribute("uv", new T.BufferAttribute(uv, 2)); g.setIndex(idx);
    const hole = new T.Vector4(2, 2, 2, 2);
    if (levels[i + 1]) { const c = levels[i + 1]; const a = (c.x0 / 2 - x0) / span, b = (c.y0 / 2 - y0) / span; hole.set(a, 1 - b - 0.5, a + 0.5, 1 - b); }
    const mat = new T.ShaderMaterial({
      uniforms: { uMap: { value: map }, uAlpha: { value: 0 }, uHole: { value: hole }, uHoleOn: { value: 0 }, uHaze: { value: 0 }, uLook: { value: 0 }, uEvidence: { value: new T.Color(EVIDENCE.measured) }, uAir: { value: new T.Color("#a9bfd6") } },
      vertexShader: `varying vec2 vUv; varying float vD; void main() { vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); vD = length(p.xyz); gl_Position = projectionMatrix * p; }`,
      fragmentShader: /* glsl */ `uniform sampler2D uMap; uniform float uAlpha, uHoleOn, uHaze; uniform vec4 uHole; uniform vec3 uAir; ${GRADE} varying vec2 vUv; varying float vD;
        void main() {
          if (uHoleOn > 0.5 && vUv.x > uHole.x && vUv.y > uHole.y && vUv.x < uHole.z && vUv.y < uHole.w) discard;
          vec3 c = pow(texture2D(uMap, vUv).rgb, vec3(0.95)) * 1.02;
          c = mix(c, uAir, (1.0 - exp(-max(vD - 1.5, 0.0) * 0.045)) * uHaze);
          gl_FragColor = vec4(grade(c), uAlpha);
        }`,
      transparent: true, polygonOffset: true, polygonOffsetFactor: -i * 0.5, polygonOffsetUnits: -i * 2,
    });
    const mesh = new T.Mesh(g, mat);
    mesh.frustumCulled = false; mesh.renderOrder = i;
    this.object.add(mesh);
    Object.assign(this.levels[i], { mesh, mat, ready: true });
  }
  /** Asks for the levels this distance needs; resolves when they have arrived. */
  want(d: number) {
    const m = this.meta, jobs: Promise<void>[] = [];
    m.levels.forEach((l, i) => {
      const width = ((40075016 * Math.cos(m.lat * RAD)) / 2 ** l.z) * m.span;
      this.levels[i] ??= { width, ready: false, asked: false, fade: 0, mesh: null!, mat: null! };
      const s = this.levels[i];
      if (!s.asked && d < width * 5 && d > width * 0.004) { s.asked = true; jobs.push(this.loadLevel(i).catch(() => { s.asked = false; })); }
    });
    return Promise.all(jobs);
  }
  update(f: Frame, alpha: number, air: number) {
    void this.want(f.view.d);
    let finer = 0;
    for (let i = this.levels.length - 1; i >= 0; i--) {
      const s = this.levels[i];
      if (!s?.ready) { finer = 0; continue; }
      const a = (1 - ramp(1.6, 3.2, f.view.d / s.width)) * alpha;
      s.mesh.visible = a > 0.002;
      const u = s.mat.uniforms;
      u.uAlpha.value = a; u.uHoleOn.value = finer > 0.999 ? 1 : 0; u.uHaze.value = air * (f.look === "photo" ? 0.85 : 0); u.uLook.value = lookId(f.look);
      finer = a;
    }
  }
}

// --- orbiting things ----------------------------------------------------
export function satellites(rows: [string, string, number, number, number, number, number, number, number, number][]) {
  const recs = rows.map((r) => json2satrec({ OBJECT_NAME: r[0], EPOCH: r[1], MEAN_MOTION: r[2], ECCENTRICITY: r[3], INCLINATION: r[4], RA_OF_ASC_NODE: r[5], ARG_OF_PERICENTER: r[6], MEAN_ANOMALY: r[7], BSTAR: r[8], NORAD_CAT_ID: r[9],
    OBJECT_ID: "2000-001A", EPHEMERIS_TYPE: 0, CLASSIFICATION_TYPE: "U", ELEMENT_SET_NO: 999, REV_AT_EPOCH: 0, MEAN_MOTION_DOT: 0, MEAN_MOTION_DDOT: 0 } as OMMJsonObject));
  const buf = new ArrayBuffer(rows.length * 16), f = new Float32Array(buf), u = new Uint8Array(buf);
  rows.forEach((r, i) => u.set(r[2] < 1.5 ? [255, 214, 130, 170] : r[2] < 8 ? [150, 230, 200, 170] : [215, 228, 255, 90], i * 16 + 12));
  const pts = points(buf, { mode: 1, size: 1.9, alpha: 0.8, depth: true });
  const attr = (pts.object.geometry.getAttribute("position") as T.InterleavedBufferAttribute).data;
  let next = 0;
  /** Moves `n` satellites at a time so no frame has to do all of them. */
  const step = (date: Date, n: number) => {
    for (let k = 0; k < n; k++, next = (next + 1) % recs.length) {
      const p = propagate(recs[next], date)?.position;
      if (p && typeof p !== "boolean" && Number.isFinite(p.x)) f.set([p.x, p.y, p.z], next * 4); else f.set([0, 0, 0], next * 4);
    }
    attr.needsUpdate = true;
  };
  return { ...pts, step, count: recs.length };
}
/** Asteroid positions today from their orbital elements, in AU round the Sun. */
export function asteroidPoints(data: ArrayBuffer, date: Date): ArrayBuffer {
  const e = new Float32Array(data), n = e.length / 8, buf = new ArrayBuffer(n * 16), f = new Float32Array(buf), u = new Uint8Array(buf);
  const jd = date.getTime() / 86400000 + 2440587.5 - 2461000, eps = 23.4392911 * RAD;
  for (let i = 0; i < n; i++) {
    const [a, ec, inc, om, w, ma, ep, cls] = e.subarray(i * 8, i * 8 + 8);
    const M = (ma + (0.9856076686 / a ** 1.5) * (jd - ep)) * RAD;
    let E = M; for (let k = 0; k < 8; k++) E -= (E - ec * Math.sin(E) - M) / (1 - ec * Math.cos(E));
    const x = a * (Math.cos(E) - ec), y = a * Math.sqrt(1 - ec * ec) * Math.sin(E);
    const cw = Math.cos(w * RAD), sw = Math.sin(w * RAD), co = Math.cos(om * RAD), so = Math.sin(om * RAD), ci = Math.cos(inc * RAD), si = Math.sin(inc * RAD);
    const X = x * cw - y * sw, Y = x * sw + y * cw;
    const ex = X * co - Y * so * ci, ey = X * so + Y * co * ci, ez = Y * si;
    f.set([ex, ey * Math.cos(eps) - ez * Math.sin(eps), ey * Math.sin(eps) + ez * Math.cos(eps)], i * 4);
    u.set([[196, 184, 168, 110], [150, 200, 150, 120], [255, 130, 110, 170], [150, 180, 230, 200]][cls], i * 16 + 12);
  }
  return buf;
}
export const PLANETS: [Body, string, number, number][] = [
  [Body.Mercury, "#b8aea4", 87.969, 4], [Body.Venus, "#f0d9a8", 224.701, 5], [Body.Earth, "#7db4ff", 365.256, 5], [Body.Mars, "#e8835a", 686.98, 5],
  [Body.Jupiter, "#e6c49c", 4332.59, 7], [Body.Saturn, "#ecd9a6", 10759.2, 7], [Body.Uranus, "#a6dfe6", 30688.5, 6], [Body.Neptune, "#7fa2ff", 60182, 6], [Body.Pluto, "#c9b8a8", 90560, 4],
];
export function orbitPath(body: Body, days: number, date: Date): V3[] {
  return Array.from({ length: 361 }, (_, i) => helio(body, new Date(date.getTime() + (i / 361) * days * 86400000)).map((v) => v / AU) as V3);
}
export const moonPath = (date: Date): V3[] => Array.from({ length: 181 }, (_, i) => moonAt(new Date(date.getTime() + (i / 181) * 27.3217 * 86400000)).map((v) => v / 1e8) as V3);
/** One-off dots given as [position, colour, size code]. */
export function dots(list: [V3, string, number][], size: number, soft = 0) {
  const buf = new ArrayBuffer(list.length * 16), f = new Float32Array(buf), u = new Uint8Array(buf);
  list.forEach(([p, c, s], i) => { f.set(p, i * 4); const k = new T.Color().setStyle(c, T.LinearSRGBColorSpace); u.set([k.r * 255, k.g * 255, k.b * 255, clamp(s, 0, 1) * 255], i * 16 + 12); });
  return points(buf, { mode: 1, size, alpha: 1, soft });
}
/**
 * Draws the scene in high dynamic range, then eases the brightest parts under
 * white so crowded star fields keep their colour and shape.
 */
export class Exposure {
  target = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 });
  private scene = new T.Scene();
  private cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mat = new T.ShaderMaterial({
    uniforms: { uMap: { value: this.target.texture }, uOn: { value: 1 } }, depthTest: false, depthWrite: false,
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `uniform sampler2D uMap; uniform float uOn; varying vec2 vUv;
      void main() { vec3 c = texture2D(uMap, vUv).rgb; float m = max(max(c.r, c.g), c.b);
        if (uOn > 0.5 && m > 0.86) { float k = 0.86 + 0.14 * min(1.0, log(1.0 + (m - 0.86) * 1.4) / 3.2); vec3 h = c * (k / m); c = mix(h, vec3(k), smoothstep(3.0, 20.0, m) * 0.6); }
        gl_FragColor = vec4(c, 1.0); }`,
  });
  constructor() { this.scene.add(new T.Mesh(new T.PlaneGeometry(2, 2), this.mat)); }
  show(r: T.WebGLRenderer, on: boolean) { this.mat.uniforms.uOn.value = on ? 1 : 0; r.setRenderTarget(null); r.render(this.scene, this.cam); }
}
/**
 * Payloads in orbit in a given year. The catalogue keeps each orbit's height
 * and tilt but not which way it faced, so that and the place along it are
 * invented, once per satellite.
 */
export function launchHistory(data: ArrayBuffer) {
  const e = new Float32Array(data), n = e.length / 5, all = new Float32Array(n * 3);
  let seed = 11;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  for (let i = 0; i < n; i++) {
    const [inc, ap, pe] = e.subarray(i * 5 + 2, i * 5 + 5), O = rnd() * 2 * Math.PI, w = rnd() * 2 * Math.PI, M = rnd() * 2 * Math.PI;
    if (ap < 0) continue;
    const a = (ap + pe) / 2 + 6371, ec = clamp((ap - pe) / 2 / a, 0, 0.98);
    let E = M; for (let k = 0; k < 9; k++) E -= (E - ec * Math.sin(E) - M) / (1 - ec * Math.cos(E));
    const x = a * (Math.cos(E) - ec), y = a * Math.sqrt(1 - ec * ec) * Math.sin(E);
    const X = x * Math.cos(w) - y * Math.sin(w), Y = x * Math.sin(w) + y * Math.cos(w), c = Math.cos(inc * RAD), s = Math.sin(inc * RAD);
    all.set([X * Math.cos(O) - Y * Math.sin(O) * c, X * Math.sin(O) + Y * Math.cos(O) * c, Y * s], i * 3);
  }
  const buf = new ArrayBuffer(n * 16), f = new Float32Array(buf), u = new Uint8Array(buf);
  const pts = points(buf, { mode: 1, size: 2.3, alpha: 0.9, depth: true });
  const attr = (pts.object.geometry.getAttribute("position") as T.InterleavedBufferAttribute).data;
  const up = (i: number, year: number) => e[i * 5] <= year && e[i * 5 + 1] > year;
  let shown = NaN;
  return {
    ...pts,
    count(year: number) { let c = 0; for (let i = 0; i < n && e[i * 5] <= year; i++) if (up(i, year)) c++; return c; },
    show(year: number) {
      const month = Math.round(year * 12) / 12;
      if (month === shown) return;
      shown = month;
      let k = 0;
      for (let i = 0; i < n && e[i * 5] <= year; i++) {
        if (!up(i, year) || e[i * 5 + 3] < 0) continue;
        f.set(all.subarray(i * 3, i * 3 + 3), k * 4);
        const fresh = year - e[i * 5] < 0.5; // the last six months glow
        u.set(fresh ? [255, 190, 110, 255] : [205, 220, 255, 110], k * 16 + 12); k++;
      }
      pts.object.geometry.setDrawRange(0, k);
      attr.needsUpdate = true; (pts.object.geometry.getAttribute("data") as T.InterleavedBufferAttribute).data.needsUpdate = true;
    },
  };
}
export { buildModel, earthSpin, GAL_X, band };
