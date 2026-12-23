// Builds the head as one mesh: a face fitted to ~470 landmarks, lofted back
// into a skull, plus ears, eyeballs and a cap. Units are centimetres, +z is
// forward. Colour is left to the shader: vertices only carry a part id and
// masks (beard, brows, lips...), so every look can share this geometry.
import { BufferAttribute, BufferGeometry } from "three";
import data from "./face-data.json";

export interface HeadShape {
  /** Loop subdivision passes: 0 is chunky, 2 is smooth. */
  subdivide: number;
  /** Pushes the face away from the average one. 0 is a straight likeness. */
  exaggerate: number;
  eyes: number;
  nose: number;
  ears: number;
  jaw: number;
  cap: number;
}

export const LIKENESS: HeadShape = {
  subdivide: 1,
  exaggerate: 0,
  eyes: 1.12,
  nose: 1,
  ears: 1,
  jaw: 1,
  cap: 1,
};

export const PART = { skin: 0, eye: 1, cap: 2, brim: 3 } as const;

type V3 = [number, number, number];

// Edge of the face mesh, clockwise from the middle of the forehead.
const OVAL = [
  10, 109, 67, 103, 54, 21, 162, 127, 234, 93, 132, 58, 172, 136, 150, 149,
  176, 148, 152, 377, 400, 378, 379, 365, 397, 288, 361, 323, 454, 356, 389,
  251, 284, 332, 297, 338,
];
// [upper lid, lower lid, crease above], outer to inner corner.
const LIDS = [
  [
    [246, 161, 160, 159, 158, 157, 173],
    [7, 163, 144, 145, 153, 154, 155],
    [247, 30, 29, 27, 28, 56, 190],
  ],
  [
    [466, 388, 387, 386, 385, 384, 398],
    [249, 390, 373, 374, 380, 381, 382],
    [467, 260, 259, 257, 258, 286, 414],
  ],
];
const EYE_CORNERS = [
  [33, 133],
  [263, 362],
];
const BROWS = [
  70, 63, 105, 66, 107, 55, 65, 52, 53, 46, 300, 293, 334, 296, 336, 285, 295,
  282, 283, 276,
];
// The first 20 trace the outer edge, the rest fill in towards the middle.
const LIPS = [
  61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 146, 91, 181, 84, 17, 314,
  405, 321, 375, 78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 95, 88, 178,
  87, 14, 317, 402, 318, 324, 76, 184, 74, 73, 72, 11, 302, 303, 304, 408, 306,
  77, 90, 180, 85, 16, 315, 404, 320, 307, 62, 183, 42, 41, 38, 12, 268, 271,
  272, 407, 292, 96, 89, 179, 86, 15, 316, 403, 319, 325,
];
// Where the lips meet; darkened to draw the mouth.
const MOUTH_LINE = [
  78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 95, 88, 178, 87, 14, 317,
  402, 318, 324,
];

const SKULL = { c: [0, 2.6, -4.3] as V3, r: [7.5, 8.6, 9.2] as V3 };

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const step = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const unit = (v: V3): V3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const slerp = (a: V3, b: V3, t: number): V3 => {
  const o = Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1));
  if (o < 1e-4) return a;
  const p = Math.sin((1 - t) * o) / Math.sin(o);
  const q = Math.sin(t * o) / Math.sin(o);
  return [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q];
};

/** Height of the cap's edge at a given depth: low at the back, high in front. */
const capLine = (z: number) => 4.3 + 0.26 * z;

// ---------------------------------------------------------------- subdivision

