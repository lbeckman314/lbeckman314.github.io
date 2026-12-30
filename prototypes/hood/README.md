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
| `scale.js` | The main look, Cosy train set: real footprints, car parks, lift towers, streets, the crowd renderer, and lifting roofs off |
| `village.js` | Makes it snug: plumper houses, lamps, string lights, stalls, fires and gardens |
| `inside.js` | Floor plans, furniture and people for every building you can enter |
| `chatter.js` | What people say to each other |
| `saga.js` | Who knows whom and what happened: the shared history, and where the yetis, Bigfoots and aliens are |
| `tale.js` | The People panel: life stories, comparing two people, and who's in love or not speaking |
| `talk.js` | Conversations: topics, follow-ups, and a memory of what has already been said |
| `maker.js` | The character maker |
| `person.js` | What a made character looks like: faces, hats, coats, kit and vehicles |
| `mine.js` | Where made characters go, who they meet and how it goes. Saved in this browser only |
| `fx.js` | Emotes over people's heads, and the Bonds view with its coloured lines |
| `wild.js` | Animals: herds and flocks worked out from the clock |
| `wx.js`, `weather.js` | Real weather by height, and the saved copy of it |
| `grain.js` | Surface texture: wood grain, shingles, brushed snow and speckled earth from one small generated image |
| `landmarks.js` | Outsides and insides of places people would recognise |
| `fold.js` | Draws the map in: places keep their size, the wild parts between them shrink |
| `crowd.js` | Everyone who isn't a named resident: a head count from published figures, and where they gather |
| `town.js` | Baked buildings, car parks, lifts, streets and ski runs (107 KB) |
| `hollow.js` | The painted, cosy true-scale look: palette, brushwork filter, party field and leaning light |
| `homes.js` | What a real footprint becomes: alpine cabins and lodges, or turf homes with round doors |
| `railway.js`, `rail.js` | The invented railway: track, bridges, tunnels, stations and four trains, on a baked route (27.8 km, about 13 km once folded) |
| `trailmap.js` | The hand-drawn minimap |
| `vista.js` | Two more 10 m looks: perspective camera, streamed terrain and forest, horizon |
| `detail.js` | Baked 10 m terrain and land cover (1.7 MB), fetched only when a 10 m look opens |
| `cloud.js`, `visitors.js` | The opening: painted clouds, title lettering, and who flies past while it loads |
| `sky.js` | What flies over the world itself, and what answers when tapped |
| `govy.js` | The Govy 500 drifting game |
| `ride.js`, `ski.js`, `heights.webp`, `forest.webp` | Top to Bottom, the ski and snowboard game: 25 m heights, real runs, lifts and parks, and where the trees are |
| `place.js`, `places/` | The other places on the Travel map: Welches and Hood River (a first Portland is on the shelf: see the commit before it was taken out) |
| `app.js` | Camera, tools, panels, compare wipe |

Tools (`tools/`): `build_data.py`, `build_detail.py` and `build_town.py` rebake the data, `build_rail.cjs` plans the railway route, `test_sim.cjs` checks the simulation, `test_ui.cjs OUT desktop|phone` drives the page, `test_vista.cjs OUT` checks the 10 m and true-scale looks (add part names to run some of it), `test_crowd.cjs full|near` checks the head count, `test_saga.cjs past|desktop|phone` checks the histories and the Bonds view, `test_talk.cjs talk|make desktop|phone` checks that nobody repeats themselves and that made characters are remembered, `test_touch.cjs one|two` uses real two-finger input, `test_zoom.cjs [FROM TO]` looks for anything that pops, `test_inside.cjs OUT desktop|phone|plans` goes indoors and checks every floor plan, `shoot.cjs` renders looks to images, `sheet.py` tiles them.

## Everybody has a past

