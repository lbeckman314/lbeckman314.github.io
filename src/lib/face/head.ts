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
  /** Cap on or off. Long hair either way. */
  cap: boolean;
  /** 0 is stubble, 1 is a full beard. */
  beard: number;
  /** Rounds off the face: passes of smoothing over everything but eyes and lips. */
  soften: number;
  /** Chunky sculpted hair and beard, and a mouth that opens. */
  toy: boolean;
  /** Toy only: hair swept back and moustache waxed, rather than left natural. */
  groomed: boolean;
}

export const LIKENESS: HeadShape = {
  subdivide: 1,
  exaggerate: 0,
  eyes: 1,
  nose: 1,
  ears: 0.88,
  jaw: 1.15,
  cap: false,
  beard: 0,
  soften: 0,
  toy: false,
  groomed: false,
};

export const PART = { skin: 0, eye: 1, cap: 2, brim: 3, hair: 4, whisker: 5, mouth: 6 } as const;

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

const LOWER_LIP = [
  146, 91, 181, 84, 17, 314, 405, 321, 375, 95, 88, 178, 87, 14, 317, 402, 318,
  324, 77, 90, 180, 85, 16, 315, 404, 320, 307, 96, 89, 179, 86, 15, 316, 403,
  319, 325,
];

const SKULL = { c: [0, 2.6, -4.3] as V3, r: [7.5, 9.9, 9.2] as V3 };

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

type Curve = [number, number][];
// Upper edge of the beard from the middle outwards, on the average face.
const STUBBLE_EDGE: Curve = [
  [0, -7.3], [2, -7.2], [3.8, -6.6], [5, -5], [6.2, -2.6], [7, 0.4], [9, 3],
];
const FULL_EDGE: Curve = [
  [0, -2.5], [1.8, -2.75], [3, -3.5], [4.4, -4.5], [5.8, -3.2], [6.8, -0.8], [7.4, 2.5], [9, 4],
];
const along = (curve: Curve, x: number) => {
  let i = 0;
  while (i < curve.length - 2 && x > curve[i + 1][0]) i++;
  const [x0, y0] = curve[i];
  const [x1, y1] = curve[i + 1];
  return mix(y0, y1, clamp((x - x0) / (x1 - x0)));
};

/** How bearded a spot is, by its place on the average face. */
function beardAt(x: number, y: number, z: number, lofted: boolean, full: number) {
  const ax = Math.abs(x);
  const under = (curve: Curve, soft: number) => {
    const e = along(curve, ax);
    return step(e + soft, e - soft, y);
  };
  // A moustache that droops past the corners of the mouth, and a soul patch.
  const lineY = -3.05 - 0.1 * ax * ax;
  const moustache =
    Math.exp(-(((y - lineY) / 0.52) ** 2)) * step(3.5, 2.5, ax) * mix(0.75, 1, step(0, 0.7, ax));
  const soul = Math.exp(-((ax / 0.8) ** 2) - ((y + 5.9) / 0.65) ** 2);
  const stubble = Math.max(under(STUBBLE_EDGE, 0.9), moustache, soul * 0.45);
  let d = mix(stubble, under(FULL_EDGE, 0.45), full);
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
  grin: number[];
  tongue: number[];
  index: number[];
}

/** Where the lips meet, and how far a grin moves any point of the head. */
const MOUTH_Y = -4.05;
function grinAt(x: number, y: number, z: number, lower: boolean): V3 {
  if (z < 0) return [0, 0, 0];
  const ax = Math.abs(x);
  const middle = Math.max(0, 1 - (ax / 3.4) ** 2);
  const corner = Math.exp(-(((ax - 3.2) / 1.5) ** 2) - ((y - MOUTH_Y) / 1.7) ** 2);
  const lift = 0.75 * corner;
  const open = lower
    ? -1.55 * middle * mix(0.55, 1, Math.exp(-(((y - MOUTH_Y) / 2.5) ** 2)))
    : 0.4 * middle * Math.exp(-(((y - MOUTH_Y) / 1.2) ** 2));
  return [Math.sign(x) * 0.5 * corner, lift + open, -0.25 * corner];
}

type Surface = (x: number, y: number) => number;

