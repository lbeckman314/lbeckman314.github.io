// Grab-and-stretch toy: drag the head to pull it, let go and it springs back.
// Drag beside it (or right-drag, or use the arrow keys) to turn it.
import {
  Mesh, PerspectiveCamera, Plane, Raycaster, Scene, Triangle, Vector2, Vector3, WebGLRenderer,
  type BufferAttribute,
} from "three";
import { buildHead } from "./head";
import { beardStrength, headMaterial, LOOKS, outlineMaterial, type LookName } from "./looks";

export type Expression = "rest" | "grin" | "wink" | "tongue";

// How far each expression goes: open grin, one eye shut, tongue out.
const EXPRESSIONS: Record<Expression, [number, number, number]> = {
  rest: [0, 0, 0],
  grin: [1, 0, 0],
  wink: [0.45, 1, 0],
  tongue: [0.85, 0, 1],
};

interface Pull {
  weights: Float32Array;
  offset: Vector3;
  velocity: Vector3;
  held: boolean;
  /** Left where it was dropped because "hold" was on. */
  stuck: boolean;
}

export interface StretchFace {
  reset(): void;
  /** While on, pulls stay put when released. Turning it off lets them go. */
  setHold(on: boolean): void;
  /** Swap cap and beard. Drops any stretch in progress. */
  setStyle(style: { cap?: boolean; beard?: number }): void;
  /** Only looks with a mouth that opens (vinyl) do more than wink. */
  setExpression(name: Expression): void;
  /** Scripted pull, in head space. For demos and tests. */
  poke(at: [number, number, number], by: [number, number, number]): void;
  turn(yaw: number, pitch: number): void;
  destroy(): void;
}

const MAX_PULLS = 10;
const MAX_REACH = 16;

