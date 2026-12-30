# Tiny Hood

A throwaway prototype: Mt. Hood as a tiny living world, drawn 25 different ways.

    python3 -m http.server -d prototypes/hood   # then open http://localhost:8000

Not linked from, or built into, the Astro site.

| File | What it does |
| --- | --- |
| `data.js` | Baked terrain (100 m cells), lifts, runs, roads, trails and a 16-day forecast |
| `sim.js` | 240 residents and four cryptids as a pure function of the clock: no stored state, no networking |
| `world.js` | Renderer: swappable terrain, trees, people and a post-processing shader |
| `looks.js` | 23 of the looks. Add an entry here to add a look |
| `vista.js` | The two 10 m looks: perspective camera, streamed terrain and forest, horizon |
| `detail.js` | Baked 10 m terrain and land cover (1.7 MB), fetched only when a 10 m look opens |
| `app.js` | Camera, tools, panels, compare wipe |

Tools (`tools/`): `build_data.py` and `build_detail.py` rebake the data, `test_sim.cjs` checks the simulation, `test_ui.cjs OUT desktop|phone` drives the page, `test_vista.cjs OUT` checks the 10 m looks, `shoot.cjs` renders looks to images, `sheet.py` tiles them.

Known shortcuts:

- Visitors don't see each other yet. Snowmen and campfires are saved per browser.
- Lift and ski speeds are toy speeds. Schedules, sunlight and the summit climb run at real pace.
- Height is exaggerated and curved so the summit stands out. Timberline Lodge is nudged 350 m east to fit.
- Terrain beyond the map is 800 m data, so it looks soft up close.
- Snow cover is estimated from elevation and season, not measured.

Data: © OpenStreetMap contributors (ODbL); elevation from AWS Terrain Tiles (USGS and partners); land cover © ESA WorldCover project 2021, contains modified Copernicus Sentinel data (CC BY 4.0); weather from Open-Meteo (CC BY 4.0). three.js r160 is vendored under its MIT licence. All residents and businesses are invented.
