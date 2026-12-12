// Intro card 4's "How a word grows" (Hamid's design, 2026-12-12: docs/design/lockwords-grow.json, a Lottie file,
// 360 × 386, 60 fps, 720 frames, markers seed 0 · sprout 98 · young 216 · bud 334 · flower 452 · bloom 570).
// The app does not ship a Lottie player: the file uses a small part of Lottie (shape layers, null parents, groups,
// paths, ellipses, rectangles, one fill or stroke per group, animated layer position, scale, rotation and opacity,
// no masks, mattes, expressions or trims). `growSpec` turns it into `grow-spec.json` (`npm run grow:gen`); the
// sampler below plays it with react-native-svg + Reanimated, on the phone and on the web, as the word garden does.
// The lettering in the file is outlined English, so its caption and label layers are left out of the art: the app
// draws them as its own text in the learner's language, on the same clock (the handoff's advice).
// No imports: Node scripts and tests run this file.

export type Keyframe = { t: number; s: number[]; e?: number[]; o?: { x: number | number[]; y: number | number[] }; i?: { x: number | number[]; y: number | number[] }; h?: number };
export type Track = number[] | Keyframe[]; // a fixed value, or keyframes
export type Transform = { a: number[]; p: Track; s: Track; r: Track; o: Track };
export type Shape =
  | { k: 'g'; m: number[]; o: number; c: Shape[] }
  | { k: 'path'; d: string; fill?: string; stroke?: string; op: number; w?: number; rule?: 'evenodd' };
export type GrowLayer = { n: string; ip: number; op: number; ks: Transform; shapes?: Shape[]; children?: GrowLayer[] };
export type GrowText = { key: number; ip: number; op: number; ks: Transform; color: Keyframe[] | string; box: number[] };
export type GrowSpec = { w: number; h: number; fr: number; op: number; markers: number[]; layers: GrowLayer[]; captions: GrowText[]; labels: GrowText[] };

type Lottie = { w: number; h: number; fr: number; op: number; markers: { tm: number; cm: string }[]; layers: LottieLayer[] };
type LottieLayer = { ind: number; ty: number; nm: string; ip: number; op: number; parent?: number; ks: Record<string, { a: number; k: unknown }>; shapes?: LottieItem[] };
type LottieItem = { ty: string; it?: LottieItem[]; [key: string]: unknown };
type Prop = { a: number; k: unknown };

// The caption layers (one line per marker) and the label layers (one under each stage), in marker order.
export const CAPTION_LAYERS = [110, 111, 112, 113, 114, 115];
export const LABEL_LAYERS = [126, 128, 130, 132, 134, 136];

const round = (v: number) => Math.round(v * 1000) / 1000 + 0; // + 0: no -0 (JSON drops the sign)
const hex = (c: number[]) => '#' + c.slice(0, 3).map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('');

function track(prop: Prop | undefined, fallback: number[]): Track {
  if (!prop) return fallback;
  if (prop.a !== 1) return (Array.isArray(prop.k) ? (prop.k as number[]) : [prop.k as number]).map(round);
  return (prop.k as Keyframe[]).map((kf) => ({ ...kf, s: kf.s.map(round), ...(kf.e ? { e: kf.e.map(round) } : {}) }));
}

function transformOf(ks: Record<string, Prop>): Transform {
  for (const skew of ['sk', 'sa']) if (ks[skew] && (ks[skew].a === 1 || ks[skew].k !== 0)) throw new Error('skew is not supported');
  const a = track(ks.a, [0, 0]);
  if (!Array.isArray(a) || typeof a[0] !== 'number') throw new Error('an animated anchor is not supported');
  return { a: (a as number[]).slice(0, 2), p: track(ks.p, [0, 0]), s: track(ks.s, [100, 100]), r: track(ks.r, [0]), o: track(ks.o, [100]) };
}

