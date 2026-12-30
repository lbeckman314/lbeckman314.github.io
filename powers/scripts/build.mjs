// Turns .cache/ into the small files the app loads from public/data/.
//
// Point clouds share one format, 16 bytes a point: float32 x, y, z in the
// layer's own unit (ICRS equatorial axes), then uint8 r, g, b, s. `s` is a
// brightness or size code whose meaning belongs to the layer.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { LEVELS, PLACES, SPAN, patchOrigin, tileXY } from "./places.mjs";

const OUT = "public/data";
mkdirSync(OUT, { recursive: true });
const D = Math.PI / 180;
const only = process.argv[2];
const read = (f) => readFileSync(`.cache/${f}`, "utf8");
const json = (f, v) => writeFileSync(`${OUT}/${f}`, JSON.stringify(v));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function csv(text) {
  const parse = (line) => [...line.matchAll(/("([^"]*)"|[^,]*)(,|$)/g)].map((m) => m[2] ?? m[1]);
  const lines = text.trim().split(/\r?\n/).filter((l) => !l.startsWith("#"));
  const head = parse(lines.shift());
  return lines.map((l) => { const c = parse(l); return Object.fromEntries(head.map((h, i) => [h, c[i]])); });
}
function tsv(text) {
  const lines = text.split("\n").filter((l) => l.trim() && !l.startsWith("#"));
  const head = lines[0].split("\t").map((s) => s.trim());
  return lines.slice(3).map((l) => { const c = l.split("\t"); return Object.fromEntries(head.map((h, i) => [h, (c[i] ?? "").trim()])); });
}
const xyz = (ra, dec, r) => [r * Math.cos(dec * D) * Math.cos(ra * D), r * Math.cos(dec * D) * Math.sin(ra * D), r * Math.sin(dec * D)];
function points(file, list) {
  const buf = Buffer.alloc(list.length * 16);
  list.forEach(([p, c, s], i) => {
    p.forEach((v, k) => buf.writeFloatLE(v, i * 16 + k * 4));
    c.forEach((v, k) => buf.writeUInt8(clamp(Math.round(v), 0, 255), i * 16 + 12 + k));
    buf.writeUInt8(clamp(Math.round(s), 0, 255), i * 16 + 15);
  });
  writeFileSync(`${OUT}/${file}`, buf);
  console.log(file, list.length);
  return list.length;
}

// --- colour -------------------------------------------------------------
/** Approximate sRGB of a black body (Tanner Helland's fit). */
function blackbody(T) {
  const t = clamp(T, 1500, 30000) / 100;
  const r = t <= 66 ? 255 : 329.7 * (t - 60) ** -0.1332;
  const g = t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -0.0755;
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
  return [r, g, b].map((v) => clamp(v, 0, 255));
}
const fromBV = (bv) => blackbody(4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62))); // Ballesteros 2012
const fromBPRP = (c) => blackbody(5040 / (0.5 + 0.45 * clamp(c, -0.4, 3.5)));
const starCode = (M) => ((M + 10) / 30) * 255; // absolute magnitude -10..20

// --- cosmology: flat LCDM, Planck 2018 ----------------------------------
const H0 = 67.66, OM = 0.3111, C = 299792.458;
const table = [0];
const DZ = 0.001;
for (let i = 1; i <= 7000; i++) {
  const f = (z) => 1 / Math.sqrt(OM * (1 + z) ** 3 + 1 - OM);
  table[i] = table[i - 1] + ((f((i - 1) * DZ) + f(i * DZ)) / 2) * DZ;
}
/** Comoving distance today, Mpc. */
const comoving = (z) => { const i = Math.floor(z / DZ), f = z / DZ - i; return (C / H0) * (table[i] * (1 - f) + table[i + 1] * f); };

