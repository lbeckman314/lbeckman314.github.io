import "@fontsource-variable/hanken-grotesk";
import { Body } from "astronomy-engine";
import * as T from "three";
import "./style.css";
import { ARMS, armRadius, buildModel, fromCentre } from "./galaxy-model.ts";
import { labels, type Label } from "./labels.ts";
import * as L from "./layers.ts";
import { parseHash, toHash, type State } from "./options.ts";
import { AU, EARTH_R, GAL_X, LY, PC, R0, band, clamp, earthSpin, galactic, geodetic, helio, len, makeWorld, moonAt, mul, radec, ramp, unit, viewAt, type V3, type World } from "./space.ts";
import { MAX_T, MIN_T, currentStop, stopsFor, type Stop } from "./stops.ts";
import { captionAt, lightScale, momentsFor, nearest, tourScale, type Moment, type Tally } from "./moments.ts";
import { SPACE_AGE, agoAt, comoving, lightReach, sinceAt } from "./time.ts";
import { makeTimeUI } from "./time-ui.ts";
import { makeUI } from "./ui.ts";

const canvas = document.querySelector<HTMLCanvasElement>("#view")!;
const loading = document.querySelector<HTMLElement>("#loading")!;
const start = parseHash(location.hash);
const state: State = start.state;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const now = () => new Date();

const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.outputColorSpace = T.LinearSRGBColorSpace;
renderer.autoClear = false;
const exposure = new L.Exposure();
const camera = new T.PerspectiveCamera(L.FOV, 1, 0.005, 400);
camera.matrixAutoUpdate = false;

// --- world ---------------------------------------------------------------
let ground: L.Ground, world: World, stops: Stop[], sun: V3, sunDir: T.Vector3, date = now();
let earthQ = new T.Quaternion();
function locate() {
  date = now();
  const spin = earthSpin(date), m = ground.meta;
  sun = mul(helio(Body.Earth, date), -1);
  sunDir = new T.Vector3(...unit(sun));
  world = makeWorld(geodetic(m.lat, m.lon, m.height, spin), sun);
  earthQ = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), spin);
}

// --- travel --------------------------------------------------------------
let t = 0, target = 0, yaw = 0, pitch = 0, yawTo = 0, pitchTo = 0, flying = 0, lastInput = 0;
const setTarget = (v: number, byHand = true) => { target = clamp(v, MIN_T, MAX_T); if (byHand) { flying = 0; lastInput = performance.now(); } };

// Time: x runs from 0 (now) to 1 (one second after the Big Bang). See time.ts.
let x = start.then ?? 0, xTo = x, running = 0, timeOn = state.time === "on" ? 1 : 0;
const thisYear = date.getUTCFullYear() + (date.getTime() - Date.UTC(date.getUTCFullYear(), 0, 1)) / 31557600000;
let launched: ReturnType<typeof L.launchHistory> | undefined, found: { hosts: number[]; planets: Record<string, number> } | undefined;
let hostRings: T.Points | undefined, moments: Moment[] = [], timeUI: ReturnType<typeof makeTimeUI> | undefined;
const tally: Tally = {
  satellites: (y) => launched?.count(y) ?? 0,
  planets: (y) => Object.entries(found?.planets ?? {}).reduce((s, [k, v]) => s + (+k <= y ? v : 0), 0),
};
const past = () => timeOn * (agoAt(x) > 0.4 ? 1 : 0);
const setTime = (v: number) => { xTo = clamp(v, 0, 1); running = 0; if (state.steer === "follow") setTarget(lightScale(xTo)); ui.running(false); };
const goto = (m: Moment) => { setTime(m.x); setTarget(m.at); };
const stepTime = (dir: number) => { const m = dir > 0 ? moments.find((q) => q.x > xTo + 0.004) : [...moments].reverse().find((q) => q.x < xTo - 0.004); if (m) goto(m); };

// --- scenes, painted in this order ---------------------------------------
const passes = Array.from({ length: 4 }, () => new T.Scene()); // 0 far, 1 Earth's surroundings, 2 ground
const layers: L.Layer[] = [];
const marks: Label[] = [];
const add = (l: L.Layer) => { l.object.frustumCulled = false; l.object.visible = false; layers.push(l); passes[l.pass].add(l.object); return l; };
const atSun = () => sun, atEarth = (): V3 => [0, 0, 0];
const withStyle = (p: { object: T.Object3D; update: (f: L.Frame, a: number, e: L.Layer["evidence"], metres?: number) => void }, l: Omit<L.Layer, "object" | "update">) =>
  add({ ...l, object: p.object, update: (f, a) => p.update(f, a, l.evidence, l.metres) });
