// node tools/test_crowd.cjs full|near - the head count: repeatable and on the map; at full size also in line with the figures it is built from
// (Tiny Hood itself is folded, 'near', so its car parks hold fewer cars than the real ones)
const full = process.argv[2] === 'full';
const fs = require('fs'), path = require('path'), assert = require('assert'); globalThis.window = globalThis; globalThis.location = { hash: full ? '#full' : '' };
for (const f of ['data', 'fold', 'sim', 'town', 'crowd']) (0, eval)(fs.readFileSync(path.join(__dirname, '..', f + '.js'), 'utf8'));
const g = CROWD.plan(), w = { ground: () => 1, bil: (x, z) => x * 0.1 + z * 0.02, wireY: () => 2, wires2: [] }, wx = { precip: 0, snow: 0, wind: 5 }, at = (iso, h, z = 8) => Date.parse(iso + 'T00:00:00Z') + (h + z) * 36e5, make = (s) => new CROWD.Crowd(w, s);
const lots = g.E.filter((e) => e.area === 'meadows').length; console.log('stalls', g.stalls, 'Meadows', lots, '(reported 3,526)'); if (full) assert(Math.abs(lots / 3526 - 1) < 0.2, 'Meadows car parks'); else assert(lots > 800 && g.stalls > 2500, 'hardly any car parks left');
assert(Math.abs(g.n / g.E.length - 2.3) < 0.25, 'party size');
const run = (iso, s, z) => { const c = make(s), o = []; for (const h of [3, 9, 11, 13, 16, 19, 23]) { c.step(at(iso, h, z), wx, 0, 0, 0); let moving = 0; c.traffic(at(iso, h, z), wx, (i, x, zz) => { moving++; assert(x >= 0 && x <= MAP.N && zz >= 0 && zz <= MAP.N); }); for (let i = 0; i < g.n; i++) if (c.B[i * 2] >= 0) for (let k = 0; k < 4; k++) assert(Number.isFinite(c.A[i * 4 + k]), 'NaN position'); o.push(c.total); assert(c.parked <= g.stalls); if (h === 11) console.log(iso, s, 'at 11', c.total, JSON.stringify(c.by), 'parked', c.parked, 'moving', moving); } console.log('  through the day', o.join(' ')); return o; };
const sat = run('2027-01-16', 'winter'), tue = run('2027-02-02', 'winter'), hol = run('2026-12-29', 'winter'), jul = run('2027-07-10', 'summer', 7); run('2027-10-16', 'autumn', 7); run('2027-05-22', 'spring', 7);
assert(sat[2] > (full ? 2.2 : 1.5) * tue[2], 'Saturday should dwarf a Tuesday'); assert(hol[2] > 0.7 * sat[2]); assert(sat[6] < sat[2] * 0.3, 'people go home');
// a day's arrivals should fit through the road that brings them
let cars = 0; { const c = make('winter'); c.step(at('2027-01-16', 1), wx, 0, 0, 0); let on = c.cars.slice(); for (let m = 65; m < 1430; m += 5) { c.step(at('2027-01-16', m / 60), wx, 0, 0, 0, true); c.cars.forEach((v, i) => { if (v && !on[i]) cars++; }); on = c.cars.slice(); } } console.log('cars arriving on a January Saturday', cars, '(US 26 count, one way: about', Math.round(CROWD.FACTS.us26 / 2) + ')'); assert(full ? cars > 3500 && cars < 12000 : cars > 1500);
// the same moment twice, reached by different routes, is the same crowd
const a = make('winter'), b = make('winter'), t = at('2027-01-16', 11.3); a.step(t, wx, 0, 0, 0, true); for (let q = 40; q >= 0; q--) b.step(t - q * 60000, wx, 0, 0, 0, true); for (let i = 0; i < a.A.length; i++) assert(Math.abs(a.A[i] - b.A[i]) < 1e-3 || a.B[(i >> 2) * 2] < 0, 'crowd depends on history at ' + i);
// nobody teleports: neighbouring seconds keep people within reach of real speeds
const p = a.A.slice(), pg = a.B.slice(); a.step(t + 1000, wx, 0, 0, 0, true); let jumps = 0, seen = 0; for (let i = 0; i < g.n; i++) if (pg[i * 2] >= 0 && a.B[i * 2] >= 0) { seen++; if (Math.hypot(a.A[i * 4] - p[i * 4], a.A[i * 4 + 2] - p[i * 4 + 2]) > 0.25) jumps++; } console.log('moved over 25 m in a second:', jumps, 'of', seen); assert(jumps < seen * 0.01);
console.log('crowd ok');
