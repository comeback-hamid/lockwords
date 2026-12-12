import { Asset } from 'expo-asset';
import { Directory, File } from 'expo-file-system';
import { widgetsDirectory } from 'expo-widgets';

// V3 (Figma W1, W3): the six plant stage icons (seed … full bloom), drawn next to the word on every widget. Since b20
// they are the 2.2 garden stills (assets/garden, `npm run garden:gen`): the plant in its pot on the cream circle. The
// widget cannot read the app's files, so they are copied (the phone's own scale, @2x or @3x) into the folder shared with it, once per app start.
const SOURCES: Record<number, number> = {
  0: require('../../assets/garden/seed.png'),
  1: require('../../assets/garden/sprout.png'),
  2: require('../../assets/garden/young.png'),
  3: require('../../assets/garden/bud.png'),
  4: require('../../assets/garden/flower.png'),
  5: require('../../assets/garden/bloom.png'),
};
const VERSION = 2; // raise when the pictures change, so the old files are replaced

let ready: Promise<Record<number, string>> | null = null;

export function plantFiles(): Promise<Record<number, string>> {
  ready ??= copyAll().catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}

async function copyAll(): Promise<Record<number, string>> {
  const dir = new Directory(widgetsDirectory);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const entries = await Promise.all(
    Object.keys(SOURCES).map(async (key) => {
      const stage = Number(key);
      const target = new File(dir, `plant-${stage}-v${VERSION}.png`);
      if (!target.exists) {
        const asset = await Asset.fromModule(SOURCES[stage]!).downloadAsync();
        new File(asset.localUri!).copy(target);
      }
      return [stage, target.uri] as const;
    }),
  );
  return Object.fromEntries(entries);
}
