// Time before now, and how far light has come in it.
//
// The timeline is one coordinate, x: 0 is now and 1 is one second after the
// Big Bang. No single pace suits both Sputnik and the first atoms, so it changes
// along the way (see SPACE_AGE below).
import { LY, PC, clamp } from "./space.ts";

const H0 = 67.66, OM = 0.3111, OR = 9.1e-5, C = 299792.458, OL = 1 - OM - OR; // Planck 2018, flat
const GYR = 977.79222; // 1 / (km/s/Mpc) in Gyr
const N = 6000, TOP = Math.log(1e4), STEP = TOP / N;
const lookTable = [0], farTable = [0];
for (let i = 1; i <= N; i++) {
  const u = Math.exp((i - 0.5) * STEP), E = Math.sqrt(OR * u ** 4 + OM * u ** 3 + OL); // u = 1 + z
  lookTable[i] = lookTable[i - 1] + (STEP / E) * (GYR / H0) * 1e9;
  farTable[i] = farTable[i - 1] + ((STEP * u) / E) * (C / H0);
}
const at = (table: number[], z: number) => { const f = clamp(Math.log(1 + z) / STEP, 0, N - 1e-9), i = Math.floor(f); return table[i] + (table[i + 1] - table[i]) * (f - i); };
/** Years since light at redshift z set out. */
export const lookback = (z: number) => at(lookTable, z);
/** Distance today, in Mpc, of what we see at redshift z. */
export const comoving = (z: number) => at(farTable, z);
/** Age of the universe in years. The last few thousand years, before z = 10^4, are a rough estimate. */
export const AGE = lookTable[N] + (GYR / H0) * 1e9 * (2 / 3) / Math.sqrt(OM) * 1e4 ** -1.5 * 0.55;
export const LAST_SCATTERING = 1090;
const EDGE = lookback(LAST_SCATTERING);

/** Metres to whatever sent light that long ago and is arriving now. */
export function lightReach(ago: number): number {
  if (ago < 1e6) return ago * LY; // expansion does not matter this close
  const a = Math.min(ago, EDGE);
  let lo = 0, hi = N;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (lookTable[m] < a) lo = m; else hi = m; }
  return (farTable[lo] + (farTable[hi] - farTable[lo]) * ((a - lookTable[lo]) / (lookTable[hi] - lookTable[lo]))) * 1e6 * PC;
}

// Four stretches: years one by one to 70 years ago; multiplying to a billion;
// billions one by one until 500 million years after the start; then dividing.
const A = 70, B = 1e9, S = 5e8, XA = 0.22, XB = 0.58, XS = 0.8, FIRST = 1 / 31557600;
const LAB = Math.log(B / A), LSF = Math.log(S / FIRST), C1 = AGE - S;
export const SPACE_AGE = XA;
/** Years after the Big Bang. Kept apart from `agoAt`: subtracting would lose the first minutes. */
export const sinceAt = (x: number): number => (x <= XS ? AGE - agoAt(x) : S * Math.exp((-(x - XS) / (1 - XS)) * LSF));
export const agoAt = (x: number): number =>
  x <= XA ? (x / XA) * A : x <= XB ? A * Math.exp(((x - XA) / (XB - XA)) * LAB) : x <= XS ? B + ((x - XB) / (XS - XB)) * (C1 - B) : AGE - sinceAt(x);
export const xOfAgo = (ago: number): number =>
  ago <= A ? (ago / A) * XA : ago <= B ? XA + (Math.log(ago / A) / LAB) * (XB - XA) : ago <= C1 ? XB + ((ago - B) / (C1 - B)) * (XS - XB) : xOfSince(AGE - ago);
export const xOfSince = (y: number): number => (y > S ? xOfAgo(AGE - y) : XS + (Math.log(S / y) / LSF) * (1 - XS));

const two = (v: number) => { const p = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); return Math.round(v / p) * p; };
const big = (v: number) => (v >= 0.995e9 ? `${(Math.round(v / 1e8) / 10).toLocaleString("en-US")} billion` : v >= 0.995e6 ? `${(two(v / 1e5) / 10).toLocaleString("en-US")} million` : two(v).toLocaleString("en-US"));
/** The moment in words. */
export function when(x: number, thisYear: number): string {
  const ago = agoAt(x), since = sinceAt(x);
  if (ago < 0.5) return "Now";
  if (ago < 950) return String(Math.floor(thisYear - ago));
  if (since > 1.05e9) return `${big(ago)} years ago`;
  if (since >= 1) return `${big(since)} years after the Big Bang`;
  const s = since * 31557600;
  const [v, u] = s < 90 ? [s, "second"] : s < 5400 ? [s / 60, "minute"] : s < 129600 ? [s / 3600, "hour"] : [s / 86400, "day"];
  const r = two(Math.max(1, v));
  return `${r} ${u}${r === 1 ? "" : "s"} after the Big Bang`;
}
