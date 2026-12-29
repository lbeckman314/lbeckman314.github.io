import counts from "./counts.json" with { type: "json" };
const n = (v: number) => v.toLocaleString("en-US");
export type Evidence = "measured" | "inferred" | "modelled" | "empty";
export interface Stop { at: number; title: string; text: string; evidence: Evidence; note: string }
// `at` is log10 of the view distance in metres. A stop's caption holds until
// halfway to the next one.
export const stopsFor = (place: string, region: string, galaxy: string): Stop[] => [
  { at: 2.8, title: place, text: `${region}. Each pixel of this aerial photograph covers one or two metres of ground.`, evidence: "measured", note: "USGS aerial imagery over surveyed terrain" },
  { at: 4.2, title: region, text: "The ground is in true proportion. Nothing has been made taller.", evidence: "measured", note: "USGS aerial imagery over surveyed terrain" },
  { at: 6.1, title: "The curve of the Earth", text: "Aerial photographs give way to satellite images. The International Space Station orbits about 400 km up, lower than this view.", evidence: "measured", note: "NASA Blue Marble" },
  { at: 7.35, title: "Earth", text: "Lit as it is at this minute. If it is night here, the lights are cities.", evidence: "measured", note: "NASA Blue Marble and Black Marble" },
  { at: 7.95, title: "Satellites", text: `${n(counts.satellites)} active satellites. Most hug the Earth. The thin ring turns at the same rate as the ground, which is why TV dishes can stay still.`, evidence: "measured", note: "Orbits from CelesTrak, positions computed for this minute" },
  { at: 9.05, title: "The Moon", text: "The farthest anyone has travelled. Light covers the gap in 1.3 seconds.", evidence: "measured", note: "Position computed for this minute" },
  { at: 12.02, title: "The inner planets", text: "The planets have shrunk to nothing, so they are marked with dots. The haze past Mars is the asteroid belt.", evidence: "measured", note: `${n(counts.asteroids)} asteroids from NASA JPL` },
  { at: 13.2, title: "The solar system", text: "Neptune takes 165 years to go round once. It has finished one lap since we discovered it.", evidence: "measured", note: "Planet positions computed for today" },
  { at: 14.0, title: "The farthest spacecraft", text: "Voyager 1 left in 1977. It is the most distant thing people have made.", evidence: "measured", note: "Spacecraft positions from NASA JPL Horizons" },
  { at: 15.6, title: "Almost nothing", text: "A shell of comets, the Oort cloud, probably fills this space. Nobody has seen it, so nothing is drawn.", evidence: "empty", note: "No observations to show" },
  { at: 17.3, title: "The nearest stars", text: "Proxima Centauri is 4.2 light-years away. Voyager 1 would need over 70,000 years to cover that distance.", evidence: "measured", note: "Distances from parallax" },
  { at: 18.6, title: "The neighbourhood", text: `Green rings are the ${n(counts.hosts)} stars known to have planets. Most are close because close ones are easier to find.`, evidence: "measured", note: "HYG catalogue and NASA Exoplanet Archive" },
  { at: 19.9, title: "As far as Gaia measures well", text: `${n(counts.gaia)} bright stars, a random sample from ESA's Gaia. The cloud is centred on us because we are the ones looking, and its gaps are dust.`, evidence: "measured", note: "Parallax good to 20%" },
  galaxy === "stars"
    ? { at: 21.25, title: "The Milky Way", text: "This is only what has been measured. The rest of the galaxy is out there, too far away or too deep in dust for Gaia to place. Pink dots are star nurseries, gold dots are globular clusters.", evidence: "measured", note: "Gaia, radio parallaxes and globular clusters" }
    : { at: 21.25, title: "The Milky Way", text: "Nobody has seen our galaxy from outside. The arms are a best fit to about 200 measured star nurseries. The far side is mostly a guess.", evidence: "modelled", note: "Arms fitted by Reid and others, 2019" },
  { at: 22.75, title: "The Local Group", text: "Andromeda is the only other large galaxy here. The rest are dwarfs.", evidence: "measured", note: "Distances measured galaxy by galaxy" },
  { at: 24.6, title: "The cosmic web", text: "Each dot is a galaxy. They gather in walls and threads round emptier space. The empty band is where the Milky Way's dust blocks our view.", evidence: "inferred", note: "2MASS Redshift Survey, distance from redshift" },
  { at: 25.7, title: "The surveyed universe", text: "The wedges are where the Sloan survey pointed its telescope. The gaps are unmapped, not empty.", evidence: "inferred", note: `${n(counts.sdss)} galaxies, a sample from SDSS` },
  { at: 26.95, title: "The edge of what we can see", text: "The oldest light we can see, from 380,000 years after the Big Bang. The universe goes on beyond it, but light from there has not reached us.", evidence: "measured", note: "Cosmic microwave background, ESA Planck" },
];
export const MIN_T = 2.55, MAX_T = 27.05;
export function currentStop(stops: Stop[], t: number) {
  let i = 0;
  while (i < stops.length - 1 && t > (stops[i].at + stops[i + 1].at) / 2) i++;
  return i;
}

/** The height of the view in words. */
export function describe(metres: number): string {
  const r = (v: number) => { const p = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); return Math.round(v / p) * p; };
  const f = (v: number, u: string) => {
    const [w, k] = v >= 0.995e9 ? [r(v / 1e9 * 10) / 10, " billion"] : v >= 0.995e6 ? [r(v / 1e6 * 10) / 10, " million"] : [v < 9.95 ? Math.round(v * 10) / 10 : r(v), ""];
    return `${w.toLocaleString("en-US")}${k} ${u}`;
  };
  if (metres < 1000) return f(metres, "metres");
  if (metres < 5e9) return f(metres / 1000, "km");
  if (metres < 4e15) return f(metres / 1.495978707e11, "times the Earth–Sun distance");
  return f(metres / 9.4607304725808e15, "light-years");
}
