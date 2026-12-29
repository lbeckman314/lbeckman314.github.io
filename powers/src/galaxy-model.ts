// The modelled Milky Way. Arms: log-periodic spirals fitted to maser
// parallaxes, Reid et al. 2019 (ApJ 885, 131), table 2. Disc: exponential,
// 2.6 kpc scale length. Bar: 4.5 kpc half-length at 28 degrees to our line of sight.
import { R0, galactic, type V3 } from "./space.ts";
const RAD = Math.PI / 180;
export interface Arm { name: string; from: number; to: number; kink: number; r: number; before: number; after: number; width: number; weight: number; fill: [number, number] }
export const ARMS: Arm[] = [
  { name: "Norma Arm", from: 5, to: 54, kink: 18, r: 4.46, before: -1.0, after: 19.5, width: 0.14, weight: 0.45, fill: [5, 260] },
  { name: "Scutum–Centaurus Arm", from: 0, to: 104, kink: 23, r: 4.91, before: 14.1, after: 12.1, width: 0.23, weight: 1.35, fill: [-215, 230] },
  { name: "Sagittarius–Carina Arm", from: 2, to: 97, kink: 24, r: 6.04, before: 17.1, after: 1.0, width: 0.27, weight: 0.9, fill: [-190, 170] },
  { name: "Local Arm", from: -8, to: 34, kink: 9, r: 8.26, before: 11.4, after: 11.4, width: 0.31, weight: 0.16, fill: [-8, 34] },
  { name: "Perseus Arm", from: -23, to: 115, kink: 40, r: 8.87, before: 10.3, after: 8.7, width: 0.35, weight: 1.35, fill: [-170, 280] },
  { name: "Outer Arm", from: -16, to: 71, kink: 18, r: 12.24, before: 3.0, after: 9.4, width: 0.65, weight: 0.6, fill: [-190, 260] },
];
/** Radius in kpc of an arm at azimuth beta degrees (0 toward the Sun, increasing clockwise from the north). */
export const armRadius = (a: Arm, beta: number) =>
  a.r * Math.exp(-(beta - a.kink) * RAD * Math.tan((beta < a.kink ? a.before : a.after) * RAD));
/** Sun-centred galactic kpc (x to the centre, y toward l = 90) from R and beta. */
export const fromCentre = (R: number, beta: number, z = 0): V3 => [R0 - R * Math.cos(beta * RAD), R * Math.sin(beta * RAD), z];

/** Deterministic random numbers, so the model is the same on every load. */
function mulberry(a: number) {
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Points in the shared 16-byte format, ICRS kpc from the Sun. */
export function buildModel(count: number): ArrayBuffer {
  const rnd = mulberry(7), g = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const buf = new ArrayBuffer(count * 16), f = new Float32Array(buf), u = new Uint8Array(buf);
  const total = ARMS.reduce((s, a) => s + a.weight, 0);
  for (let i = 0; i < count; i++) {
    const pick = rnd();
    let p: V3, c: number[], s: number;
    if (pick < 0.44) { // smooth disc
      let R; do R = -2.6 * Math.log(1 - rnd()) - 2.6 * Math.log(1 - rnd()); while (R > 15 + g() * 1.5);
      const b = rnd() * 360;
      p = fromCentre(R, b, g() * (0.16 + R * 0.012)); c = [255, 214, 170]; s = 120 + rnd() * 60;
    } else if (pick < 0.58) { // bar and bulge
      const x = g() * 1.75, y = g() * 0.62, a = 28 * RAD;
      p = [R0 - (x * Math.cos(a) - y * Math.sin(a)), x * Math.sin(a) + y * Math.cos(a), g() * 0.42]; c = [255, 196, 132]; s = 150 + rnd() * 70;
    } else { // arms, continued past the fitted range (fill) to close the circle
      let w = rnd() * total;
      const a = ARMS.find((q) => (w -= q.weight) <= 0) ?? ARMS[1];
      const b = a.fill[0] + rnd() * (a.fill[1] - a.fill[0]);
      const R = armRadius(a, b);
      const clump = 1 + 0.35 * Math.sin(b * 0.31 + a.r * 9) * Math.sin(b * 0.113 + a.r);
      p = fromCentre(R + g() * a.width * 1.15 * clump, b + g() * 0.8, g() * 0.07);
      const young = rnd();
      c = young < 0.1 ? [255, 140, 170] : young < 0.6 ? [150, 190, 255] : [235, 228, 235]; s = 90 + rnd() * 110;
      s *= 1 - 0.6 * Math.min(1, Math.max(0, (R - 9) / 6)); // thin out toward the rim
    }
    f.set(galactic(...p), i * 4); u.set([...c, s], i * 16 + 12);
  }
  return buf;
}