// A static matrix [a b c d e f] of a group transform: translate(p) · rotate(r) · scale(s) · translate(−a).
function staticMatrix(t: Transform): number[] {
  const v = (x: Track) => {
    if (typeof x[0] !== 'number') throw new Error('an animated group transform is not supported');
    return x as number[];
  };
  return matrixOf(v(t.a), v(t.p), v(t.s), v(t.r)[0]!).map(round);
}

export function matrixOf(a: number[], p: number[], s: number[], r: number): number[] {
  'worklet';
  const rad = (r * Math.PI) / 180;
  const c = Math.cos(rad);
  const h = Math.sin(rad);
  const sx = s[0]! / 100;
  const sy = s[1]! / 100;
  // R · S, then the anchor goes to the origin before it and the position after it.
  const m0 = c * sx;
  const m1 = h * sx;
  const m2 = -h * sy;
  const m3 = c * sy;
  return [m0, m1, m2, m3, p[0]! - (m0 * a[0]! + m2 * a[1]!), p[1]! - (m1 * a[0]! + m3 * a[1]!)];
}

export function multiply(m: number[], n: number[]): number[] {
  'worklet';
  return [m[0]! * n[0]! + m[2]! * n[1]!, m[1]! * n[0]! + m[3]! * n[1]!, m[0]! * n[2]! + m[2]! * n[3]!, m[1]! * n[2]! + m[3]! * n[3]!, m[0]! * n[4]! + m[2]! * n[5]! + m[4]!, m[1]! * n[4]! + m[3]! * n[5]! + m[5]!];
}

function pathData(sh: { c: boolean; v: number[][]; i: number[][]; o: number[][] }): string {
  const { v, i, o } = sh;
  if (v.length === 0) return '';
  const pt = (p: number[]) => `${round(p[0]!)} ${round(p[1]!)}`;
  let d = `M${pt(v[0]!)}`;
  const seg = (a: number, b: number) => {
    d += ` C${pt([v[a]![0]! + o[a]![0]!, v[a]![1]! + o[a]![1]!])} ${pt([v[b]![0]! + i[b]![0]!, v[b]![1]! + i[b]![1]!])} ${pt(v[b]!)}`;
  };
  for (let n = 1; n < v.length; n++) seg(n - 1, n);
  if (sh.c) {
    seg(v.length - 1, 0);
    d += ' Z';
  }
  return d;
}

function ellipseData(p: number[], s: number[]): string {
  const [cx, cy] = p as [number, number];
  const rx = s[0]! / 2;
  const ry = s[1]! / 2;
  return `M${round(cx - rx)} ${round(cy)} A${round(rx)} ${round(ry)} 0 1 0 ${round(cx + rx)} ${round(cy)} A${round(rx)} ${round(ry)} 0 1 0 ${round(cx - rx)} ${round(cy)} Z`;
}

function rectData(p: number[], s: number[], r: number): string {
  const x = p[0]! - s[0]! / 2;
  const y = p[1]! - s[1]! / 2;
  const w = s[0]!;
  const h = s[1]!;
  const k = Math.min(r, w / 2, h / 2);
  if (k <= 0) return `M${round(x)} ${round(y)} H${round(x + w)} V${round(y + h)} H${round(x)} Z`;
  return `M${round(x + k)} ${round(y)} H${round(x + w - k)} A${round(k)} ${round(k)} 0 0 1 ${round(x + w)} ${round(y + k)} V${round(y + h - k)} A${round(k)} ${round(k)} 0 0 1 ${round(x + w - k)} ${round(y + h)} H${round(x + k)} A${round(k)} ${round(k)} 0 0 1 ${round(x)} ${round(y + h - k)} V${round(y + k)} A${round(k)} ${round(k)} 0 0 1 ${round(x + k)} ${round(y)} Z`;
}

const fixed = (prop: unknown): number[] => {
  const p = prop as Prop;
  if (p.a === 1) throw new Error('an animated shape is not supported');
  return Array.isArray(p.k) ? (p.k as number[]) : [p.k as number];
};

