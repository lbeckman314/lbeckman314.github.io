// The looks being compared. Each is a head shape plus a way of shading it.
import { Color, ShaderMaterial, BackSide, DoubleSide, Vector2, Vector3 } from "three";
import { LIKENESS, type HeadShape } from "./head";

export type LookName = "sixty-four" | "papercraft" | "ink" | "clay" | "vinyl" | "vinyl-natural";

export interface Look {
  shape: HeadShape;
  shading: "gouraud" | "facet" | "toon" | "clay" | "vinyl";
  /** Render height in pixels; unset means full resolution. */
  scanlines?: number;
  outline?: number;
  /** Size and height in the frame, where the default doesn't fit. */
  scale?: number;
  raise?: number;
  /** Turn the whole head towards the pointer, not just the eyes. */
  follow?: boolean;
  /** Spring stiffness and damping: how the face snaps back. */
  spring: [number, number];
  /** Radius, in cm, of what a grab pulls along. */
  grab: number;
  colors: Record<"skin" | "blush" | "lip" | "beard" | "brow" | "hair" | "tips" | "cap" | "badge" | "iris", string>;
}

const colors = {
  skin: "#e9b9a2",
  blush: "#dd8d7e",
  lip: "#cc8078",
  beard: "#9c6744",
  brow: "#6d503c",
  hair: "#6e5240",
  tips: "#aa8560",
  cap: "#2b2f3a",
  badge: "#f1eee8",
  iris: "#8d9fa4",
};

export const LOOKS: Record<LookName, Look> = {
  "sixty-four": {
    shape: { ...LIKENESS, subdivide: 1, eyes: 1.06 },
    shading: "gouraud",
    scanlines: 240,
    spring: [150, 7],
    grab: 6.5,
    colors: { ...colors, skin: "#f2bd9f", cap: "#2c3350" },
  },
  papercraft: {
    shape: { ...LIKENESS, subdivide: 1 },
    shading: "facet",
    spring: [260, 15],
    grab: 5.5,
    colors,
  },
  ink: {
    shape: { ...LIKENESS, subdivide: 2, eyes: 1.06 },
    shading: "toon",
    outline: 0.13,
    spring: [120, 5],
    grab: 6,
    colors: { ...colors, skin: "#f6c8ae", blush: "#ee9c8a", tips: "#b98c5e", cap: "#30343f" },
  },
  clay: {
    shape: { ...LIKENESS, subdivide: 2, exaggerate: 0.3, eyes: 1.12, nose: 1.04 },
    shading: "clay",
    spring: [80, 8],
    grab: 7.5,
    colors: { ...colors, skin: "#f0bea6", cap: "#343a4d" },
  },
  vinyl: {
    shape: {
      ...LIKENESS, subdivide: 2, eyes: 1.5, nose: 0.9, soften: 5, beard: 1, toy: true,
      groomed: true,
    },
    shading: "vinyl",
    scale: 0.88,
    raise: 1.5,
    spring: [110, 6],
    grab: 7,
    colors: {
      skin: "#edbfa2", blush: "#e59483", lip: "#cf8a7c", beard: "#dba548", brow: "#bd8a3f",
      hair: "#d29a3c", tips: "#edc067", cap: "#2b2c31", badge: "#f1eee8", iris: "#5a92dc",
    },
  },
  "vinyl-natural": {
    shape: { ...LIKENESS, subdivide: 2, eyes: 1.4, nose: 0.95, soften: 3, beard: 1, toy: true },
    shading: "vinyl",
    scale: 0.92,
    raise: 0.9,
    follow: true,
    spring: [110, 6],
    grab: 7,
    colors: {
      skin: "#efc2a8", blush: "#e39385", lip: "#cf8a7c", beard: "#b0754a", brow: "#7d5a3f",
      hair: "#916a49", tips: "#bf9466", cap: "#2b2c31", badge: "#f1eee8", iris: "#7ba0b8",
    },
  },
};