let order = 0;
const under = (l: L.Layer, n = order++) => { l.object.renderOrder = n; return l; };

let globe: ReturnType<typeof L.globe>, maps: Record<string, T.Texture> = {};
let sats: ReturnType<typeof L.satellites> | undefined;
const byGalaxy = (kind: "stars" | "model") => () => (state.galaxy === "both" || state.galaxy === kind ? 1 : 0);
const mix: Record<string, number> = { stars: 1, model: 1 };

async function build() {
  // Ground and globe first: they are the opening view.
  ground = await new L.Ground(state.place).load();
  locate();
  stops = stopsFor(ground.meta.name, ground.meta.region, state.galaxy);
  t = target = clamp(start.at ?? 3.1, MIN_T, MAX_T);
  await Promise.all([ground.want(10 ** t), L.texture("marble.jpg").then((x) => (maps.marble = x)), L.texture("night.jpg").then((x) => (maps.night = x))]);
  globe = L.globe(maps, maps.night);
  under(add({ object: globe.object, origin: atEarth, metres: EARTH_R, show: (v) => 1 - ramp(10.6, 11.2, v), evidence: "measured", pass: 1,
    update(f, a) { const u = globe.material.uniforms; u.uDay.value = maps[state.earth] ?? maps.marble; u.uSun.value.copy(sunDir); u.uLight.value = ramp(6.4, 7.1, f.view.t); u.uAlpha.value = a; u.uLook.value = f.look === "photo" ? 0 : f.look === "chart" ? 1 : 2; globe.object.quaternion.copy(earthQ); } }), 0);
  const air = L.atmosphere();
  under(add({ object: air.object, origin: atEarth, metres: EARTH_R, show: (v) => band(6.3, 6.9, 10, 10.6, v), evidence: "measured", pass: 1,
    update(f, a) { air.material.uniforms.uSun.value.copy(sunDir); air.material.uniforms.uAlpha.value = f.look === "photo" ? a : 0; } }), 1);
  addGround();
  placeLabels();
  ui.setStops(stops);
  loading.hidden = true;
  requestAnimationFrame(tick);

  // The rest arrives behind the opening view, nearest scales first.
  const safely = (name: string, job: Promise<unknown>) => job.catch((e) => { console.error(name, e); ui.failed(name); });
  await Promise.all([safely("night sky", nightSky()), safely("Moon and planets", solarSystem()), safely("satellites", satelliteLayer())]);
  await Promise.all([safely("Milky Way", milkyWay()), safely("galaxies", galaxies())]);
  await safely("cosmic background", edge());
  // The edge of the light that left at the chosen time.
  const ring = L.line(Array.from({ length: 256 }, (_, i): V3 => [Math.cos((i / 128) * Math.PI), Math.sin((i / 128) * Math.PI), 0]), "#ffe2a0", 0.75);
  under(add({ object: ring.object, origin: atSun, metres: 1, show: (v) => { const k = reach / 10 ** v; return timeOn * (agoAt(x) > 0.4 ? 1 : 0) * band(0.012, 0.03, 1.2, 2.2, k); }, evidence: "inferred", pass: 0,
    update(f, a) { ring.object.scale.setScalar(reach / f.view.d); ring.object.quaternion.setFromRotationMatrix(camera.matrix); ring.update(f, a, "inferred"); } }), 70);
  moments = momentsFor(thisYear, tally);
  timeUI = makeTimeUI(state, thisYear, moments, { set: setTime, step: stepTime, both(v, s) { xTo = v; running = 0; ui.running(false); setTarget(s); } });
  document.body.dataset.ready = "yes";
}

let groundLayer: L.Layer | undefined;
function addGround() {
  if (groundLayer) { passes[2].remove(groundLayer.object); layers.splice(layers.indexOf(groundLayer), 1); }
  const g = ground;
  groundLayer = add({ object: g.object, origin: () => world.place, metres: 1, show: (v) => 1 - ramp(6.5, 6.9, v), evidence: "measured", pass: 2,
    update(f, a) { g.object.quaternion.copy(earthQ); g.update(f, a, 1 - ramp(4.4, 5.6, f.view.t)); } });
}

