import { act, render, screen } from '@testing-library/react-native';

import { Text } from '@/components/app-text';
import { getLanguage, setLanguage, useT } from '@/i18n';
import { appLanguageFor, appIsOwnLanguage, applyAppLanguage, shownTitle, languageCode, loadAppLanguage, ownName, syncAppLanguage, useOnboardingLanguage, whichAppLanguage } from '@/i18n/app-language';
import { resetAnswers, setAnswers } from '@/onboarding/store';

const mockStore = new Map<string, string>();
jest.mock('@/platform/key-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockStore.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => void mockStore.set(key, value)),
  deleteItemAsync: jest.fn(async (key: string) => void mockStore.delete(key)),
}));

afterEach(async () => {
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

  it('is English before the own language and the level are both known', () => {
    expect(appLanguageFor({ nativeLanguage: 'es', learningLanguage: 'en', level: null })).toBe('en');
    expect(appLanguageFor({ nativeLanguage: null, learningLanguage: 'en', level: 'beginner' })).toBe('en');
  });

  it('is English for a language we have no file for', () => {
    expect(appLanguageFor({ ...maya, nativeLanguage: 'Swahili' })).toBe('en');
    expect(appLanguageFor({ ...maya, nativeLanguage: 'he' })).toBe('en');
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
});

describe('onboarding', () => {
  function Page() {
    useOnboardingLanguage();
    return <Text>{useT()('common.continue')}</Text>;
  }

  it('is in English until the own language and the level are known, then switches at once', async () => {
    await render(<Page />);
    await act(async () => setAnswers({ learning: { code: 'en', name: 'English' }, speaks: { code: 'es', name: 'Spanish' } }));
    expect(screen.getByText('Continue')).toBeOnTheScreen();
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