Nothing is stored. `saga.js` replays every day since October 1st 2026 from fixed rules, so everyone who visits reads the same history. About 720 people take part: the 240 residents, 200 parties from Government Camp and nine creatures. Two people only make history if the simulation really had them in the same pub, chairlift, queue or fireside that hour. What happens next depends on what came before: loans get returned, rows get apologised for, pool scores add up, and old jokes come back in speech bubbles.

- The last 100 events are kept for each person, and the last 12 for each pair. Scores, debts, grudges and shared memories carry on beyond that.
- By December 30th that was about 154,000 events. Replaying them takes one to two seconds, spread over the first frames after loading. It grows by roughly 13 ms for each day that passes, so the start date will need moving in a year or so.
- Day visitors to the ski areas have no history. What you say or throw is saved in your own browser and added to that person's story only for you.
- It is rules and sentence templates, not a language model.

## Going inside

Tap a building for its card, or zoom right in and the roof dissolves. Each floor plan is worked out from the building's number, its kind and the hour, so everybody watching sees the same game of pool. Rooms are only built while you are looking at them.

What is real and what isn't, in this look:

- Real: where mapped buildings stand, their outline shape, and the names of named places.
- Stretched: people and houses are bigger than life. People are drawn 1.75 times normal size, trees about a quarter smaller than before, and small buildings grow by up to 2.4 times (big ones 1.2 to 1.45) until they nearly touch a neighbour or a street. The other true-scale looks are not stretched.
- Folded: the 16.8 km square is drawn in to 7.2 km. Nothing changes order, but the forest between places is much narrower than it really is.
- Invented: every stall, fire and conversation, all the people, the names of unnamed cabins, and most interiors. How busy a business looks is a guess, not its opening hours.

## Buildings people would recognise

Shapes, colours and materials were worked out from public photographs and descriptions, simplified, and never copied into the app. Floor plans are not real.

| Place | Outside | Inside |
| --- | --- | --- |
| Timberline Lodge | From photographs | Great six-sided chimney, timber posts and leather settles, from photographs |
| Silcox Hut | From photographs | Long table and curtained bunks, from the lodge's description and photographs |
| Huckleberry Inn | From photographs | Long café counter and log beds, from photographs |
| Mt. Hood Cultural Center & Museum | From photographs | Fire lookout and old skis, from photographs |
| Government Camp Post Office | From photographs | Guess |
| Mt. Hood Brewing | Guess | From photographs |
| Cloud Cap Inn | From an 1889 photograph | Guess |
| Everywhere else, including Meadows, Charlie's and Glacier Haus | Guess on a real footprint | Guess |

