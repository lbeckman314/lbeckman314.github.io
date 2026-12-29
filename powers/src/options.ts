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
  place: { name: "Start from", values: { timberline: "Mount Hood", canyon: "Grand Canyon", pad39a: "Cape Canaveral" },
    help: { timberline: "Timberline Lodge, Oregon.", canyon: "Phantom Ranch, Arizona.", pad39a: "Launch Complex 39A, Florida." } },
} as const;
export type Name = keyof typeof OPTIONS;
export type State = Record<Name, string>;
export const DEFAULTS: State = { look: "photo", guide: "ruler", travel: "free", galaxy: "both", earth: "marble", place: "timberline" };

export function parseHash(hash: string): { state: State; at?: number } {
  const state = { ...DEFAULTS };
  let at: number | undefined;
  for (const word of hash.replace(/^#/, "").split("-")) {
    for (const k of Object.keys(OPTIONS) as Name[]) if (word in OPTIONS[k].values) state[k] = word;
    const m = /^at(\d{2,3})$/.exec(word);
    if (m) at = +m[1] / 10;
  }
  return { state, at };
}
export function toHash(state: State, at: number) {
  const words = (Object.keys(OPTIONS) as Name[]).filter((k) => state[k] !== DEFAULTS[k]).map((k) => state[k]);
  return [...words, `at${Math.round(at * 10).toString().padStart(2, "0")}`].join("-");
}