function addFace(out: Sink, shape: HeadShape): Surface {
  // x y z | average x y z | blink x y z | brow lip line lofted lash
  let verts: number[][] = [];
  let tris = [...data.index];
  if (shape.toy) {
    // Cut the mouth open along the line where the lips meet.
    const inner = new Set(MOUTH_LINE);
    tris = tris.filter((_, i) => {
      const f = i - (i % 3);
      return ![0, 1, 2].every((k) => inner.has(data.index[f + k]));
    });
  }
  const n = data.position.length / 3;
  const brows = new Map(BROWS.map((id, i) => [id, i % 10 < 5 ? 0.7 : 1]));
  const lips = new Map(LIPS.map((id, i) => [id, i < 20 ? 0.3 : 1]));
  const line = new Set(MOUTH_LINE);
  for (let i = 0; i < n; i++) {
    const p = data.position.slice(i * 3, i * 3 + 3);
    const a = data.average.slice(i * 3, i * 3 + 3);
    const v = p.map((x, k) => x + (x - a[k]) * shape.exaggerate);
    verts.push([
      ...v, ...a, 0, 0, 0,
      brows.get(i) ?? 0, lips.get(i) ?? 0, +line.has(i), 0, 0,
    ]);
  }

  if (shape.soften) {
    const fixed = new Set([...LIDS.flat(2), ...EYE_CORNERS.flat(), ...OVAL, ...MOUTH_LINE]);
    const near = verts.map(() => new Set<number>());
    for (let i = 0; i < tris.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        near[tris[i + k]].add(tris[i + ((k + 1) % 3)]).add(tris[i + ((k + 2) % 3)]);
      }
    }
    for (let pass = 0; pass < shape.soften; pass++) {
      const before = verts.map((v) => v.slice(0, 3));
      verts.forEach((v, i) => {
        if (fixed.has(i) || !near[i].size) return;
        for (let k = 0; k < 3; k++) {
          let sum = 0;
          for (const j of near[i]) sum += before[j][k];
          v[k] = mix(v[k], sum / near[i].size, 0.5);
        }
      });
    }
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
  for (const v of verts) v[0] *= 1 + (shape.jaw - 1) * step(0.5, -7, v[1]);
  // Lift the corners of the mouth a touch.
  for (const corner of [61, 291]) {
    const m = [...verts[corner]];
    for (const v of verts) {
      const d = (v[0] - m[0]) ** 2 + (v[1] - m[1]) ** 2;
      v[1] += 0.16 * Math.exp(-d / 1.6);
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
        u[13] = 1;
        verts[crease[i]][6 + k] = d * 0.35;
      }
    });
  });

  // Depth of the front of the face, for seating the moustache and teeth.
  const front = verts.map((v) => [v[0], v[1], v[2]]);
  const surface: Surface = (x, y) => {
    let sum = 0;
    let total = 0;
    for (const [px, py, pz] of front) {
      const w = 1 / (0.02 + (px - x) ** 2 + (py - y) ** 2) ** 2;
      sum += pz * w;
      total += w;
    }
    return sum / total;
  };
  const lowerLip = new Set(LOWER_LIP);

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
    const under = shape.cap ? step(capLine(p[2]) - 0.5, capLine(p[2]) + 1, p[1]) : 0;
    for (let k = 0; k < 3; k++) p[k] = mix(p[k], c[k], 0.05 * under * blend);
    verts.push([...p, ...p, 0, 0, 0, 0, 0, 0, 1, 0]);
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

  for (const [i, v] of verts.entries()) {
    const lower = lowerLip.has(i) || (v[1] < MOUTH_Y - 0.25 && !lips.has(i));
    v.push(...(shape.toy ? grinAt(v[0], v[1], v[2], lower) : [0, 0, 0]));
  }
  for (let i = 0; i < shape.subdivide; i++) ({ verts, tris } = loop(verts, tris));

  // Give beard, brows and hair some thickness.
  const normals = vertexNormals(verts, tris);
  const base = out.pos.length / 3;
  verts.forEach((v, i) => {
    const [, , , ax, ay, az, bx, by, bz, brow, lip, ln, loft, lash, gx, gy, gz] = v;
    const lofted = loft > 0.5;
    let whiskers = beardAt(ax, ay, az, lofted, shape.beard);
    if (shape.toy && shape.beard > 0.5 && !lofted) {
      // Bare skin around the lower lip, split by a soul patch.
      const patch = (ax / 2.7) ** 2 + ((ay + 4.7) / 1.45) ** 2;
      const soul = step(1, 0.6, Math.abs(ax)) * step(-5.2, -5.6, ay);
      whiskers *= Math.max(step(0.8, 1.2, patch), soul);
      // The moustache is modelled separately.
      if (ay > -4.4 && Math.abs(ax) < 3.6) whiskers = 0;
    }
    const beard = whiskers * (1 - step(0.3, 0.75, lip));
    // Scalp: receding a little at the temples, down to the nape at the back.
    const hairline = (shape.groomed ? 2.7 : 1.9) - 0.085 * v[0] * v[0];
    const lowest = mix(1, -5, step(-3.4, -5, v[2]));
    const hair = lofted
      ? step(hairline + 0.4, hairline - 0.4, v[2]) * step(lowest - 0.5, lowest + 0.5, v[1])
      : 0;
    const wave = 0.5 + 0.5 * Math.sin(v[0] * 2.7 + v[1] * 1.3) * Math.sin(v[1] * 2.1 + v[2] * 2.3);
    const grow = beard * mix(0.05, 0.75 + (shape.toy ? 0 : 0.3 * wave), shape.beard) + brow * 0.12 + hair * 0.35;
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
    out.aux.push(lofted ? 0 : Math.max(cheek * 0.8, tipOfNose), hair, lash);
    out.blink.push(bx, by, bz);
    out.grin.push(gx, gy, gz);
    out.tongue.push(0, 0, 0);
  });
  for (const i of tris) out.index.push(base + i);
  return surface;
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

