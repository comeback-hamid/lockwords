// Writes docs/app-texts.csv, the table of every text (scripts/i18n/table.ts). Run: npm run i18n:csv
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { appTextsFromRepo } from './table.ts';

const mobile = join(dirname(fileURLToPath(import.meta.url)), '../..');
const file = join(mobile, '../../docs/app-texts.csv');
const csv = appTextsFromRepo(mobile);
writeFileSync(file, csv);
console.log(`docs/app-texts.csv: ${csv.split('\r\n').length - 2} rows`);
