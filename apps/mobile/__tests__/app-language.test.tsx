import { act, render, screen } from '@testing-library/react-native';

import { Text } from '@/components/app-text';
import { getLanguage, setLanguage, useT } from '@/i18n';
import { appLanguageFor, appIsOwnLanguage, applyAppLanguage, shownTitle, languageCode, loadAppLanguage, ownName, syncAppLanguage, useOnboardingLanguage, whichAppLanguage } from '@/i18n/app-language';
import { phoneChoice } from '@/onboarding/languages';
import { resetAnswers, setAnswers } from '@/onboarding/store';
import { phoneLanguage } from '@/platform/phone-language';

const mockStore = new Map<string, string>();
jest.mock('@/platform/key-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockStore.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => void mockStore.set(key, value)),
  deleteItemAsync: jest.fn(async (key: string) => void mockStore.delete(key)),
}));

jest.mock('@/platform/phone-language', () => ({ phoneLanguage: jest.fn(() => null) }));
const mockPhone = jest.mocked(phoneLanguage);

afterEach(async () => {
  mockPhone.mockReturnValue(null);
  await act(async () => {
    resetAnswers();
    setLanguage('en');
  });
  mockStore.clear();
});

const maya = { nativeLanguage: 'es', learningLanguage: 'en', level: 'beginner', appLanguage: null } as const;

