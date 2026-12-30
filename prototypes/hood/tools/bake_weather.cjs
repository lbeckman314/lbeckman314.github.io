// node tools/bake_weather.cjs - saves the latest National Weather Service forecast and snow depth into weather.js,
// for places where the page may not call out. Good for about a week.
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path'); require('../wx.js');
const get = (u) => { for (let i = 0; ; i++) try { return execFileSync('curl', ['-sSfL', '-m', '25', '-A', 'tiny-map-prototype', u], { maxBuffer: 3e7 }).toString(); } catch (e) { if (i > 2) throw e; } };
const out = { baked: Math.floor(Date.now() / 1000), places: {} }; for (const [k, , , g] of WX.SPOTS) out.places[k] = WX.parse(JSON.parse(get(WX.url(g)))); for (const [k, g] of WX.TOWNS) out.places[k] = WX.parse(JSON.parse(get(WX.url(g))));
try { // the snow pillow in the woods just below Timberline
  const rows = get('https://wcc.sc.egov.usda.gov/reportGenerator/view_csv/customSingleStationReport/hourly/651:OR:SNTL%7Cid=%22%22%7Cname/-12,0/SNWD::value,TOBS::value').split('\n').map((l) => /^(\d{4}-\d\d-\d\d) (\d\d):\d\d,(\d+),(-?[\d.]+)?/.exec(l)).filter(Boolean), r = rows.pop(); if (r && +r[3] < 400) out.depth = { inches: +r[3], temp: r[4] === undefined ? null : +r[4], when: `${r[1]} ${r[2]}:00` };
} catch (e) { console.log('no snow depth:', e.message); }
fs.writeFileSync(path.join(__dirname, '..', 'weather.js'), 'window.WEATHER=' + JSON.stringify(out) + ';\n');
for (const [k, n, h] of WX.SPOTS) { const w = WX.at(out.places, Date.now(), h); console.log(n, w && `${w.temp.toFixed(0)}F snow ${w.snow.toFixed(2)} cm/h, water ${w.precip.toFixed(2)} mm/h, cloud ${(w.cloud * 100).toFixed(0)}%, wind ${w.wind.toFixed(0)} mph`, out.places[k].temp.length, 'hours'); } console.log(out.depth);
