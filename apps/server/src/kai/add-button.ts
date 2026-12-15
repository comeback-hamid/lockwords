import { isTraditionalChinese } from '../onboarding/languages.js';
import { appIsNative, type Learner } from '../plan/learner.js';
import { plainText } from './plain-text.js';
import { scriptLanguageCode } from './script.js';

// The button under a word card ("+ Add to my words"), when Kai talks about it (Hamid, 2026-12-15: his app is in Persian
// and Kai said "tap + Add to my words", right after the word was added).
// - The name is the one on the learner's own screen: the app's text in the app's language, in Kai's line and in its
//   translation alike. A copy of `kai.tab.addToMyWords` (test/unit/kai-persian-chat.test.ts keeps the two the same).
// - Kai speaks about it only while a word card in the chat still waits to be added.
export const ADD_BUTTON: Record<string, string> = {
  en: 'Add to my words',
  ar: 'أضف إلى كلماتي',
  bn: 'আমার শব্দে যোগ করো',
  de: 'Zu meinen Wörtern hinzufügen',
  es: 'Añadir a mis palabras',
  fa: 'به «کلمه‌هام» اضافه کن',
  fr: 'Ajouter à mes mots',
  he: 'להוסיף למילים שלי',
  hi: 'मेरे शब्दों में जोड़ो',
  id: 'Tambahkan ke Kata-kataku',
  it: 'Aggiungi alle mie parole',
  ja: 'マイ単語に追加',
  ko: '내 단어에 추가',
  ms: 'Tambah ke perkataan saya',
  nl: 'Voeg toe aan mijn woorden',
  pl: 'Dodaj do Moich słów',
  pt: 'Adicionar às minhas palavras',
  ru: 'Добавить в «Мои слова»',
  th: 'เพิ่มในคำของฉัน',
  tr: 'Kelimelerime ekle',
  uk: 'Додати в «Мої слова»',
  ur: 'میرے الفاظ میں شامل کریں',
  vi: 'Thêm vào Từ của tôi',
  'zh-Hant': '加入我的單字',
  zh: '添加到“我的单词”',
};

const codeOf = (language: string) => (isTraditionalChinese(language) ? 'zh-Hant' : (scriptLanguageCode(language) ?? language.trim().toLowerCase()));
export function addButtonLabel(p: Pick<Learner, 'learningLanguage' | 'nativeLanguage' | 'level' | 'appLanguage'>): string {
  return ADD_BUTTON[codeOf(appIsNative(p) ? p.nativeLanguage : p.learningLanguage)] ?? ADD_BUTTON.en!;
}

// What Kai wrote, checked. A line about the button is left out when there is nothing to add (never the only line, and
// never the line with the example); else the button gets its real name.
export function fixAddButton<T extends { text: string; translation: string; example?: string | undefined }>(lines: T[], label: string, canAdd: boolean): T[] {
  const names = [ADD_BUTTON.en!, label].map((n) => n.toLocaleLowerCase());
  const about = (t: string) => names.some((n) => plainText(t).toLocaleLowerCase().includes(n));
  const others = lines.filter((l) => l.example || !(about(l.text) || about(l.translation)));
  if (!canAdd && others.length) return others;
  const named = (t: string) => t.replace(/add to my words/giu, () => label);
  return lines.map((l) => ({ ...l, text: named(l.text), translation: named(l.translation) }));
}