const VERTEX = /* glsl */ `
attribute float part;
attribute vec4 mask;
attribute vec3 aux;
varying float vPart;
varying vec4 vMask;
varying vec3 vAux;
varying vec3 vNormalV;
varying vec3 vView;
varying vec3 vRest;
varying float vLight;
uniform vec3 uKey;
void main() {
  vPart = part;
  vMask = mask;
  vAux = aux;
  vNormalV = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = -mv.xyz;
  vRest = position;
  vLight = max(dot(vNormalV, uKey), 0.0);
  gl_Position = projectionMatrix * mv;
}`;

const FRAGMENT = /* glsl */ `
varying float vPart;
varying vec4 vMask;
varying vec3 vAux;
varying vec3 vNormalV;
varying vec3 vView;
varying vec3 vRest;
varying float vLight;
uniform vec3 uKey;
uniform vec2 uLook;
uniform float uBeard;
uniform float uCap;
uniform vec3 cSkin, cBlush, cLip, cBeard, cBrow, cHair, cTips, cCap, cBadge, cIris;

#ifdef FACET
#define LIP step(0.7, vMask.z)
#else
#define LIP 1.0
#endif

#ifdef VINYL
#define HIGHLIGHT 0.15
#else
#define HIGHLIGHT 0.1
#endif

float bar(vec2 p, vec2 a, vec2 b, float r) {
  vec2 d = b - a;
  return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)) - r;
}
// Crossed pick and hammer.
float badge(vec2 p) {
  float d = min(bar(p, vec2(-1.7, -1.5), vec2(1.1, 1.25), 0.2),
                bar(p, vec2(1.7, -1.5), vec2(-1.1, 1.25), 0.2));
  d = min(d, bar(p, vec2(-1.75, 0.75), vec2(-0.6, 1.75), 0.36));
  vec2 q = p - vec2(0.2, 0.35);
  float arc = abs(length(q) - 1.45) - 0.2;
  float wedge = dot(normalize(q), normalize(vec2(1.0, 1.0)));
  return min(d, max(arc, (0.62 - wedge) * 1.6));
}
// Crisp styles redraw mask edges per pixel; soft ones let them blur.
float edge(float m) {
#if defined(TOON)
  float w = fwidth(m) + 1e-4;
  return smoothstep(0.5 - w, 0.5 + w, m);
#elif defined(CLAY)
  return smoothstep(0.3, 0.7, m);
#elif defined(VINYL)
  return smoothstep(0.4, 0.6, m);
#elif defined(FACET)
  return smoothstep(0.1, 0.85, m);
#else
  return m;
#endif
}
float line(float d) {
  float w = fwidth(d) + 1e-4;
  return smoothstep(w, -w, d);
}
#ifdef GOURAUD
float bayer(vec2 p) {
  vec2 a = floor(mod(p, 4.0));
  vec2 lo = mod(a, 2.0), hi = floor(a / 2.0);
  float m = 4.0 * mod(2.0 * lo.x + 3.0 * lo.y, 4.0) + mod(2.0 * hi.x + 3.0 * hi.y, 4.0);
  return m / 16.0 - 0.47;
}
#endif
#ifdef FACET
float hash(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5); }
#endif

void main() {
  vec3 view = normalize(vView);
  vec3 n = normalize(vNormalV);
#ifdef FACET
  n = normalize(cross(dFdx(vView), dFdy(vView)));
  if (dot(n, view) < 0.0) n = -n;
#endif
  vec3 base;
  float gloss = 0.12;
  if (vPart < 0.5) {
    base = mix(cSkin, cBlush, clamp(vAux.x, 0.0, 1.0) * 0.6);
    base = mix(base, cLip, edge(vMask.z * LIP));
    base = mix(base, cHair, edge(vAux.y));
#ifdef VINYL
    // The raised beard shades the skin beside it.
    base *= 1.0 - 0.2 * uBeard * smoothstep(0.02, 0.4, vMask.x);
#endif
    base = mix(base, cBeard, edge(vMask.x) * uBeard);
    base = mix(base, cBrow, edge(vMask.y * 0.85) * 0.85);
#ifdef VINYL
    base = mix(base, vec3(0.13, 0.1, 0.1), smoothstep(0.74, 0.82, vAux.z));
#else
    base = mix(base, cBrow * 0.45, smoothstep(0.35, 0.9, vAux.z) * 0.8);
#endif
    base = mix(base, cLip * 0.42, smoothstep(0.62, 0.95, vMask.w));
#ifdef VINYL
    // Shade cast by the brim.
    base *= 1.0 - 0.42 * uCap * step(0.0, vRest.z) * smoothstep(3.5, 4.0, vRest.y + 0.012 * vRest.x * vRest.x);
#endif
  } else if (vPart < 1.5) {
    vec3 d = normalize(vAux);
    vec3 look = normalize(vec3(uLook, 1.0));
    float a = acos(clamp(dot(d, look), -1.0, 1.0));
    base = vec3(0.97, 0.96, 0.94);
#ifdef VINYL
    base = mix(base, cIris * 0.5, line(a - 0.72));
    base = mix(base, cIris * (0.95 - 0.75 * (d.y - look.y)), line(a - 0.65));
    base = mix(base, vec3(0.04), line(a - 0.38));
    base *= 0.72 + 0.28 * smoothstep(0.62, 0.2, d.y);
#else
    base = mix(base, cIris * 0.45, line(a - 0.6));
    base = mix(base, cIris, line(a - 0.52));
    base = mix(base, vec3(0.05), line(a - 0.25));
#endif
    base = mix(base, vec3(1.0), line(length(d - normalize(look + vec3(-0.2, 0.24, 0.0))) - HIGHLIGHT));
#ifdef VINYL
    gloss = 0.0;
#else
    gloss = 0.6;
#endif
  } else if (vPart < 2.5) {
    base = cCap;
    if (vAux.z > 0.99) base = mix(base, cBadge, line(badge((vAux.xy - vec2(0.0, 9.1)) / 1.25) * 1.25));
  } else if (vPart > 5.5) {
    gloss = 0.3;
    if (vAux.x < 0.5) base = vec3(0.2, 0.06, 0.07);
    else if (vAux.x < 1.5) base = vec3(0.97, 0.96, 0.93) * (1.0 - 0.1 * smoothstep(0.9, 1.0, cos(vAux.y * 6.283 * 8.0)));
    else base = vec3(0.88, 0.42, 0.43) * (1.0 - 0.16 * smoothstep(0.25, 0.0, abs(vAux.y)));
  } else if (vPart > 4.5) {
    base = cBeard * (0.97 + 0.05 * sin(vAux.z * 25.13)) * mix(1.0, 0.9, vAux.y);
    gloss = 0.22;
  } else if (vPart > 3.5) {
    base = mix(cHair, cTips, clamp(vAux.x * 0.45 + vAux.y * vAux.y * 0.6, 0.0, 1.0));
#if defined(TOON)
    base = mix(cHair, cTips, step(0.52, vAux.x * 0.5 + vAux.y * 0.35 + 0.12 * sin(vAux.z * 18.85 + vAux.x * 9.0)));
#elif defined(CLAY)
    // Fine grooves along each lock.
    base *= 0.93 + 0.07 * sin(vAux.z * 6.283 * 7.0 + vAux.x * 20.0);
    gloss = 0.2;
#elif defined(VINYL)
    base = mix(cHair, cTips, 0.5 + 0.5 * sin(vAux.z * 25.13 + vAux.x * 20.0));
    base = mix(base, cHair, 0.45);
    gloss = 0.24;
#endif
  } else {
    base = cCap * (vAux.x > 0.5 ? 0.62 : 1.12);
  }

  float key = max(dot(n, uKey), 0.0);
  float sky = 0.5 + 0.5 * n.y;
  vec3 color;
#if defined(TOON)
  float w = fwidth(key) + 1e-3;
  float lit = smoothstep(0.17 - w, 0.17 + w, key);
  color = base * mix(vec3(0.66, 0.6, 0.74), vec3(1.0), vPart > 0.5 && vPart < 1.5 ? 1.0 : lit);
  float rim = 1.0 - max(dot(n, view), 0.0);
  float rw = fwidth(rim) + 1e-3;
  color += 0.13 * smoothstep(0.62 - rw, 0.62 + rw, rim) * lit;
#elif defined(CLAY)
  float wrap = clamp((dot(n, uKey) + 0.45) / 1.45, 0.0, 1.0);
  float spec = pow(max(dot(n, normalize(uKey + view)), 0.0), 28.0);
  float rim = pow(1.0 - max(dot(n, view), 0.0), 3.0);
  color = base * (mix(vec3(0.42, 0.33, 0.4), vec3(0.62, 0.62, 0.66), sky) + 0.62 * wrap * vec3(1.0, 0.95, 0.86));
  color += spec * gloss + rim * vec3(0.2, 0.17, 0.22);
#elif defined(VINYL)
  float facing = max(dot(n, view), 0.0);
  float wrap = clamp((dot(n, uKey) + 0.4) / 1.4, 0.0, 1.0);
  float spec = pow(max(dot(n, normalize(uKey + view)), 0.0), 22.0);
  color = base * (mix(vec3(0.44, 0.34, 0.32), vec3(0.58, 0.58, 0.6), sky) + 0.56 * wrap * vec3(1.0, 0.97, 0.9));
  // Creases between locks fall away into a warm shadow.
  if (vPart > 3.5 && vPart < 5.5) {
    color *= mix(vec3(0.5, 0.36, 0.24), vec3(1.0), smoothstep(0.05, 0.75, facing));
    // Undersides and the hair behind the neck.
    color *= mix(vec3(0.62, 0.48, 0.36), vec3(1.0), smoothstep(-0.9, 0.1, n.y + 0.4 * facing));
  }
  color += spec * gloss + pow(1.0 - facing, 3.0) * 0.06;
#elif defined(FACET)
  float grain = (hash(floor(n * 40.0)) - 0.5) * 0.05;
  color = base * (0.5 + 0.18 * sky + 0.5 * key + grain);
#else
  color = base * (0.52 + 0.62 * vLight);
  float up = vPart > 0.5 && vPart < 1.5 ? 0.12 : 0.0;
  color += up;
  color = floor(clamp(color, 0.0, 1.0) * 31.0 + 0.5 + bayer(gl_FragCoord.xy) * 0.9) / 31.0;
#endif
  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}`;