/** The background dims while the asteroid belt is in view. */
const quiet = (v: number) => 1 - 0.7 * band(11.1, 11.7, 13.4, 14.2, v);
async function nightSky() {
  const [sky, stars, hosts, named, dates] = await Promise.all([L.texture("sky.jpg"), L.getBuffer("stars.bin"), L.getBuffer("hosts.bin"), L.getJSON("named-stars.json"), L.getJSON("discoveries.json")]);
  found = dates;
  const s = L.skySphere(sky, "sky");
  under(add({ object: s.object, origin: () => current.camera, metres: 0, show: (v) => band(5.2, 6, 16, 17.6, v), evidence: "measured", pass: 0,
    update(f, a) { a *= quiet(f.view.t); s.object.scale.setScalar(50); s.material.uniforms.uAlpha.value = a * (f.look === "evidence" ? 0.25 : 0.55); s.material.uniforms.uInk.value = f.look === "chart" ? 1 : 0; s.material.blending = f.look === "chart" ? T.NormalBlending : T.AdditiveBlending; } }), 10);
  under(withStyle(L.points(stars, { mode: 0, size: 1.25, alpha: 1, light: true }), { origin: atSun, metres: PC, show: (v) => band(5.2, 6, 19.2, 20, v) * quiet(v), evidence: "measured", pass: 0 }), 40);
  const rings = L.points(hosts, { mode: 1, size: 8, alpha: 0.8, ring: true });
  hostRings = rings.object;
  under(withStyle(rings, { origin: atSun, metres: PC, show: (v) => band(17.7, 18.3, 19, 19.7, v), evidence: "measured", pass: 0 }), 41);
  const inPast = () => timeOn > 0.5;
  for (const [text, ra, dec, pc, from, to] of [["Pleiades", 56.75, 24.12, 136, 18.7, 19.7], ["51 Pegasi", 344.37, 20.77, 15.5, 18, 18.8]] as [string, number, number, number, number, number][]) {
    const p = radec(ra, dec, pc * PC);
    marks.push({ text, at: () => [sun[0] + p[0], sun[1] + p[1], sun[2] + p[2]], from, to, rank: 0.1, when: inPast });
  }
  for (const n of named as { n: string; p: V3; d: number; m: number }[]) {
    const near = n.d < 3.7;
    marks.push({ text: n.n, at: () => [sun[0] + n.p[0] * PC, sun[1] + n.p[1] * PC, sun[2] + n.p[2] * PC], from: near ? 16.7 : 17.9, to: near ? 17.9 : 19.2, rank: near ? 2 + n.d / 10 : 3 + n.m / 10 });
  }
}

