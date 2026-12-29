// node tools/test_sim.cjs  - checks the simulation without a browser
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const load = () => { const w = {}; w.window = w; w.Intl = Intl; const c = vm.createContext(w); for (const f of ['data.js', 'sim.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), c); return w.SIM; };
const A = load(), B = load(), day0 = Date.UTC(2026, 11, 29, 8); // midnight in Portland
assert.equal(Math.round(A.clock(day0).min), 0);
const noon = A.sun(day0 + 12.15 * 36e5), deg = 180 / Math.PI;
assert(Math.abs(noon.alt * deg - 21.4) < 1 && Math.abs(noon.az * deg - 180) % 360 < 5, 'winter noon sun: ' + noon.alt * deg + ' ' + noon.az * deg);
const names = new Set(A.people.map((p) => p.name)); console.log('unique names', names.size, 'of', A.people.length);
for (let h = 0; h < 24; h += 0.25) {
  const t = day0 + h * 36e5, n = {};
  // B is asked in reverse order: answers must not depend on history
  const b = A.people.map((_, k) => B.where(239 - k, t)).reverse();
  A.people.forEach((p, i) => {
    const s = A.where(i, t); n[s.mode] = (n[s.mode] || 0) + 1;
    assert(Number.isFinite(s.x + s.z + s.dir), 'NaN ' + i + ' ' + s.act); assert(s.x === b[i].x && s.z === b[i].z, 'two browsers disagree');
    assert(s.x > -1 && s.x < 169 && s.z > -1 && s.z < 169, `off map ${i} ${s.act} ${s.x} ${s.z}`);
    assert(A.doing(i, t) && !/undefined/.test(A.doing(i, t) + A.thought(i, t, { snow: 1, temp: 10, wind: 40 })), A.doing(i, t));
    if (s.act === 'date' && s.mode === 'stand') { const o = A.where(s.seg.other, t); assert(o.act === 'date' && o.seg.where === s.seg.where, 'stood up'); }
  });
  if (h % 2 === 0) console.log(String(h).padStart(2), JSON.stringify(n));
}
const ks = Object.keys(A.P).filter((k) => !['summit', 'silcox', 'mirror', 'river', 'cloudcap'].includes(k));
for (const a of ks) for (const b of ks) if (a < b) { const r = A.route(A.P[a], A.P[b]); console.log(a, b, r.ok ? 'road' : 'NO ROAD', r.len.toFixed(0)); }
// continuity: nobody should teleport within a minute of ordinary time
let jumps = 0, worst = ''; for (let i = 0; i < 240; i++) { let q = A.where(i, day0 + 9 * 36e5); for (let s = 0.5; s < 900; s += 0.5) { const r = A.where(i, day0 + 9 * 36e5 + s * 1000), d = Math.hypot(r.x - q.x, r.z - q.z); if (d > 2) { jumps++; worst = `${i} ${q.act}/${q.mode}->${r.act}/${r.mode} ${d.toFixed(1)}`; } q = r; } }
console.log('jumps', jumps, worst); console.log(A.gossip(day0 + 18 * 36e5).slice(0, 6).map((g) => g.s)); console.log('next', A.nextSighting(day0 + 16 * 36e5));
