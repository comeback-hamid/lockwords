import { readFileSync } from 'fs';
import { join } from 'path';

import { appTextsFromRepo } from '../scripts/i18n/table';

// docs/app-texts.csv holds every text of the app and Kai's fixed lines in every language (b20-language-guess). It is
// made by `npm run i18n:csv` (also at the end of `npm run i18n:translate`). When this fails, run `npm run i18n:csv`.
it('docs/app-texts.csv is the same as the script makes it now', () => {
  const file = readFileSync(join(__dirname, '../../../docs/app-texts.csv'), 'utf8');
  expect(file === appTextsFromRepo(join(__dirname, '..'))).toBe(true);
});
