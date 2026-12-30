import counts from "./counts.json" with { type: "json" };
import { LY, PC, band } from "./space.ts";
import type { Evidence } from "./stops.ts";
import { agoAt, comoving, lightReach, lookback, sinceAt, when, xOfAgo, xOfSince } from "./time.ts";
const n = (v: number) => v.toLocaleString("en-US");

export interface Tally { satellites(year: number): number; planets(year: number): number }
export interface Caption { title: string; text: string; evidence: Evidence; note: string; light?: boolean }
/** x is the time, at the scale (as in stops). `tour` moments steer the scale during Play. */
export interface Moment extends Caption { x: number; at: number; tour: boolean }

export function momentsFor(thisYear: number, tally: Tally): Moment[] {
  const year = (y: number) => xOfAgo(thisYear - y);
  const m = (x: number, at: number, title: string, text: string, evidence: Evidence, note: string, tour = true): Moment => ({ x, at, title, text, evidence, note, tour });
  const orbits = "Launch dates, heights and tilts from CelesTrak. Where each one sits on its orbit is made up";
  return [
    m(0, 7.95, "Now", `${n(tally.satellites(thisYear))} satellites are in orbit, working or not. In 1957 there were none.`, "measured", "Launches and re-entries from CelesTrak"),
    m(year(2019.42), 7.95, "2019: the satellite boom", `The first big batch of Starlink satellites goes up. ${n(tally.satellites(2019.38))} satellites were in orbit before it. The number has roughly quadrupled since.`, "inferred", orbits),
    m(year(1995.95), 18.6, "1995: a planet round a sun like ours", "51 Pegasi b is announced, 50 light-years away. Three planets were already known, round a dead star.", "measured", "NASA Exoplanet Archive", false),
    m(year(1957.9), 7.7, "1957: Sputnik", "Two satellites, Sputnik 1 and 2, are the only things people have in orbit.", "inferred", orbits),
    m(xOfAgo(444), 19.0, "The Pleiades, as they were", "Light now reaching us from the Pleiades set out about 440 years ago, before anyone had pointed a telescope at them.", "measured", "Distances from parallax"),
    m(xOfAgo(lightYears(8275 * PC)), 21.2, "27,000 years ago", "Light from the centre of our galaxy left during the last ice age.", "measured", "Distance from the GRAVITY Collaboration, 2021"),
    m(xOfAgo(2.51e6), 22.87, "2.5 million years ago", "Light from Andromeda left when our ancestors were starting to make stone tools. It is about the farthest thing you can see without a telescope.", "measured", "Distance measured directly"),
    m(xOfAgo(54e6), 24.25, "54 million years ago", "The bright shell passes through the Virgo Cluster. Its light left some 12 million years after the dinosaurs died out.", "inferred", "2MASS Redshift Survey"),
    m(xOfAgo(4.57e9), 26.15, "4.6 billion years ago", "The Sun and its planets form. Light that left distant galaxies then is only arriving now.", "inferred", "Age of the oldest meteorites, and galaxies from SDSS"),
    m(xOfAgo(lookback(2.2)), 26.55, "10.7 billion years ago", "Quasars, giant black holes swallowing gas, are near their most common. Stars are forming faster than they ever will again.", "inferred", "Quasars from SDSS"),
    m(xOfAgo(lookback(14.18)), 26.75, "The first galaxies we know", "JADES-GS-z14-0 shone about 290 million years after the Big Bang. The Webb telescope found it in 2024.", "measured", "Redshift 14.18, confirmed by Webb and ALMA"),
    m(xOfSince(3.8e5), 26.95, "380,000 years after the Big Bang", "The fog clears. The universe cools enough for atoms to form and light travels freely for the first time. We cannot see anything earlier.", "measured", "Cosmic microwave background, ESA Planck"),
    m(xOfSince(3.6 / 525960), 26.95, "A few minutes after the Big Bang", "The first atomic nuclei form, mostly hydrogen and helium. No light from then can reach us, but that mix is still what we find in old gas.", "inferred", "From the amounts of helium and deuterium seen today"),
    m(1, 26.95, "One second", "Neutrinos break free. They should still be all around us, but nobody has caught one from then. Before this we rely more and more on theory.", "modelled", "Standard Big Bang model"),
  ].sort((a, b) => a.x - b.x);
}
const lightYears = (metres: number) => metres / LY;

