# Tiny Hood

A throwaway prototype: Mt. Hood as a tiny living world, drawn 27 different ways.

    python3 -m http.server -d prototypes/hood   # then open http://localhost:8000

Not linked from, or built into, the Astro site.

| File | What it does |
| --- | --- |
| `data.js` | Baked terrain (100 m cells), lifts, runs, roads, trails and a 16-day forecast |
| `sim.js` | 240 residents and four cryptids as a pure function of the clock: no stored state, no networking |
| `world.js` | Renderer: swappable terrain, trees, people and a post-processing shader |
| `looks.js` | 23 of the looks. Add an entry here to add a look |
| `scale.js` | The true-scale look: real footprints, car parks, lift towers, streets, and the crowd renderer |
| `crowd.js` | Everyone who isn't a named resident: a head count from published figures |
| `town.js` | Baked buildings, car parks, lifts, streets and ski runs (107 KB) |
| `hollow.js` | The painted, cosy true-scale look: palette, brushwork filter, party field and leaning light |
| `homes.js` | What a real footprint becomes: alpine cabins and lodges, or turf homes with round doors |
| `railway.js`, `rail.js` | The invented railway: track, bridges, tunnels, stations and four trains, on a baked 27.8 km route |
| `trailmap.js` | The hand-drawn minimap |
| `vista.js` | Two more 10 m looks: perspective camera, streamed terrain and forest, horizon |
| `detail.js` | Baked 10 m terrain and land cover (1.7 MB), fetched only when a 10 m look opens |
| `app.js` | Camera, tools, panels, compare wipe |

Tools (`tools/`): `build_data.py`, `build_detail.py` and `build_town.py` rebake the data, `build_rail.cjs` plans the railway route, `test_sim.cjs` checks the simulation, `test_ui.cjs OUT desktop|phone` drives the page, `test_vista.cjs OUT` checks the 10 m and true-scale looks (add part names to run some of it), `test_crowd.cjs` checks the head count, `shoot.cjs` renders looks to images, `sheet.py` tiles them.

## Getting about, and staying quick

The four detailed looks open close in, zoom out to the whole mountain, and have a trail map you can tap, drag, unfold or fold away. Red specks are people, green dots are trains.

- Forest near the camera is split into 300 m blocks, each drawn at its own level of detail and skipped when off screen. Buildings, streets and lifts are cut into 700 m squares the same way.
- People and parked cars are only drawn near the view, with simpler shapes until you zoom right in. Far out, a person is one box and casts no shadow.
- The heaviest view, around Government Camp, is about 2.7 million triangles (shadows included); the whole mountain is about 1.4 million.
- Shade under trees and around houses is baked into the ground, so it costs nothing per frame.

## How many people?

The true-scale look puts one party on each mapped parking stall (2.3 people a car on average, an assumption), then fills the stalls by day of week, season, weather and hour. Because car parks cap the crowd, the mapped area is a useful check: the Meadows lots come out at 3,953 stalls against 3,526 reported.

| Figure | Value | Source |
| --- | --- | --- |
| Meadows skier visits | 393,000 a year | Forest Service, seen only as a search summary. Oregon Business said 450,000 to 500,000 in 2011 |
| Timberline | about 350,000 skiers, 1.6 million sightseers a year | Oregon Business, 2011; the car parks can't hold this many on busy days, so the count is capped |
| Meadows parking | 3,526 spaces | Wyeast Blog, 2014, from Forest Service documents; includes the Twilight lot, which was only proposed then |
| Government Camp | 179 residents; about 470 homes | 2020 census; housing estimate |
| Climbers | about 10,000 a year | Widely quoted estimate |
| US 26 | 16,769 cars on an average January Saturday | Portland Monthly, 2020, seen only as a search summary; assumed to cover both directions |
| Skibowl, Summit, OR 35, Timberline Road, sno-park use, guest occupancy | guesses | No published count found |

Known shortcuts:

- The Mt. Hood loop railway, its stations and timetable are made up. So are house colours, porches, doors and signs; only footprints and floor counts are real.
- Everything in Round-door Hollow beyond the footprints, roads and terrain is made up, including the light at Trillium Lake.
- Visitors don't see each other yet. Snowmen and campfires are saved per browser.
- Lift and ski speeds are toy speeds. Schedules, sunlight and the summit climb run at real pace.
- Height is exaggerated and curved so the summit stands out, and Timberline Lodge is nudged 350 m east to fit. The true-scale looks do neither.
- At true scale, building heights are estimated from floor counts or footprint size. Zoomed out, people are drawn larger than life so you can still see them.
- True scale adds winter snow at ski bases, runs and sno-parks, wherever the snow line is.
- Terrain beyond the map is 800 m data, so it looks soft up close.
- Snow cover is estimated from elevation and season, not measured.

Data: © OpenStreetMap contributors (ODbL); elevation from AWS Terrain Tiles (USGS and partners); land cover © ESA WorldCover project 2021, contains modified Copernicus Sentinel data (CC BY 4.0); weather from Open-Meteo (CC BY 4.0). three.js r160 is vendored under its MIT licence. All residents and businesses are invented.
