import { Vector4, type PerspectiveCamera } from "three";
import { ramp, type V3, type View } from "./space.ts";
export interface Label { text: string; sub?: string; at: () => V3; from: number; to: number; rank: number; soft?: boolean; here?: boolean; when?: () => boolean; name?: () => string }
const host = document.querySelector<HTMLElement>("#labels")!;
const pool = new Map<Label, { el: HTMLElement; w: number; h: number; text: string; on: number }>();
const p = new Vector4();
const keepOut = ["#caption", "#travel", "#ruler", "#frame b", "#time-ruler", "#map"].map((s) => document.querySelector<HTMLElement>(s)!);
/** Projects labels, keeps the important ones where they would collide, and fades the rest. */
export function labels(list: Label[], v: View, camera: PerspectiveCamera, W: number, H: number) {
  const taken: [number, number, number, number][] = [];
  for (const el of keepOut) { const r = el.getBoundingClientRect(); if (r.width) taken.push([r.left - 4, r.top - 4, r.right + 4, r.bottom + 4]); }
  const r0 = keepOut[2].getBoundingClientRect(), rulerLeft = r0.width ? r0.left : W;
  const live = list.filter((l) => v.t > l.from - 0.2 && v.t < l.to + 0.2 && (!l.when || l.when())).sort((a, b) => a.rank - b.rank);
  const seen = new Set(live);
  for (const [l, e] of pool) if (!seen.has(l) && e.on !== 0) { e.on = 0; e.el.style.opacity = "0"; }
  for (const l of live) {
    const text = l.name?.() ?? l.text;
    let e = pool.get(l);
    if (!e || e.text !== text) {
      e?.el.remove();
      const el = document.createElement("div");
      el.className = l.here ? "here" : l.soft ? "soft" : "";
      el.append(text);
      if (l.sub) { const s = document.createElement("small"); s.textContent = l.sub; el.append(s); }
      host.append(el);
      e = { el, w: el.offsetWidth, h: el.offsetHeight, text, on: 0 };
      pool.set(l, e);
    }
    const a = l.at();
    p.set((a[0] - v.camera[0]) / v.d, (a[1] - v.camera[1]) / v.d, (a[2] - v.camera[2]) / v.d, 1).applyMatrix4(camera.matrixWorldInverse);
    const front = p.z < 0;
    p.applyMatrix4(camera.projectionMatrix);
    const sx = (p.x / p.w + 1) * W / 2, sy = (1 - p.y / p.w) * H / 2;
    const y = sy - e.h / 2, blocked = (x: number) => x < 4 || x + e!.w > W - 4 || y < 58 || y > H - 40 || taken.some((q) => x - 5 < q[2] && x + e!.w + 5 > q[0] && y - 2 < q[3] && y + e!.h + 2 > q[1]);
    let x = l.soft ? sx - e.w / 2 : sx + (l.here ? 13 : 10), hide = blocked(x);
    const other = Math.min(sx - e.w - 14, rulerLeft - e.w - 12); // the other side, clear of the ruler
    if (hide && !l.soft && !l.here && sx - other < e.w + 70 && !blocked(other)) { x = other; hide = false; }
    let a1 = ramp(l.from - 0.2, l.from + 0.1, v.t) * (1 - ramp(l.to - 0.1, l.to + 0.2, v.t));
    if (!front || hide) a1 = 0;
    else taken.push([x - 5, y - 2, x + e.w + 5, y + e.h + 2]);
    a1 = Math.round(a1 * 20) / 20;
    if (a1) e.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    if (a1 !== e.on) { e.on = a1; e.el.style.opacity = String(a1); }
  }
}
