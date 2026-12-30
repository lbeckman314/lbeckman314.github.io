// The versions to compare. State lives in the URL hash as plain words
// (#chart-square-model-at205), so any combination is a link.
export const OPTIONS = {
  look: { name: "Look", values: { photo: "Photograph", chart: "Star chart", evidence: "Evidence" },
    help: { photo: "Colours as measured or photographed.", chart: "Ink on paper, like a printed atlas.", evidence: "Coloured by how we know: measured, inferred or modelled." } },
  guide: { name: "Sense of scale", values: { ruler: "Ruler", square: "Square", quiet: "Quiet" },
    help: { ruler: "A ruler of powers of ten you can drag.", square: "A ten-times square, as in the 1977 film.", quiet: "Only the caption." } },
  travel: { name: "Travel", values: { free: "Free", steps: "Steps", drift: "Drift" },
    help: { free: "Stop anywhere.", steps: "Settle on the nearest stop.", drift: "Keeps flying until you touch it." } },
  galaxy: { name: "Milky Way", values: { stars: "Stars only", model: "Model only", both: "Both" },
    help: { stars: "Only stars Gaia has measured, gaps included.", model: "Only the fitted disc, bar and arms.", both: "Measured stars inside the modelled disc." } },
  earth: { name: "Earth", values: { marble: "Blue Marble", today: "One day" },
    help: { marble: "Cloud-free composite, NASA 2004.", today: "One day of cloud from NOAA-20, 21 June 2026." } },
  time: { name: "Time", values: { off: "Off", on: "On" },
    help: { off: "Everything as it is now.", on: "Adds the timeline. Same as the Time button." } },
  dial: { name: "Timeline", values: { rulers: "Two rulers", map: "Map", cards: "Moments" },
    help: { rulers: "One ruler for scale, one for time.", map: "Time across, scale up. Drag the point anywhere. The curve is where light from then comes from.", cards: "No ruler. Step from one moment to the next." } },
  steer: { name: "Scale when time plays", values: { tour: "Tour", follow: "Follow light", stay: "Stay" },
    help: { tour: "Visits the scale of each moment.", follow: "Keeps the shell of arriving light in view, by hand too.", stay: "Leaves the scale to you." } },
  place: { name: "Start from", values: { timberline: "Mount Hood", canyon: "Grand Canyon", pad39a: "Cape Canaveral" },
    help: { timberline: "Timberline Lodge, Oregon.", canyon: "Phantom Ranch, Arizona.", pad39a: "Launch Complex 39A, Florida." } },
} as const;
export type Name = keyof typeof OPTIONS;
export type State = Record<Name, string>;
export const DEFAULTS: State = { look: "photo", guide: "ruler", travel: "free", galaxy: "both", earth: "marble", time: "off", dial: "rulers", steer: "tour", place: "timberline" };

export function parseHash(hash: string): { state: State; at?: number; then?: number } {
  const state = { ...DEFAULTS };
  let at: number | undefined, then: number | undefined;
  for (const word of hash.replace(/^#/, "").split("-")) {
    for (const k of Object.keys(OPTIONS) as Name[]) if (word in OPTIONS[k].values) state[k] = word;
    const m = /^at(\d{2,3})$/.exec(word);
    if (m) at = +m[1] / 10;
    const w = /^then(\d{1,4})$/.exec(word);
    if (w) { then = Math.min(1, +w[1] / 1000); state.time = "on"; }
  }
  return { state, at, then };
}
export function toHash(state: State, at: number, then: number) {
  const words = (Object.keys(OPTIONS) as Name[]).filter((k) => k !== "time" && state[k] !== DEFAULTS[k]).map((k) => state[k]);
  return [...words, `at${Math.round(at * 10).toString().padStart(2, "0")}`, ...(state.time === "on" ? [`then${Math.round(then * 1000)}`] : [])].join("-");
}
