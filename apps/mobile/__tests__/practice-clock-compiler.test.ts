import { readFileSync } from 'fs';
import { join } from 'path';

import { transformSync } from '@babel/core';

// Build 24 (Hamid, 2026-12-13: "the timer does not move ... I close and open the app and it shows 2 minutes"). The app
// is built with the React Compiler (`experiments.reactCompiler` in app.json); Jest is not. The compiler kept the first
// value of a plain call like `sessionSeconds()` inside a hook for good, so the clock on screen stood still while the
// real count went on underneath. A hook must read the seconds from the state it subscribes to. This test builds the
// clock's files the way the app does and checks that no seconds are kept in the compiler's first-render cache.
const compile = (file: string) =>
  transformSync(readFileSync(join(__dirname, '..', file), 'utf8'), {
    filename: file,
    babelrc: false,
    configFile: false,
    presets: [['@babel/preset-typescript', { isTSX: true, allExtensions: true }]],
    plugins: [['babel-plugin-react-compiler', {}]],
  })!.code!;

// The blocks the compiler runs only on the first render (`if ($[n] === Symbol.for("react.memo_cache_sentinel"))`).
function firstRenderBlocks(code: string): string[] {
  const out: string[] = [];
  const marker = 'Symbol.for("react.memo_cache_sentinel")) {';
  let at = code.indexOf(marker);
  while (at >= 0) {
    let depth = 1;
    let i = at + marker.length;
    while (depth > 0 && i < code.length) {
      if (code[i] === '{') depth++;
      else if (code[i] === '}') depth--;
      i++;
    }
    out.push(code.slice(at, i));
    at = code.indexOf(marker, i);
  }
  return out;
}

test.each(['src/practice/session.ts', 'src/practice/clock-row.tsx', 'src/app/review/round.tsx'])(
  '%s: the practice seconds are never kept from the first render',
  (file) => {
    const kept = firstRenderBlocks(compile(file)).filter((b) => /(session|goal)Seconds\(\)|practiceState\(\)/.test(b));
    expect(kept).toEqual([]);
  },
);

test('the app is built with the React Compiler (else this test checks nothing)', () => {
  const app = JSON.parse(readFileSync(join(__dirname, '..', 'app.json'), 'utf8'));
  expect(app.expo.experiments.reactCompiler).toBe(true);
});
