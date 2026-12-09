import { readFileSync } from 'fs';
import { join } from 'path';

import languages from '@/i18n/languages.json';

import { checkTable, styleProblems } from '../scripts/i18n/check';

// 2026-12-09: Dutch, Hebrew, Malay and Traditional Chinese. Each has its own style rule in languages.json (the
// translation prompt reads it), and the check catches the mistakes a later translation run could bring back.
const file = (code: string): Record<string, string> => JSON.parse(readFileSync(join(__dirname, `../src/i18n/locales/${code}.json`), 'utf8'));
const found = (code: string, text: string) => styleProblems(code, { a: text }).map((p) => p.problem);

describe('the style rules of the four languages', () => {
  it('Dutch: the informal "you" (je, jij), never u or uw', () => {
    expect(found('nl', 'Wat wilt u leren?')).toEqual([expect.stringContaining('formal')]);
    expect(found('nl', 'Kies uw taal')).toHaveLength(1);
    expect(found('nl', 'U bent klaar.')).toHaveLength(1);
    expect(found('nl', 'Wat wil je leren? Kies jouw taal. Een uur per dag, nu al duizend woorden.')).toEqual([]);
  });

  it('Hebrew: no plural "you", no slash forms, no vowel points', () => {
    expect(found('he', 'אתם מוכנים?')).toEqual([expect.stringContaining('plural')]);
    expect(found('he', 'הקש/י על הכרטיס')).toEqual([expect.stringContaining('slash')]);
    expect(found('he', 'שָׁלוֹם')).toEqual([expect.stringContaining('vowel points')]);
    expect(found('he', 'הקש על הכרטיס כדי להפוך אותו. {done}/{total} מילים')).toEqual([]);
  });

  it('Malay: "anda", never awak, kamu or engkau', () => {
    expect(found('ms', 'Apa yang kamu mahu belajar?')).toEqual([expect.stringContaining('anda')]);
    expect(found('ms', 'Awak sudah bersedia')).toHaveLength(1);
    expect(found('ms', 'Apa yang anda mahu belajar? Kamus anda.')).toEqual([]);
  });

  it('Traditional Chinese: no Simplified letters, and 你, never 您', () => {
    expect(found('zh-Hant', '继续学习')).toEqual([expect.stringContaining('Simplified')]);
    expect(found('zh-Hant', '锁定屏幕')).toHaveLength(1);
    expect(found('zh-Hant', '您的計畫')).toEqual([expect.stringContaining('您')]);
    expect(found('zh-Hant', '繼續學習。你的計畫在鎖定畫面的小工具裡，還有 {count} 個單字。')).toEqual([]);
    // Simplified Chinese keeps its own letters.
    expect(found('zh', '继续学习')).toEqual([]);
  });

  it('are part of the file check when the language is given', () => {
    expect(checkTable({ a: 'Continue' }, { a: '继续' }, ['other'], undefined, 'zh-Hant')).toEqual([{ key: 'a', problem: expect.stringContaining('Simplified') }]);
    expect(checkTable({ a: 'Your plan' }, { a: 'Uw plan' }, ['one', 'other'], undefined, 'nl')).toHaveLength(1);
  });

  it.each(['nl', 'he', 'ms', 'zh-Hant'])('the %s file follows its rule, and the translation prompt has it', (code) => {
    expect(styleProblems(code, file(code))).toEqual([]);
    expect((languages.find((l) => l.code === code) as { style?: string }).style).toBeTruthy();
  });
});

// One name per thing: Apple's own names for the lock screen, the home screen and the widget, in every text that has them.
describe("Apple's own names", () => {
  const NAMES: Record<string, { lock: RegExp; home: RegExp; widget: RegExp; wrong: RegExp }> = {
    nl: { lock: /toegangsscherm/i, home: /beginscherm/i, widget: /widget/i, wrong: /vergrendelscherm|vergrendelingsscherm|startscherm|thuisscherm/i },
    he: { lock: /מסך (ה)?נעילה/, home: /מסך הבית/, widget: /וידג׳ט/, wrong: /יישומון|וידג'ט/ },
    ms: { lock: /skrin kunci/i, home: /skrin utama/i, widget: /widget/i, wrong: /\blayar\b|skrin laman utama|skrin rumah/i },
    'zh-Hant': { lock: /鎖定畫面/, home: /主畫面/, widget: /小工具/, wrong: /鎖屏|鎖定螢幕|主螢幕|主屏幕|小組件|小部件|桌面小工具/ },
  };
  const en: Record<string, string> = JSON.parse(readFileSync(join(__dirname, '../src/i18n/en.json'), 'utf8'));

  it.each(Object.keys(NAMES))('%s', (code) => {
    const table = file(code);
    const { lock, home, widget, wrong } = NAMES[code]!;
    for (const [key, english] of Object.entries(en)) {
      const text = table[key];
      if (text === undefined) continue; // a plural form the language does not have
      expect([key, wrong.test(text)]).toEqual([key, false]);
      if (/lock screen/i.test(english)) expect([key, text]).toEqual([key, expect.stringMatching(lock)]);
      if (/home screen/i.test(english)) expect([key, text]).toEqual([key, expect.stringMatching(home)]);
      if (/widget/i.test(english)) expect([key, text]).toEqual([key, expect.stringMatching(widget)]);
    }
  });
});