/** One Loop pass. Each vertex is a plain vector, so extra data comes along. */
function loop(verts: number[][], tris: number[]) {
  const n = verts.length;
  const size = verts[0].length;
  const edges = new Map<number, { a: number; b: number; o: number[]; id: number }>();
  const key = (a: number, b: number) => (a < b ? a * n + b : b * n + a);
  for (let i = 0; i < tris.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = tris[i + k];
      const b = tris[i + ((k + 1) % 3)];
      const o = tris[i + ((k + 2) % 3)];
      const e = edges.get(key(a, b));
      if (e) e.o.push(o);
      else edges.set(key(a, b), { a, b, o: [o], id: 0 });
    }
  }
  const near: number[][] = verts.map(() => []);
  const rim: number[][] = verts.map(() => []);
  const out: number[][] = [];
  const blend = (parts: [number, number][]) => {
    const v = new Array<number>(size).fill(0);
    for (const [i, w] of parts) {
      for (let k = 0; k < size; k++) v[k] += verts[i][k] * w;
    }
    return v;
  };
  for (const e of edges.values()) {
    near[e.a].push(e.b);
    near[e.b].push(e.a);
    if (e.o.length < 2) {
      rim[e.a].push(e.b);
      rim[e.b].push(e.a);
    }
  }
  for (let i = 0; i < n; i++) {
    if (rim[i].length === 2) {
      out.push(blend([[i, 0.75], [rim[i][0], 0.125], [rim[i][1], 0.125]]));
      continue;
    }
    const k = near[i].length;
    const w = k === 3 ? 3 / 16 : 3 / (8 * k);
    out.push(
      blend([[i, 1 - k * w], ...near[i].map((j): [number, number] => [j, w])]),
    );
  }
  for (const e of edges.values()) {
    e.id = out.length;
    out.push(
      e.o.length === 2
        ? blend([[e.a, 0.375], [e.b, 0.375], [e.o[0], 0.125], [e.o[1], 0.125]])
        : blend([[e.a, 0.5], [e.b, 0.5]]),
    );
  }
  const index: number[] = [];
  for (let i = 0; i < tris.length; i += 3) {
    const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]];
    const ab = edges.get(key(a, b))!.id;
    const bc = edges.get(key(b, c))!.id;
    const ca = edges.get(key(c, a))!.id;
    index.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca);
  }
  return { verts: out, tris: index };
}

// ---------------------------------------------------------------------- masks

const BEARD_EDGE = [
  [0, -2.5],
  [1.8, -2.75],
  [3, -3.5],
  [4.4, -4.5],
  [5.8, -3.6],
  [6.8, -1.2],
  [7.4, 2.5],
  [9, 4],
];

/** How bearded a spot is, by its place on the average face. */
function beardAt(x: number, y: number, z: number, lofted: boolean) {
  const ax = Math.abs(x);
  let i = 0;
  while (i < BEARD_EDGE.length - 2 && ax > BEARD_EDGE[i + 1][0]) i++;
  const [x0, y0] = BEARD_EDGE[i];
  const [x1, y1] = BEARD_EDGE[i + 1];
  const edge = mix(y0, y1, clamp((ax - x0) / (x1 - x0)));
  let d = step(edge + 0.45, edge - 0.45, y);
  // Thin patches either side of the soul patch.
  d *= 1 - 0.35 * Math.exp(-(((ax - 1.9) / 0.8) ** 2) - ((y + 5.9) / 0.6) ** 2);
  if (lofted) d *= step(-4.4, -2.2, z);
  return d;
}

// ----------------------------------------------------------------------- head

interface Sink {
  pos: number[];
  part: number[];
  mask: number[]; // beard, brow, lip, mouth line
  aux: number[]; // meaning depends on part, see shader
  blink: number[];
  index: number[];
}

