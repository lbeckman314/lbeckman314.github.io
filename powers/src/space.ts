// Positions and the camera path. Everything here is in metres, in double
// precision, on ICRS equatorial axes with the origin at the centre of Earth.
//
// The renderer never sees metres. Each frame every layer is moved so that the
// camera sits at zero and rescaled so that the view distance is 1, which is
// what lets float32 on the GPU cover 24 powers of ten.
import { Body, GeoMoon, HelioVector, SiderealTime } from "astronomy-engine";

export type V3 = [number, number, number];
export type Q = [number, number, number, number]; // x, y, z, w

export const AU = 1.495978707e11;
export const PC = 3.0856775814913673e16;
export const LY = 9.4607304725808e15;
export const EARTH_R = 6.371e6;
const RAD = Math.PI / 180;

export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3) => Math.hypot(...a);
export const unit = (a: V3) => mul(a, 1 / len(a));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** 0 below a, 1 above b, smooth between. */
export const ramp = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** 0 outside [a, d], 1 inside [b, c]. */
export const band = (a: number, b: number, c: number, d: number, v: number) => ramp(a, b, v) * (1 - ramp(c, d, v));

export const radec = (ra: number, dec: number, r = 1): V3 =>
  [r * Math.cos(dec * RAD) * Math.cos(ra * RAD), r * Math.cos(dec * RAD) * Math.sin(ra * RAD), r * Math.sin(dec * RAD)];

// IAU galactic frame: x toward the Galactic centre, z toward the north Galactic pole.
export const GAL_X = radec(266.40499, -28.93617);
export const GAL_Z = radec(192.85948, 27.12825);
export const GAL_Y = cross(GAL_Z, GAL_X);
export const galactic = (x: number, y: number, z: number): V3 =>
  [0, 1, 2].map((i) => x * GAL_X[i] + y * GAL_Y[i] + z * GAL_Z[i]) as V3;
export const ECL_Z: V3 = [0, -Math.sin(23.4392911 * RAD), Math.cos(23.4392911 * RAD)];
/** Distance to the Galactic centre: GRAVITY Collaboration 2021, 8.275 kpc. */
export const R0 = 8.275;

export const earthSpin = (date: Date) => SiderealTime(date) * 15 * RAD;
export function geodetic(lat: number, lon: number, height: number, spin: number): V3 {
  // A sphere, not the WGS84 ellipsoid: the globe is drawn the same way.
  const a = lon * RAD + spin, r = EARTH_R + height;
  return [r * Math.cos(lat * RAD) * Math.cos(a), r * Math.cos(lat * RAD) * Math.sin(a), r * Math.sin(lat * RAD)];
}
const vec = (v: { x: number; y: number; z: number }): V3 => [v.x * AU, v.y * AU, v.z * AU];
export const helio = (body: Body, date: Date) => vec(HelioVector(body, date));
export const moonAt = (date: Date) => vec(GeoMoon(date));

