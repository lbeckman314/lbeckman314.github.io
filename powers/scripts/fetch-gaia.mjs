// Luminous Gaia DR3 stars (absolute G brighter than 1.5) with a parallax
// known to better than 20%, from a random slice of the catalogue. ESA's
// archive is often busy, so this takes small slices and retries politely.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
mkdirSync(".cache/gaia", { recursive: true });
const SLICES = 45, SIZE = 1_000_000;
const todo = Array.from({ length: SLICES }, (_, i) => i).filter((i) => !existsSync(`.cache/gaia/${i}.csv`));
const missing = [];
async function worker() {
  for (let i; (i = todo.shift()) !== undefined; ) {
    let ok = false;
    for (let attempt = 0; attempt < 8 && !ok; attempt++) {
      try {
        const r = await fetch("https://gea.esac.esa.int/tap-server/tap/sync", {
          method: "POST", signal: AbortSignal.timeout(120_000),
          body: new URLSearchParams({ REQUEST: "doQuery", LANG: "ADQL", FORMAT: "csv",
            QUERY: `select ra,dec,parallax,phot_g_mean_mag as g,bp_rp from gaiadr3.gaia_source where random_index between ${i * SIZE} and ${(i + 1) * SIZE - 1} and parallax_over_error>5 and parallax<100*power(10,(1.5-phot_g_mean_mag)/5.0)` }),
        });
        const text = await r.text();
        if (!r.ok || !text.startsWith("ra,dec")) throw new Error(`HTTP ${r.status}`);
        writeFileSync(`.cache/gaia/${i}.csv`, text);
        console.log(i, text.split("\n").length - 2);
        ok = true;
      } catch (e) {
        await new Promise((d) => setTimeout(d, 5000 * (attempt + 1)));
      }
    }
    if (!ok) missing.push(i);
  }
}
await Promise.all([worker(), worker(), worker()]);
console.log(missing.length ? `missing slices: ${missing}` : "gaia complete");