function addFace(out: Sink, shape: HeadShape) {
  // x y z | average x y z | blink x y z | brow lip line lofted
  let verts: number[][] = [];
  let tris = [...data.index];
  const n = data.position.length / 3;
  const brows = new Set(BROWS);
  const lips = new Map(LIPS.map((id, i) => [id, i < 20 ? 0.3 : 1]));
  const line = new Set(MOUTH_LINE);
  for (let i = 0; i < n; i++) {
    const p = data.position.slice(i * 3, i * 3 + 3);
    const a = data.average.slice(i * 3, i * 3 + 3);
    const v = p.map((x, k) => x + (x - a[k]) * shape.exaggerate);
    verts.push([
      ...v, ...a, 0, 0, 0,
      +brows.has(i), lips.get(i) ?? 0, +line.has(i), 0,
    ]);
  }

  // Big nose, square jaw, wide eyes: local scaling around each feature.
  const swell = (c: V3, r: number, s: V3) => {
    for (const v of verts) {
      const w = Math.exp(
        -((v[0] - c[0]) ** 2 + (v[1] - c[1]) ** 2 + (v[2] - c[2]) ** 2) / (r * r),
      );
      for (let k = 0; k < 3; k++) v[k] += (v[k] - c[k]) * (s[k] - 1) * w;
    }
  };
  const nose = shape.nose;
  swell([0, -0.6, 4.6], 3, [nose, mix(1, nose, 0.7), mix(1, nose, 1.2)]);
  swell([0, -8, 1.5], 5.5, [shape.jaw, mix(1, shape.jaw, 0.6), shape.jaw]);
  // Lift the corners of the mouth into a bit more of a smirk.
  for (const corner of [61, 291]) {
    const m = [...verts[corner]];
    for (const v of verts) {
      const d = (v[0] - m[0]) ** 2 + (v[1] - m[1]) ** 2;
      v[1] += 0.38 * Math.exp(-d / 1.6);
    }
  }
  const eyes = EYE_CORNERS.map(([a, b]) => {
    const p = verts[a];
    const q = verts[b];
    return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2] as V3;
  });
  for (const c of eyes) {
    swell(c, 2.4, [mix(1, shape.eyes, 0.7), shape.eyes * 1.12, 1]);
  }

  // Eyeballs sit just behind the lids.
  EYE_CORNERS.forEach(([a, b], side) => {
    const width = Math.hypot(...[0, 1, 2].map((k) => verts[a][k] - verts[b][k]));
    const r = width * 0.54;
    const c: V3 = [eyes[side][0], eyes[side][1], verts[a][2] * 0.5 + verts[b][2] * 0.5 - r * 0.62];
    addEye(out, c, r, shape.subdivide);
    const [upper, lower, crease] = LIDS[side];
    const seat = (i: number) => {
      // Keep the lids resting on the ball rather than cutting through it.
      const v = verts[i];
      const d = Math.hypot(v[0] - c[0], v[1] - c[1]);
      v[2] = Math.max(v[2], c[2] + Math.sqrt(Math.max(0, (r * 1.06) ** 2 - d * d)));
    };
    [...upper, ...lower].forEach(seat);
    upper.forEach((id, i) => {
      const u = verts[id];
      const l = verts[lower[i]];
      for (let k = 0; k < 3; k++) {
        const d = l[k] - u[k] + (k === 2 ? 0.12 : 0);
        u[6 + k] = d;
        verts[crease[i]][6 + k] = d * 0.35;
      }
    });
  });

  // Loft the edge of the face back around the skull to a point.
  const { c, r } = SKULL;
  const pole = unit([0, -0.12, -1]);
  const RINGS = 9;
  let previous = [...OVAL];
  const start = OVAL.map((i) => {
    const v = verts[i];
    const e: V3 = [(v[0] - c[0]) / r[0], (v[1] - c[1]) / r[1], (v[2] - c[2]) / r[2]];
    return { dir: unit(e), len: Math.hypot(...e) };
  });
  const push = (d: V3, len: number, blend: number) => {
    const p = d.map((x, k) => c[k] + r[k] * x * len) as V3;
    // Tuck the scalp in under the cap.
    const under = step(capLine(p[2]) - 0.5, capLine(p[2]) + 1, p[1]);
    for (let k = 0; k < 3; k++) p[k] = mix(p[k], c[k], 0.05 * under * blend);
    verts.push([...p, ...p, 0, 0, 0, 0, 0, 0, 1]);
    return verts.length - 1;
  };
  for (let ring = 1; ring < RINGS; ring++) {
    const t = ring / RINGS;
    const current = start.map((s) =>
      push(slerp(s.dir, pole, t), mix(s.len, 1, step(0, 0.6, t)), t),
    );
    current.forEach((id, i) => {
      const j = (i + 1) % current.length;
      tris.push(previous[j], previous[i], id, current[j], previous[j], id);
    });
    previous = current;
  }
  const tip = push(pole, 1, 1);
  previous.forEach((id, i) => {
    tris.push(previous[(i + 1) % previous.length], id, tip);
  });

  for (let i = 0; i < shape.subdivide; i++) ({ verts, tris } = loop(verts, tris));

  // Give beard, brows and hair some thickness.
  const normals = vertexNormals(verts, tris);
  const base = out.pos.length / 3;
  verts.forEach((v, i) => {
    const [, , , ax, ay, az, bx, by, bz, brow, lip, ln, loft] = v;
    const lofted = loft > 0.5;
    const beard = beardAt(ax, ay, az, lofted) * (1 - step(0.3, 0.75, lip));
    const hair = lofted
      ? step(-3.6, -5, v[2]) * step(-5.4, -4.4, v[1] + Math.cos(v[0] * 0.4) * 0.6)
      : 0;
    const wave = 0.5 + 0.5 * Math.sin(v[0] * 2.7 + v[1] * 1.3) * Math.sin(v[1] * 2.1 + v[2] * 2.3);
    const grow = beard * (0.3 + 0.18 * wave) + brow * 0.16 + hair * 0.45;
    out.pos.push(
      v[0] + normals[i * 3] * grow,
      v[1] + normals[i * 3 + 1] * grow,
      v[2] + normals[i * 3 + 2] * grow,
    );
    out.part.push(PART.skin);
    out.mask.push(beard, brow, lip, ln);
    // Blush on cheeks and nose tip, then hair at the back and sides.
    const cheek = Math.exp(-(((Math.abs(ax) - 4.3) / 1.7) ** 2) - ((ay + 0.9) / 1.5) ** 2);
    const tipOfNose = Math.exp(-((ax / 1.6) ** 2) - ((ay + 1) / 1.3) ** 2);
    out.aux.push(lofted ? 0 : Math.max(cheek * 0.8, tipOfNose), hair, 0);
    out.blink.push(bx, by, bz);
  });
  for (const i of tris) out.index.push(base + i);
}

