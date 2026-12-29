# Tiny Hood

A throwaway prototype: Mt. Hood as a tiny living world, drawn 23 different ways.

    python3 -m http.server -d prototypes/hood   # then open http://localhost:8000

Not linked from, or built into, the Astro site.

| File | What it does |
| --- | --- |
| `data.js` | Baked terrain (100 m cells), lifts, runs, roads, trails and a 16-day forecast |
| `sim.js` | 240 residents and four cryptids as a pure function of the clock: no stored state, no networking |
| `world.js` | Renderer: swappable terrain, trees, people and a post-processing shader |
| `looks.js` | The 23 looks. Add an entry here to add a look |
| `app.js` | Camera, tools, panels, compare wipe |

Tools (`tools/`): `build_data.py` rebakes the data, `test_sim.cjs` checks the simulation, `test_ui.cjs OUT desktop|phone` drives the page, `shoot.cjs` renders looks to images, `sheet.py` tiles them.

Known shortcuts:

- Visitors don't see each other yet. Snowmen and campfires are saved per browser.
- Lift and ski speeds are toy speeds. Schedules, sunlight and the summit climb run at real pace.
- Height is exaggerated and curved so the summit stands out. Timberline Lodge is nudged 350 m east to fit.
- Snow cover is estimated from elevation and season, not measured.

Data: © OpenStreetMap contributors (ODbL); elevation from AWS Terrain Tiles (USGS and partners); weather from Open-Meteo (CC BY 4.0). three.js r160 is vendored under its MIT licence. All residents and businesses are invented.