// One group's items: its shapes, then one fill or stroke for all of them, then its transform (the file's only form).
function groupShapes(items: LottieItem[]): Shape[] {
  const out: Shape[] = [];
  const paths: string[] = [];
  for (const item of items) {
    if (item.ty === 'gr') {
      const tr = item.it!.find((x) => x.ty === 'tr') as unknown as Record<string, Prop> | undefined;
      const inner = groupShapes(item.it!.filter((x) => x.ty !== 'tr'));
      const t = tr ? transformOf(tr) : undefined;
      out.unshift({ k: 'g', m: t ? staticMatrix(t) : [1, 0, 0, 1, 0, 0], o: t ? (t.o as number[])[0]! / 100 : 1, c: inner });
    } else if (item.ty === 'sh') paths.push(pathData((item.ks as Prop).k as never));
    else if (item.ty === 'el') paths.push(ellipseData(fixed(item.p), fixed(item.s)));
    else if (item.ty === 'rc') paths.push(rectData(fixed(item.p), fixed(item.s), fixed(item.r)[0]!));
    else if (item.ty === 'fl' || item.ty === 'st') {
      const color = item.c as Prop;
      if (color.a === 1) throw new Error('an animated color is only supported on a label');
      const op = fixed(item.o)[0]! / 100;
      const d = paths.splice(0).join(' ');
      const shape: Shape = item.ty === 'fl' ? { k: 'path', d, fill: hex(color.k as number[]), op, ...(item.r === 2 ? { rule: 'evenodd' as const } : {}) } : { k: 'path', d, stroke: hex(color.k as number[]), op, w: fixed(item.w)[0]! };
      out.unshift(shape); // Lottie lists the top item first; SVG draws the last one on top
    } else if (item.ty !== 'tr') throw new Error(`shape type ${item.ty} is not supported`);
  }
  if (paths.length) throw new Error('a shape with no fill');
  return out;
}

// The points of a layer's outlined lettering, in the layer's own space (for where the app puts its own text).
function letterBox(items: LottieItem[], m: number[] = [1, 0, 0, 1, 0, 0], box = [Infinity, Infinity, -Infinity, -Infinity]): number[] {
  for (const item of items) {
    if (item.ty === 'gr') {
      const tr = item.it!.find((x) => x.ty === 'tr') as unknown as Record<string, Prop> | undefined;
      letterBox(item.it!, tr ? multiply(m, staticMatrix(transformOf(tr))) : m, box);
    } else if (item.ty === 'sh') {
      for (const [x, y] of ((item.ks as Prop).k as { v: number[][] }).v) {
        const px = m[0]! * x! + m[2]! * y! + m[4]!;
        const py = m[1]! * x! + m[3]! * y! + m[5]!;
        box[0] = Math.min(box[0]!, px);
        box[1] = Math.min(box[1]!, py);
        box[2] = Math.max(box[2]!, px);
        box[3] = Math.max(box[3]!, py);
      }
    }
  }
  return box;
}

function fillOf(items: LottieItem[]): Prop | undefined {
  for (const item of items) {
    if (item.ty === 'fl') return item.c as Prop;
    if (item.ty === 'gr') {
      const found = fillOf(item.it!);
      if (found) return found;
    }
  }
  return undefined;
}

function textOf(layer: LottieLayer, key: number): GrowText {
  const color = fillOf(layer.shapes ?? []);
  if (!color) throw new Error(`no color on ${layer.nm}`);
  return {
    key,
    ip: layer.ip,
    op: layer.op,
    ks: transformOf(layer.ks as Record<string, Prop>),
    color: color.a === 1 ? (color.k as Keyframe[]).map((kf) => ({ ...kf, s: [...kf.s], ...(kf.e ? { e: [...kf.e] } : {}) })) : hex(color.k as number[]),
    box: letterBox(layer.shapes ?? []).map(round),
  };
}