function vertexNormals(verts: number[][], tris: number[]) {
  const out = new Float32Array(verts.length * 3);
  for (let i = 0; i < tris.length; i += 3) {
    const [a, b, c] = [verts[tris[i]], verts[tris[i + 1]], verts[tris[i + 2]]];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    ];
    for (let j = 0; j < 3; j++) {
      for (let k = 0; k < 3; k++) out[tris[i + j] * 3 + k] += n[k];
    }
  }
  for (let i = 0; i < out.length; i += 3) {
    const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1;
    for (let k = 0; k < 3; k++) out[i + k] /= l;
  }
  return out;
}

/** Adds a (cols x rows) patch; `at` returns a position and its aux data. */
function addGrid(
  out: Sink,
  part: number,
  cols: number,
  rows: number,
  wrap: boolean,
  flip: boolean,
  at: (u: number, v: number) => { p: V3; aux?: V3 },
) {
  const base = out.pos.length / 3;
  const across = wrap ? cols : cols + 1;
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i < across; i++) {
      const { p, aux } = at(i / cols, j / rows);
      out.pos.push(...p);
      out.part.push(part);
      out.mask.push(0, 0, 0, 0);
      out.aux.push(...(aux ?? [0, 0, 0]));
      out.blink.push(0, 0, 0);
    }
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = base + j * across + i;
      const b = base + j * across + ((i + 1) % across);
      const c = a + across;
      const d = b + across;
      if (flip) out.index.push(a, b, c, b, d, c);
      else out.index.push(a, c, b, b, c, d);
    }
  }
}

function addEye(out: Sink, c: V3, r: number, detail: number) {
  addGrid(out, PART.eye, 10 + detail * 6, 6 + detail * 4, true, false, (u, v) => {
    const a = u * Math.PI * 2;
    const b = v * Math.PI;
    const d: V3 = [Math.sin(b) * Math.sin(a), Math.cos(b), Math.sin(b) * Math.cos(a)];
    return { p: [c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r], aux: d };
  });
}

function addEar(out: Sink, side: number, shape: HeadShape) {
  const s = shape.ears;
  const detail = shape.subdivide;
  addGrid(out, PART.skin, 10 + detail * 6, 8 + detail * 4, true, side < 0, (u, v) => {
    const a = u * Math.PI * 2;
    const b = v * Math.PI;
    // Disc facing outwards: d is thickness, e runs up, f runs back.
    const e = Math.sin(a) * Math.sin(b);
    const f = Math.cos(a) * Math.sin(b);
    const face = Math.cos(b);
    const rim = Math.hypot(e, f);
    const dent = face > 0 ? 0.85 * step(0.8, 0.2, Math.hypot(e - 0.1, f + 0.15)) : 0;
    const d = face * 0.75 - dent;
    const taper = e < 0 ? 1 + e * 0.35 : 1;
    const up = e * 3.1 * s;
    const back = (f * 1.75 * taper + e * 0.35) * s;
    const flare = 0.42;
    return {
      p: [
        side * (7.35 + (d + (back + 1.6) * flare + rim * 0.1) * mix(1, s, 0.5)),
        0.1 + up,
        -3.7 - back * 0.9,
      ],
      aux: [dent > 0.3 ? 1 : 0.35, 0, 0],
    };
  });
}

