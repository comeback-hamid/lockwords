// Writes Kai's English script (ENGLISH_SCRIPT in src/kai/script.ts) to src/kai/script-texts/en.json, the source the
// translate step reads when it makes a language file (b20-language-guess). Run: npm run kai:script:en -w @lockwords/server
// test/unit/kai-script-files.test.ts fails when en.json is behind the code.
import { writeFileSync } from 'node:fs';

import { ENGLISH_SCRIPT } from '../src/kai/script.js';

writeFileSync(new URL('../src/kai/script-texts/en.json', import.meta.url), `${JSON.stringify(ENGLISH_SCRIPT, null, 2)}\n`);
console.log(`en.json: ${Object.keys(ENGLISH_SCRIPT).length} lines`);
