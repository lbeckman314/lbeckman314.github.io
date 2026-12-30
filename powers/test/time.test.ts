import assert from "node:assert/strict";
import { test } from "node:test";
import { captionAt, momentsFor, nearest, tourScale } from "../src/moments.ts";
import { LY, PC } from "../src/space.ts";
import { DEFAULTS, parseHash, toHash } from "../src/options.ts";
import { AGE, agoAt, comoving, lightReach, lookback, sinceAt, when, xOfAgo, xOfSince } from "../src/time.ts";
const near = (a: number, b: number, share: number) => assert.ok(Math.abs(a / b - 1) < share, `${a} is not within ${share * 100}% of ${b}`);

test("cosmology matches published Planck 2018 values", () => {
  near(AGE, 13.787e9, 0.002); // Planck 2018 VI, table 2: 13.787 Gyr
  near(comoving(1090), 13870, 0.005); // comoving distance to last scattering, Mpc
  near(lookback(1), 7.94e9, 0.01);
  near(AGE - lookback(1090), 3.7e5, 0.06); // about 370,000 years
  near(AGE - lookback(14.18), 2.9e8, 0.04); // Carniani et al.: 290 Myr
});
test("the timeline runs both ways without gaps", () => {
  assert.equal(agoAt(0), 0);
  near(sinceAt(1) * 31557600, 1, 1e-6);
  let last = -1;
  for (let x = 0; x <= 1.00001; x += 0.001) { const a = agoAt(Math.min(1, x)); assert.ok(a >= last, `goes backwards at ${x}`); last = a; }
  for (const a of [5, 69.9, 70.1, 1e4, 2.5e6, 4.9e9, 5.1e9, 1.2e10]) near(agoAt(xOfAgo(a)), a, 1e-6);
  for (const s of [1e-7, 1, 3.8e5, 1e9, 8e9]) near(sinceAt(xOfSince(s)), s, 1e-6);
});
test("light reaches the right places", () => {
  near(lightReach(4.24) / LY, 4.24, 1e-9);
  near(lightReach(2.51e6) / PC / 1e6, 0.77, 0.01); // Andromeda
  near(lightReach(999_999), lightReach(1_000_001), 1e-3); // where the two methods meet
  let last = 0;
  for (let x = 0.001; x <= 1; x += 0.001) { const r = lightReach(agoAt(x)); assert.ok(r >= last * 0.99999, `shrinks at ${x}`); last = r; }
});
test("moments of time read naturally", () => {
  assert.equal(when(0, 2027), "Now");
  assert.equal(when(xOfAgo(57.5), 2027), "1969");
  assert.equal(when(xOfAgo(66e6), 2027), "66 million years ago");
  assert.equal(when(xOfSince(3.8e5), 2027), "380,000 years after the Big Bang");
  assert.equal(when(xOfSince(3 / 525960), 2027), "3 minutes after the Big Bang");
  assert.equal(when(1, 2027), "1 second after the Big Bang");
});
test("every moment is reachable and has a caption", () => {
  const tally = { satellites: () => 0, planets: () => 0 }, ms = momentsFor(2027, tally);
  for (const m of ms) assert.equal(nearest(ms, m.x, m.at)?.title, m.title);
  for (const m of ms.filter((q) => q.tour)) assert.ok(Math.abs(tourScale(ms, m.x) - m.at) < 0.01, m.title);
  for (let i = 0; i <= 60; i++) for (let j = 0; j <= 50; j++) { const c = captionAt(i / 60, 2.55 + j * 0.49, 2027, tally); assert.ok(c.title && c.text && !/NaN|undefined|Infinity/.test(c.title + c.text), `${i} ${j}: ${c.text}`); }
});
test("time survives the address", () => {
  const h = toHash({ ...DEFAULTS, time: "on", dial: "map" }, 22.7, 0.527);
  const p = parseHash("#" + h);
  assert.equal(p.then, 0.527); assert.equal(p.at, 22.7); assert.equal(p.state.time, "on"); assert.equal(p.state.dial, "map");
  assert.equal(parseHash("#at80").state.time, "off");
});