export function createStretchFace(canvas: HTMLCanvasElement, name: LookName): StretchFace {
  const look = LOOKS[name];
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: !look.scanlines });
  const scene = new Scene();
  const camera = new PerspectiveCamera(26, 1, 1, 200);
  const shape = { ...look.shape };
  const faceted = look.shading === "facet";
  let geometry = buildHead(shape, faceted);
  const material = headMaterial(look);
  const head = new Mesh(geometry, material);
  head.frustumCulled = false;
  head.position.y = -1.2 + (look.raise ?? 0);
  head.scale.setScalar(look.scale ?? 1);
  scene.add(head);
  if (look.outline) {
    const ink = new Mesh(geometry, outlineMaterial(look.outline));
    ink.frustumCulled = false;
    head.add(ink);
  }

  let position: BufferAttribute;
  let rest: Float32Array;
  let blink: Float32Array;
  let live: Float32Array;
  let grin: Float32Array | undefined;
  let tongue: Float32Array | undefined;
  const track = () => {
    position = geometry.getAttribute("position") as BufferAttribute;
    live = position.array as Float32Array;
    rest = live.slice();
    blink = geometry.getAttribute("blink").array as Float32Array;
    grin = geometry.getAttribute("grin")?.array as Float32Array | undefined;
    tongue = geometry.getAttribute("tongue")?.array as Float32Array | undefined;
  };
  track();

  let pulls: Pull[] = [];
  let hold = false;
  let wanted = EXPRESSIONS.rest;
  const mood = [0, 0, 0];
  let yaw = 0;
  let pitch = 0;
  let spinYaw = 0;
  let spinPitch = 0;
  let nextBlink = 2 + Math.random() * 3;
  const gaze = new Vector2();
  const pointer = new Vector2();
  // Where the pointer is relative to the head, anywhere on the page.
  const attention = new Vector2();
  const lean = new Vector2();

  const addPull = (at: Vector3, held: boolean) => {
    const weights = new Float32Array(rest.length / 3);
    const r2 = look.grab ** 2;
    for (let i = 0; i < weights.length; i++) {
      const d =
        (rest[i * 3] - at.x) ** 2 + (rest[i * 3 + 1] - at.y) ** 2 + (rest[i * 3 + 2] - at.z) ** 2;
      weights[i] = d < r2 ? (1 - d / r2) ** 2 : 0;
    }
    const pull: Pull = {
      weights, held, stuck: false, offset: new Vector3(), velocity: new Vector3(),
    };
    // Bound the work per frame, but never drop what's in someone's hand.
    if (pulls.length >= MAX_PULLS) {
      const oldest = pulls.findIndex((p) => !p.held);
      if (oldest >= 0) pulls.splice(oldest, 1);
    }
    pulls.push(pull);
    return pull;
  };

  // ------------------------------------------------------------------- input

  type Drag =
    | { kind: "pull"; pull: Pull; plane: Plane; from: Vector3 }
    | { kind: "turn"; x: number; y: number };
  const drags = new Map<number, Drag>();
  const ray = new Raycaster();
  const hitPoint = new Vector3();

  const aim = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    pointer.set(
      ((e.clientX - box.left) / box.width) * 2 - 1,
      1 - ((e.clientY - box.top) / box.height) * 2,
    );
    ray.setFromCamera(pointer, camera);
  };
  const findGrab = () => {
    head.updateMatrixWorld();
    geometry.computeBoundingSphere();
    return ray.intersectObject(head, false)[0];
  };

  const down = (e: PointerEvent) => {
    aim(e);
    canvas.setPointerCapture(e.pointerId);
    const hit = e.button === 0 && !e.shiftKey ? findGrab() : undefined;
    if (hit?.face) {
      // Find the same spot on the unstretched head, so weights stay sensible
      // when grabbing something that is already being pulled.
      const { a, b, c } = hit.face;
      const local = head.worldToLocal(hit.point.clone());
      const corner = (from: Float32Array, i: number) => new Vector3().fromArray(from, i * 3);
      const bary = Triangle.getBarycoord(
        local, corner(live, a), corner(live, b), corner(live, c), new Vector3(),
      );
      const at = corner(rest, a).multiplyScalar(bary?.x ?? 1);
      at.addScaledVector(corner(rest, b), bary?.y ?? 0);
      at.addScaledVector(corner(rest, c), bary?.z ?? 0);
      const facing = camera.getWorldDirection(new Vector3());
      drags.set(e.pointerId, {
        kind: "pull",
        pull: addPull(at, true),
        plane: new Plane().setFromNormalAndCoplanarPoint(facing, hit.point),
        from: local,
      });
    } else {
      drags.set(e.pointerId, { kind: "turn", x: e.clientX, y: e.clientY });
    }
    canvas.dataset.grab = hit ? "pull" : "turn";
  };

  const move = (e: PointerEvent) => {
    aim(e);
    const drag = drags.get(e.pointerId);
    if (!drag) {
      if (e.pointerType === "mouse") canvas.dataset.over = findGrab() ? "head" : "";
      return;
    }
    if (drag.kind === "pull") {
      if (!ray.ray.intersectPlane(drag.plane, hitPoint)) return;
      const { offset } = drag.pull;
      offset.copy(head.worldToLocal(hitPoint)).sub(drag.from);
      // Resist more the further it goes, rather than hitting a wall.
      const length = offset.length();
      if (length > 0) offset.multiplyScalar((MAX_REACH * Math.tanh(length / MAX_REACH)) / length);
    } else {
      const dx = (e.clientX - drag.x) * 0.009;
      const dy = (e.clientY - drag.y) * 0.009;
      yaw += dx;
      pitch += dy;
      spinYaw = calm.matches ? 0 : dx * 40;
      spinPitch = calm.matches ? 0 : dy * 40;
      drag.x = e.clientX;
      drag.y = e.clientY;
    }
  };

  const up = (e: PointerEvent) => {
    const drag = drags.get(e.pointerId);
    drags.delete(e.pointerId);
    if (drag?.kind === "pull") {
      drag.pull.held = false;
      drag.pull.stuck = hold;
    }
    if (!drags.size) canvas.dataset.grab = "";
  };
  const watch = (e: PointerEvent) => {
    if (e.pointerType === "touch" && !drags.size) return;
    const box = canvas.getBoundingClientRect();
    const reach = Math.max(box.height, 300);
    attention.set(
      Math.tanh((e.clientX - box.left - box.width / 2) / reach),
      Math.tanh((box.top + box.height / 2 - e.clientY) / reach),
    );
  };
  const relax = () => attention.set(0, 0);
  const leave = () => {
    if (!drags.size) pointer.set(0, 0);
  };
  const keys: Record<string, [number, number]> = {
    ArrowLeft: [-0.16, 0],
    ArrowRight: [0.16, 0],
    ArrowUp: [0, -0.12],
    ArrowDown: [0, 0.12],
  };
  const key = (e: KeyboardEvent) => {
    const by = keys[e.key];
    if (!by) return;
    e.preventDefault();
    yaw += by[0];
    pitch += by[1];
  };
  const noMenu = (e: Event) => e.preventDefault();

  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("pointerleave", leave);
  canvas.addEventListener("keydown", key);
  canvas.addEventListener("contextmenu", noMenu);
  if (look.follow) {
    addEventListener("pointermove", watch);
    document.documentElement.addEventListener("pointerleave", relax);
  }

  // -------------------------------------------------------------------- loop

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setPixelRatio(look.scanlines ? look.scanlines / h : Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Leave room to pull, and step back when the frame is narrow.
    camera.position.set(0, 0, 66 / Math.min(1, camera.aspect));
    camera.updateProjectionMatrix();
  };

  const deform = (lids: number) => {
    live.set(rest);
    const add = (delta: Float32Array | undefined, amount: number) => {
      if (delta && amount > 0) for (let i = 0; i < live.length; i++) live[i] += delta[i] * amount;
    };
    add(blink, lids);
    if (mood[1] > lids) {
      const wink = mood[1] - lids;
      for (let i = 0; i < live.length; i += 3) {
        if (rest[i] < 0) for (let k = 0; k < 3; k++) live[i + k] += blink[i + k] * wink;
      }
    }
    add(grin, mood[0]);
    add(tongue, mood[2]);
    for (const { weights, offset } of pulls) {
      for (let i = 0; i < weights.length; i++) {
        const w = weights[i];
        if (!w) continue;
        live[i * 3] += offset.x * w;
        live[i * 3 + 1] += offset.y * w;
        live[i * 3 + 2] += offset.z * w;
      }
    }
    position.needsUpdate = true;
    if (!faceted) geometry.computeVertexNormals();
  };

  const [stiffness, damping] = look.spring;
  const simulate = (dt: number) => {
    const drag = calm.matches ? 2 * Math.sqrt(stiffness) : damping;
    for (const p of pulls) {
      if (p.held || p.stuck) continue;
      p.velocity.addScaledVector(p.offset, -stiffness * dt).multiplyScalar(Math.exp(-drag * dt));
      p.offset.addScaledVector(p.velocity, dt);
    }
    pulls = pulls.filter(
      (p) => p.held || p.stuck || p.offset.length() > 0.02 || p.velocity.length() > 0.2,
    );
  };

  let frame = 0;
  let last = 0;
  let clock = 0;
  let dirty = true;
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    const dt = Math.min((now - (last || now)) / 1000, 0.05);
    last = now;
    clock += dt;

    for (let left = dt; left > 0; left -= 1 / 240) simulate(Math.min(left, 1 / 240));

    if (![...drags.values()].some((d) => d.kind === "turn")) {
      yaw += spinYaw * dt;
      pitch += spinPitch * dt;
    }
    spinYaw *= Math.exp(-3 * dt);
    spinPitch *= Math.exp(-3 * dt);
    pitch = Math.max(-1.1, Math.min(1.1, pitch));
    const sway = calm.matches ? 0 : 1;
    // Hold still while being pulled, and lose interest when facing away.
    if (look.follow && sway && !drags.size) {
      const front = Math.max(0, Math.cos(yaw));
      const ease = 1 - Math.exp(-7 * dt);
      lean.x += (attention.x * 0.75 * front - lean.x) * ease;
      lean.y += (-attention.y * 0.5 * front - lean.y) * ease;
    }
    head.rotation.set(
      pitch + lean.y + Math.sin(clock * 0.9) * 0.025 * sway,
      yaw + lean.x + Math.sin(clock * 0.6) * 0.06 * sway,
      Math.sin(clock * 0.75) * 0.02 * sway - lean.x * 0.12,
      "YXZ",
    );

    // Eyes follow the pointer, allowing for which way the head is turned.
    const facing = Math.cos(yaw) > 0.2 ? 1 : 0;
    const wantX = facing * Math.max(-0.42, Math.min(0.42, pointer.x * 0.5 - Math.sin(yaw) * 0.5));
    const wantY = facing * Math.max(-0.3, Math.min(0.3, pointer.y * 0.35 + pitch * 0.4));
    gaze.x += (wantX - gaze.x) * (1 - Math.exp(-10 * dt));
    gaze.y += (wantY - gaze.y) * (1 - Math.exp(-10 * dt));
    material.uniforms.uLook.value.copy(gaze);

    if (clock > nextBlink + 0.22) nextBlink = clock + 2 + Math.random() * 4;
    const t = (clock - nextBlink) / 0.22;
    const lids = t > 0 && t < 1 && !calm.matches ? Math.sin(t * Math.PI) : 0;

    // Ease towards the current expression.
    let moving = false;
    for (let i = 0; i < 3; i++) {
      const gap = wanted[i] - mood[i];
      if (!gap) continue;
      moving = true;
      mood[i] = Math.abs(gap) < 0.002 ? wanted[i] : mood[i] + gap * (1 - Math.exp(-12 * dt));
    }

    if (pulls.length || lids || moving || dirty) {
      dirty = pulls.length > 0 || lids > 0 || moving;
      deform(lids);
    }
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

  return {
    reset() {
      for (const p of pulls) p.stuck = false;
      yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      spinYaw = -yaw * 3;
      spinPitch = -pitch * 3;
    },
    setHold(on) {
      hold = on;
      if (!on) for (const p of pulls) p.stuck = false;
    },
    setStyle(style) {
      Object.assign(shape, style);
      const old = geometry;
      geometry = buildHead(shape, faceted);
      head.geometry = geometry;
      for (const child of head.children) if (child instanceof Mesh) child.geometry = geometry;
      old.dispose();
      track();
      pulls = [];
      drags.clear();
      material.uniforms.uBeard.value = beardStrength(shape.beard);
      material.uniforms.uCap.value = +shape.cap;
      dirty = true;
    },
    setExpression(name) {
      wanted = EXPRESSIONS[name];
    },
    poke(at, by) {
      const pull = addPull(new Vector3(...at), false);
      pull.offset.set(...by);
      pull.stuck = hold;
    },
    turn(y, p) {
      yaw = y;
      pitch = p;
    },
    destroy() {
      cancelAnimationFrame(frame);
      seen.disconnect();
      sized.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("keydown", key);
      canvas.removeEventListener("contextmenu", noMenu);
      removeEventListener("pointermove", watch);
      document.documentElement.removeEventListener("pointerleave", relax);
      geometry.dispose();
      head.traverse((o) => o instanceof Mesh && (o.material as typeof material).dispose());
      renderer.dispose();
    },
  };
}