/** Adds a (cols x rows) patch; `at` returns a position and its aux data.
 *  `morph` says how expressions move it. */
function addGrid(
  out: Sink,
  part: number,
  cols: number,
  rows: number,
  wrap: boolean,
  flip: boolean,
  at: (u: number, v: number) => { p: V3; aux?: V3; tongue?: V3 },
  morph?: (p: V3) => V3,
) {
  const base = out.pos.length / 3;
  const across = wrap ? cols : cols + 1;
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i < across; i++) {
      const { p, aux, tongue } = at(i / cols, j / rows);
      out.pos.push(...p);
      out.part.push(part);
      out.mask.push(0, 0, 0, 0);
      out.aux.push(...(aux ?? [0, 0, 0]));
      out.blink.push(0, 0, 0);
      out.grin.push(...(morph?.(p) ?? [0, 0, 0]));
      out.tongue.push(...(tongue ?? [0, 0, 0]));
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

/** A tapered lock along a path. `size` gives half its width and thickness. */
function addTube(
  out: Sink,
  part: number,
  cols: number,
  rows: number,
  at: (t: number) => V3,
  tone: number,
  size: (t: number) => [number, number],
  morph?: (p: V3) => V3,
) {
  const { c, r } = SKULL;
  addGrid(out, part, cols, rows, true, false, (u, t) => {
    const p = at(t);
    const q = at(Math.min(1, t + 0.02));
    const o = at(Math.max(0, t - 0.02));
    const T = unit([q[0] - o[0], q[1] - o[1], q[2] - o[2]]);
    const n = unit([(p[0] - c[0]) / r[0], Math.max(0, p[1] - c[1]) / r[1], (p[2] - c[2]) / r[2]]);
    const B = unit([T[1] * n[2] - T[2] * n[1], T[2] * n[0] - T[0] * n[2], T[0] * n[1] - T[1] * n[0]]);
    const N: V3 = [B[1] * T[2] - B[2] * T[1], B[2] * T[0] - B[0] * T[2], B[0] * T[1] - B[1] * T[0]];
    const a = u * Math.PI * 2;
    const [w, h] = size(t);
    return {
      p: [0, 1, 2].map((k) => p[k] + B[k] * Math.cos(a) * w + N[k] * Math.sin(a) * h) as V3,
      aux: [tone, t, u],
    };
  }, morph);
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
  const c: V3 = [0, 2.9, -4.2];
  const r: V3 = [8.45, 10.7, 10.5];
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
    const reach = 7.2 * Math.sqrt(Math.max(0, 1 - Math.abs(side) ** 2.6));
    const edge = Math.sin((Math.min(k, 1) * Math.PI) / 2);
    p[0] *= 1 + 0.05 * k;
    const depth = reach / 7.2;
    p[1] += 0.25 - k * 0.75 * depth - 1.7 * side * side * k * Math.sqrt(depth);
    p[2] += reach * edge - 0.25;
    if (!top) p[1] -= 0.42 * Math.sqrt(1 - k * k * 0.98) * Math.min(1, depth * 3);
    return { p, aux: [top ? 0 : 1, k, side] };
  });
}

