import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Body } from "astronomy-engine";
import { ARMS, armRadius } from "../src/galaxy-model.ts";
import { AU, GAL_X, GAL_Y, GAL_Z, R0, dot, geodetic, helio, len, makeWorld, moonAt, mul, viewAt, type V3 } from "../src/space.ts";
import { describe } from "../src/stops.ts";

const horizons = JSON.parse(readFileSync(new URL("./horizons.json", import.meta.url), "utf8")) as Record<string, { jd: number; p: V3 }>;
const when = (jd: number) => new Date((jd - 2440587.5) * 86400000 - 69184); // TDB to UTC
const angle = (a: V3, b: V3) => (Math.acos(Math.min(1, dot(a, b) / len(a) / len(b))) * 180) / Math.PI;

for (const [name, body] of [["venus", Body.Venus], ["earth", Body.Earth], ["mars", Body.Mars], ["jupiter", Body.Jupiter], ["saturn", Body.Saturn], ["neptune", Body.Neptune]] as const)
  test(`${name} agrees with JPL Horizons`, () => {
    const h = horizons[name], ours = helio(body, when(h.jd)), theirs = mul(h.p, 1000);
    assert.ok(angle(ours, theirs) < 0.02, `${angle(ours, theirs)} degrees`);
    assert.ok(Math.abs(len(ours) / len(theirs) - 1) < 1e-3);
  });
test("the Moon agrees with JPL Horizons", () => {
  const h = horizons.moon, ours = moonAt(when(h.jd));
  assert.ok(angle(ours, mul(h.p, 1000)) < 0.02);
  assert.ok(Math.abs(len(ours) / len(mul(h.p, 1000)) - 1) < 1e-3);
});
test("galactic axes are square to each other", () => {
  assert.ok(Math.abs(dot(GAL_X, GAL_Z)) < 1e-4);
  assert.ok(Math.abs(len(GAL_Y) - 1) < 1e-4);
});
test("measured star nurseries lie along the modelled arms", () => {
  const code: Record<string, string> = { Per: "Perseus Arm", Loc: "Local Arm", ScN: "Scutum–Centaurus Arm", SgN: "Sagittarius–Carina Arm", Out: "Outer Arm" };
  const off: number[] = [];
  for (const m of JSON.parse(readFileSync(new URL("./masers.json", import.meta.url), "utf8")) as { arm: string; p: V3 }[]) {
    const arm = ARMS.find((a) => a.name === code[m.arm]);
    if (!arm) continue;
    const x = R0 - dot(m.p, GAL_X), y = dot(m.p, GAL_Y);
    off.push(Math.abs(Math.hypot(x, y) - armRadius(arm, (Math.atan2(y, x) * 180) / Math.PI)));
  }
  off.sort((a, b) => a - b);
  assert.ok(off.length > 100, `${off.length} masers`);
  assert.ok(off[off.length >> 1] < 0.4, `median offset ${off[off.length >> 1]} kpc`);
});
test("the camera path has no jumps", () => {
  const w = makeWorld(geodetic(45, -121, 1800, 1), mul(helio(Body.Earth, new Date("2027-01-01")), -1));
  let a = viewAt(w, 2.55);
  for (let t = 2.56; t <= 27.05; t += 0.01) {
    const b = viewAt(w, t);
    assert.ok(angle(a.back, b.back) < 4, `turns ${angle(a.back, b.back)} degrees at ${t}`);
    const slide = Math.hypot(...a.focus.map((v, i) => v - b.focus[i])) / b.d;
    assert.ok(slide < 0.08, `slides ${slide} view widths at ${t}`);
    assert.ok(Math.abs(dot(b.right, b.back)) < 1e-9 && Math.abs(len(b.up) - 1) < 1e-9);
    a = b;
  }
});
test("distances read naturally", () => {
  assert.equal(describe(830), "830 metres");
  assert.equal(describe(2.1e7), "21,000 km");
  assert.equal(describe(8.8 * AU), "8.8 times the Earth–Sun distance");
  assert.equal(describe(8.3e26), "88 billion light-years");
});