function addCap(out: Sink, shape: HeadShape) {
  const s = shape.cap;
  const c: V3 = [0, 2.9, -4.2];
  const r: V3 = [8.35 * mix(1, s, 0.5), 9.9 * s, 10.5 * mix(1, s, 0.4)];
  const detail = shape.subdivide;
  // Walk down from the button until reaching the slanted edge of the cap.
  const edgeAngle = (a: number) => {
    let lo = 0.3;
    let hi = 2.4;
    for (let i = 0; i < 24; i++) {
      const b = (lo + hi) / 2;
      const y = c[1] + r[1] * Math.cos(b);
      const z = c[2] + r[2] * Math.sin(b) * Math.cos(a);
      if (y > capLine(z)) lo = b;
      else hi = b;
    }
    return lo;
  };
  const crown = (a: number, t: number): V3 => {
    const b = edgeAngle(a) * t;
    // Slightly boxy, like a structured front panel.
    const box = 1 + 0.05 * Math.sin(b * 2) ** 2;
    return [
      c[0] + r[0] * Math.sin(b) * Math.sin(a) * box,
      c[1] + r[1] * Math.cos(b) * box,
      c[2] + r[2] * Math.sin(b) * Math.cos(a) * box,
    ];
  };
  const SEAMS = 6;
  addGrid(out, PART.cap, 24 + detail * 12, 8 + detail * 4, true, false, (u, v) => {
    const a = u * Math.PI * 2;
    const t = v > 0.93 ? 1 : v / 0.93;
    const p = crown(a, t);
    if (v > 0.93) {
      // Turn the edge under so the cap has thickness.
      p[0] = mix(p[0], c[0], 0.07);
      p[2] = mix(p[2], c[2], 0.07);
    }
    return { p, aux: [p[0], p[1], p[2] > 0 ? 1 : (u * SEAMS) % 1] };
  });
  // Button on top.
  addGrid(out, PART.brim, 10, 4, true, false, (u, v) => {
    const a = u * Math.PI * 2;
    const b = (v * Math.PI) / 2;
    return {
      p: [
        c[0] + 0.75 * Math.sin(b) * Math.sin(a),
        c[1] + r[1] - 0.15 + 0.45 * Math.cos(b),
        c[2] + 0.75 * Math.sin(b) * Math.cos(a),
      ],
    };
  });
  // Curved brim, wrapped as one closed band: out along the top, back below.
  const spread = 1.2;
  addGrid(out, PART.brim, 14 + detail * 8, 8 + detail * 4, false, false, (u, v) => {
    const side = u * 2 - 1;
    const top = v < 0.5;
    const k = top ? v * 2 : 2 - v * 2;
    const p = crown(side * spread, 0.985);
    const reach = 7.2 * mix(1, s, 0.8) * Math.sqrt(Math.max(0, 1 - Math.abs(side) ** 2.6));
    const edge = Math.sin((Math.min(k, 1) * Math.PI) / 2);
    p[0] *= 1 + 0.05 * k;
    const depth = reach / 7.2;
    p[1] += 0.25 - k * 0.75 * depth - 1.7 * side * side * k * Math.sqrt(depth);
    p[2] += reach * edge - 0.25;
    if (!top) p[1] -= 0.42 * Math.sqrt(1 - k * k * 0.98) * Math.min(1, depth * 3);
    return { p, aux: [top ? 0 : 1, k, side] };
  });
}

export function buildHead(shape: HeadShape, faceted: boolean) {
  const out: Sink = { pos: [], part: [], mask: [], aux: [], blink: [], index: [] };
  addFace(out, shape);
  addEar(out, 1, shape);
  addEar(out, -1, shape);
  addCap(out, shape);

  let geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(out.pos), 3));
  geometry.setAttribute("part", new BufferAttribute(new Float32Array(out.part), 1));
  geometry.setAttribute("mask", new BufferAttribute(new Float32Array(out.mask), 4));
  geometry.setAttribute("aux", new BufferAttribute(new Float32Array(out.aux), 3));
  geometry.setAttribute("blink", new BufferAttribute(new Float32Array(out.blink), 3));
  geometry.setIndex(out.index);

  if (faceted) {
    // One flat colour per triangle. Eyes and the cap badge stay per-pixel.
    geometry = geometry.toNonIndexed();
    const part = geometry.getAttribute("part");
    for (const name of ["mask", "aux"]) {
      const attr = geometry.getAttribute(name);
      for (let i = 0; i < attr.count; i += 3) {
        if (part.getX(i) !== PART.skin) continue;
        for (let k = 0; k < attr.itemSize; k++) {
          const mean =
            (attr.getComponent(i, k) + attr.getComponent(i + 1, k) + attr.getComponent(i + 2, k)) / 3;
          for (let j = 0; j < 3; j++) attr.setComponent(i + j, k, mean);
        }
      }
    }
  }
  geometry.computeVertexNormals();
  return geometry;
}