describe('which language the app is in', () => {
  it("is the learner's own language for Brand new and Beginner", () => {
    expect(appLanguageFor(maya)).toBe('es');
    expect(appLanguageFor({ ...maya, level: 'brand_new', nativeLanguage: 'fa' })).toBe('fa');
  });

  it('is the learned language for every other level', () => {
    expect(appLanguageFor({ ...maya, level: 'some_basics' })).toBe('en');
    expect(appLanguageFor({ ...maya, level: 'advanced' })).toBe('en');
    // A learner of Spanish who speaks English: the learned language has a file too.
    expect(appLanguageFor({ nativeLanguage: 'en', learningLanguage: 'es', level: 'intermediate', appLanguage: null })).toBe('es');
  });

  it("lets the profile's choice win over the level", () => {
    expect(appLanguageFor({ ...maya, appLanguage: 'target' })).toBe('en');
    expect(appLanguageFor({ ...maya, level: 'advanced', appLanguage: 'native' })).toBe('es');
    expect(whichAppLanguage({ level: 'advanced', appLanguage: null })).toBe('target');
    expect(whichAppLanguage({ level: 'beginner', appLanguage: null })).toBe('native');
  });

  // UX review 2026-12-07, #1: a Persian beginner saw six English pages before the app knew their language.
  it("is the own language as soon as it is picked, before the level is known", () => {
    expect(appLanguageFor({ nativeLanguage: 'es', learningLanguage: 'en', level: null })).toBe('es');
    expect(appLanguageFor({ nativeLanguage: 'Swahili', learningLanguage: 'en', level: null })).toBe('en'); // no file
  });

  it("is the phone's language on the first pages, before the own language is picked", () => {
    expect(appLanguageFor({ nativeLanguage: null, learningLanguage: 'en', level: 'beginner' })).toBe('en'); // no phone language
    mockPhone.mockReturnValue('fa-IR');
    expect(appLanguageFor({})).toBe('fa');
    expect(appLanguageFor({ nativeLanguage: null, learningLanguage: 'en', level: null })).toBe('fa');
    expect(appLanguageFor({ nativeLanguage: 'es', learningLanguage: 'en', level: null })).toBe('es'); // the pick wins
    mockPhone.mockReturnValue('sw-KE'); // a language we have no file for
    expect(appLanguageFor({})).toBe('en');
  });

  it('is English for a language we have no file for', () => {
    expect(appLanguageFor({ ...maya, nativeLanguage: 'Swahili' })).toBe('en');
    expect(appLanguageFor({ ...maya, nativeLanguage: 'sv' })).toBe('en'); // was 'he' until Hebrew got its file (2026-12-09)
  });

  it('knows a language by its code or by a typed name', () => {
    expect(languageCode('fa')).toBe('fa');
    expect(languageCode('Urdu')).toBe('ur');
    expect(languageCode(' فارسی ')).toBe('fa');
    expect(languageCode('pt-BR')).toBe('pt');
    expect(languageCode('Chinese')).toBe('zh');
    expect(languageCode('English')).toBe('en');
    expect(languageCode('Klingon')).toBeNull();
    expect(appLanguageFor({ ...maya, nativeLanguage: 'Hindi' })).toBe('hi');
  });

  // 2026-12-09: Dutch, Hebrew, Malay and Traditional Chinese.
  it('has Dutch, Hebrew and Malay: by code, by a typed name, by their own name, by the phone', () => {
    for (const [value, code] of [['nl', 'nl'], ['Dutch', 'nl'], ['Nederlands', 'nl'], ['nl-BE', 'nl'], ['he', 'he'], ['Hebrew', 'he'], ['עברית', 'he'], ['he-IL', 'he'], ['iw', 'he'], ['ms', 'ms'], ['Malay', 'ms'], ['Bahasa Melayu', 'ms'], ['ms-MY', 'ms']] as const) {
      expect([value, languageCode(value)]).toEqual([value, code]);
      expect([value, appLanguageFor({ ...maya, nativeLanguage: value })]).toEqual([value, code]);
    }
    mockPhone.mockReturnValue('he-IL');
    expect(appLanguageFor({})).toBe('he');
  });

  it('knows Traditional Chinese from Simplified by the name or the code', () => {
    for (const value of ['zh-Hant', 'zh-hant', 'zh_Hant', 'zh-Hant-TW', 'zh-Hant-HK', 'zh-TW', 'zh-HK', 'zh-MO', 'zh_TW', 'Traditional Chinese', 'Chinese (Traditional)', '繁體中文', '繁体中文']) expect([value, languageCode(value)]).toEqual([value, 'zh-Hant']);
    for (const value of ['zh', 'Chinese', 'zh-CN', 'zh-SG', 'zh-Hans', 'zh-Hans-CN', 'zh-Hans-TW', 'Chinese (Simplified)', 'Simplified Chinese', '简体中文']) expect([value, languageCode(value)]).toEqual([value, 'zh']);
    expect(appLanguageFor({ ...maya, nativeLanguage: 'Traditional Chinese' })).toBe('zh-Hant');
    expect(appLanguageFor({ ...maya, nativeLanguage: 'zh' })).toBe('zh');
    expect(ownName('zh-Hant', 'x')).toBe('繁體中文');
    expect(ownName('zh', 'x')).toBe('简体中文');
  });

  // The list of onboarding has one "Chinese" (zh). The phone says which writing the learner reads.
  it('shows Traditional Chinese to a learner whose language is Chinese on a phone set to Taiwan or Hong Kong', () => {
    const chinese = { ...maya, nativeLanguage: 'zh' };
    for (const phone of ['zh-Hant-TW', 'zh-Hant-HK', 'zh-TW', 'zh-HK', 'zh-Hant']) {
      mockPhone.mockReturnValue(phone);
      expect([phone, appLanguageFor(chinese)]).toEqual([phone, 'zh-Hant']);
      expect([phone, appLanguageFor({ ...chinese, level: null })]).toEqual([phone, 'zh-Hant']); // right after the pick
      expect([phone, appLanguageFor({})]).toEqual([phone, 'zh-Hant']); // the first pages
      expect([phone, appLanguageFor({ nativeLanguage: 'en', learningLanguage: 'Chinese', level: 'advanced' })]).toEqual([phone, 'zh-Hant']);
    }
    for (const phone of ['zh-Hans-CN', 'zh-CN', 'zh-SG', 'zh', 'en-US', 'ja-JP', null]) {
      mockPhone.mockReturnValue(phone);
      expect([phone, appLanguageFor(chinese)]).toEqual([phone, 'zh']);
    }
    // The phone never changes another language, and never a learner who said Traditional or Simplified themselves.
    mockPhone.mockReturnValue('zh-TW');
    expect(appLanguageFor(maya)).toBe('es');
    expect(appLanguageFor({ ...maya, nativeLanguage: 'Simplified Chinese' })).toBe('zh');
    mockPhone.mockReturnValue('zh-CN');
    expect(appLanguageFor({ ...maya, nativeLanguage: 'Traditional Chinese' })).toBe('zh-Hant');
    expect(appLanguageFor({})).toBe('zh');
  });

  it('names a language in its own letters', () => {
    expect(ownName('fa', 'Persian')).toBe('فارسی');
    expect(ownName('en', 'English')).toBe('English');
    expect(ownName('Swahili', 'Swahili')).toBe('Swahili');
  });
});

describe('the choice on the phone', () => {
  it('is applied at once and kept for the next start', async () => {
    await act(async () => applyAppLanguage(maya));
    expect(getLanguage()).toBe('es');
    setLanguage('en'); // a restart
    await loadAppLanguage();
    expect(getLanguage()).toBe('es');
  });

  it('follows the profile at app start, and stays as it is with no profile or no network', async () => {
    await act(async () => syncAppLanguage(async () => maya));
    expect(getLanguage()).toBe('es');
    await act(async () => syncAppLanguage(async () => Promise.reject(new Error('no profile'))));
    expect(getLanguage()).toBe('es');
  });

  it('starts in English when nothing is kept, or the kept language has no file any more', async () => {
    await loadAppLanguage();
    expect(getLanguage()).toBe('en');
    mockStore.set('lockwords.appLanguage', 'xx');
    await loadAppLanguage();
    expect(getLanguage()).toBe('en');
  });

  it("starts in the phone's language when nothing is kept (a fresh install)", async () => {
    mockPhone.mockReturnValue('fa-IR');
    await loadAppLanguage();
    expect(getLanguage()).toBe('fa');
    mockStore.set('lockwords.appLanguage', 'es'); // a kept language wins
    await loadAppLanguage();
    expect(getLanguage()).toBe('es');
  });
});