Looked at: [Timberline Lodge](https://en.wikipedia.org/wiki/Timberline_Lodge), [its main lobby](https://timberlinelodge.com/things-to-do/art-tour/main-lobby/), [its landmark papers](https://npgallery.nps.gov/NRHP/GetAsset/NHLS/73001572_text), [an architect's visit](https://sworegonarchitect.blogspot.com/2011/09/timberline-lodge.html), [Silcox Hut](https://timberlinelodge.com/stay/silcox-hut), [Cloud Cap Inn](https://en.wikipedia.org/wiki/Cloud_Cap_Inn), [Government Camp](https://en.wikipedia.org/wiki/Government_Camp,_Oregon), [the museum](https://mthoodmuseum.org/), [Huckleberry Inn](https://www.huckleberry-inn.com/), [Mt. Hood Brewing](https://www.mthoodbrewing.com/).

## How people are drawn

Three styles, under the time and weather panel. **Blocks** (the default) are square and, in the crowd, have no faces; characters you make keep two small eyes. **Paper cutouts** is an experiment: flat card figures with a dark cut edge that always turn to face the camera, so they rock and hop instead of bending. **Rounded** is the earlier style.

## Animals

`wild.js` keeps 31 groups: six flocks of ravens, Canada jays, a bald eagle, two elk herds, deer, snowshoe hares, foxes, coyotes, squirrels and (not in winter) a bear. The species live on the real Mt Hood; the groups, their numbers and their names are invented. Like the people they are worked out from the clock, so everybody sees the same ravens. Tap a group and it bolts. The panel's Animals buttons find them.

## Memory

Only one place is ever loaded. Going into a game or a town puts the mountain away (`park()` in `app.js`) and coming back
builds it again behind the clouds, a slice at a time (`World.grow` and `wake`), so the page never freezes for long. Shapes
and pictures are dropped from the page once the graphics card has them, the number of dots drawn is capped however big the
screen is, and if the browser takes the graphics away the mountain is rebuilt. `tools/test_memory.cjs` holds it to a budget.

## Two games

Both are in the Play tray, load only when opened, and arrive through the same clouds.

- **Govy 500** is invented: three courses on real Government Camp streets and one highway drive from Welches past Meadows to Hood River. The highway follows the real road's line, much shortened, with some bends added.
- **Top to Bottom** uses real terrain (25 m), runs and lifts. Jumps and rails sit in the real terrain parks but their positions are invented. Speeds and physics are arcade ones, avalanches and crevasses are left out, and none of it is a guide to skiing the real mountain.

## Other places

`tools/bake_place.py` turns an OpenStreetMap extract and elevation tiles into one file per town. Footprints, streets, bridges, tracks, water, mapped trees and names are real. Heights are real where mapped and guessed elsewhere. Colours, people, traffic and boats are made up; where everybody is comes from the clock, as on the mountain. Weather is the forecast for that town. Characters you make turn up in the streets for the day, but you can't go indoors there yet.

## Weather

Forecasts come from the National Weather Service for four heights: Government Camp, Meadows, Timberline and high on the mountain. The view gets the weather for its own height, so rain in the village can be snow at the lodge. The page asks for the live forecast; where it may not call out it uses the copy in `weather.js`, which lasts about a week. Refresh that copy with `node tools/bake_weather.cjs`. Snow depth is the last reading from the SNOTEL station just below Timberline.

## Putting a version back

"Compare versions" in the panel switches the look back (texture, people, animals), and "Flip between two versions" leaves a small switch on screen while you wander.

## Getting about, and staying quick

The four detailed looks open close in, zoom out to the whole mountain, and have a trail map you can tap, drag, unfold or fold away. Red specks are people, green dots are trains.

- Forest near the camera is split into 300 m blocks, each drawn at its own level of detail and skipped when off screen. Buildings, streets and lifts are cut into 700 m squares the same way.
- People and parked cars are only drawn near the view, with simpler shapes until you zoom right in. Far out, a person is one box and casts no shadow.
- The cosy look's ground is flat triangles 40 or 80 m across, and each tile keeps one mesh at every zoom. Trees grow and thin out by distance in the shader, and window frames dissolve with distance, so nothing swaps in view. `test_zoom.cjs` steps through the whole zoom and fails if any step changes far more than its neighbours; the version before this one fails it.
- Against that version, software-rendered: the world builds about a third faster, town views draw about 14% faster, Timberline Lodge about the same, and the whole mountain about 8% slower. Nobody has timed any of it on a real phone yet.
- Shade under trees and around houses is baked into the ground, so it costs nothing per frame.

## How many people?

The true-scale look puts one party on each mapped parking stall (2.3 people a car on average, an assumption), then fills the stalls by day of week, season, weather and hour. Because car parks cap the crowd, the mapped area is a useful check: at full size the Meadows lots come out at 3,953 stalls against 3,526 reported. Tiny Hood itself is folded, which shrinks the car parks to about 3,050 stalls overall, so its crowds are smaller than the real ones.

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

Data: © OpenStreetMap contributors (ODbL); elevation from AWS Terrain Tiles (USGS and partners); land cover © ESA WorldCover project 2021, contains modified Copernicus Sentinel data (CC BY 4.0); weather from the National Weather Service (public domain), snow depth from USDA NRCS SNOTEL, older saved weather from Open-Meteo (CC BY 4.0). three.js r160 is vendored under its MIT licence. All residents and businesses are invented.