async function solarSystem() {
  const [moon, sunMap, rocks, probes] = await Promise.all([L.texture("moon.jpg"), L.texture("sun.jpg"), L.getBuffer("asteroids.bin"), L.getJSON("probes.json")]);
  const mb = L.ball(moon, true), moonPos = () => moonAt(date);
  // The Moon keeps one face to us: its map's centre points at Earth.
  under(add({ object: mb.object, origin: moonPos, metres: 1.7374e6, show: (v) => band(6.6, 7, 10.8, 11.2, v), evidence: "measured", pass: 1,
    update(f) { const u = mb.material.uniforms; u.uSun.value.copy(sunDir); u.uLook.value = f.look === "photo" ? 0 : f.look === "chart" ? 1 : 2;
      const x = new T.Vector3(...unit(mul(moonPos(), -1))), z = new T.Vector3(0, 0, 1), y = z.clone().cross(x).normalize(); mb.object.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, x.clone().cross(y))); } }), 2);
  under(withStyle(L.line(L.moonPath(date), "#c9cbd6", 0.45), { origin: atEarth, metres: 1e8, show: (v) => band(8.2, 8.8, 10, 10.7, v), evidence: "measured", pass: 0 }), 30);
  const sb = L.ball(sunMap, false);
  under(add({ object: sb.object, origin: atSun, metres: 6.957e8, show: (v) => band(8, 8.5, 13, 13.5, v), evidence: "measured", pass: 0, update(f) { sb.material.uniforms.uLook.value = f.look === "chart" ? 1 : 0; } }), 60);
  under(withStyle(L.dots([[[0, 0, 0], "#ffd9a0", 1]], 34, 1), { origin: atSun, metres: AU, show: (v) => band(7, 8, 14, 16, v) * 0.85, evidence: "measured", pass: 0 }), 58);
  under(withStyle(L.dots([[[0, 0, 0], "#fff1d6", 0.5]], 7), { origin: atSun, metres: AU, show: (v) => band(10.5, 11, 18.4, 19, v), evidence: "measured", pass: 0 }), 59);

  L.PLANETS.forEach(([body, color, days, size], i) => {
    const outer = days > 4000, from = outer ? 11.6 : 9.9, to = outer ? 14.6 : 12.9;
    under(withStyle(L.line(L.orbitPath(body, days, date), color, 0.55), { origin: atSun, metres: AU, show: (v) => band(from, from + 0.7, to, to + 0.8, v), evidence: "measured", pass: 0 }), 31);
    const pos = helio(body, date), at = (): V3 => [sun[0] + pos[0], sun[1] + pos[1], sun[2] + pos[2]];
    under(withStyle(L.dots([[[0, 0, 0], color, 0.5]], size + 3), { origin: at, metres: 1, show: (v) => band(body === Body.Earth ? 10.6 : 8, body === Body.Earth ? 11.1 : 9, to, to + 0.8, v), evidence: "measured", pass: 0 }), 57);
    marks.push({ text: body, at, from: outer ? 12.3 : 11, to: outer ? 14.1 : 12.5, rank: body === Body.Earth ? 0 : 1 + i / 10 });
  });
  marks.push({ text: "Sun", at: atSun, from: 11, to: 18.4, rank: 0.5 });
  under(withStyle(L.dots([[[0, 0, 0], "#d9d7d2", 0.5]], 5), { origin: moonPos, metres: 1, show: (v) => band(8.6, 9, 10, 10.6, v), evidence: "measured", pass: 0 }), 57);
  marks.push({ text: "Moon", at: moonPos, from: 8.3, to: 10, rank: 0 });
  marks.push({ text: "Asteroid belt", at: () => [sun[0] + 2.7 * AU, sun[1], sun[2]], from: 11.7, to: 12.6, rank: 4, soft: true });
  under(withStyle(L.points(L.asteroidPoints(rocks, date), { mode: 1, size: 2, alpha: 0.75, inkAlpha: 0.55 }), { origin: atSun, metres: AU, show: (v) => band(10.9, 11.6, 13.3, 14.3, v) * (1 - 0.7 * ramp(12.2, 13.1, v)), evidence: "measured", pass: 0 }), 35);

  const jd = date.getTime() / 86400000 + 2440587.5;
  const names: Record<string, string> = { voyager1: "Voyager 1", voyager2: "Voyager 2", pioneer10: "Pioneer 10", pioneer11: "Pioneer 11", newhorizons: "New Horizons" };
  const craft: [V3, string, number][] = [];
  for (const [id, name] of Object.entries(names)) {
    const p = probes[id], s = (jd - p.jd) * 86400, h = p.p.map((v: number, i: number) => (v + p.v[i] * s) * 1000) as V3;
    craft.push([mul(h, 1 / AU), "#ff9d7a", 0.5]);
    marks.push({ text: name, sub: `${Math.round(len(h) / AU)} AU`, at: () => [sun[0] + h[0], sun[1] + h[1], sun[2] + h[2]], from: 13.2, to: 15.1, rank: name === "Voyager 1" ? 0.6 : 2 });
  }
  under(withStyle(L.dots(craft, 5), { origin: atSun, metres: AU, show: (v) => band(12.9, 13.4, 14.9, 15.5, v), evidence: "measured", pass: 0 }), 61);
  marks.push({ text: "James Webb telescope", at: () => mul(probes.jwst.p as V3, 1000), from: 9.2, to: 10.2, rank: 1 });
  under(withStyle(L.dots([[mul(probes.jwst.p as V3, 1e-5), "#ff9d7a", 0.5]], 5), { origin: atEarth, metres: 1e8, show: (v) => band(9, 9.3, 10, 10.4, v), evidence: "measured", pass: 0 }), 61);
}

async function satelliteLayer() {
  const [live, launches] = await Promise.all([L.getJSON("satellites.json"), L.getBuffer("launches.bin")]);
  sats = L.satellites(live);
  launched = L.launchHistory(launches);
  under(withStyle(launched, { origin: atEarth, metres: 1000, show: (v) => band(7.1, 7.5, 8.6, 9.1, v) * past(), evidence: "inferred", pass: 1 }), 6);
  sats.step(date, sats.count);
  under(withStyle(sats, { origin: atEarth, metres: 1000, show: (v) => band(7.3, 7.75, 8.6, 9.1, v) * (1 - past()), evidence: "measured", pass: 1 }), 5);
}

