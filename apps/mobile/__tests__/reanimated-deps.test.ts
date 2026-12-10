// Reanimated warns once ("Dependencies should only be used on the web…") when a phone build gets a dependency list on
// useAnimatedStyle or useAnimatedProps. In a dev build that warning is a banner over the bottom of the screen, where it
// covered the word test's "I don't know any of these" (found 2026-12-09). A list is for the web only: pass it as a
// value that is undefined on the phone, never as a literal array.
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

// The second argument of each useAnimatedStyle / useAnimatedProps call, when it starts with "[".
function literalDeps(source: string): number[] {
  const lines: number[] = [];
  for (const m of source.matchAll(/useAnimated(Style|Props)\(/g)) {
    let depth = 1;
    let i = (m.index ?? 0) + m[0].length;
    for (; depth && i < source.length; i++) {
      const c = source[i];
      if ('([{'.includes(c)) depth++;
      else if (')]}'.includes(c)) depth--;
      else if (c === ',' && depth === 1) {
        if (source.slice(i + 1).trimStart().startsWith('[')) lines.push(source.slice(0, m.index).split('\n').length);
        break;
      }
    }
  }
  return lines;
}

it('passes no literal dependency list to Reanimated style hooks', () => {
  const found = files(join(__dirname, '..', 'src')).flatMap((file) => literalDeps(readFileSync(file, 'utf8')).map((line) => `${file}:${line}`));
  expect(found).toEqual([]);
});
