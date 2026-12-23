// An expressive head. It turns to follow the pointer; drag to spin it, tap it
// for the next expression.
import {
  Mesh, PerspectiveCamera, Raycaster, Scene, Vector2, WebGLRenderer, type BufferAttribute,
} from "three";
import { buildHead, PART } from "./head";
import { beardStrength, headMaterial } from "./material";
import { EXPRESSION_NAMES, EXPRESSIONS, NEUTRAL, type Expression, type Face } from "./expressions";

export interface Avatar {
  express(name: Expression): void;
  setStyle(style: { cap?: boolean; beard?: number }): void;
  turn(yaw: number, pitch?: number): void;
  destroy(): void;
}

const KEYS = Object.keys(NEUTRAL) as (keyof Face)[];
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

export function createAvatar(
  canvas: HTMLCanvasElement,
  onChange?: (name: Expression) => void,
): Avatar {
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  const scene = new Scene();
  const camera = new PerspectiveCamera(26, 1, 1, 200);
  const shape = { cap: false, beard: 1 };
  const material = headMaterial();
  let built = buildHead(shape);
  const head = new Mesh(built.face, material);
  const still = new Mesh(built.rest, material);
  head.add(still);
  head.scale.setScalar(0.92);
  scene.add(head);
  for (const mesh of [head, still]) mesh.frustumCulled = false;

  // ------------------------------------------------------------- expressions

  let position: BufferAttribute;
  let rest: Float32Array;
  let brows: Float32Array;
  const track = () => {
    position = built.face.getAttribute("position") as BufferAttribute;
    rest = (position.array as Float32Array).slice();
    // Skin around the brows moves with them, fading out towards the eyes.
    const mask = built.face.getAttribute("mask");
    let sum = 0;
    let count = 0;
    for (let i = 0; i < mask.count; i++) {
      if (mask.getY(i) < 0.5) continue;
      sum += rest[i * 3 + 1];
      count++;
    }
    const line = sum / count;
    const part = built.face.getAttribute("part");
    brows = new Float32Array(mask.count);
    for (let i = 0; i < mask.count; i++) {
      const [x, y, z] = [Math.abs(rest[i * 3]), rest[i * 3 + 1], rest[i * 3 + 2]];
      if (part.getX(i) !== PART.skin || z < 0) continue;
      const dy = y - line;
      brows[i] = Math.exp(-((dy / (dy < 0 ? 0.95 : 1.8)) ** 2) - (Math.max(0, x - 4) / 1.8) ** 2);
    }
  };
  track();

  const now: Face = { ...NEUTRAL };
  const speed = Object.fromEntries(KEYS.map((k) => [k, 0])) as Face;
  let want: Face = { ...NEUTRAL };
  let current: Expression = "neutral";
  let settled = false;

  const express = (name: Expression) => {
    current = name;
    want = { ...NEUTRAL, ...EXPRESSIONS[name] };
    settled = false;
    onChange?.(name);
  };
  const next = () =>
    express(EXPRESSION_NAMES[(EXPRESSION_NAMES.indexOf(current) + 1) % EXPRESSION_NAMES.length]);

  const deform = (blinking: number) => {
    const live = position.array as Float32Array;
    const { blink, squint, open, lips, tongue } = built.morphs;
    const part = built.face.getAttribute("part").array;
    const aux = built.face.getAttribute("aux").array;
    const lid = (v: number) => clamp(v + (1 - v) * blinking, 0, 1);
    const shut = [lid(now.shutL), lid(now.shutR)];
    const joy = 0.72 * now.joy;
    const out = clamp(now.tongue, 0, 1);
    const teeth = clamp(now.teeth, 0, 1);
    for (let i = 0; i < brows.length; i++) {
      const x = i * 3;
      const y = x + 1;
      const z = x + 2;
      const side = rest[x] < 0 ? 0 : 1;
      const sign = side ? 1 : -1;
      const upper = shut[side] * (1 - joy) - 0.3 * now.wide * (1 - shut[side]);
      const lower = shut[side] * joy + 0.16 * now.squint * (1 - shut[side]);
      const corner = lips[i * 2];
      const width = lips[i * 2 + 1];
      for (let k = 0; k < 3; k++) {
        live[x + k] =
          rest[x + k] + blink[x + k] * upper + squint[x + k] * lower +
          open[x + k] * now.open + tongue[x + k] * out;
      }
      live[x] += rest[x] * (now.width - 1) * width + sign * 0.35 * corner * Math.max(0, now.curve);
      live[y] += corner * (0.75 * now.curve + 0.5 * now.skew * sign);
      live[z] += 0.75 * now.round * width - 0.25 * corner * Math.max(0, now.curve);
      if (brows[i]) {
        // Tilt pivots about the middle of each brow. The two sides blend
        // across the bridge of the nose.
        const along = clamp((Math.abs(rest[x]) - 1) / 4, 0, 1);
        const over = clamp(rest[x] / 3 + 0.5, 0, 1);
        const raise = now.browL + (now.browR - now.browL) * over * over * (3 - 2 * over);
        live[y] += brows[i] * (0.75 * raise + 1.1 * now.tilt * (0.5 - along));
        live[x] -= brows[i] * clamp(rest[x], -1, 1) * 0.3 * Math.abs(now.tilt) * (1 - along);
      }
      // Shut lids lie flat, so the eyeball sinks to stay behind them.
      if (part[i] === PART.eye) live[z] -= 0.9 * shut[side];
      // Tuck the teeth away behind the moustache.
      if (part[i] === PART.mouth && aux[x] === 1) live[y] += 1.5 * (1 - teeth);
    }
    position.needsUpdate = true;
    built.face.computeVertexNormals();
    material.uniforms.uFlush.value = clamp(now.flush, 0, 1);
  };

  /** Springs, so brows and mouth overshoot a touch. */
  const simulate = (dt: number) => {
    const stiffness = 210;
    const damping = calm.matches ? 2 * Math.sqrt(stiffness) : 19;
    let busy = 0;
    for (const key of KEYS) {
      speed[key] += ((want[key] - now[key]) * stiffness - speed[key] * damping) * dt;
      now[key] += speed[key] * dt;
      busy = Math.max(busy, Math.abs(speed[key]), Math.abs(want[key] - now[key]));
    }
    if (busy > 0.002) return;
    Object.assign(now, want);
    for (const key of KEYS) speed[key] = 0;
    settled = true;
  };

  // ------------------------------------------------------------------- input

  let yaw = 0;
  let pitch = 0;
  let spin = 0;
  let drag: { x: number; y: number; moved: number } | undefined;
  // Where the pointer is relative to the head, anywhere on the page.
  const attention = new Vector2();
  const lean = new Vector2();
  const gaze = new Vector2();
  const dart = new Vector2();
  const ray = new Raycaster();

  const over = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    const at = new Vector2(
      ((e.clientX - box.left) / box.width) * 2 - 1,
      1 - ((e.clientY - box.top) / box.height) * 2,
    );
    ray.setFromCamera(at, camera);
    head.updateMatrixWorld();
    return ray.intersectObject(head).length > 0;
  };
  const stop = new AbortController();
  const { signal } = stop;
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, moved: 0 };
  }, { signal });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag = { x: e.clientX, y: e.clientY, moved: drag.moved + Math.abs(dx) + Math.abs(dy) };
    if (drag.moved < 6) return;
    yaw += dx * 0.009;
    pitch = clamp(pitch + dy * 0.009, -0.9, 0.9);
    spin = calm.matches ? 0 : dx * 0.4;
  }, { signal });
  canvas.addEventListener("pointerup", (e) => {
    if (drag && drag.moved < 6 && over(e)) next();
    drag = undefined;
  }, { signal });
  canvas.addEventListener("pointercancel", () => (drag = undefined), { signal });
  canvas.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") yaw -= 0.16;
    else if (e.key === "ArrowRight") yaw += 0.16;
    else if (e.key === "Enter" || e.key === " ") next();
    else return;
    e.preventDefault();
  }, { signal });
  addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch" && !drag) return;
    const box = canvas.getBoundingClientRect();
    const reach = Math.max(box.height, 300);
    attention.set(
      Math.tanh((e.clientX - box.left - box.width / 2) / reach),
      Math.tanh((box.top + box.height / 2 - e.clientY) / reach),
    );
  }, { signal });
  document.documentElement.addEventListener("pointerleave", () => attention.set(0, 0), { signal });

  // -------------------------------------------------------------------- loop

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.set(0, 0, 64 / Math.min(1, camera.aspect));
    camera.updateProjectionMatrix();
  };

  let frame = 0;
  let last = 0;
  let clock = 0;
  let nextBlink = 2;
  let nextDart = 1.5;
  let blinked = 0;
  let dirty = true;
  const tick = (time: number) => {
    frame = requestAnimationFrame(tick);
    const dt = Math.min((time - (last || time)) / 1000, 0.05);
    last = time;
    clock += dt;
    const alive = calm.matches ? 0 : 1;

    if (!settled) {
      dirty = true;
      for (let left = dt; left > 0; left -= 1 / 240) simulate(Math.min(left, 1 / 240));
    }
    if (clock > nextBlink + 0.2) nextBlink = clock + 2 + Math.random() * 3.5;
    const t = (clock - nextBlink) / 0.2;
    const blinking = t > 0 && t < 1 ? Math.sin(t * Math.PI) * alive : 0;
    if (dirty || blinking !== blinked) deform(blinking);
    blinked = blinking;
    dirty = false;

    if (!drag) {
      yaw += spin * dt * 6;
      spin *= Math.exp(-3 * dt);
      // Drift back to face front once left alone.
      if (Math.abs(spin) < 0.05) {
        yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw)) * Math.exp(-0.7 * dt);
        pitch *= Math.exp(-1.2 * dt);
      }
      const front = Math.max(0, Math.cos(yaw)) * alive;
      const ease = 1 - Math.exp(-7 * dt);
      lean.x += (attention.x * 0.75 * front - lean.x) * ease;
      lean.y += (-attention.y * 0.45 * front - lean.y) * ease;
    }
    const hop = Math.abs(Math.sin(clock * 9)) * now.bounce * alive;
    head.position.y = -0.3 + hop * 0.5;
    head.rotation.set(
      pitch + lean.y + now.nod + (Math.sin(clock * 0.9) * 0.025 - hop * 0.05) * alive,
      yaw + lean.x + (Math.sin(clock * 0.6) * 0.05 + Math.sin(clock * 34) * 0.012 * now.shake) * alive,
      now.roll + Math.sin(clock * 0.75) * 0.02 * alive - lean.x * 0.12,
      "YXZ",
    );

    // Eyes lead the head, with small darts when there is nothing to watch.
    if (clock > nextDart) {
      nextDart = clock + 0.8 + Math.random() * 2.4;
      dart.set((Math.random() - 0.5) * 0.24, (Math.random() - 0.5) * 0.1).multiplyScalar(alive);
    }
    const quick = 1 - Math.exp(-16 * dt);
    const idle = attention.length() < 0.05 ? 1 : 0.25;
    gaze.x += (clamp(attention.x * 0.42 + dart.x * idle, -0.42, 0.42) - gaze.x) * quick;
    gaze.y += (clamp(attention.y * 0.3 + dart.y * idle, -0.28, 0.28) - gaze.y) * quick;
    material.uniforms.uLook.value.copy(gaze);
    renderer.render(scene, camera);
  };

  // Only run while on screen.
  const seen = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    last = 0;
    if (entry.isIntersecting) frame = requestAnimationFrame(tick);
  });
  const sized = new ResizeObserver(resize);
  resize();
  sized.observe(canvas);
  seen.observe(canvas);

  const dispose = () => {
    built.face.dispose();
    built.rest.dispose();
  };
  return {
    express,
    setStyle(style) {
      Object.assign(shape, style);
      dispose();
      built = buildHead(shape);
      head.geometry = built.face;
      still.geometry = built.rest;
      material.uniforms.uBeard.value = beardStrength(shape.beard);
      material.uniforms.uCap.value = +shape.cap;
      track();
      dirty = true;
    },
    turn(y, p = 0) {
      yaw = y;
      pitch = p;
      spin = 0;
    },
    destroy() {
      cancelAnimationFrame(frame);
      stop.abort();
      seen.disconnect();
      sized.disconnect();
      dispose();
      material.dispose();
      renderer.dispose();
    },
  };
}
