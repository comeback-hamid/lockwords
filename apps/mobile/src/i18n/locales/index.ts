import type { TextTable } from '../index';

import ar from './ar.json';
import bn from './bn.json';
import de from './de.json';
import es from './es.json';
import fa from './fa.json';
import fr from './fr.json';
import he from './he.json';
import hi from './hi.json';
import id from './id.json';
import it from './it.json';
import ja from './ja.json';
import ko from './ko.json';
import ms from './ms.json';
import nl from './nl.json';
import pl from './pl.json';
import pt from './pt.json';
import ru from './ru.json';
import th from './th.json';
import tr from './tr.json';
import uk from './uk.json';
import ur from './ur.json';
import vi from './vi.json';
import zhHant from './zh-Hant.json';
import zh from './zh.json';

// One file per language, made by scripts/translate.mjs (npm run i18n:translate). Never edit a text here without
// running `npm run i18n:check` after it. The list of languages is ../languages.json.
// "zh" is Simplified Chinese; "zh-Hant" is Traditional Chinese as written in Taiwan (who gets which: ../app-language.ts).
export const locales: Record<string, TextTable> = { ar, bn, de, es, fa, fr, he, hi, id, it, ja, ko, ms, nl, pl, pt, ru, th, tr, uk, ur, vi, zh, 'zh-Hant': zhHant };