const counts = existsSync("src/counts.json") ? JSON.parse(readFileSync("src/counts.json", "utf8")) : {};
const steps = {
  stars() {
    const rows = csv(read("hyg.csv")).filter((s) => +s.dist > 0 && +s.dist < 100000); // 100000 marks "no parallax"
    counts.stars = points("stars.bin", rows.map((s) => [[+s.x, +s.y, +s.z], fromBV(s.ci === "" ? 0.6 : clamp(+s.ci, -0.4, 2)), starCode(+s.absmag)]));
    const named = rows.filter((s) => s.proper && (+s.mag < 1.3 || +s.dist < 3.7)).map((s) => ({ n: s.proper, p: [+s.x, +s.y, +s.z], d: +s.dist, m: +s.mag }));
    json("named-stars.json", named);
    const hosts = new Map();
    for (const h of csv(read("exoplanets.csv"))) if (+h.sy_dist > 0 && !(+hosts.get(h.hostname)?.disc_year <= +h.disc_year)) hosts.set(h.hostname, h);
    // In order of first discovery, so the app can show any year by drawing the first n.
    const byYear = [...hosts.values()].sort((a, b) => a.disc_year - b.disc_year);
    counts.planets = csv(read("exoplanets.csv")).length;
    counts.hosts = points("hosts.bin", byYear.map((h) => [xyz(+h.ra, +h.dec, +h.sy_dist), [120, 230, 190], +h.sy_pnum * 20]));
    const tally = {};
    for (const h of csv(read("exoplanets.csv"))) tally[h.disc_year] = (tally[h.disc_year] ?? 0) + 1;
    json("discoveries.json", { hosts: byYear.map((h) => +h.disc_year), planets: tally });
  },
  gaia() {
    const rows = readdirSync(".cache/gaia").flatMap((f) => csv(read(`gaia/${f}`)));
    counts.gaia = points("gaia.bin", rows.map((s) => {
      const kpc = 1 / +s.parallax; // good to 20%, by the catalogue cut
      return [xyz(+s.ra, +s.dec, kpc), fromBPRP(s.bp_rp === "" ? 1 : +s.bp_rp), starCode(+s.g + 5 * Math.log10(+s.parallax / 100))];
    }));
  },
  galaxy() {
    const masers = tsv(read("masers.tsv")).filter((m) => +m.plx > 0);
    counts.masers = points("masers.bin", masers.map((m) => [xyz(+m._RAJ2000, +m._DEJ2000, 1 / +m.plx), [255, 120, 170], 255]));
    mkdirSync("test", { recursive: true });
    writeFileSync("test/masers.json", JSON.stringify(masers.map((m) => ({ arm: m.Arm, p: xyz(+m._RAJ2000, +m._DEJ2000, 1 / +m.plx) }))));
    counts.globulars = points("globulars.bin", tsv(read("globulars.tsv")).filter((g) => +g.Rsun > 0).map((g) => [xyz(+g._RAJ2000, +g._DEJ2000, +g.Rsun), [255, 214, 140], 255]));
  },
  galaxies() {
    // Local Volume: distances measured galaxy by galaxy. s = diameter, log scale.
    const size = (kpc) => clamp(Math.log10(Math.max(kpc, 0.1)) + 1, 0, 3) * 85;
    const lv = tsv(read("localvolume.tsv")).filter((g) => +g.Dist > 0.02);
    const tint = (tt) => (tt === "" ? [205, 215, 235] : +tt <= 0 ? [255, 214, 170] : +tt < 6 ? [235, 225, 225] : [170, 200, 255]);
    const near = lv.map((g) => [xyz(+g._RAJ2000, +g._DEJ2000, +g.Dist), tint(g.TT), size(+g.A26 || 1)]);
    counts.localvolume = near.length;
    json("local-names.json", lv.map((g) => ({ n: g.Name, p: xyz(+g._RAJ2000, +g._DEJ2000, +g.Dist), d: +g.Dist })).filter((g) =>
      ["MESSIER031", "MESSIER033", "LMC", "SMC", "MESSIER081", "MESSIER101", "MESSIER051", "NGC5128", "NGC0253", "NGC6822", "MESSIER083", "MESSIER104", "IC0010", "Leo I"].includes(g.n.replace(/\s+/g, " "))));
    // 2MRS beyond 11 Mpc: distance from redshift, moved to the CMB frame.
    const [ax, ay, az] = xyz(167.94, -6.94, 1); // Solar motion toward the CMB dipole, 369.8 km/s
    const mrs = tsv(read("2mrs.tsv")).filter((g) => g.cz !== "").map((g) => {
      const u = xyz(+g._RAJ2000, +g._DEJ2000, 1);
      const z = (+g.cz + 369.8 * (u[0] * ax + u[1] * ay + u[2] * az)) / C;
      return { u, z, K: +g.Ktmag };
    }).filter((g) => g.z > 0.0026 && g.z < 0.2).map((g) => {
      const d = comoving(g.z);
      const M = g.K - 25 - 5 * Math.log10(d * (1 + g.z));
      return [g.u.map((v) => v * d), [255, 222, 190], size(30 * 10 ** (-0.15 * (M + 24)))];
    });
    counts.twomrs = mrs.length;
    points("galaxies-near.bin", [...near, ...mrs]);
    const far = ["sdss-near.csv", "sdss-far.csv", "sdss-qso.csv"].map((f, i) => csv(read(f)).map((g) =>
      [xyz(+g.ra, +g.dec, comoving(+g.z)), [[255, 226, 196], [255, 176, 130], [140, 190, 255]][i], [90, 150, 210][i]]));
    counts.sdss = far[0].length + far[1].length;
    counts.quasars = far[2].length;
    points("galaxies-far.bin", far.flat());
    json("cosmology.json", { cmb: Math.round(comovingToCMB()), H0, OM });
  },
  solar() {
    const sats = JSON.parse(read("satellites.json"));
    const f = (v, n) => +(+v).toFixed(n);
    counts.satellites = sats.length;
    json("satellites.json", sats.map((s) => [s.OBJECT_NAME, s.EPOCH, f(s.MEAN_MOTION, 8), f(s.ECCENTRICITY, 7), f(s.INCLINATION, 4), f(s.RA_OF_ASC_NODE, 4), f(s.ARG_OF_PERICENTER, 4), f(s.MEAN_ANOMALY, 4), s.BSTAR, s.NORAD_CAT_ID]));
    // Every payload ever tracked round the Earth: launch, re-entry, inclination, apogee, perigee.
    const yearOf = (d) => { const [y, m, n] = d.split("-").map(Number); return y + (Date.UTC(y, m - 1, n) - Date.UTC(y, 0, 1)) / (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)); };
    const craft = csv(read("satcat.csv")).filter((s) => s.OBJECT_TYPE === "PAY" && s.ORBIT_CENTER === "EA" && s.LAUNCH_DATE).map((s) =>
      [yearOf(s.LAUNCH_DATE), s.DECAY_DATE ? yearOf(s.DECAY_DATE) : 9999, ...(s.APOGEE && s.PERIGEE ? [+s.INCLINATION, +s.APOGEE, +s.PERIGEE] : [0, -1, -1])]).sort((a, b) => a[0] - b[0]);
    writeFileSync(`${OUT}/launches.bin`, Buffer.from(new Float32Array(craft.flat()).buffer));
    counts.launched = craft.length;
    const ast = JSON.parse(read("asteroids.json")).data.filter((a) => a.slice(1, 8).every((v) => v !== null) && +a[2] < 1);
    const cls = (c) => (c === "TJN" ? 1 : ["AMO", "APO", "ATE", "IEO"].includes(c) ? 2 : ["TNO", "CEN"].includes(c) ? 3 : 0);
    writeFileSync(`${OUT}/asteroids.bin`, Buffer.from(new Float32Array(ast.flatMap((a) => [+a[1], +a[2], +a[3], +a[4], +a[5], +a[6], +a[7] - 2461000, cls(a[9])])).buffer));
    counts.asteroids = ast.length;
    const vec = (n) => {
      const r = JSON.parse(read(`h-${n}.json`)).result;
      const c = r.split("$$SOE")[1].split("$$EOE")[0].trim().split("\n")[0].split(",").map((s) => s.trim());
      return { jd: +c[0], p: c.slice(2, 5).map(Number), v: c.slice(5, 8).map(Number) };
    };
    json("probes.json", Object.fromEntries(["voyager1", "voyager2", "pioneer10", "pioneer11", "newhorizons", "jwst"].map((n) => [n, vec(n)])));
    mkdirSync("test", { recursive: true });
    writeFileSync("test/horizons.json", JSON.stringify(Object.fromEntries(["venus", "earth", "mars", "jupiter", "saturn", "neptune", "moon"].map((n) => [n, vec(n)])), null, 1));
  },
  async images() {
    const save = (img, name, q) => img.jpeg({ quality: q, mozjpeg: true }).toFile(`${OUT}/${name}.jpg`);
    const globe = async (n, w) => {
      const parts = [];
      for (let y = 0; y < 5; y++) for (let x = 0; x < 10; x++)
        parts.push({ input: await sharp(`.cache/globe/${n}-${y}-${x}`).removeAlpha().toBuffer(), left: x * 512, top: y * 512 });
      const full = await sharp({ create: { width: 5120, height: 2560, channels: 3, background: "#000" } }).composite(parts).png({ compressionLevel: 1 }).toBuffer();
      await save(sharp(full).resize(w, w / 2), n, 84);
    };
    await Promise.all([
      globe("marble", 4096), globe("night", 2048), globe("today", 4096),
      save(sharp(".cache/sky.jpg"), "sky", 72),
      save(sharp(".cache/cmb.jpg").resize(2048, 1024).blur(1.1).greyscale(), "cmb", 80),
      ...["2k_moon", "2k_sun"].map((n) => save(sharp(`.cache/${n}.jpg`), n.slice(3), 84)),
    ]);
  },
  async patches() { await Promise.all(PLACES.filter((p) => !process.argv[3] || p.id === process.argv[3]).map(patch)); },
};

