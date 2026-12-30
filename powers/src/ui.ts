import { DEFAULTS, OPTIONS, type Name, type State } from "./options.ts";
import { SOURCES } from "./sources.ts";
import type { Caption } from "./moments.ts";
import { MAX_T, MIN_T, describe, type Stop } from "./stops.ts";
const $ = <E extends HTMLElement>(s: string) => document.querySelector<E>(s)!;
interface Hooks { go(t: number): void; nudge(dir: number): void; play(): number; step(dir: number): void; run(): boolean; toLight(): void; changed(n: Name): void | Promise<void> }
const SUP: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
const power = (n: number) => "10" + String(n).replace(/\d/g, (d) => SUP[d]);

export function makeUI(state: State, hooks: Hooks) {
  let stops: Stop[] = [], shown = -1, box = 0;
  const ruler = $("#ruler"), versions = $("#versions"), sources = $("#sources"), play = $<HTMLButtonElement>("#play"), square = $("#frame");

  // --- ruler
  const top = (t: number) => (1 - (t - MIN_T) / (MAX_T - MIN_T)) * 100;
  ruler.innerHTML = `<div class="track">${Array.from({ length: 25 }, (_, i) => i + 3).map((n) => `<i style="top:${top(n)}%" class="${n % 3 ? "" : "major"}">${n % 3 ? "" : power(n)}</i>`).join("")}<b></b></div>`;
  const track = ruler.querySelector<HTMLElement>(".track")!, thumb = ruler.querySelector<HTMLElement>("b")!;
  const pick = (e: PointerEvent) => { const r = track.getBoundingClientRect(); hooks.go(MIN_T + (1 - (e.clientY - r.top) / r.height) * (MAX_T - MIN_T)); playing(false); };
  ruler.addEventListener("pointerdown", (e) => { ruler.setPointerCapture(e.pointerId); pick(e); });
  ruler.addEventListener("pointermove", (e) => { if (ruler.hasPointerCapture(e.pointerId)) pick(e); });
  ruler.addEventListener("keydown", (e) => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); hooks.nudge(d); } });
  ruler.ariaValueMin = String(MIN_T); ruler.ariaValueMax = String(MAX_T);

  // --- versions
  versions.innerHTML = `<h2>Versions</h2><p>Switch any part while you travel. The address keeps your choices.</p>` + (Object.keys(OPTIONS) as Name[]).map((k) =>
    `<fieldset><legend>${OPTIONS[k].name}</legend><div>${Object.entries(OPTIONS[k].values).map(([v, n]) => `<label><input type="radio" name="${k}" id="${k}-${v}" value="${v}"><span>${n}</span></label>`).join("")}</div><p id="help-${k}"></p></fieldset>`).join("");
  const sync = () => {
    for (const k of Object.keys(OPTIONS) as Name[]) {
      $<HTMLInputElement>(`#${k}-${state[k]}`).checked = true;
      $(`#help-${k}`).textContent = (OPTIONS[k].help as Record<string, string>)[state[k]];
      document.documentElement.dataset[k] = state[k];
    }
    const on = state.time === "on";
    $("#toggle-time").ariaPressed = String(on);
    $("#in").textContent = on ? "Earlier" : "Closer"; $("#out").textContent = on ? "Later" : "Farther"; $("#play").textContent = on ? "Play" : "Fly out";
  };
  const set = (k: Name, v: string) => { if (state[k] === v) return; state[k] = v; sync(); void hooks.changed(k); };
  versions.addEventListener("change", (e) => { const i = e.target as HTMLInputElement; set(i.name as Name, i.value); });
  sync();
  const timeButton = $("#toggle-time");
  timeButton.addEventListener("click", () => { closePanels(); set("time", state.time === "on" ? "off" : "on"); });
  $("#to-light").addEventListener("click", () => hooks.toLight());
  const inTime = () => state.time === "on";

  // --- sources
  sources.innerHTML = `<h2>Sources</h2><p>Everything here is public data. Positions of planets, the Moon and satellites are computed for the moment you are looking.</p>
    <dl>${SOURCES.map((s) => `<dt><a href="${s.url}" target="_blank" rel="noopener">${s.name}</a></dt><dd>${s.use}</dd>`).join("")}</dl>
    <h3>What is not exact</h3><ul><li>Beyond the Local Group, distance comes from redshift, so galaxies in clusters smear into streaks that point at us.</li><li>Distances past a few billion light-years are where things are now, not when their light left.</li><li>Earth is drawn as a sphere. Planets and spacecraft are dots, far larger than life.</li><li>Satellite orbits were saved on 29 December 2026 and drift from the truth as they age.</li></ul>`;
  const panel = (b: string, el: HTMLElement) => {
    const btn = $(b);
    btn.addEventListener("click", () => { const open = !!el.hidden; closePanels(); el.hidden = !open; btn.ariaExpanded = String(open); document.body.classList.toggle("panel", open); });
  };
  const closePanels = () => { versions.hidden = sources.hidden = true; $("#open-versions").ariaExpanded = $("#open-sources").ariaExpanded = "false"; document.body.classList.remove("panel"); };
  panel("#open-versions", versions); panel("#open-sources", sources);
  addEventListener("keydown", (e) => { if (e.key === "Escape") closePanels(); });

  // --- travel
  const running = (on: boolean) => { if (inTime()) play.textContent = on ? "Pause" : "Play"; };
  const playing = (on: boolean, dir = 1) => { if (inTime()) return; play.textContent = on ? "Pause" : dir < 0 ? "Fly in" : "Fly out"; };
  let nearEnd = false, told: Caption | null = null, said = "";
  const togglePlay = () => { if (inTime()) return running(hooks.run()); const d = hooks.play(); playing(!!d, nearEnd ? -1 : 1); };
  play.addEventListener("click", togglePlay);
  $("#in").addEventListener("click", () => { if (inTime()) return hooks.step(1); hooks.nudge(-1); playing(false); });
  $("#out").addEventListener("click", () => { if (inTime()) return hooks.step(-1); hooks.nudge(1); playing(false); });

  const words = { measured: "Measured", inferred: "Inferred", modelled: "Modelled", empty: "Unknown" };
  return {
    playing, running, togglePlay, closePanels,
    /** Time mode's caption, or null to go back to the stop's own. */
    say(c: Caption | null) { told = c; },
    setStops(s: Stop[]) { stops = s; shown = -1; },
    apply(next: State) { for (const k of Object.keys(DEFAULTS) as Name[]) set(k, next[k]); },
    failed(name: string) { const l = $("#loading"); l.hidden = false; l.textContent = `The ${name} data did not load. Reload to try again.`; },
    frame(t: number, i: number, height: number, H: number) {
      const s = stops[i];
      const c: Caption = told ?? s, key = c.title + c.text;
      if (i !== shown || key !== said) {
        shown = i; said = key;
        $("#where").textContent = c.title; $("#what").textContent = c.text;
        const e = $("#evidence"); e.dataset.kind = c.evidence; e.textContent = `${words[c.evidence]}. ${c.note}.`;
        $("#to-light").hidden = !c.light;
      }
      const d = describe(height), line = `${d} from top to bottom`;
      const el = $("#scale"); if (el.dataset.v !== line) { el.dataset.v = line; el.textContent = line; }
      thumb.style.top = `${top(t)}%`;
      ruler.ariaValueNow = t.toFixed(1); ruler.ariaValueText = `${s.title}, ${d}`;
      const end = t > MAX_T - 0.3;
      if (end !== nearEnd) { nearEnd = end; if (play.textContent !== "Pause") playing(false, end ? -1 : 1); }
      if (state.guide === "square") {
        // The largest power of ten whose square fits in the view.
        const n = Math.floor(Math.log10(height * 0.92 * Math.min(1, innerWidth / H))), size = (10 ** n / height) * H;
        square.style.width = square.style.height = `${size}px`;
        if (n !== box) { box = n; square.firstElementChild!.textContent = `${power(n)} metres`; }
      }
    },
  };
}
