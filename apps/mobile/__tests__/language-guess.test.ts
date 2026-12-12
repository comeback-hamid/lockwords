import { guessLanguage } from '@/i18n/guess';
import { regionOf } from '@/i18n/region';
import { phoneLanguage } from '@/platform/phone-language';
import { phoneSignals } from '@/platform/phone-signals';
import { guessChoice } from '@/onboarding/languages';

// b20-language-guess (Hamid, 2026-12-12): at first start the app guesses the learner's language from the phone's
// preferred languages, its region and its time zone, combined. No clear guess: English.
jest.mock('@/platform/phone-language', () => ({ phoneLanguage: jest.fn(() => null) }));
jest.mock('@/platform/phone-signals', () => ({ phoneSignals: jest.fn(() => ({ preferred: [], region: null, timeZone: null })) }));
const mockPhone = jest.mocked(phoneLanguage);
const mockSignals = jest.mocked(phoneSignals);

const guess = (preferred: string[], region: string | null = null, timeZone: string | null = null) => guessLanguage({ preferred, region, timeZone });

describe('the guess', () => {
  it('takes the first preferred language that is not English and has app texts', () => {
    expect(guess(['fa-IR', 'en-US'])).toEqual({ code: 'fa', from: 'phone' });
    expect(guess(['en-US', 'ar-SA'])).toEqual({ code: 'ar', from: 'phone' }); // Arabic second on the list
    expect(guess(['sw-KE', 'tr-TR'])).toEqual({ code: 'tr', from: 'phone' }); // Swahili has no texts
    expect(guess(['zh-Hant-TW'])).toEqual({ code: 'zh-Hant', from: 'phone' });
  });

  it('an English phone in Iran: region and time zone both say Iran, so Persian', () => {
    expect(guess(['en-US'], 'IR', 'Asia/Tehran')).toEqual({ code: 'fa', from: 'region_and_time' });
    expect(guess([], 'TR', 'Europe/Istanbul')).toEqual({ code: 'tr', from: 'region_and_time' });
  });

  it('region and time zone that do not agree are no clear guess: English', () => {
    expect(guess(['en-US'], 'US', 'Asia/Tehran')).toEqual({ code: 'en', from: 'phone' });
    expect(guess([], 'IR', 'Europe/London')).toEqual({ code: 'en', from: 'none' });
    expect(guess([], null, 'Asia/Tehran')).toEqual({ code: 'en', from: 'none' }); // the time zone alone is not enough
    expect(guess([], 'IR', null)).toEqual({ code: 'en', from: 'none' }); // nor the region alone
  });

  it('a language with no app texts gives English', () => {
    expect(guess(['sw-KE'], 'KE', 'Africa/Nairobi')).toEqual({ code: 'en', from: 'none' });
  });

  it('nothing to read: English, and no crash', () => {
    expect(guess([])).toEqual({ code: 'en', from: 'none' });
    expect(guessLanguage({ preferred: ['', 'xx'], region: '', timeZone: 'Nowhere/City' })).toEqual({ code: 'en', from: 'none' });
  });

  it('reads the region out of a phone locale', () => {
    expect(regionOf('en_IR')).toBe('IR');
    expect(regionOf('en_US@calendar=persian')).toBe('US');
    expect(regionOf('fa-IR')).toBe('IR');
    expect(regionOf('zh-Hant-TW')).toBe('TW');
    expect(regionOf('en')).toBeNull();
    expect(regionOf(null)).toBeNull();
  });
});

describe('the mother-tongue page starts with the guess', () => {
  const english = { code: 'en', name: 'English' };
  const spanish = { code: 'es', name: 'Spanish' };
  const phone = (preferred: string[], region: string | null = null, timeZone: string | null = null) => {
    mockSignals.mockReturnValue({ preferred, region, timeZone });
    mockPhone.mockReturnValue(preferred[0] ?? null);
  };

  it('picks a listed guess that is not the learned language', () => {
    phone(['fa-IR']);
    expect(guessChoice(english)).toEqual({ code: 'fa', name: 'Persian' });
    phone(['en-US'], 'IR', 'Asia/Tehran');
    expect(guessChoice(english)).toEqual({ code: 'fa', name: 'Persian' });
    phone(['es-ES']);
    expect(guessChoice(spanish)).toBeNull(); // the guess is the learned language
  });

  it('an English phone picks English, but only when English is not the one being learned', () => {
    phone(['en-GB']);
    expect(guessChoice(spanish)).toEqual({ code: 'en', name: 'English' });
    expect(guessChoice(english)).toBeNull();
  });

  it('no clear guess picks nothing', () => {
    phone(['sw-KE']);
    expect(guessChoice(english)).toBeNull();
    phone([]);
    expect(guessChoice(english)).toBeNull();
  });

  it('a guess with app texts that is not on the list is Other, with its English name typed in', () => {
    phone(['ur-PK']);
    expect(guessChoice(english)).toEqual({ code: null, name: 'Urdu' });
    phone(['nl-NL']);
    expect(guessChoice(english)).toEqual({ code: null, name: 'Dutch' });
  });

  it('a phone in Traditional Chinese picks the one Chinese of the list', () => {
    phone(['zh-Hant-TW']);
    expect(guessChoice(english)).toEqual({ code: 'zh', name: 'Chinese' });
  });
});
