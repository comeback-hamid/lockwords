// Copies Kai's numbers from the animation guide (docs/design/CHARACTER-KAI-V2.html: "Kai & the word garden · Lockwords 2.2",
// the JSON in #kai-spec) into the app.
// The guide is the one place they are written. Run: npm run kai:spec  (then commit src/kai/v3/kai-spec.json)
// Since b20 it also copies the word garden (the guide's `garden`: parts, the empty pot, the six stills, the 17 clips)
// into src/garden/garden-spec.json. Then `npm run garden:gen` draws the still pictures.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const GUIDE = join(here, '../../../docs/design/CHARACTER-KAI-V2.html');
const OUT = join(here, '../src/kai/v3/kai-spec.json');
const GARDEN_OUT = join(here, '../src/garden/garden-spec.json');

/** The part of the guide's spec the app draws from: no texts for people, only numbers and shapes. */
export function appSpec(html) {
  const m = html.match(/<script type="application\/json" id="kai-spec">\s*(\{[\s\S]*?)<\/script>/);
  if (!m) throw new Error('No #kai-spec in the guide');
  const s = JSON.parse(m[1]);
  const svgOnly = (set) => Object.fromEntries(Object.entries(set).filter(([k]) => k !== 'note').map(([k, v]) => [k, v.svg]));
  const props = Object.fromEntries(
    Object.entries(s.props).filter(([k]) => k !== 'note').map(([k, v]) => { const { text: _t, ...rest } = v; return [k, rest]; }),
  );
  const ambient = Object.fromEntries(
    Object.entries(s.ambient).filter(([k]) => k !== 'text').map(([k, v]) => { const { text: _t, ...rest } = v; return [k, rest]; }),
  );
  const states = {};
  for (const name of [...s.states.order, 'hidden']) {
    const { label: _l, group: _g, figma: _f, when: _w, look: _k, kind: _kind, internal: _i, hooks, ...rest } = s.states[name];
    states[name] = hooks ? { ...rest, hooks: hooks.map(({ text: _t, ...h }) => h) } : rest;
  }
  const r = s.rules;
  return {
    version: s.version,
    box: s.box,
    pivots: s.pivots,
    parts: Object.fromEntries(s.parts.filter((p) => p.svg).map((p) => [p.id, p.svg])),
    eyes: svgOnly(s.eyes),
    brows: svgOnly(s.brows),
    mouths: svgOnly(s.mouths),
    props,
    poseDefaults: s.poseDefaults,
    ambient,
    rules: {
      poseTauMs: r.poseEase.tauMs,
      keyTauMs: r.keyEase.tauMs,
      faceCloseMs: r.faceSwap.closeMs,
      faceOpenMs: r.faceSwap.openMs,
      propOutMs: r.propSwap.outMs,
      propWaitMs: r.propSwap.waitMs,
      propInMs: r.propSwap.inMs,
      entryMs: r.timeline.entryMs,
      restBreaths: r.rest.breaths,
      wakeAfterMs: r.rest.wakeAfterMs,
      reduceMotionFadeMs: r.reduceMotion.fadeMs,
    },
    states,
    appStates: s.appStates.map,
    // 2.2: the 32-unit head for Kai under 48 pt (the welcome mark), with its own small moves.
    avatar: {
      svg: s.avatar.svg,
      pivots: s.avatar.pivots,
      moves: Object.fromEntries(Object.entries(s.avatar.moves).map(([k, v]) => { const { text: _t, ...rest } = v; return [k, rest]; })),
    },
  };
}

/** The word garden of the guide, with no texts: the shapes, the stills and the clips (frames at 60 a second). */
export function gardenSpec(html) {
  const g = JSON.parse(html.match(/id="kai-spec">\s*(\{[\s\S]*?)<\/script>/)[1]).garden;
  const still = ({ id, layers }) => ({ id, layers });
  return { box: g.box, fps: g.fps, parts: g.parts, empty: still(g.empty), stages: g.stages.map(still), clips: g.clips };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const html = readFileSync(GUIDE, 'utf8');
  writeFileSync(OUT, JSON.stringify(appSpec(html), null, 1) + '\n');
  console.log('Wrote', OUT);
  writeFileSync(GARDEN_OUT, JSON.stringify(gardenSpec(html)) + '\n');
  console.log('Wrote', GARDEN_OUT);
}