/** Small seeded generator, so the hair falls the same way every time. */
function randomizer(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Long wavy hair: tapered locks combed from an off-centre parting. */
function addHair(out: Sink, shape: HeadShape) {
  const random = randomizer(7);
  const spread = (a: number, b: number) => mix(a, b, random());
  const { c, r } = SKULL;
  const detail = shape.subdivide;
  const rows = 11 + detail * 6;
  const cols = 5 + detail * 2;

  const lock = (side: number, angle: number, lift: number, length: number, width: number) => {
    // Roots run from the front hairline back over the crown.
    const lean = mix(0.66, -0.5, step(1, 3, angle)) + spread(-0.08, 0.08);
    const root = unit([0.2 + side * 0.05, Math.cos(lean), Math.sin(lean)]);
    const outward: V3 = [side * Math.sin(angle), 0, Math.cos(angle)];
    const sideways: V3 = [Math.cos(angle), 0, -side * Math.sin(angle)];
    const end = unit([outward[0], -0.02, outward[2]]);
    const phase = spread(0, 6.28);
    const wave = spread(0.85, 1.6);
    const flick = spread(0.8, 3.6);
    const turns = spread(8, 11);
    const tone = random();
    const bend = 0.52;
    const at = (t: number): V3 => {
      const over = Math.min(1, t / bend);
      const hang = Math.max(0, (t - bend) / (1 - bend));
      const d = slerp(root, end, over);
      // Lift off the scalp quickly, highest just past the parting.
      let puff = lift * (0.05 + 0.95 * step(0, 0.35, over)) + 0.9 * Math.sin(over * Math.PI) ** 2 * step(2.4, 1.2, angle);
      const y = c[1] + r[1] * d[1];
      const z = c[2] + r[2] * d[2];
      if (shape.cap) puff *= 1 - 0.95 * step(capLine(z) - 2.4, capLine(z) - 0.4, y);
      const swing = Math.sin(phase + t * turns) * wave * step(0.1, 0.8, t);
      const p: V3 = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        p[k] =
          c[k] + (r[k] + puff) * d[k] +
          outward[k] * (Math.cos(phase + t * turns) * wave * 0.7 * step(0.25, 0.8, t) * (shape.cap ? hang : 1) + flick * hang ** 2.5) +
          sideways[k] * swing * (shape.cap ? hang : 1);
      }
      p[1] -= length * hang - flick * 0.55 * hang ** 4;
      return p;
    };
    addTube(out, PART.hair, cols, rows, at, tone, (t) => {
      const w = width * Math.min(1, 0.3 + t * 3) * Math.sqrt(Math.max(0, 1 - t ** 3.5));
      return [w, w * (shape.toy ? 0.52 : 0.42)];
    });
  };

  // Toys wear one smooth, folded mass a side, with locks showing below it.
  const sheet = (side: number) => {
    addGrid(out, PART.hair, 40 + 30 * detail, 24 + 14 * detail, false, false, (u, t) => {
      const angle = mix(1.16, Math.PI + 0.12, side > 0 ? u : 1 - u);
      const lean = mix(0.84, -0.55, step(1, 3, angle));
      const root = unit([0.2, Math.cos(lean), Math.sin(lean)]);
      const outward: V3 = [side * Math.sin(angle), 0, Math.cos(angle)];
      const sideways: V3 = [Math.cos(angle), 0, -side * Math.sin(angle)];
      const over = Math.min(1, t / 0.56), hang = Math.max(0, (t - 0.56) / 0.44);
      const d = slerp(root, unit([outward[0], -0.02, outward[2]]), over);
      const phase = angle * 2.3 + side;
      const strand = angle * 7.5 + side * 0.8 + 0.5 * Math.sin(t * 5 + angle * 2);
      const fold = 0.5 + 0.35 * Math.cos(strand * 1.6) + 0.15 * Math.cos(strand * 3.7);
      const edge = step(1.14, 1.5, angle);
      let puff = mix(0.35, 2.5, edge) * (0.35 + 0.65 * step(0, 0.4, over)) + 0.8 * Math.sin(over * Math.PI) ** 2 * step(2.4, 1.2, angle);
      puff -= 0.95 * (1 - fold) * step(0.03, 0.3, t);
      const y = c[1] + r[1] * d[1], z = c[2] + r[2] * d[2];
      if (shape.cap) puff *= 1 - 0.95 * step(capLine(z) - 2.4, capLine(z) - 0.4, y);
      const loose = step(0.3, 0.85, t) * (shape.cap ? hang : 1);
      const swell = Math.cos(phase + t * 8.5) * 0.75 * loose;
      const swing = Math.sin(phase + t * 8.5) * 0.9 * loose;
      const p: V3 = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        p[k] = c[k] + (r[k] + puff) * d[k] + outward[k] * (swell + 1.5 * hang ** 2.5 - 1.1 * hang ** 8) + sideways[k] * swing;
      }
      p[1] -= (mix(5.6, 8, step(1.2, 2.2, angle)) + 1.6 * fold) * hang;
      return { p, aux: [0.5, t, strand * 0.25] };
    });
  };

  // Toys get fewer, fatter locks.
  const chunk = shape.toy ? 1.55 : 1;
  const count = Math.round((13 + detail * 2) / chunk);
  for (const side of [-1, 1]) {
    for (let layer = 0; layer < (shape.toy ? 1 : 2); layer++) {
      for (let i = 0; i < count; i++) {
        const angle = mix(1.36, Math.PI, (i + spread(0.1, 0.9)) / count);
        lock(
          side, angle, layer ? spread(1.5, 2.5) : spread(0.6, 1) * (shape.toy ? 0.4 : 1),
          spread(6.5, 10.5) + (layer ? 0 : 1.2), spread(0.8, 1.35) * chunk,
        );
      }
    }
  }
  if (shape.toy) for (const side of [-1, 1]) sheet(side);
  // Loose strands that fall across the temples.
  if (!shape.cap) {
    lock(-1, 1.12, 1, 4.5, 0.5 * chunk);
    lock(-1, 1.25, 1.6, 7, 0.65 * chunk);
    lock(1, 1.27, 1.3, 6, 0.5 * chunk);
  }
}