async function milkyWay() {
  const [gaia, masers, globs] = await Promise.all([L.getBuffer("gaia.bin"), L.getBuffer("masers.bin"), L.getBuffer("globulars.bin")]);
  const kpc = 1000 * PC;
  const model = L.points(buildModel(innerWidth < 700 ? 90_000 : 140_000), { mode: 1, size: 5, alpha: 0.075, soft: 1, inkAlpha: 0.1, light: "dim" });
  under(withStyle(model, { origin: atSun, metres: kpc, show: (v) => band(19.9, 20.8, 22.4, 23.2, v) * mix.model, evidence: "modelled", pass: 0 }), 36);
  under(withStyle(L.points(gaia, { mode: 1, size: 1.5, alpha: 0.75, inkAlpha: 0.3, light: true }), { origin: atSun, metres: kpc, show: (v) => band(18.9, 19.7, 22.3, 23, v) * mix.stars * (1 - 0.88 * ramp(20.2, 21.1, v)), evidence: "measured", pass: 0 }), 38);
  under(withStyle(L.points(masers, { mode: 1, size: 3, alpha: 0.9, light: true }), { origin: atSun, metres: kpc, show: (v) => band(20, 20.6, 21.7, 22.2, v) * mix.stars, evidence: "measured", pass: 0 }), 42);
  under(withStyle(L.points(globs, { mode: 1, size: 3, alpha: 0.85, light: true }), { origin: atSun, metres: kpc, show: (v) => band(20, 20.6, 22.1, 22.7, v) * mix.stars, evidence: "measured", pass: 0 }), 42);
  const gal = (x: number, y: number, z: number): V3 => { const g = galactic(x, y, z); return [sun[0] + g[0] * kpc, sun[1] + g[1] * kpc, sun[2] + g[2] * kpc]; };
  marks.push({ text: "You are here", at: atSun, from: 19.3, to: 22, rank: 0, here: true });
  marks.push({ text: "Galactic centre", at: () => gal(R0, 0, 0), from: 20.3, to: 21.8, rank: 0.5 });
  const spot: Record<string, number> = { "Norma Arm": 60, "Scutum–Centaurus Arm": 70, "Sagittarius–Carina Arm": 62, "Perseus Arm": 38, "Outer Arm": 20, "Local Arm": 22 };
  for (const a of ARMS) marks.push({ text: a.name, at: () => gal(...fromCentre(armRadius(a, spot[a.name]), spot[a.name])), from: 20.8, to: 21.75, rank: 3, soft: true, when: () => mix.model > 0.5 });
}