/** Distance to last scattering at z = 1090, with radiation included, Mpc. */
function comovingToCMB() {
  const OR = 9.1e-5, N = 200000, top = Math.log(1091);
  let s = 0;
  for (let i = 0; i < N; i++) { const a1 = Math.exp(((i + 0.5) / N) * top); s += (a1 / Math.sqrt(OR * a1 ** 4 + OM * a1 ** 3 + 1 - OM - OR)) * (top / N); }
  return (C / H0) * s;
}

// --- ground patches -----------------------------------------------------
// Each level is a SPAN x SPAN block of tiles round the place. The edge of every
// level is baked to match the level below it, in colour and in height, so the
// app can nest them with no seams and no cracks.
const PX = 1024, GRID = 97, EDGE = 0.13;
async function mosaic(p, z, ext) {
  const parts = [];
  for (let j = 0; j < SPAN; j++) for (let i = 0; i < SPAN; i++)
    parts.push({ input: await sharp(`.cache/tiles/${p.id}/${z}-${j}-${i}.${ext}`).removeAlpha().png({ compressionLevel: 0 }).toBuffer(), left: i * 256, top: j * 256 });
  return sharp({ create: { width: SPAN * 256, height: SPAN * 256, channels: 3, background: "#000" } }).composite(parts);
}
async function raw(img, w) {
  const png = await img.png({ compressionLevel: 0 }).toBuffer();
  return sharp(png).resize(w, w, { kernel: "lanczos3" }).removeAlpha().raw().toBuffer();
}
/** Bilinear sample of an n x n array with `ch` channels at u, v in 0..1. */
function sample(a, n, ch, c, u, v, centred) {
  const x = clamp(centred ? u * n - 0.5 : u * (n - 1), 0, n - 1), y = clamp(centred ? v * n - 0.5 : v * (n - 1), 0, n - 1);
  const x0 = Math.min(Math.floor(x), n - 2), y0 = Math.min(Math.floor(y), n - 2), fx = x - x0, fy = y - y0;
  const at = (i, j) => a[((y0 + j) * n + x0 + i) * ch + c];
  return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy;
}
const edge = (u, v) => { const t = clamp(Math.min(u, v, 1 - u, 1 - v) / EDGE, 0, 1); return t * t * (3 - 2 * t); };
async function patch(p) {
  mkdirSync(`${OUT}/${p.id}`, { recursive: true });
  let prev = null;
  const meta = [];
  for (const z of LEVELS) {
    const [x0, y0] = patchOrigin(p, z);
    const rgb = await raw(await mosaic(p, z, "img"), PX);
    const h = new Float32Array(GRID * GRID);
    if (z <= 15) {
      const n = SPAN * 256;
      const dem = await sharp(await (await mosaic(p, z, "dem")).png({ compressionLevel: 0 }).toBuffer()).removeAlpha().raw().toBuffer();
      const m = new Float32Array(n * n);
      for (let i = 0; i < m.length; i++) m[i] = Math.max(0, dem[i * 3] * 256 + dem[i * 3 + 1] + dem[i * 3 + 2] / 256 - 32768); // sea floor is flattened
      for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
        let s = 0; // average a small window so ridges do not alias
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) s += sample(m, n, 1, 0, clamp(i / (GRID - 1) + a / n * 5, 0, 1), clamp(j / (GRID - 1) + b / n * 5, 0, 1), true);
        h[j * GRID + i] = s / 9;
      }
    }
    if (prev) {
      const toPrev = (u, o, k) => ((o + u * SPAN) / 2 - k) / SPAN;
      for (let j = 0; j < PX; j++) for (let i = 0; i < PX; i++) {
        const u = (i + 0.5) / PX, v = (j + 0.5) / PX, w = edge(u, v);
        if (w >= 1) continue;
        for (let c = 0; c < 3; c++) { const k = (j * PX + i) * 3 + c; rgb[k] = rgb[k] * w + sample(prev.rgb, PX, 3, c, toPrev(u, x0, prev.x0), toPrev(v, y0, prev.y0), true) * (1 - w); }
      }
      for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
        const u = i / (GRID - 1), v = j / (GRID - 1), w = z <= 15 ? edge(u, v) : 0;
        h[j * GRID + i] = h[j * GRID + i] * w + sample(prev.h, GRID, 1, 0, toPrev(u, x0, prev.x0), toPrev(v, y0, prev.y0)) * (1 - w);
      }
    }
    await sharp(rgb, { raw: { width: PX, height: PX, channels: 3 } }).jpeg({ quality: 80, mozjpeg: true }).toFile(`${OUT}/${p.id}/${z}.jpg`);
    writeFileSync(`${OUT}/${p.id}/${z}.bin`, Buffer.from(Int16Array.from(h, (v) => Math.round(v * 4)).buffer)); // quarter metres
    meta.push({ z, x0, y0 });
    prev = { rgb, h, x0, y0 };
  }
  const [x, y] = tileXY(p.lat, p.lon, 16), u = (x - prev.x0) / SPAN, v = (y - prev.y0) / SPAN;
  json(`${p.id}/meta.json`, { ...p, span: SPAN, grid: GRID, levels: meta, height: Math.round(sample(prev.h, GRID, 1, 0, u, v)) });
  console.log(p.id, "ground height", Math.round(sample(prev.h, GRID, 1, 0, u, v)), "m");
}

for (const [name, run] of Object.entries(steps)) if (!only || only === name) await run();
if (Object.keys(counts).length && !["images", "patches"].includes(only)) writeFileSync("src/counts.json", JSON.stringify(counts, null, 2) + "\n");
