/** Everything the face can do. Left and right are as seen on screen. */
export const NEUTRAL = {
  // Eyes. `joy` makes shut eyes curve upwards.
  shutL: 0, shutR: 0, squint: 0, wide: 0, joy: 0,
  // Brows. `tilt` lifts the inner ends (worried) or drops them (cross).
  browL: 0, browR: 0, tilt: 0,
  // Mouth.
  open: 0, curve: 0, width: 1, round: 0, skew: 0, teeth: 0, tongue: 0,
  flush: 0,
  // Whole head.
  nod: 0, roll: 0, bounce: 0, shake: 0,
};
export type Face = typeof NEUTRAL;

export const EXPRESSIONS = {
  neutral: {},
  smile: { curve: 1.35, width: 1.14, squint: 0.35, browL: 0.15, browR: 0.15, flush: 0.3 },
  grin: { open: 0.75, curve: 1, width: 1.12, teeth: 1, squint: 0.2, browL: 0.3, browR: 0.3, flush: 0.2 },
  laugh: { open: 1.15, curve: 1.1, width: 1.12, teeth: 1, shutL: 1, shutR: 1, joy: 1, browL: 0.7, browR: 0.7, flush: 0.6, nod: -0.12, bounce: 1 },
  wink: { shutL: 1, joy: 1, curve: 0.9, open: 0.4, width: 1.08, teeth: 1, browL: -0.3, browR: 0.6, skew: 0.3, roll: -0.12, flush: 0.2 },
  tongue: { open: 0.95, curve: 0.7, teeth: 1, tongue: 1, wide: 0.3, browL: 0.6, browR: 0.6, roll: 0.1 },
  surprised: { open: 1.25, width: 0.6, round: 1, wide: 1, browL: 1.2, browR: 1.2, tilt: 0.15, nod: -0.08 },
  sad: { curve: -1, width: 0.95, tilt: 1, browL: 0.25, browR: 0.25, shutL: 0.22, shutR: 0.22, nod: 0.16 },
  angry: { curve: -0.8, width: 1.05, tilt: -1.1, browL: -0.55, browR: -0.55, squint: 0.4, shutL: 0.14, shutR: 0.14, flush: 1, nod: 0.1, shake: 1 },
  sceptical: { curve: -0.15, skew: 0.6, browL: -0.45, browR: 1.15, squint: 0.3, shutL: 0.25, roll: 0.09 },
  sleepy: { shutL: 0.72, shutR: 0.72, browL: 0.35, browR: 0.35, tilt: 0.35, open: 0.3, width: 0.75, round: 0.5, nod: 0.2, roll: 0.1 },
  kiss: { shutL: 1, shutR: 1, width: 0.42, round: 1.3, open: 0.2, browL: 0.5, browR: 0.5, flush: 0.6, nod: -0.04 },
} satisfies Record<string, Partial<Face>>;
export type Expression = keyof typeof EXPRESSIONS;
export const EXPRESSION_NAMES = Object.keys(EXPRESSIONS) as Expression[];