async function galaxies() {
  const [near, far, names] = await Promise.all([L.getBuffer("galaxies-near.bin"), L.getBuffer("galaxies-far.bin"), L.getJSON("local-names.json")]);
  const mpc = 1e6 * PC;
  under(withStyle(L.points(near, { mode: 2, size: 2.1, alpha: 0.95, soft: 0.6, inkAlpha: 0.9, light: true }), { origin: atSun, metres: mpc, show: (v) => ramp(21.3, 22.2, v) * (1 + 1.6 * band(21.8, 22.4, 23.4, 24.2, v)) * (1 - 0.93 * ramp(24.7, 26, v)), evidence: "inferred", pass: 0 }), 20);
  under(withStyle(L.points(far, { mode: 1, size: 1.4, alpha: 0.5, inkAlpha: 0.4, light: true }), { origin: atSun, metres: mpc, show: (v) => ramp(24.6, 25.4, v) * (1 - 0.62 * ramp(25.8, 26.8, v)), evidence: "inferred", pass: 0 }), 19);
  under(withStyle(L.dots([[[0, 0, 0], "#fff0dc", 1]], 11, 1), { origin: () => world.centre, metres: 1, show: (v) => band(22.6, 23.1, 24.3, 25, v), evidence: "measured", pass: 0 }), 43);
  const pretty: Record<string, string> = { "MESSIER031": "Andromeda Galaxy", "MESSIER033": "Triangulum Galaxy", LMC: "Large Magellanic Cloud", SMC: "Small Magellanic Cloud", "MESSIER081": "M81", "MESSIER101": "Pinwheel Galaxy", "MESSIER051": "Whirlpool Galaxy", NGC5128: "Centaurus A", NGC0253: "Sculptor Galaxy", NGC6822: "Barnard’s Galaxy", "MESSIER083": "M83", "MESSIER104": "Sombrero Galaxy", IC0010: "IC 10", "Leo I": "Leo I" };
  const place = (p: V3) => (): V3 => [sun[0] + p[0] * mpc, sun[1] + p[1] * mpc, sun[2] + p[2] * mpc];
  for (const g of names as { n: string; p: V3; d: number }[]) {
    const to = g.d < 0.1 ? 22.3 : g.d < 1.6 ? 23.2 : 23.9, big = /031|033|LMC/.test(g.n);
    marks.push({ text: pretty[g.n] ?? g.n, at: place(g.p), from: g.d < 0.1 ? 21.4 : g.d < 1.6 ? 22.1 : 23, to, rank: /031/.test(g.n) ? 0.1 : big ? 1 : 2 + g.d / 20 });
  }
  marks.push({ text: "Milky Way", at: () => world.centre, from: 22.1, to: 24.9, rank: 0, here: true });
  // Clusters: positions and mean redshifts from NED, turned into distance like the galaxies.
  for (const [n, ra, dec, d] of [["Virgo Cluster", 187.7, 12.39, 16.5], ["Fornax Cluster", 54.62, -35.45, 19.3], ["Perseus Cluster", 49.95, 41.51, 78], ["Coma Cluster", 194.95, 27.98, 106], ["Norma Cluster", 243.6, -60.9, 72], ["Shapley Supercluster", 202, -31.5, 208]] as [string, number, number, number][])
    marks.push({ text: n, at: place(radec(ra, dec, d)), from: d < 30 ? 23.7 : 24.2, to: d > 150 ? 25.4 : d < 30 ? 24.7 : 25.1, rank: 2 + d / 100, soft: true });
  // The most distant galaxies confirmed by Webb, too few to be a layer of their own.
  for (const [n, z, ra, dec] of [["JADES-GS-z14-0", 14.18, 53.08294, -27.85563], ["GN-z11", 10.6, 189.10605, 62.24205]] as [string, number, number, number][]) {
    const p = radec(ra, dec, comoving(z));
    const l = under(withStyle(L.dots([[p, "#ffb37a", 0.5]], 6), { origin: atSun, metres: mpc, show: (v) => ramp(26, 26.4, v) * timeOn, evidence: "measured", pass: 0 }), 45);
    void l;
    marks.push({ text: n, at: place(p), from: 26.3, to: 27.2, rank: 0.4 + z / -100, when: () => timeOn > 0.5 && sinceAt(x) < 1.2e9 });
  }
  marks.push({ text: "Quasars", at: place(radec(185, 25, 7600)), from: 25.9, to: 26.7, rank: 3, soft: true });
}

async function edge() {
  const [map, c] = await Promise.all([L.texture("cmb.jpg"), L.getJSON("cosmology.json")]);
  const s = L.skySphere(map, "cmb");
  under(add({ object: s.object, origin: atSun, metres: c.cmb * 1e6 * PC, show: (v) => ramp(26, 26.7, v), evidence: "measured", pass: 0,
    update(f, a) { const u = s.material.uniforms; // Lit fully only when the light in question is this light.
      const lit = ramp(-7.2, -5.7, -Math.log10(sinceAt(x)));
      u.uAlpha.value = a * (f.look === "photo" ? 0.8 : 0.6) * (1 - timeOn * 0.72 * (1 - lit)); u.uInk.value = f.look === "chart" ? 1 : 0; u.uOut.value = 0.16; } }), 5);
}

function placeLabels() {
  marks.push({ text: "", at: () => world.place, from: 5.6, to: 10.2, rank: 0, here: true, name: () => (current.t < 7.9 ? ground.meta.name : "Earth") });
}

// --- frame ---------------------------------------------------------------
let current = { t: 0, camera: [0, 0, 0] } as unknown as ReturnType<typeof viewAt>;
let reach = 0, last = performance.now(), dpr = 1, slow = 0, lastHash = "", W = 0, H = 0;
function resize() {
  const cap = innerWidth < 700 ? 2 : 1.75;
  dpr = Math.min(devicePixelRatio, cap) * (slow > 40 ? 0.7 : 1);
  W = innerWidth; H = innerHeight;
  renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
  exposure.target.setSize(Math.round(W * dpr), Math.round(H * dpr));
  camera.aspect = W / H;
  // On a tall phone, widen the view so the picture is as wide as it is on a desktop square.
  camera.fov = W < H ? 2 * Math.atan(Math.tan((L.FOV * Math.PI) / 360) * Math.min(1.5, (H / W) * 0.82)) * (180 / Math.PI) : L.FOV;
  // On a tall screen, lift the subject clear of the caption.
  if (W < H) camera.setViewOffset(W, H, 0, H * 0.08, W, H); else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);