// ------------------------------------------------------------------------ toy

/** Smooth curve through a few points. */
function curve(points: V3[]) {
  return (t: number): V3 => {
    const x = clamp(t) * (points.length - 1);
    const i = Math.min(points.length - 2, Math.floor(x));
    const f = x - i;
    const at = (j: number) => points[clamp(j, 0, points.length - 1)];
    return [0, 1, 2].map((k) => {
      const [a, b, c, d] = [at(i - 1)[k], at(i)[k], at(i + 1)[k], at(i + 2)[k]];
      return (
        b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))
      );
    }) as V3;
  };
}

/** Swept back off the forehead, then long and straight past the jaw. */
function addSweptHair(out: Sink, shape: HeadShape) {
  const random = randomizer(11);
  const spread = (a: number, b: number) => mix(a, b, random());
  const { c, r } = SKULL;
  const on = (d: V3, lift: number): V3 => [0, 1, 2].map((k) => c[k] + (r[k] + lift) * d[k]) as V3;

  // Long lengths first, hanging from just above the ears round to the back.
  for (const side of [-1, 1]) {
    const count = 11;
    for (let i = 0; i < count; i++) {
      const k = i / (count - 1);
      const a = mix(1.42, 3.05, k);
      const out2: V3 = [side * Math.sin(a), 0, Math.cos(a)];
      const lift = spread(0.5, 1.1);
      const top = on(unit([out2[0], 0.5, out2[2]]), shape.cap ? 0 : lift * 0.7);
      const ear = on(unit([out2[0], 0.02, out2[2]]), lift + 0.2);
      const bottom = mix(-12.6, -11, k) + spread(-1.5, 1.1);
      const sway = spread(-0.35, 0.35);
      const wave = spread(0.25, 0.6) * (random() < 0.5 ? -1 : 1);
      const path = curve([
        top,
        ear,
        [ear[0] + out2[0] * (0.7 + wave), mix(ear[1], bottom, 0.36), ear[2] + out2[2] * (0.7 + wave) + sway],
        [ear[0] + out2[0] * (0.7 - wave), mix(ear[1], bottom, 0.7), ear[2] + out2[2] * (0.5 - wave) + sway * 2],
        [ear[0] + out2[0] * (0.2 + wave * 1.6), bottom, ear[2] + out2[2] * wave * 1.6 + sway * 3],
      ]);
      const w = spread(1.55, 2.15);
      addTube(out, PART.hair, 10, 22, path, random(), (t) => [
        w * Math.min(1, 0.6 + t) * Math.max(0, 1 - t ** 3.6),
        w * 0.55 * Math.max(0, 1 - t ** 4),
      ]);
    }
  }
  if (shape.cap) return;

  // Then chunky locks from the hairline, back over the crown.
  const count = 15;
  for (let i = 0; i < count; i++) {
    const x = (i / (count - 1)) * 2 - 1;
    const ax = Math.abs(x);
    const root = unit([x * 1.02, mix(0.86, 0.3, ax ** 1.7), mix(0.7, 0.34, ax ** 2)]);
    const end = unit([x * 0.95, mix(0.42, 0.02, ax), -0.75]);
    const lift = spread(0.9, 1.35) + 0.5 * (1 - ax);
    const path = (t: number) =>
      on(slerp(root, end, t), lift * (0.15 + 0.85 * Math.sin(Math.min(1, t * 2.4) * 1.5708)));
    const w = mix(1.3, 1.15, ax);
    addTube(out, PART.hair, 10, 18, path, random(), (t) => [
      w * Math.min(1, 0.55 + t * 2.2) * Math.sqrt(Math.max(0, 1 - t ** 8)),
      w * 0.6 * Math.min(1, 0.45 + t * 4) * Math.sqrt(Math.max(0, 1 - t ** 8)),
    ]);
  }
}

