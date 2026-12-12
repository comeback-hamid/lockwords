// Intro card 4's "How a word grows" (Hamid's design, 2026-12-12): turns the Lottie file docs/design/lockwords-grow.json
// into src/onboarding/grow/grow-spec.json, the small file the app plays (src/onboarding/grow/lottie.ts says how).
// Run `npm run grow:gen` after the design file changes; never edit grow-spec.json by hand (a test compares them).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { growSpec } from '../src/onboarding/grow/lottie.ts';

const here = dirname(fileURLToPath(import.meta.url));
const source = JSON.parse(readFileSync(join(here, '../../../docs/design/lockwords-grow.json'), 'utf8'));
writeFileSync(join(here, '../src/onboarding/grow/grow-spec.json'), JSON.stringify(growSpec(source)) + '\n');
