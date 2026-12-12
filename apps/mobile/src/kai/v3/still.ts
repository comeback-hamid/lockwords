// Kai as one still picture (an SVG string), drawn from the guide's parts and a state's pose (guide 2.2, "transforms").
// For the pictures made by scripts: the widget's Kai (`npm run widget:kai`) and the splash (`npm run splash:gen`).
// Live Kai on screens is `kai-figure.tsx`. Pure, with no imports, so the scripts can run it in Node: pass the spec in
// (src/kai/v3/kai-spec.json, made by `npm run kai:spec`).

/** The ten moods of the guide's group "Moods" (and of the Figma "Kai" component set). */
export const KAI_MOOD_NAMES = ['idle', 'hello', 'celebrate', 'thinking', 'listening', 'speaking', 'newWord', 'hardWord', 'mastered', 'sleepy'] as const;
export type KaiMood = (typeof KAI_MOOD_NAMES)[number];

type Pose = Record<string, number | string | null>;
type PropSpec = { svg?: string; star?: string; items?: ((number | string)[] | string)[] };
export type StillSpec = {
  box: number[];
  pivots: Record<string, number[]>;
  parts: Record<string, string>;
  eyes: Record<string, string>;
  brows: Record<string, string>;
  mouths: Record<string, string>;
  props: Record<string, unknown>;
  poseDefaults: Record<string, unknown>;
  states: Record<string, unknown>;
};
export type StillOptions = { shadow?: boolean; props?: boolean };

const q = (svg: string) => svg.replace(/'/g, '"');
const n = (v: unknown) => Math.round(Number(v) * 1000) / 1000;
const about = (p: number[], sx: number, sy: number) => `translate(${p[0]} ${p[1]}) scale(${n(sx)} ${n(sy)}) translate(${-p[0]} ${-p[1]})`;

/** The pose a state shows with no motion: the defaults, then the state's own pose. */
export function stillPose(spec: StillSpec, state: string): Pose {
  const s = (spec.states[state] ?? spec.states.idle) as { pose?: Pose };
  return { ...(spec.poseDefaults as Pose), ...(s.pose ?? {}) };
}

/** A prop drawn still: its picture, its stars and its dots, in the 240 × 260 box. */
function propSvg(name: string, p: PropSpec): string {
  const items = (p.items ?? []).map((it) => {
    if (typeof it === 'string') return q(it);
    const [x, y, size, color] = it as [number, number, number, string];
    if (p.star) return `<path transform="translate(${x} ${y}) scale(${n(size / 10)})" d="${p.star}" fill="${color}"/>`;
    return `<circle cx="${x}" cy="${y}" r="${size}" fill="${color}"/>`;
  });
  return `<g data-prop="${name}">${p.svg ? q(p.svg) : ''}${items.join('')}</g>`;
}

/** One state of Kai as a whole SVG, in the order and with the transforms the guide draws him. */
export function stillSvg(spec: StillSpec, state: string, { shadow = true, props = true }: StillOptions = {}): string {
  const d = stillPose(spec, state);
  const P = spec.pivots;
  const num = (k: string) => Number(d[k] ?? 0);
  const part = (id: string) => q(spec.parts[id] ?? '');
  const [W, H] = spec.box;
  const eye = (pin: number[]) =>
    `<g transform="translate(${n(pin[0] + num('eyeDx'))} ${n(pin[1] + num('eyeDy'))}) scale(${n(Math.max(0.02, num('eyeS')))})">${q(spec.eyes[String(d.eyes)] ?? '')}</g>`;
  const face =
    `<g transform="translate(${n(num('faceDx'))} ${n(num('faceDy'))})">` +
    `<g opacity="${n(num('cheek'))}">${part('cheeks')}</g>` +
    q(spec.brows[String(d.brows)] ?? '') +
    eye(P.eyeL) +
    eye(P.eyeR) +
    `<g transform="translate(${P.mouth[0]} ${P.mouth[1]})">${q(spec.mouths[String(d.mouth)] ?? '')}</g>` +
    `</g>`;
  const sprout =
    `<g transform="rotate(${n(num('stem'))} ${P.stemBase[0]} ${P.stemBase[1]})">` +
    part('stem') +
    `<g transform="rotate(${n(num('leafL'))} ${P.leaves[0]} ${P.leaves[1]})">${part('leafL')}</g>` +
    `<g transform="rotate(${n(-num('leafR'))} ${P.leaves[0]} ${P.leaves[1]})">${part('leafR')}</g>` +
    `</g>`;
  const upper =
    `<g transform="rotate(${n(num('lean'))} ${P.lean[0]} ${P.lean[1]}) ${about(P.stretch, 1 - 0.75 * num('stretch'), 1 + num('stretch'))}">` +
    sprout +
    part('head') +
    face +
    `<g transform="rotate(${n(num('armL'))} ${P.shoulderL[0]} ${P.shoulderL[1]})">${part('armL')}</g>` +
    `<g transform="rotate(${n(-num('armR'))} ${P.shoulderR[0]} ${P.shoulderR[1]})">${part('armR')}</g>` +
    `</g>`;
  const body =
    `<g transform="translate(0 ${n(-num('lift'))}) rotate(${n(num('tilt'))} ${P.ground[0]} ${P.ground[1]}) ${about(P.ground, num('sx'), num('sy'))}">` +
    part('feet') +
    part('pot') +
    upper +
    part('rim') +
    `</g>`;
  const prop = props && d.prop ? propSvg(String(d.prop), spec.props[String(d.prop)] as PropSpec) : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">${shadow ? part('shadow') : ''}${body}${prop}</svg>`;
}
