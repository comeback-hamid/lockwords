// The word garden's still pictures as SVG strings, drawn from the guide's garden (src/garden/garden-spec.json, made by
// `npm run kai:spec` from docs/design/CHARACTER-KAI-V2.html, Lockwords 2.2). For the pictures made by a script
// (`npm run garden:gen`: assets/garden/*.svg and the widget PNGs). Screens draw `WordPlant` (word-plant.tsx).
// Pure, with no imports, so the script can run it in Node: pass the spec in.

/** The seven stills, in order: the empty pot (not planted yet), then stage 0 to 5. */
export const GARDEN_STILLS = ['empty', 'seed', 'sprout', 'young', 'bud', 'flower', 'bloom'] as const;
export type GardenStill = (typeof GARDEN_STILLS)[number];

export type GardenLayer = { name: string; part?: string; children?: GardenLayer[]; start?: number; end?: number; position: number[][]; angle: number[][]; scale: number[][] };
export type GardenShape = { kind: 'path' | 'rect' | 'ellipse'; fill: string; opacity: number; transform?: string; [attr: string]: unknown };
export type GardenClip = { id: string; action: 'plant' | 'water' | 'grow' | 'back'; source: GardenStill; target: GardenStill; frames: number; durationMs: number; layers: GardenLayer[] };
export type GardenSpec = { box: number[]; fps: number; parts: Record<string, GardenShape[]>; empty: { id: 'empty'; layers: GardenLayer[] }; stages: { id: GardenStill; layers: GardenLayer[] }[]; clips: GardenClip[] };

const n = (v: number) => Math.round(v * 10000) / 10000;

/** A still layer's matrix: translate, rotate in degrees, then signed scale (the guide's order). Still layers have
 * one row per track (a constant); the clips' moving tracks are sampled in word-plant.tsx. */
export function restMatrix(layer: GardenLayer): number[] {
  const [x, y] = layer.position[0];
  const [sx, sy] = layer.scale[0];
  const a = (layer.angle[0][0] * Math.PI) / 180;
  const c = Math.cos(a);
  const h = Math.sin(a);
  return [sx * c, sx * h, -sy * h, sy * c, x, y].map(n);
}

function shapeSvg({ kind, ...attrs }: GardenShape): string {
  const list = Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(' ');
  return `<${kind} ${list}/>`;
}

function layersSvg(spec: GardenSpec, layers: GardenLayer[]): string {
  return layers
    .map((l) => {
      const inner = l.part ? spec.parts[l.part].map(shapeSvg).join('') : layersSvg(spec, l.children ?? []);
      return `<g transform="matrix(${restMatrix(l).join(' ')})">${inner}</g>`;
    })
    .join('');
}

/** The layers of one still. */
export function stillLayers(spec: GardenSpec, id: GardenStill): GardenLayer[] {
  return id === 'empty' ? spec.empty.layers : (spec.stages.find((s) => s.id === id) ?? spec.stages[0]).layers;
}

/** One still as a whole SVG, 64 units square (the plant in its pot on the cream circle). */
export function gardenStillSvg(spec: GardenSpec, id: GardenStill): string {
  const [w, h] = spec.box;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${layersSvg(spec, stillLayers(spec, id))}</svg>\n`;
}

// The pot and its circle (the parts every still shares). `gardenPlantSvg` leaves them out: the plant alone, for a
// scene that draws its own pot (intro card 4's grow story). The plant's foot stays at (32, 40.65) of the 64 box.
export const POT_PARTS = ['porcelainsky', 'castshadow', 'terracotta', 'soil', 'planterrim'];
export const PLANT_FOOT_Y = 40.65;

export function gardenPlantSvg(spec: GardenSpec, id: GardenStill): string {
  const [w, h] = spec.box;
  const plant = stillLayers(spec, id).filter((layer) => !(layer.part && POT_PARTS.includes(layer.part)));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${layersSvg(spec, plant)}</svg>\n`;
}