/** Moustache, with turned-up tips if waxed, and a beard that ends in points. */
function addWhiskers(out: Sink, surface: Surface, waxed: boolean) {
  const grinUpper = (p: V3) => {
    // Carried up as a whole, so it keeps its shape.
    const [x, y, z] = grinAt(p[0], p[1], p[2], false);
    return [x * 0.6, mix(0.35, y, 0.35), z] as V3;
  };
  const grinLower = (p: V3) => grinAt(p[0], Math.min(p[1], -6.5), p[2], true);
  for (const side of [-1, 1]) {
    const seat = (x: number, y: number, lift: number): V3 => [side * x, y, surface(side * x, y) + lift];
    const path = curve([
      seat(-0.15, -2.75, 0.25),
      seat(1.1, -2.95, 0.4),
      seat(2.5, -3.45, 0.55),
      seat(3.8, -3.75, 0.75),
      waxed
        ? [side * 4.9, -3.05, surface(side * 4.3, -3.3) + 0.8]
        : seat(4.2, -5.1, 0.6),
    ]);
    addTube(out, PART.whisker, 12, 20, path, 0.3, (t) => [
      mix(0.7, 1.02, step(0, 0.35, t)) * Math.sqrt(Math.max(0, 1 - t ** 2.6)),
      0.68 * Math.sqrt(Math.max(0, 1 - t ** 3)),
    ], grinUpper);
  }
  const random = randomizer(5);
  for (let row = 0; row < 2; row++) {
    const count = row ? 8 : 13;
    for (let i = 0; i < count; i++) {
      const x = ((i + (row ? 0.5 : 0)) / (count - (row ? 0 : 1))) * 2 - 1;
      const ax = Math.abs(x);
      // Along the jaw, from below one ear to the other.
      const a = x * (row ? 0.85 : 1.35);
      const jaw: V3 = [
        7.0 * Math.sin(a), mix(-8.4, -4.2, ax ** 2.2) + row * 1.1, mix(4.1, -2.4, ax ** 1.8) + row * 0.7,
      ];
      const length = mix(3.9, 2.1, ax ** 0.8) - row * 0.9 + random() * 0.6;
      const lean = 0.35 * Math.sin(a);
      const path = curve([
        [jaw[0] * 0.97, jaw[1] + 1.7, jaw[2] + 0.1],
        [jaw[0], jaw[1], jaw[2] + 0.45],
        [jaw[0] * 0.97 + lean, jaw[1] - length * 0.55, jaw[2] + 0.35],
        [jaw[0] * 0.88 + lean, jaw[1] - length, jaw[2] - 0.2],
      ]);
      const w = mix(1.55, 1.2, ax);
      addTube(out, PART.whisker, 10, 14, path, random(), (t) => [
        w * Math.min(1, 0.6 + t * 1.6) * Math.max(0, 1 - t ** 2.2),
        w * 0.62 * Math.max(0, 1 - t ** 2.4),
      ], grinLower);
    }
  }
}