// Shading happens directly in display colour, so skip three's conversion.
const raw = (hex: string) => {
  const c = new Color().setStyle(hex, "srgb-linear");
  return new Vector3(c.r, c.g, c.b);
};

/** Stubble lets skin show through; a full beard hardly does. */
export const beardStrength = (beard: number) => 0.56 + 0.36 * beard;

export function headMaterial(look: Look) {
  const cap = (s: string) => `c${s[0].toUpperCase()}${s.slice(1)}`;
  return new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: DoubleSide,
    defines: { [look.shading.toUpperCase()]: 1 },
    uniforms: {
      uKey: { value: new Vector3(-0.42, 0.5, 0.85).normalize() },
      uLook: { value: new Vector2() },
      uBeard: { value: beardStrength(look.shape.beard) },
      uCap: { value: +look.shape.cap },
      ...Object.fromEntries(
        Object.entries(look.colors).map(([name, hex]) => [cap(name), { value: raw(hex) }]),
      ),
    },
  });
}

/** Inverted hull: the head again, inflated and seen from the inside. */
export function outlineMaterial(width: number) {
  return new ShaderMaterial({
    side: BackSide,
    uniforms: { uWidth: { value: width } },
    vertexShader: /* glsl */ `
      attribute float part;
      uniform float uWidth;
      void main() {
        float eye = step(0.5, part) * step(part, 1.5);
        vec3 p = position + normal * uWidth * (1.0 - eye);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `void main() { gl_FragColor = vec4(0.09, 0.07, 0.1, 1.0); }`,
  });
}
