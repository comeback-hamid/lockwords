// Kai's motion engine: the reference renderer of docs/design/CHARACTER-KAI-V2.html (createKai > step), as worklets.
// It reads only kai-spec.json (made from the guide by `npm run kai:spec`). One call of `kaiStep` = one frame:
// it turns a state, the time and the live values (voice, look) into the pose to draw. No React, no views here.
import SPEC from './kai-spec.json';

const NUM = ['lift', 'tilt', 'sx', 'sy', 'scale', 'alpha', 'lean', 'stretch', 'stem', 'leafL', 'leafR', 'armL', 'armR', 'faceDx', 'faceDy', 'eyeS', 'eyeDx', 'eyeDy', 'cheek'] as const;
type NumKey = (typeof NUM)[number];

/** A pose: the numbers of the guide's "poseFields", the three face shapes and the prop. */
export type KaiPose = Record<NumKey, number> & { eyes: string; brows: string; mouth: string; prop: string | null };
/** What to draw this frame. `blink` scales the eyes' height; `t` is the engine's clock in ms (-1 = a still picture). */
export type KaiDrawn = KaiPose & { blink: number; mouthW: number; mouthH: number; lvl: number; t: number };
/** Live values from the app. `level` is the voice from 0 to 1 (-1 = none: Kai fakes it). `rest` fades the small moves out. */
export type KaiInput = { level: number; lookX: number; lookY: number; rest: boolean };

type Frame = Partial<KaiPose> & { at: number; ease?: string };
type Keys = { durationMs: number; repeat?: number | string; altTilt?: boolean; snapStart?: boolean; frames: Frame[] };
type StateSpec = {
  pose: Partial<KaiPose>;
  keys?: Keys;
  overlay?: boolean;
  noBlink?: boolean;
  bind?: string;
  ambient?: { breathe?: boolean | string; sway?: boolean };
  holdMs?: number;
  returnsTo?: string;
};

const STATES = SPEC.states as unknown as Record<string, StateSpec>;
const D = SPEC.poseDefaults as KaiPose;
const A = SPEC.ambient;
const R = SPEC.rules;
const TAU = Math.PI * 2;

export const kaiStateSpec = (name: string): StateSpec => STATES[name] ?? STATES.idle;

/** Everything the engine remembers between frames. A plain object, so it can live in a shared value. */
export type KaiMem = {
  state: string;
  mood: string;
  now: number;
  t0: number;
  snap: boolean;
  cur: Record<NumKey, number>;
  from: KaiPose;
  eyes: string;
  brows: string;
  mouth: string;
  swapT0: number;
  swapDone: boolean;
  blinkAt: number;
  blinkNext: number;
  blinkTwice: boolean;
  leafLx: number;
  leafLv: number;
  leafRx: number;
  leafRv: number;
  lastLift: number;
  lastLean: number;
  lvl: number;
  fakeT: number;
  fakeTarget: number;
  lookSx: number;
  lookSy: number;
  energy: number;
};

function clamp(v: number, a: number, b: number) {
  'worklet';
  return Math.max(a, Math.min(b, v));
}
function ease(name: string | undefined, x: number) {
  'worklet';
  if (name === 'out') return 1 - Math.pow(1 - x, 3);
  if (name === 'in') return x * x * x;
  if (name === 'back') return 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2);
  if (name === 'linear') return x;
  return 0.5 - 0.5 * Math.cos(Math.PI * x);
}

/** The pose of a state with no motion: the Figma picture. A reaction (overlay) sits on the mood under it. */
export function kaiBasePose(state: string, mood: string): KaiPose {
  'worklet';
  const s = STATES[state] ?? STATES.idle;
  if (s.overlay) return Object.assign({}, D, (STATES[mood] ?? STATES.idle).pose, s.pose);
  return Object.assign({}, D, s.pose);
}

/** A still picture of a state (Reduce Motion, a hidden screen, tests). */
export function kaiStill(state: string, mood: string): KaiDrawn {
  'worklet';
  return Object.assign(kaiBasePose(state, mood), { blink: 1, mouthW: 1, mouthH: 1, lvl: 0, t: -1 });
}

export function newKaiMem(state: string, mood: string): KaiMem {
  'worklet';
  const p = kaiBasePose(state, mood);
  const cur = {} as Record<NumKey, number>;
  for (const k of NUM) cur[k] = p[k];
  return {
    state, mood, now: 0, t0: 0, snap: false, cur, from: p,
    eyes: p.eyes, brows: p.brows, mouth: p.mouth,
    swapT0: -1, swapDone: false, blinkAt: 0, blinkNext: 1200, blinkTwice: false,
    leafLx: 0, leafLv: 0, leafRx: 0, leafRv: 0, lastLift: p.lift, lastLean: p.lean + p.tilt,
    lvl: 0, fakeT: 0, fakeTarget: 0.6, lookSx: 0, lookSy: 0, energy: 1,
  };
}