/** Teeth, tongue and the dark behind them. aux.x says which. */
function addMouth(out: Sink, surface: Surface) {
  addGrid(out, PART.mouth, 14, 8, false, false, (u, v) => {
    const x = (u * 2 - 1) * 3.7;
    const y = mix(-3.1, -6.1, v);
    return { p: [x, y, surface(x, y) - 0.95], aux: [0, 0, 0] };
  });
  addGrid(out, PART.mouth, 18, 5, false, false, (u, v) => {
    const x = (u * 2 - 1) * 2.75;
    const y = mix(-3.1, -4.5 + 0.35 * (u * 2 - 1) ** 2, v);
    return { p: [x, y, surface(x, -3.6) - 0.6 - 0.1 * v], aux: [1, u, v] };
  });
  const z = surface(0, -4.6);
  const path = curve([
    [0, -4.7, z - 1.2], [0, -4.85, z + 0.1], [0, -5.7, z + 1.15], [0, -7.2, z + 1.1],
  ]);
  addGrid(out, PART.mouth, 14, 12, true, true, (u, t) => {
    const a = u * Math.PI * 2;
    const p = path(t);
    const w = 1.35 * Math.sqrt(Math.max(0, 1 - t ** 5));
    const across = Math.cos(a) * w;
    const thick = Math.sin(a) * 0.42 * Math.sqrt(Math.max(0, 1 - t ** 5));
    const to: V3 = [p[0] + across, p[1] + thick * (1 - t), p[2] + thick * t];
    // Rests folded away behind the teeth.
    const from: V3 = [across * 0.8, -5 + thick * 0.4, z - 1.3 - 0.4 * (1 - t)];
    return {
      p: from,
      aux: [2, Math.cos(a), t],
      tongue: [to[0] - from[0], to[1] - from[1], to[2] - from[2]],
    };
  });
}

export function buildHead(shape: HeadShape, faceted: boolean) {
  const out: Sink = { pos: [], part: [], mask: [], aux: [], blink: [], grin: [], tongue: [], index: [] };
  const surface = addFace(out, shape);
  addEar(out, 1, shape);
  addEar(out, -1, shape);
  if (shape.toy) {
    if (shape.groomed) addSweptHair(out, shape);
    else addHair(out, shape);
    addMouth(out, surface);
    if (shape.beard > 0.5) addWhiskers(out, surface, shape.groomed);
  } else {
    addHair(out, shape);
  }
  if (shape.cap) addCap(out, shape);

  let geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(out.pos), 3));
  geometry.setAttribute("part", new BufferAttribute(new Float32Array(out.part), 1));
  geometry.setAttribute("mask", new BufferAttribute(new Float32Array(out.mask), 4));
  geometry.setAttribute("aux", new BufferAttribute(new Float32Array(out.aux), 3));
  geometry.setAttribute("blink", new BufferAttribute(new Float32Array(out.blink), 3));
  if (shape.toy) {
    geometry.setAttribute("grin", new BufferAttribute(new Float32Array(out.grin), 3));
    geometry.setAttribute("tongue", new BufferAttribute(new Float32Array(out.tongue), 3));
  }
  geometry.setIndex(out.index);

  if (faceted) {
    // One flat colour per triangle. Eyes and the cap badge stay per-pixel.
    geometry = geometry.toNonIndexed();
    const part = geometry.getAttribute("part");
    for (const name of ["mask", "aux"]) {
      const attr = geometry.getAttribute(name);
      for (let i = 0; i < attr.count; i += 3) {
        if (part.getX(i) !== PART.skin && part.getX(i) !== PART.hair) continue;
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