describe('onboarding', () => {
  function Page() {
    useOnboardingLanguage();
    return <Text>{useT()('common.continue')}</Text>;
  }

  it('is in the own language once it is picked, then follows the level', async () => {
    await render(<Page />);
    await act(async () => setAnswers({ learning: { code: 'en', name: 'English' } }));
    expect(screen.getByText('Continue')).toBeOnTheScreen();
    await act(async () => setAnswers({ speaks: { code: 'es', name: 'Spanish' } }));
    expect(screen.getByText('Continuar')).toBeOnTheScreen();
    await act(async () => setAnswers({ level: 'brand_new' }));
    expect(screen.getByText('Continuar')).toBeOnTheScreen();
    // Back to the level page: another level, another language.
    await act(async () => setAnswers({ level: 'advanced' }));
    expect(screen.getByText('Continue')).toBeOnTheScreen();
  });

  it('leaves the language alone when there are no answers (after onboarding)', async () => {
    await act(async () => setLanguage('es'));
    await render(<Page />);
    expect(screen.getByText('Continuar')).toBeOnTheScreen();
  });
});

// docs/product.md 7.6: a learner whose app is in their own language reads the deck names in it too.
describe('the name of a deck', () => {
  const deck = { title: 'At the airport', titleTranslation: 'En el aeropuerto' };

  it("is the translated name while the app is in the learner's own language, and the learned-language name otherwise", async () => {
    expect(shownTitle(deck)).toBe('At the airport'); // nothing known yet
    await act(async () => applyAppLanguage(maya));
    expect(appIsOwnLanguage()).toBe(true);
    expect(shownTitle(deck)).toBe('En el aeropuerto');
    expect(shownTitle({ title: 'At the airport', titleTranslation: null })).toBe('At the airport'); // no translation yet
    expect(shownTitle({ title: 'At the airport', titleTranslation: '  ' })).toBe('At the airport');
    await act(async () => applyAppLanguage({ ...maya, appLanguage: 'target' }));
    expect(shownTitle(deck)).toBe('At the airport');
    await act(async () => applyAppLanguage({}));
  });

  it("holds for an own language the app has no texts for: the app is in English, the deck names are theirs", async () => {
    await act(async () => applyAppLanguage({ ...maya, nativeLanguage: 'Klingon' }));
    expect(getLanguage()).toBe('en');
    expect(shownTitle(deck)).toBe('En el aeropuerto');
    await act(async () => applyAppLanguage({}));
  });

  it('is kept for the next start, and screens draw again when it changes', async () => {
    function Row() {
      useT();
      return <Text>{shownTitle(deck)}</Text>;
    }
    await act(async () => applyAppLanguage({ ...maya, nativeLanguage: 'Klingon' }));
    await act(async () => applyAppLanguage({}));
    expect(appIsOwnLanguage()).toBe(false);
    mockStore.set('lockwords.appLanguageOwn', '1');
    await act(async () => loadAppLanguage());
    expect(appIsOwnLanguage()).toBe(true);
    await render(<Row />);
    expect(screen.getByText('En el aeropuerto')).toBeOnTheScreen();
    await act(async () => applyAppLanguage({ ...maya, nativeLanguage: 'Klingon', appLanguage: 'target' })); // the app stays English, the names change
    expect(screen.getByText('At the airport')).toBeOnTheScreen();
    expect(mockStore.get('lockwords.appLanguageOwn')).toBe('0');
    await act(async () => applyAppLanguage({}));
  });
});

// UX review 2026-12-07, #1: "What language do you speak?" starts with the phone's language picked.
describe("the phone's language on the I speak page", () => {
  it('is picked when it is one of the listed languages and not the one being learned', () => {
    const english = { code: 'en', name: 'English' };
    mockPhone.mockReturnValue('fa-IR');
    expect(phoneChoice(english)).toEqual({ code: 'fa', name: 'Persian' });
    mockPhone.mockReturnValue('en-GB');
    expect(phoneChoice(english)).toBeNull(); // the learned language is blocked there
    mockPhone.mockReturnValue('sw');
    expect(phoneChoice(english)).toBeNull();
    // A phone in Traditional Chinese: the list has one Chinese.
    mockPhone.mockReturnValue('zh-Hant-TW');
    expect(phoneChoice(english)).toEqual({ code: 'zh', name: 'Chinese' });
    mockPhone.mockReturnValue('nl-NL'); // an app language that is not on the list
    expect(phoneChoice(english)).toBeNull();
    mockPhone.mockReturnValue(null);
    expect(phoneChoice(english)).toBeNull();
  });
});