export function growSpec(lottie: Lottie): GrowSpec {
  const text = new Set([...CAPTION_LAYERS, ...LABEL_LAYERS]);
  const byInd = new Map(lottie.layers.map((l) => [l.ind, l]));
  const layerOf = (l: LottieLayer): GrowLayer => ({
    n: l.nm,
    ip: l.ip,
    op: l.op,
    ks: transformOf(l.ks as Record<string, Prop>),
    ...(l.ty === 4 ? { shapes: groupShapes(l.shapes ?? []) } : {}),
    ...(l.ty === 3 ? { children: [] } : {}),
  });
  for (const l of lottie.layers) {
    if (l.ty !== 3 && l.ty !== 4) throw new Error(`layer type ${l.ty} is not supported`);
    if (l.parent !== undefined && byInd.get(l.parent)?.ty !== 3) throw new Error('only a null layer can be a parent');
  }
  // Bottom first (SVG order). A null layer holds its children; the file keeps each null's family together.
  const made = new Map<number, GrowLayer>();
  const top: GrowLayer[] = [];
  for (const l of [...lottie.layers].reverse()) {
    if (text.has(l.ind)) continue;
    const layer = layerOf(l);
    made.set(l.ind, layer);
    if (l.parent === undefined) top.push(layer);
    else made.get(l.parent)!.children!.push(layer);
  }
  const textLayer = (ind: number, key: number) => textOf(byInd.get(ind)!, key);
  return {
    w: lottie.w,
    h: lottie.h,
    fr: lottie.fr,
    op: lottie.op,
    markers: lottie.markers.map((m) => m.tm),
    layers: top,
    captions: CAPTION_LAYERS.map(textLayer),
    labels: LABEL_LAYERS.map(textLayer),
  };
}

// BEGIN SAMPLER (worklets: the app's player runs them on the UI thread; tests and scripts run them in Node)
function bezier(t: number, a: number, b: number) {
  'worklet';
  const u = 1 - t;
  return 3 * u * u * t * a + 3 * u * t * t * b + t * t * t;
}

// Lottie's easing: the curve (0,0) (o.x,o.y) (i.x,i.y) (1,1); x is time, y is progress.
export function ease(x: number, ox: number, oy: number, ix: number, iy: number): number {
  'worklet';
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let lo = 0;
  let hi = 1;
  let t = x;
  for (let n = 0; n < 24; n++) {
    t = (lo + hi) / 2;
    if (bezier(t, ox, ix) < x) lo = t;
    else hi = t;
  }
  return bezier(t, oy, iy);
}

const pick = (v: number | number[] | undefined, n: number, fallback: number) => {
  'worklet';
  if (v === undefined) return fallback;
  if (typeof v === 'number') return v;
  return v[n] ?? v[0] ?? fallback;
};

export function sample(track: Track, frame: number): number[] {
  'worklet';
  if (track.length === 0 || typeof track[0] === 'number') return track as number[];
  const kfs = track as Keyframe[];
  const first = kfs[0]!;
  if (frame <= first.t) return first.s;
  for (let n = 0; n < kfs.length - 1; n++) {
    const kf = kfs[n]!;
    const next = kfs[n + 1]!;
    if (frame >= next.t) continue;
    const to = kf.e ?? next.s;
    if (kf.h === 1) return kf.s;
    const x = (frame - kf.t) / (next.t - kf.t);
    const out: number[] = [];
    for (let d = 0; d < kf.s.length; d++) {
      const y = ease(x, pick(kf.o?.x, d, 0), pick(kf.o?.y, d, 0), pick(kf.i?.x, d, 1), pick(kf.i?.y, d, 1));
      out.push(kf.s[d]! + (to[d]! - kf.s[d]!) * y);
    }
    return out;
  }
  const last = kfs[kfs.length - 1]!;
  return last.s.length ? last.s : (kfs[kfs.length - 2]?.e ?? last.s);
}

export function layerMatrix(ks: Transform, frame: number): number[] {
  'worklet';
  return matrixOf(ks.a, sample(ks.p, frame), sample(ks.s, frame), sample(ks.r, frame)[0]!);
}

export function layerOpacity(ks: Transform, frame: number): number {
  'worklet';
  return sample(ks.o, frame)[0]! / 100;
}

