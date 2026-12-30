import type { State } from "./options.ts";
import { REGIONS, lightScale, type Moment } from "./moments.ts";
import { MAX_T, MIN_T } from "./stops.ts";
import { when, xOfAgo, xOfSince } from "./time.ts";
const $ = <E extends HTMLElement>(s: string) => document.querySelector<E>(s)!;

/** The time ruler, the map of time against scale, and the row of moments. */
export function makeTimeUI(state: State, year: number, moments: Moment[], hooks: { set(x: number): void; both(x: number, t: number): void; step(dir: number): void }) {
  const ruler = $("#time-ruler"), map = $("#map"), dots = $("#dots");
  const left = (x: number) => (1 - x) * 100;
  const ticks: [number, string, string?][] = [
    [0, "Now"], [xOfAgo(year - 1957.76), "1957"], [xOfAgo(1000), "1,000 years", "wide"], [xOfAgo(1e6), "1 million", "wide"], [xOfAgo(1e9), "1 billion"], [xOfAgo(1e10), "10 billion", "wide"], [xOfSince(3.8e5), "First light", "wide"], [1, "Big Bang"],
  ];
  const minor = [2020, 2010, 2000, 1990, 1980, 1970, 1960].map((y) => xOfAgo(year - y)).concat([1e2, 1e4, 1e5, 1e7, 1e8].map(xOfAgo), [2e9, 3e9, 4e9, 5e9, 6e9, 7e9, 8e9, 9e9, 1.1e10, 1.2e10, 1.3e10].map(xOfAgo), [1e7, 1e3, 1].map(xOfSince));
  ruler.innerHTML = `<div class="track">${minor.map((x) => `<i style="left:${left(x)}%"></i>`).join("")}${ticks.map(([x, s, c]) => `<i class="major ${c ?? ""}" style="left:${left(x)}%"><span class="${x === 0 ? "end" : x === 1 ? "start" : ""}">${s}</span></i>`).join("")}${moments.map((m) => `<em style="left:${left(m.x)}%"></em>`).join("")}<b></b></div>`;
  const track = ruler.querySelector<HTMLElement>(".track")!, thumb = ruler.querySelector<HTMLElement>("b")!;
  const at = (e: PointerEvent) => { const r = track.getBoundingClientRect(); return Math.min(1, Math.max(0, 1 - (e.clientX - r.left) / r.width)); };
  const drag = (el: HTMLElement, f: (e: PointerEvent) => void) => {
    el.addEventListener("pointerdown", (e) => { el.setPointerCapture(e.pointerId); f(e); });
    el.addEventListener("pointermove", (e) => { if (el.hasPointerCapture(e.pointerId)) f(e); });
  };
  drag(ruler, (e) => hooks.set(at(e)));
  const keys = (e: KeyboardEvent) => { const d = { ArrowLeft: 1, ArrowDown: 1, ArrowRight: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); hooks.step(d); } };
  ruler.addEventListener("keydown", keys); map.addEventListener("keydown", keys);
  ruler.ariaValueMin = "0"; ruler.ariaValueMax = "100";

  // The map: time across, scale up. The curve is where light from then comes from.
  const Y = (t: number) => ((MAX_T - t) / (MAX_T - MIN_T)) * 100;
  const curve = Array.from({ length: 160 }, (_, i) => i / 159).map((x) => `${((1 - x) * 100).toFixed(2)},${Y(lightScale(x)).toFixed(2)}`).join(" ");
  map.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${REGIONS(year).map(([a, b, lo, hi]) => `<rect x="${(1 - b) * 100}" y="${Y(hi)}" width="${(b - a) * 100}" height="${Y(lo) - Y(hi)}"/>`).join("")}<polyline points="${curve}"/></svg>
    ${REGIONS(year).map(([, b, lo, hi, s]) => `<span style="right:calc(${b * 100}% + 6px);top:${Y((lo + hi) / 2)}%">${s}</span>`).join("")}
    ${moments.map((m) => `<em style="left:${left(m.x)}%;top:${Y(m.at)}%"></em>`).join("")}<span style="left:8px;bottom:4px;translate:0">Big Bang, ground level</span><span style="right:8px;bottom:4px;translate:0">Now</span><b></b>`;
  const here = map.querySelector<HTMLElement>("b")!;
  drag(map, (e) => { const r = map.getBoundingClientRect(); hooks.both(Math.min(1, Math.max(0, 1 - (e.clientX - r.left) / r.width)), MAX_T - ((e.clientY - r.top) / r.height) * (MAX_T - MIN_T)); });
  dots.innerHTML = [...moments].reverse().map(() => "<i></i>").join("");
  const pips = [...dots.children].reverse();
  let lit = -1;
  return (x: number, t: number) => {
    if (state.time === "off") return;
    if (state.dial === "rulers") { thumb.style.left = `${left(x)}%`; ruler.ariaValueNow = String(Math.round((1 - x) * 100)); ruler.ariaValueText = when(x, year); }
    else if (state.dial === "map") { here.style.left = `${left(x)}%`; here.style.top = `${Y(t)}%`; }
    else { const i = moments.reduce((a, m, k) => (Math.abs(m.x - x) < Math.abs(moments[a].x - x) ? k : a), 0); if (i !== lit) { pips[lit]?.classList.remove("on"); pips[i].classList.add("on"); lit = i; } }
  };
}