/** A new state starts now, from the pose Kai has. `mood` is the mood under a reaction. */
export function kaiSet(m: KaiMem, state: string, mood: string) {
  'worklet';
  const s = STATES[state] ?? STATES.idle;
  m.from = Object.assign({}, m.cur, { eyes: m.eyes, brows: m.brows, mouth: m.mouth, prop: null }) as KaiPose;
  m.state = STATES[state] ? state : 'idle';
  m.mood = mood;
  m.t0 = m.now;
  m.snap = !!(s.keys && s.keys.snapStart);
}

function withFrame(acc: KaiPose, f: Frame): KaiPose {
  'worklet';
  const b = Object.assign({}, acc, f) as KaiPose & { at?: number; ease?: string };
  delete b.at;
  delete b.ease;
  return b;
}

/** u = 0..1 inside one play of the keys. The rule is "timeline" in the guide. */
function sampleKeys(K: Keys, u: number, cyc: number, start: KaiPose, base: KaiPose, out: KaiPose) {
  'worklet';
  let a = start, acc = base, at0 = 0, first = true;
  for (const f of K.frames) {
    const b = withFrame(acc, f);
    if (K.altTilt && cyc % 2 === 1 && f.tilt != null) b.tilt = -f.tilt;
    if (u < f.at) {
      let span = f.at - at0;
      if (first && cyc === 0) span = Math.min(span, R.entryMs / K.durationMs);
      const e = ease(f.ease, span <= 0 ? 1 : clamp((u - at0) / span, 0, 1));
      for (const k of NUM) out[k] = a[k] + (b[k] - a[k]) * e;
      const shapes = first ? b : a;
      out.eyes = shapes.eyes; out.brows = shapes.brows; out.mouth = shapes.mouth; out.prop = shapes.prop;
      return;
    }
    a = b; acc = b; at0 = f.at; first = false;
  }
  for (const k of NUM) out[k] = a[k];
  out.eyes = a.eyes; out.brows = a.brows; out.mouth = a.mouth; out.prop = a.prop;
}