const paper = new T.Color(), black = new T.Color("#000004"), airColor = new T.Color("#a9bfd6");
function tick(time: number) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.1, (time - last) / 1000);
  slow = dt > 0.05 ? slow + 1 : Math.max(0, slow - 1);
  if (slow === 41) { slow = 60; resize(); }
  last = time;
  draw(dt, time);
}
function draw(dt: number, time: number) {
  if (flying) { target = clamp(target + flying * 0.62 * dt, MIN_T, MAX_T); if (target === MIN_T || target === MAX_T) { flying = state.travel === "drift" ? -flying : 0; ui.playing(!!flying); } }
  else if (state.travel === "steps" && time - lastInput > 260) target = stops.reduce((a, s) => (Math.abs(s.at - target) < Math.abs(a - target) ? s.at : a), 99);
  const k = calm.matches ? 1 : 1 - Math.exp(-dt * 7);
  t += (target - t) * k; yaw += (yawTo - yaw) * k; pitch += (pitchTo - pitch) * k;
  const settle = 1 - Math.exp(-dt * 5);
  mix.stars += (byGalaxy("stars")() - mix.stars) * settle; mix.model += (byGalaxy("model")() - mix.model) * settle;

  if (running) {
    xTo = clamp(xTo - running * (xTo < SPACE_AGE ? 0.024 : 0.045) * dt, 0, 1);
    if (state.steer !== "stay") target = state.steer === "tour" ? tourScale(moments, xTo) : lightScale(xTo);
    if (xTo === 0) { running = 0; ui.running(false); }
  }
  x += (xTo - x) * k;
  if (Math.abs(xTo - x) < 1e-5) x = xTo;
  timeOn += ((state.time === "on" ? 1 : 0) - timeOn) * settle;
  reach = lightReach(agoAt(x));
  const year = thisYear - agoAt(x);
  if (timeOn > 0.5 && t > 7 && t < 9.2) launched?.show(year);
  if (hostRings && found) hostRings.geometry.setDrawRange(0, timeOn > 0.5 && agoAt(x) > 0.4 ? found.hosts.filter((y) => y <= Math.floor(year)).length : found.hosts.length);

  const v = (current = viewAt(world, t, yaw, pitch));
  camera.matrix.makeBasis(new T.Vector3(...v.right), new T.Vector3(...v.up), new T.Vector3(...v.back));
  camera.matrixWorld.copy(camera.matrix); camera.matrixWorldInverse.copy(camera.matrix).invert(); camera.matrixWorldAutoUpdate = false;
  const px = H * dpr / 2 / Math.tan((camera.fov * Math.PI) / 360);
  const f: L.Frame = { view: v, look: state.look, date, sun, px, dpr, time: past() * timeOn, reach };
  if (sats && t > 7.2 && t < 9.2) sats.step(now(), 120);

  for (const l of layers) {
    const a = l.show(t);
    l.object.visible = a > 0.003;
    if (!l.object.visible) continue;
    if (l.metres) { const o = l.origin(); l.object.position.set((o[0] - v.camera[0]) / v.d, (o[1] - v.camera[1]) / v.d, (o[2] - v.camera[2]) / v.d); l.object.scale.setScalar(l.metres / v.d); }
    l.update?.(f, a);
  }
  const air = 1 - ramp(4.6, 5.8, t);
  if (state.look === "chart") paper.copy(L.PAPER); else paper.copy(black).lerp(airColor, state.look === "photo" ? air : 0);
  renderer.setRenderTarget(exposure.target); renderer.setClearColor(paper); renderer.clear();
  for (const p of passes) { renderer.clearDepth(); if (p.children.some((c) => c.visible)) renderer.render(p, camera); }
  exposure.show(renderer, state.look !== "chart");

  const i = currentStop(stops, t);
  labels(marks, v, camera, W, H);
  if (state.time === "on") ui.say(nearest(moments, x, t) ?? captionAt(x, t, thisYear, tally)); else ui.say(null);
  timeUI?.(x, t);
  ui.frame(t, i, 2 * v.d * Math.tan((camera.fov * Math.PI) / 360), H);
  const hash = toHash(state, target, xTo);
  if (hash !== lastHash && Math.abs(target - t) < 0.02 && Math.abs(xTo - x) < 0.001) { lastHash = hash; try { window.history.replaceState(null, "", "#" + hash); } catch { /* some embeds forbid it */ } }
}

