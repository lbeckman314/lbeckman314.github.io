// Downloads every raw source into .cache/. Safe to re-run: files already there
// are kept. Gaia is separate (scripts/gaia.sh) because it is an async job.
import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { LEVELS, PLACES, SPAN, patchOrigin } from "./places.mjs";

const jobs = [];
const add = (file, url, params) => {
  const u = new URL(url);
  for (const [k, v] of Object.entries(params ?? {})) u.searchParams.set(k, v);
  jobs.push([`.cache/${file}`, u.href]);
};
const vizier = (file, source, out) =>
  add(file, "https://vizier.cfa.harvard.edu/viz-bin/asu-tsv", { "-source": source, "-out": out, "-out.max": "unlimited" });
const sdss = (file, cls, lo, hi, every) =>
  add(file, "https://skyserver.sdss.org/dr18/SkyServerWS/SearchTools/SqlSearch", {
    format: "csv",
    cmd: `select ra,dec,z from specobj where class='${cls}' and z between ${lo} and ${hi} and zwarning=0 and sciencePrimary=1 and (fiberid+plate*7+mjd) % ${every} = 0`,
  });
const horizons = (file, id, center) =>
  add(file, "https://ssd.jpl.nasa.gov/api/horizons.api", {
    format: "json", COMMAND: `'${id}'`, OBJ_DATA: "'NO'", EPHEM_TYPE: "'VECTORS'", CENTER: `'${center}'`,
    START_TIME: "'2027-01-01'", STOP_TIME: "'2027-01-02'", STEP_SIZE: "'2d'", REF_PLANE: "'FRAME'", OUT_UNITS: "'KM-S'", VEC_TABLE: "'2'", CSV_FORMAT: "'YES'",
  });

add("hyg.csv", "https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv");
add("satellites.json", "https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=json");
add("satcat.csv", "https://celestrak.org/pub/satcat.csv");
add("asteroids.json", "https://ssd-api.jpl.nasa.gov/sbdb_query.api", {
  fields: "full_name,a,e,i,om,w,ma,epoch,H,class", "sb-kind": "a", "sb-cdata": '{"AND":["H|LT|13"]}',
});
add("exoplanets.csv", "https://exoplanetarchive.ipac.caltech.edu/TAP/sync", {
  query: "select pl_name,hostname,ra,dec,sy_dist,sy_pnum,disc_year from pscomppars", format: "csv",
});
vizier("2mrs.tsv", "J/ApJS/199/26/table3", "_RA,_DE,cz,Ktmag");
vizier("localvolume.tsv", "J/AJ/145/101/catalog", "Name,_RA,_DE,Dist,A26,Bmag,TT");
vizier("masers.tsv", "J/ApJ/885/131/table1", "Name,_RA,_DE,plx,Arm");
vizier("globulars.tsv", "VII/202/catalog", "ID,Name,_RA,_DE,Rsun");
sdss("sdss-near.csv", "GALAXY", 0.02, 0.2, 14);
sdss("sdss-far.csv", "GALAXY", 0.2, 0.8, 45);
sdss("sdss-qso.csv", "QSO", 0.6, 6, 18);
for (const [n, id] of [["voyager1", -31], ["voyager2", -32], ["pioneer10", -23], ["pioneer11", -24], ["newhorizons", -98]])
  horizons(`h-${n}.json`, id, "500@10");
horizons("h-jwst.json", -170, "500@399");
// Used only by the tests, to check positions computed in the browser.
for (const [n, id] of [["venus", 299], ["earth", 399], ["mars", 499], ["jupiter", 599], ["saturn", 699], ["neptune", 899]])
  horizons(`h-${n}.json`, id, "500@10");
horizons("h-moon.json", 301, "500@399");

const h2f = "https://alasky.cds.unistra.fr/hips-image-services/hips2fits";
const sky = { width: 4096, height: 2048, projection: "CAR", fov: 360, coordsys: "icrs", ra: 0, dec: 0, format: "jpg" };
add("sky.jpg", h2f, { ...sky, hips: "CDS/P/DM/flux-color-Rp-G-Bp/I/355/gaiadr3" });
add("cmb.jpg", h2f, { ...sky, hips: "CDS/P/PLANCK/R3/CMB" });
for (const f of ["2k_moon", "2k_sun", "2k_jupiter", "2k_saturn", "2k_mars", "2k_venus_atmosphere", "2k_mercury", "2k_uranus", "2k_neptune"])
  add(`${f}.jpg`, `https://www.solarsystemscope.com/textures/download/${f}.jpg`);

// Whole Earth from the GIBS geographic tile pyramid: 0.5 km set, level 3 = 10x5 tiles of 512 px.
const gibs = "https://gibs.earthdata.nasa.gov/wmts/epsg4326/best";
const globes = [
  ["marble", "BlueMarble_ShadedRelief_Bathymetry/default/2004-08/500m", "jpeg"],
  ["night", "VIIRS_Black_Marble/default/2016-01-01/500m", "png"],
  ["today", "VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/2026-06-21/250m", "jpg"],
];
for (const [n, path, ext] of globes)
  for (let y = 0; y < 5; y++) for (let x = 0; x < 10; x++) add(`globe/${n}-${y}-${x}`, `${gibs}/${path}/3/${y}/${x}.${ext}`);

for (const p of PLACES)
  for (const z of LEVELS) {
    const [x0, y0] = patchOrigin(p, z);
    for (let j = 0; j < SPAN; j++)
      for (let i = 0; i < SPAN; i++) {
        const x = x0 + i, y = y0 + j;
        add(`tiles/${p.id}/${z}-${j}-${i}.img`, z < 8
          ? `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/2004-08/GoogleMapsCompatible_Level8/${z}/${y}/${x}.jpeg`
          : `https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/${z}/${y}/${x}`);
        if (z <= 15) add(`tiles/${p.id}/${z}-${j}-${i}.dem`, `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`);
      }
  }

const only = process.argv[2];
const todo = jobs.filter(([f]) => !existsSync(f) && (!only || f.includes(only)));
console.log(`${jobs.length} files, ${todo.length} to fetch`);
const failed = [];
async function worker() {
  for (let job; (job = todo.shift()); ) {
    const [file, url] = job;
    let err;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const r = await fetch(url, { signal: AbortSignal.timeout(100_000) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const body = Buffer.from(await r.arrayBuffer());
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(`${file}.part`, body);
        renameSync(`${file}.part`, file);
        err = null;
        break;
      } catch (e) {
        err = e;
        await new Promise((ok) => setTimeout(ok, 1500 * (attempt + 1)));
      }
    }
    if (err) failed.push(`${file}: ${err.message}  ${url.slice(0, 160)}`);
  }
}
await Promise.all(Array.from({ length: 12 }, worker));
console.log(failed.length ? `FAILED ${failed.length}\n${failed.slice(0, 20).join("\n")}` : "all fetched");
process.exitCode = failed.length ? 1 : 0;
