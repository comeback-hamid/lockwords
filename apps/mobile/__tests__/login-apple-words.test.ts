// The words on the Apple button are Apple's own, not ours (Hamid, 2026-12-15: "follow the standards that exist").
// Source: iOS 26.5, AuthenticationServices and AuthKitUI, the text "Continue with Apple" in each language. Apple has no Persian one, so
// the Persian words are ours. Vietnamese has two there; this is the one with the key CONTINUE_WITH_APPLE.
import en from '@/i18n/en.json';

const APPLE: Record<string, string> = {
  ar: 'الاستمرار باستخدام Apple',
  tr: 'Apple ile Devam Et',
  es: 'Continuar con Apple',
  pt: 'Continuar com a Apple',
  fr: 'Continuer avec Apple',
  de: 'Mit Apple fortfahren',
  it: 'Continua con Apple',
  ru: 'Продолжить с Apple',
  uk: 'Використати Apple',
  pl: 'Kontynuuj, używając konta Apple',
  hi: 'Apple से जारी रखें',
  ur: 'Apple سے جاری رکھیں',
  bn: 'Apple দিয়ে চালিয়ে যান',
  id: 'Lanjutkan dengan Apple',
  vi: 'Tiếp tục với Apple',
  th: 'ดำเนินการต่อด้วย Apple',
  zh: '通过Apple继续',
  ja: 'Appleで続ける',
  ko: 'Apple로 계속하기',
  nl: 'Ga door met Apple',
  he: 'המשך עם Apple',
  ms: 'Teruskan dengan Apple',
  'zh-Hant': '透過Apple繼續',
};

const words = (code: string) => (require(`../src/i18n/locales/${code}.json`) as Record<string, string>)['login.apple'];

test('the Apple button says what Apple itself says', () => {
  expect(en['login.apple']).toBe('Continue with Apple');
  expect(Object.fromEntries(Object.keys(APPLE).map((code) => [code, words(code)]))).toEqual(APPLE);
});