export const shown = (layer: { ip: number; op: number }, frame: number) => {
  'worklet';
  return frame >= layer.ip && frame < layer.op;
};

export function colorAt(color: Keyframe[] | string, frame: number): string {
  'worklet';
  if (typeof color === 'string') return color;
  const c = sample(color, frame);
  const part = (v: number) => {
    const s = Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16);
    return s.length === 1 ? '0' + s : s;
  };
  return '#' + part(c[0]!) + part(c[1]!) + part(c[2]!);
}
// END SAMPLER

// One frame as an SVG string (tests, and pictures for Figma and the PR). The text layers are not in it.
export function growFrameSvg(spec: GrowSpec, frame: number): string {
  const num = (v: number) => String(round(v));
  const shape = (s: Shape): string => {
    if (s.k === 'g') return `<g transform="matrix(${s.m.map(num).join(' ')})"${s.o < 1 ? ` opacity="${num(s.o)}"` : ''}>${s.c.map(shape).join('')}</g>`;
    const paint = s.fill ? `fill="${s.fill}"${s.op < 1 ? ` fill-opacity="${num(s.op)}"` : ''}${s.rule ? ` fill-rule="${s.rule}"` : ''}` : `fill="none" stroke="${s.stroke}" stroke-width="${num(s.w ?? 1)}" stroke-linecap="round" stroke-linejoin="round"${s.op < 1 ? ` stroke-opacity="${num(s.op)}"` : ''}`;
    return `<path d="${s.d}" ${paint}/>`;
  };
  const layer = (l: GrowLayer): string => {
    const m = layerMatrix(l.ks, frame).map(num).join(' ');
    if (l.children) return `<g transform="matrix(${m})">${l.children.map(layer).join('')}</g>`;
    if (!shown(l, frame)) return '';
    const o = layerOpacity(l.ks, frame);
    if (o <= 0) return '';
    return `<g transform="matrix(${m})"${o < 1 ? ` opacity="${num(o)}"` : ''}>${(l.shapes ?? []).map(shape).join('')}</g>`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${spec.w} ${spec.h}" width="${spec.w}" height="${spec.h}">${spec.layers.map(layer).join('')}</svg>\n`;
}

// Which frames a step of the story covers, with a little room on each side (the line changes on a JS timer, the art
// on the UI thread: they may be a few frames apart).
export function stepWindow(spec: GrowSpec, step: number): [number, number] {
  const from = spec.markers[step] ?? 0;
  const to = spec.markers[step + 1] ?? spec.op;
  return [from - 10, step + 1 >= spec.markers.length ? spec.op + 1 : to + 30];
}

const trackMoves = (track: Track, lo: number, hi: number) => {
  if (track.length === 0 || typeof track[0] === 'number') return false;
  const kfs = track as Keyframe[];
  for (let n = 0; n < kfs.length - 1; n++) {
    const kf = kfs[n]!;
    const to = kf.e ?? kfs[n + 1]!.s;
    const changes = kf.h !== 1 && kf.s.some((v, d) => v !== to[d]);
    if (changes && kf.t < hi && kfs[n + 1]!.t > lo) return true;
  }
  return false;
};

// Does the layer move, fade, come or go between frames lo and hi? A layer that does not is drawn still there: only
// what moves in a step runs on every frame (the phone's work, and Jest's).
export function movesIn(layer: GrowLayer, lo: number, hi: number): boolean {
  const ks = layer.ks;
  if (trackMoves(ks.p, lo, hi) || trackMoves(ks.s, lo, hi) || trackMoves(ks.r, lo, hi)) return true;
  if (layer.children) return false;
  return trackMoves(ks.o, lo, hi) || (layer.ip > lo && layer.ip < hi) || (layer.op > lo && layer.op < hi);
}

// Is any of it on screen between lo and hi (a null layer: any of its children)?
export function seenIn(layer: GrowLayer, lo: number, hi: number): boolean {
  if (layer.children) return layer.children.some((child) => seenIn(child, lo, hi));
  return layer.ip < hi && layer.op > lo;
}