/** One frame. `dt` in ms. `rand` gives 0..1 (blink times, the fake voice). Returns the pose to draw. */
export function kaiStep(m: KaiMem, dt: number, inp: KaiInput, rand: () => number): KaiDrawn {
  'worklet';
  m.now += dt;
  const now = m.now;
  const s = STATES[m.state] ?? STATES.idle;
  const tl = now - m.t0;

  // 0. Voice level: from the app, or the fake voice while Kai speaks or listens with no audio.
  let raw = 0;
  if (inp.level >= 0) raw = inp.level;
  else if (s.bind === 'voiceOut' || s.bind === 'voiceIn') {
    if (now >= m.fakeT) {
      const pause = rand() < 0.18;
      m.fakeTarget = pause ? 0.04 : 0.35 + rand() * 0.65;
      m.fakeT = now + (pause ? 180 + rand() * 220 : 70 + rand() * 110);
    }
    raw = m.fakeTarget * (s.bind === 'voiceIn' ? 0.8 : 1);
  }
  m.lvl += (raw - m.lvl) * (1 - Math.exp(-dt / 60));

  // 1. Target pose: the state's pose, or its timeline while that plays.
  const base = kaiBasePose(m.state, m.mood);
  const tgt = Object.assign({}, base);
  let keyed = false;
  const K = s.keys;
  if (K) {
    const reps = K.repeat === 'loop' ? Infinity : typeof K.repeat === 'number' ? K.repeat : 1;
    const cyc = Math.floor(tl / K.durationMs);
    if (cyc < reps) {
      keyed = true;
      let end = base;
      if (cyc > 0) for (const f of K.frames) end = withFrame(end, f);
      sampleKeys(K, (tl - cyc * K.durationMs) / K.durationMs, cyc, cyc === 0 ? m.from : end, cyc === 0 ? base : end, tgt);
    }
  }

  // 2. Glide every number to its target. Time based, so 60 Hz and 120 Hz look the same.
  if (m.snap) {
    for (const k of NUM) m.cur[k] = tgt[k];
  } else {
    const k1 = 1 - Math.exp(-dt / (keyed ? R.keyTauMs : R.poseTauMs));
    for (const k of NUM) m.cur[k] += (tgt[k] - m.cur[k]) * k1;
  }

  // 3. Face shapes swap. A change of the eye shape hides behind a blink.
  let blink = 1;
  if (m.snap) {
    m.eyes = tgt.eyes; m.brows = tgt.brows; m.mouth = tgt.mouth; m.swapT0 = -1;
  } else if (m.swapT0 >= 0) {
    const bt = now - m.swapT0;
    if (bt < R.faceCloseMs) blink = 1 + (0.1 - 1) * (bt / R.faceCloseMs);
    else {
      if (!m.swapDone) { m.eyes = tgt.eyes; m.brows = tgt.brows; m.mouth = tgt.mouth; m.swapDone = true; }
      const ot = (bt - R.faceCloseMs) / R.faceOpenMs;
      if (ot < 1) blink = 0.1 + 0.9 * ot;
      else m.swapT0 = -1;
    }
  } else if (tgt.eyes !== m.eyes) {
    m.swapT0 = now; m.swapDone = false;
  } else {
    m.brows = tgt.brows; m.mouth = tgt.mouth;
  }
  m.snap = false;

  // 4. Blink (open eyes only, never while resting).
  if (!s.noBlink && !inp.rest && m.eyes === 'open' && m.swapT0 < 0) {
    const B = A.blink;
    if (m.blinkAt === 0 && now >= m.blinkNext) m.blinkAt = now;
    if (m.blinkAt) {
      const bt = now - m.blinkAt;
      if (bt < B.closeMs) blink = 1 + (B.closedScale - 1) * (bt / B.closeMs);
      else if (bt < B.closeMs + B.openMs) blink = B.closedScale + (1 - B.closedScale) * ((bt - B.closeMs) / B.openMs);
      else {
        m.blinkAt = 0;
        const twice = !m.blinkTwice && rand() < B.doubleChance;
        m.blinkTwice = twice;
        m.blinkNext = now + (twice ? 130 : B.everyMs[0] + rand() * (B.everyMs[1] - B.everyMs[0]));
      }
    }
  } else if (m.swapT0 < 0) m.blinkAt = 0;

  // 5. The pose to draw = the glided pose + the small moves + live values.
  const d = Object.assign({}, m.cur) as Record<NumKey, number>;
  let mouthW = 1, mouthH = 1, mouth = m.mouth;
  m.energy += ((inp.rest ? 0 : 1) - m.energy) * (1 - Math.exp(-dt / 250));
  const inn = Math.min(1, tl / 400) * m.energy; // the small moves fade in, so a new state never jumps
  const amb = s.ambient;
  const breathe = amb && amb.breathe !== undefined ? amb.breathe : true;
  const sway = amb && amb.sway !== undefined ? amb.sway : true;
  if (breathe) {
    const Bq = breathe === 'slow' ? A.breatheSlow : A.breathe;
    const w = (0.5 - 0.5 * Math.cos((TAU * tl) / Bq.periodMs)) * inn;
    d.stretch += Bq.stretch * w; d.armL += Bq.arms * w; d.armR += Bq.arms * w;
  }
  if (sway) {
    const ph = (TAU * tl) / A.sway.periodMs;
    const late = Math.sin(ph - (TAU * A.sway.lagMs) / A.sway.periodMs) * inn;
    d.stem += A.sway.stem * Math.sin(ph) * inn; d.leafL += A.sway.leaf * late; d.leafR -= A.sway.leaf * late;
  }
  if (s.bind === 'voiceOut') {
    if (m.lvl < 0.08) mouth = 'smile';
    else { mouth = 'open'; mouthH = 0.35 + m.lvl; mouthW = 0.9 + 0.2 * m.lvl; }
    d.stretch += 0.02 * m.lvl; d.armL += 12 * (m.lvl - 0.4);
  }
  if (s.bind === 'voiceIn') { d.leafL += 8 * m.lvl; d.leafR += 8 * m.lvl; d.lean += 1.5 * m.lvl; d.eyeS += 0.05 * m.lvl; }
  if (s.bind === 'look') {
    const kq = 1 - Math.exp(-dt / 120);
    m.lookSx += (clamp(inp.lookX, -1, 1) - m.lookSx) * kq; m.lookSy += (clamp(inp.lookY, -1, 1) - m.lookSy) * kq;
    d.eyeDx += 3 * m.lookSx; d.eyeDy += 2 * m.lookSy; d.faceDx += 1.5 * m.lookSx; d.faceDy += m.lookSy;
    d.lean += 2 * m.lookSx; d.leafL -= 3 * m.lookSx; d.leafR += 3 * m.lookSx;
  }

  // 6. Follow-through: the two leaves hang on a spring and get kicked by the body's speed.
  const S = A.leafSpring, h = Math.min(dt, 34) / 1000;
  const vLift = h > 0 ? (d.lift - m.lastLift) / h : 0, vLean = h > 0 ? (d.lean + d.tilt - m.lastLean) / h : 0;
  const kick = -vLift * S.liftGain;
  for (let side = 0; side < 2; side++) {
    const target = clamp(kick + (side ? 1 : -1) * vLean * S.leanGain, -S.limit, S.limit);
    let x = side ? m.leafRx : m.leafLx, v = side ? m.leafRv : m.leafLv;
    for (let i = 0; i < 2; i++) { v += (-S.stiffness * (x - target) - S.damping * v) * (h / 2); x += v * (h / 2); }
    x = clamp(x, -24, 24);
    if (side) { m.leafRx = x; m.leafRv = v; } else { m.leafLx = x; m.leafLv = v; }
  }
  d.leafL += m.leafLx; d.leafR += m.leafRx;
  m.lastLift = d.lift; m.lastLean = d.lean + d.tilt;

  return Object.assign(d, { eyes: m.eyes, brows: m.brows, mouth, prop: tgt.prop, blink, mouthW, mouthH, lvl: m.lvl, t: now });
}