export const nearest = (ms: Moment[], x: number, t: number) => ms.find((m) => Math.abs(m.x - x) < 0.007 && Math.abs(m.at - t) < 0.9);
/** Scale during Play: glides between the tour's moments and rests at each. */
export function tourScale(ms: Moment[], x: number): number {
  const tour = ms.filter((m) => m.tour);
  const i = tour.findIndex((m) => m.x >= x);
  if (i <= 0) return tour[i < 0 ? tour.length - 1 : 0].at;
  const a = tour[i - 1], b = tour[i], k = (x - a.x) / (b.x - a.x), s = Math.min(1, Math.max(0, (k - 0.12) / 0.76));
  return a.at + (b.at - a.at) * s * s * (3 - 2 * s);
}
/** What to say at a time and scale nobody wrote a caption for. */
export function captionAt(x: number, t: number, thisYear: number, tally: Tally): Caption {
  const ago = agoAt(x), year = thisYear - ago, title = when(x, thisYear);
  if (t < 6.9) return { title, text: ago < 0.5 ? "The ground as last photographed." : "There is no view from space or the air of this place at that time to show. This is the recent ground.", evidence: "empty", note: "Imagery is from the last few years" };
  if (t < 9.3) {
    if (ago > 4.54e9) return { title, text: "The Earth had not formed. This is today’s Earth, for scale.", evidence: "empty", note: "The Earth is 4.54 billion years old" };
    if (year < 1957.76) return { title, text: "Nothing people had made was in orbit yet. The continents and city lights are today’s.", evidence: "measured", note: "Sputnik 1 went up on 4 October 1957" };
    return { title, text: `${n(tally.satellites(year))} satellites were in orbit, working or not.`, evidence: "inferred", note: "Launch dates, heights and tilts from CelesTrak. Where each one sits on its orbit is made up" };
  }
  const reach = lightReach(ago) / 10 ** t, since = sinceAt(x);
  if (t > 17.6 && t < 19.7 && year >= 1992) return { title, text: `${n(tally.planets(year))} of the ${n(counts.planets)} planets known today round other stars had been found.`, evidence: "measured", note: "NASA Exoplanet Archive" };
  if (since < 3e5) return { title, text: "The universe was a glowing fog. No light from then can reach us, so there is nothing to draw.", evidence: "empty", note: "The wall is the first light that got through, ESA Planck" };
  if (reach < 0.03) return { title, text: "Light that left then, and arrives now, comes from nearer than this view can show.", evidence: "empty", note: "Nothing to show at this scale", light: true };
  if (reach > 1.9) return { title, text: "Light that left then, and arrives now, comes from farther out than this view.", evidence: "empty", note: "Nothing to show at this scale", light: true };
  if (since < 9e8) return { title, text: "The ring marks light from then. These surveys have almost nothing this old, because such galaxies are so faint.", evidence: "empty", note: "The Webb telescope is starting to find them" };
  return { title, text: `The bright shell is everything here whose light left then and arrives now. It is ${distance(ago)}.`, evidence: t > 23 ? "inferred" : "measured", note: t > 23 ? "Time from redshift" : "Time from distance" };
}
function distance(ago: number) {
  const ly = lightReach(ago) / LY, f = (v: number) => v.toLocaleString("en-US", { maximumSignificantDigits: 2 });
  const s = ly > 1e9 ? `${f(ly / 1e9)} billion` : ly > 1e6 ? `${f(ly / 1e6)} million` : f(ly);
  return `${s} light-years away${ago > 1e9 ? " today, because space has stretched since" : ""}`;
}
/** Where there is something to show, for the map: [x from, x to, scale from, scale to, name]. */
export const REGIONS = (thisYear: number): [number, number, number, number, string][] => [
  [0, xOfAgo(thisYear - 1957.76), 6.9, 9.3, "Satellites"],
  [0, xOfAgo(thisYear - 1992), 17.6, 19.7, "Planets"],
];
/** The scale at which light from then fills the view. */
export const lightScale = (x: number) => Math.min(26.95, Math.max(7.95, Math.log10(Math.max(1, lightReach(agoAt(x)) * 2.7))));
export { band, comoving };