// --- quaternions --------------------------------------------------------
/** Rotation whose columns are the three orthonormal axes given. */
export function fromAxes(x: V3, y: V3, z: V3): Q {
  const t = x[0] + y[1] + z[2];
  if (t > 0) { const s = 0.5 / Math.sqrt(t + 1); return [(y[2] - z[1]) * s, (z[0] - x[2]) * s, (x[1] - y[0]) * s, 0.25 / s]; }
  if (x[0] > y[1] && x[0] > z[2]) { const s = 2 * Math.sqrt(1 + x[0] - y[1] - z[2]); return [0.25 * s, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  if (y[1] > z[2]) { const s = 2 * Math.sqrt(1 + y[1] - x[0] - z[2]); return [(y[0] + x[1]) / s, 0.25 * s, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  const s = 2 * Math.sqrt(1 + z[2] - x[0] - y[1]);
  return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, 0.25 * s, (x[1] - y[0]) / s];
}
export function slerp(a: Q, b: Q, t: number): Q {
  let c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const s = c < 0 ? -1 : 1;
  c = Math.min(1, c * s);
  const w = Math.acos(c);
  const [p, q] = w < 1e-5 ? [1 - t, t * s] : [Math.sin((1 - t) * w) / Math.sin(w), (Math.sin(t * w) / Math.sin(w)) * s];
  return a.map((v, i) => v * p + b[i] * q) as Q;
}
export function rotate(q: Q, v: V3): V3 {
  const u: V3 = [q[0], q[1], q[2]];
  const t = mul(cross(u, v), 2);
  return add(add(v, t, q[3]), cross(u, t));
}

// --- the path -----------------------------------------------------------
export interface Key { at: number; frame: Q; elevation: number }
/** Frame with `pole` as its third axis and `south` as close as possible to minus its second. */
export function frame(pole: V3, south: V3): Q {
  const y = unit(add(mul(south, -1), pole, dot(south, pole)));
  return fromAxes(cross(y, pole), y, pole);
}

export interface World { place: V3; sun: V3; centre: V3; keys: Key[] }
export function makeWorld(place: V3, sun: V3): World {
  const up = unit(place);
  const south = unit(add([0, 0, -1], up, up[2]));
  const ground = frame(up, south);
  const ecliptic = frame(ECL_Z, unit(sun));
  // Seen from above the Sun's side of the disc, with the Galactic centre beyond it.
  const galaxy = frame(GAL_Z, mul(GAL_X, -1));
  // Turned so that Andromeda sits to the right, clear of the caption.
  const local = frame(GAL_Z, unit(add(mul(GAL_X, 0.25), GAL_Y, 1)));
  const deep = frame(GAL_Z, unit(add(mul(GAL_X, -0.4), GAL_Y, 1)));
  return {
    place, sun, centre: add(sun, mul(GAL_X, R0 * 1000 * PC)),
    keys: [
      { at: 2.4, frame: ground, elevation: 38 },
      { at: 4.6, frame: ground, elevation: 34 },
      { at: 6.2, frame: ground, elevation: 66 },
      { at: 7.1, frame: ground, elevation: 86 },
      { at: 8.6, frame: ground, elevation: 80 },
      { at: 10.8, frame: ecliptic, elevation: 32 },
      { at: 17.5, frame: ecliptic, elevation: 28 },
      { at: 20.2, frame: galaxy, elevation: 56 },
      { at: 21.4, frame: galaxy, elevation: 52 },
      { at: 22.7, frame: local, elevation: 24 },
      { at: 24.5, frame: deep, elevation: 24 },
      { at: 27.5, frame: deep, elevation: 18 },
    ],
  };
}

export interface View { t: number; d: number; focus: V3; camera: V3; right: V3; up: V3; back: V3 }
/**
 * The camera at t = log10(distance in metres). It always looks at `focus`,
 * which drifts from the ground, to Earth, to the Sun, to the Galactic centre;
 * each move happens while the gap it crosses is small on screen.
 */
export function viewAt(w: World, t: number, yaw = 0, pitch = 0): View {
  const d = 10 ** t;
  let focus = mul(w.place, 1 - ramp(6.4, 7.6, t));
  focus = add(focus, w.sun, ramp(10.4, 12.2, t));
  focus = add(focus, add(w.centre, w.sun, -1), ramp(20, 21.3, t));
  const i = clamp(w.keys.findIndex((k) => k.at > t), 1, w.keys.length - 1);
  const a = w.keys[i - 1], b = w.keys[i];
  const s = ramp(a.at, b.at, t);
  const q = t >= b.at ? b.frame : slerp(a.frame, b.frame, s);
  const lowest = lerp(12, -88, ramp(5.5, 7.6, t)); // stay above the ground
  const el = clamp((t >= b.at ? b.elevation : lerp(a.elevation, b.elevation, s)) + pitch / RAD, lowest, 89) * RAD;
  const back = rotate(q, [Math.sin(yaw) * Math.cos(el), -Math.cos(yaw) * Math.cos(el), Math.sin(el)]);
  const right = rotate(q, [Math.cos(yaw), Math.sin(yaw), 0]);
  return { t, d, focus, camera: add(focus, back, d), right, up: cross(back, right), back };
}
