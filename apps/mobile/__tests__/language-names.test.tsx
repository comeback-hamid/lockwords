import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { api } from '@/auth/boot';
import AppLanguageScreen from '@/app/onboarding/app-language';
import LearningScreen from '@/app/onboarding/learning';
import LevelScreen from '@/app/onboarding/level';
import SpeaksScreen from '@/app/onboarding/speaks';
import { setLanguage } from '@/i18n';
import names from '@/i18n/language-names.json';
import { languageNameIn } from '@/i18n/language-names';
import { askNameVars, makeScript } from '@/onboarding/kai-script';
import { resetAnswers, setAnswers } from '@/onboarding/store';

// A language's name is shown in the app's own language: "Tu nivel de inglés", not "Tu nivel de English" (found by b4,
// 2026-12-08). A name typed by the learner for a language we do not list stays as typed.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({}) }));
jest.mock('@/auth/boot', () => ({ api: { checkLanguage: jest.fn(), saveProfile: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const english = { code: 'en', name: 'English' };
const spanish = { code: 'es', name: 'Spanish' };

beforeEach(() => {
  resetAnswers();
  jest.clearAllMocks();
});
afterEach(async () => {
  await act(async () => setLanguage('en'));
});

describe('languageNameIn', () => {
  test('gives a listed language its name in the app language, by code or by English name', () => {
    expect(languageNameIn('en', 'es')).toBe('inglés');
    expect(languageNameIn('English', 'fa')).toBe('انگلیسی');
    expect(languageNameIn('es', 'fa')).toBe('اسپانیایی');
    expect(languageNameIn('fa', 'de')).toBe('Persisch');
    expect(languageNameIn('zh', 'ja')).toBe('中国語');
  });

  test('English keeps the names the app always used', () => {
    for (const [code, name] of [['en', 'English'], ['pt', 'Portuguese'], ['zh', 'Chinese'], ['fa', 'Persian']]) expect(languageNameIn(code, 'en')).toBe(name);
  });

  test('a name at the start of a label or a list item starts with a capital, where the language has capitals', () => {
    expect(languageNameIn('en', 'es', true)).toBe('Inglés');
    expect(languageNameIn('ru', 'fr', true)).toBe('Russe');
    expect(languageNameIn('en', 'fa', true)).toBe('انگلیسی');
  });

  test('a typed language we do not list stays as typed', () => {
    expect(languageNameIn('Swedish', 'es')).toBe('Swedish');
    expect(languageNameIn('Klingon', 'fa')).toBe('Klingon');
  });

  test('every listed language has its own name in every app language', () => {
    const codes = ['en', 'es', 'fr', 'de', 'it', 'pt', 'ru', 'ar', 'fa', 'tr', 'ja', 'zh', 'ko'];
    const apps = ['fa', 'ar', 'tr', 'es', 'pt', 'fr', 'de', 'it', 'ru', 'uk', 'pl', 'hi', 'ur', 'bn', 'id', 'vi', 'th', 'ja', 'ko', 'zh', 'nl', 'he', 'ms', 'zh-Hant'];
    // The four languages of 2026-12-09 are named in every app language too (a typed "Dutch" on the level page).
    for (const app of apps) for (const code of ['nl', 'he', 'ms', 'zh-Hant']) expect([app, code, (names as Record<string, Record<string, string>>)[app]?.[code]]).toEqual([app, code, expect.any(String)]);
    for (const app of apps) for (const code of codes) expect([app, code, (names as Record<string, Record<string, string>>)[app]?.[code]]).toEqual([app, code, expect.any(String)]);
  });
});

describe('the onboarding pages', () => {
  test('the level title in Spanish', async () => {
    setAnswers({ learning: english, speaks: spanish });
    setLanguage('es');
    await render(<LevelScreen />);
    expect(screen.getByRole('header', { name: 'Tu nivel de inglés' })).toBeOnTheScreen();
  });

  test('the level title in Persian', async () => {
    setAnswers({ learning: english, speaks: { code: 'fa', name: 'Persian' } });
    setLanguage('fa');
    await render(<LevelScreen />);
    // b20-language-guess: the Persian title was made again (test changed: it was «سطح انگلیسی تو»).
    expect(screen.getByRole('header', { name: 'چقدر انگلیسی بلدی؟' })).toBeOnTheScreen();
  });

  // b20: the note under the levels is gone; the page after the level names both languages instead.
  test('"Keep going in …?" names both languages in the current app language', async () => {
    setAnswers({ learning: english, speaks: spanish, level: 'intermediate' });
    setLanguage('es');
    await render(<AppLanguageScreen />);
    expect(screen.getByRole('radio', { name: /inglés/ })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: /español/ })).toBeOnTheScreen();
    expect(screen.queryByText(/English|Spanish/)).toBeNull();
  });

  test('the language lists show each name in the app language', async () => {
    setLanguage('es');
    await render(<LearningScreen />);
    for (const name of ['Inglés', 'Español', 'Persa', 'Chino']) expect(screen.getByRole('radio', { name })).toBeOnTheScreen();
    expect(screen.queryByRole('radio', { name: 'English' })).toBeNull();
  });

  test('"you are learning it" on the second list names the language in the app language', async () => {
    setAnswers({ learning: english });
    setLanguage('es');
    await render(<SpeaksScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Inglés' }));
    expect(await screen.findByText('Estás aprendiendo inglés. Elige el idioma que ya hablas.')).toBeOnTheScreen();
  });

  test('"Did you mean …?" names the language in the app language', async () => {
    jest.mocked(api.checkLanguage).mockResolvedValue({ result: 'suggestion', language: { code: 'en', name: 'English', listed: true } });
    setLanguage('es');
    await render(<LearningScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Otro' }));
    await fireEvent.changeText(screen.getByLabelText(/idioma/i), 'Englsh');
    await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByText('¿Quisiste decir inglés?')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Sí, inglés' })).toBeOnTheScreen();
  });
});

describe('Kai’s first line in the onboarding chat', () => {
  test('each side of the line names the language in its own language', () => {
    const script = makeScript({ learning: { askName: 'ES Te ayudaré a aprender palabras en **{language}**.' }, native: { askName: 'FA کمکت می‌کنم کلمه‌های **{language}** یاد بگیری.' } });
    const line = script.line('askName', ...askNameVars({ code: 'en', name: 'English' }, { code: 'fa', name: 'Persian' }, true));
    expect(line).toEqual({ text: 'ES Te ayudaré a aprender palabras en **English**.', translation: 'FA کمکت می‌کنم کلمه‌های **انگلیسی** یاد بگیری.' });
  });

  test('a Spanish line about Spanish says "español"; the English script (no load) keeps the English name', () => {
    const loaded = makeScript({ learning: { askName: '{language}' }, native: { askName: '{language}' } });
    expect(loaded.line('askName', ...askNameVars({ code: 'es', name: 'Spanish' }, { code: 'fa', name: 'Persian' }, true))).toEqual({ text: 'español', translation: 'اسپانیایی' });
    expect(makeScript(null).line('askName', ...askNameVars({ code: 'es', name: 'Spanish' }, { code: 'fa', name: 'Persian' }, false)).text).toContain('**Spanish**');
  });
});