// --- controls ------------------------------------------------------------
const ui = makeUI(state, {
  go: (v) => setTarget(v),
  nudge(dir) { const s = stops.map((x) => x.at); setTarget(dir > 0 ? s.find((x) => x > target + 0.05) ?? MAX_T : [...s].reverse().find((x) => x < target - 0.05) ?? MIN_T); },
  step: (dir) => stepTime(dir),
  run() { if (!running && xTo < 0.004) x = xTo = 1; running = running ? 0 : 1; flying = 0; return !!running; },
  toLight: () => setTarget(lightScale(xTo)),
  play() { flying = flying ? 0 : target > MAX_T - 0.3 ? -1 : 1; return flying; },
  async changed(name) {
    if (name === "earth" && state.earth === "today" && !maps.today) maps.today = await L.texture("today.jpg");
    if (name === "galaxy") { stops = stopsFor(ground.meta.name, ground.meta.region, state.galaxy); ui.setStops(stops); }
    if (name === "time") { running = 0; flying = 0; ui.running(false); }
    if (name === "travel") { flying = state.travel === "drift" ? (target > MAX_T - 0.3 ? -1 : 1) : 0; ui.playing(!!flying); }
    if (name === "place") {
      loading.hidden = false;
      const g = await new L.Ground(state.place).load();
      await g.want(10 ** t);
      ground = g; locate(); addGround(); stops = stopsFor(g.meta.name, g.meta.region, state.galaxy); ui.setStops(stops); loading.hidden = true;
    }
  },
});
if (state.earth === "today") void L.texture("today.jpg").then((x) => (maps.today = x));

canvas.addEventListener("wheel", (e) => { e.preventDefault(); const u = e.deltaMode === 1 ? 16 : 1; setTarget(target + clamp(e.deltaY * u, -160, 160) * (e.ctrlKey ? 0.012 : 0.0022)); ui.playing(false); }, { passive: false });
const touches = new Map<number, [number, number]>();
let gap = 0;
canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); touches.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; ui.closePanels(); if (flying) { setTarget(t); ui.playing(false); } if (running) { running = 0; ui.running(false); } });
canvas.addEventListener("pointermove", (e) => {
  const p = touches.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p[0], dy = e.clientY - p[1];
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (touches.size === 1) { yawTo -= dx * 0.006; pitchTo = clamp(pitchTo + dy * 0.005, -2.4, 1.6); }
  else { const [a, b] = [...touches.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) setTarget(target - Math.log10(g / gap) * 2.2); gap = g; }
});
for (const n of ["pointerup", "pointercancel"] as const) canvas.addEventListener(n, (e) => { touches.delete(e.pointerId); gap = 0; });
canvas.addEventListener("dblclick", () => { yawTo = 0; pitchTo = 0; });
canvas.addEventListener("keydown", (e) => {
  const act: Record<string, () => void> = { ArrowUp: () => setTarget(target + 0.25), ArrowDown: () => setTarget(target - 0.25), PageUp: () => setTarget(target + 1), PageDown: () => setTarget(target - 1), Home: () => setTarget(MIN_T), End: () => setTarget(MAX_T), ArrowLeft: () => (yawTo += 0.15), ArrowRight: () => (yawTo -= 0.15), " ": () => ui.togglePlay() };
  if (act[e.key]) { e.preventDefault(); act[e.key](); }
});
addEventListener("hashchange", () => { const h = parseHash(location.hash); if (h.at !== undefined && location.hash !== "#" + lastHash) { ui.apply(h.state); if (h.then !== undefined) setTime(h.then); setTarget(h.at); } });
setInterval(() => { if (stops) locate(); }, 20_000); // Earth turns; keep the ground under the camera

// For the screenshot and check scripts.
Object.assign(window, { powers: { jump: (v: number) => { setTarget(v); t = target; }, look: (y: number, p: number) => { yaw = yawTo = y; pitch = pitchTo = p; }, get t() { return t; }, get x() { return x; }, time: (v: number) => { x = xTo = v; }, satellites: (y: number) => tally.satellites(y), world: () => world, LY, GAL_X } });

resize();
build().catch((e) => { console.error(e); loading.hidden = false; loading.textContent = "This could not load. Check your connection, then reload the page."; });
