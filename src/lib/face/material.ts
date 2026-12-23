// Glossy vinyl shading for the head: one shader that colours every part.
import { Color, DoubleSide, ShaderMaterial, Vector2, Vector3 } from "three";

const COLORS = {
  skin: "#efc2a8",
  blush: "#e39385",
  lip: "#cf8a7c",
  beard: "#b0754a",
  brow: "#7d5a3f",
  hair: "#916a49",
  tips: "#bf9466",
  cap: "#2b2c31",
  badge: "#f1eee8",
  iris: "#7ba0b8",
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
void main() {
  vPart = part;
  vMask = mask;
  vAux = aux;
  vNormalV = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = -mv.xyz;
  vRest = position;
  gl_Position = projectionMatrix * mv;
}`;

const FRAGMENT = /* glsl */ `
varying float vPart;
varying vec4 vMask;
varying vec3 vAux;
varying vec3 vNormalV;
varying vec3 vView;
varying vec3 vRest;
uniform vec3 uKey;
uniform vec2 uLook;
uniform float uBeard;
uniform float uCap;
uniform float uFlush;
uniform vec3 cSkin, cBlush, cLip, cBeard, cBrow, cHair, cTips, cCap, cBadge, cIris;

#define LIP 1.0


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
float edge(float m) {
  return smoothstep(0.4, 0.6, m);
}
float line(float d) {
  float w = fwidth(d) + 1e-4;
  return smoothstep(w, -w, d);
}

void main() {
  vec3 view = normalize(vView);
  vec3 n = normalize(vNormalV);
  vec3 base;
  float gloss = 0.12;
  if (vPart < 0.5) {
    base = mix(cSkin, cBlush, clamp(vAux.x, 0.0, 1.0) * (0.6 + 0.4 * uFlush));
    base = mix(base, cLip, edge(vMask.z * LIP));
    base = mix(base, cHair, edge(vAux.y));
    // The raised beard shades the skin beside it.
    base *= 1.0 - 0.2 * uBeard * smoothstep(0.02, 0.4, vMask.x);
    base = mix(base, cBeard, edge(vMask.x) * uBeard);
    base = mix(base, cBrow, edge(vMask.y * 0.85) * 0.85);
    base = mix(base, vec3(0.13, 0.1, 0.1), smoothstep(0.74, 0.82, vAux.z));
    base = mix(base, cLip * 0.42, smoothstep(0.62, 0.95, vMask.w));
    // Shade cast by the brim.
    base *= 1.0 - 0.42 * uCap * step(0.0, vRest.z) * smoothstep(3.5, 4.0, vRest.y + 0.012 * vRest.x * vRest.x);
  } else if (vPart < 1.5) {
    vec3 d = normalize(vAux);
    vec3 look = normalize(vec3(uLook, 1.0));
    float a = acos(clamp(dot(d, look), -1.0, 1.0));
    base = vec3(0.97, 0.96, 0.94);
    base = mix(base, cIris * 0.5, line(a - 0.72));
    base = mix(base, cIris * (0.95 - 0.75 * (d.y - look.y)), line(a - 0.65));
    base = mix(base, vec3(0.04), line(a - 0.38));
    base *= 0.72 + 0.28 * smoothstep(0.62, 0.2, d.y);
    base = mix(base, vec3(1.0), line(length(d - normalize(look + vec3(-0.2, 0.24, 0.0))) - 0.15));
    gloss = 0.0;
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
    base = mix(cHair, cTips, 0.5 + 0.5 * sin(vAux.z * 25.13 + vAux.x * 20.0));
    base = mix(base, cHair, 0.45);
    gloss = 0.24;
  } else {
    base = cCap * (vAux.x > 0.5 ? 0.62 : 1.12);
  }

  float sky = 0.5 + 0.5 * n.y;
  vec3 color;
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
  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}`;

// Shading happens directly in display colour, so skip three's conversion.
const raw = (hex: string) => {
  const c = new Color().setStyle(hex, "srgb-linear");
  return new Vector3(c.r, c.g, c.b);
};

/** Stubble lets skin show through; a full beard hardly does. */
export const beardStrength = (beard: number) => 0.56 + 0.36 * beard;

export function headMaterial() {
  return new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: DoubleSide,
    uniforms: {
      uKey: { value: new Vector3(-0.42, 0.5, 0.85).normalize() },
      uLook: { value: new Vector2() },
      uBeard: { value: beardStrength(1) },
      uCap: { value: 0 },
      uFlush: { value: 0 },
      ...Object.fromEntries(
        Object.entries(COLORS).map(([name, hex]) => [
          `c${name[0].toUpperCase()}${name.slice(1)}`,
          { value: raw(hex) },
        ]),
      ),
    },
  });
}
