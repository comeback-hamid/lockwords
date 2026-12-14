import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { Memory, ProfileView } from '@/api/client';
import ProfileScreen from '@/app/profile';
import LoginScreen from '@/app/login';
import { api } from '@/auth/boot';
import { appLanguageOf, goalLine, levelName } from '@/profile/texts';
import { getLanguage, setLanguage, t } from '@/i18n';
import es from '@/i18n/locales/es.json';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true };
let mockMe = { id: 'u1', isGuest: true, createdAt: '' };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (effect: () => (() => void) | void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    useEffect(() => effect(), [effect]);
  },
}));
jest.mock('@/auth/boot', () => ({ api: { fetchProfile: jest.fn(), fetchMemory: jest.fn(), fetchKaiChat: jest.fn(), saveDailyMinutes: jest.fn(), saveAppLanguage: jest.fn(), setKaiTranslation: jest.fn(), closeWidgetCard: jest.fn() } }));
jest.mock('@/auth/me-store', () => ({ useMe: () => mockMe }));
const mockFeatures = { logIn: false };
jest.mock('@/config/features', () => ({
  get features() {
    return mockFeatures;
  },
}));
const mockDeleteAccount = jest.fn();
const mockLogOut = jest.fn(async () => {});
jest.mock('@/profile/delete-account', () => ({ deleteAccount: () => mockDeleteAccount(), logOut: () => mockLogOut() }));
// The pop-up's two buttons: a test taps one by calling it.
let mockAsked: { title: string; message: string; yesLabel: string; yes(): void } | null = null;
jest.mock('@/platform/dialog', () => ({ confirmAction: (title: string, message: string, yesLabel: string, yes: () => void) => (mockAsked = { title, message, yesLabel, yes }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const maya: ProfileView = { learningLanguage: 'en', nativeLanguage: 'es', learningName: 'English', nativeName: 'Spanish', level: 'intermediate', cefr: 'B1', goal: 'work', goalOther: null, exam: null, wordsPerDay: 10, appLanguage: null, name: 'Maya', occupation: 'designer', targetDate: '2027-01-20', targetNote: 'Be ready for my job interview on 20 January.' };
const memory: Memory = { byStage: [40, 62, 48, 41, 29, 140], new: 40, learning: 180, mastered: 140, gapsInDays: [1, 3, 7, 14, 30] };
const shown = async (profile: ProfileView = maya) => {
  mockApi.fetchProfile.mockResolvedValue(profile);
  await render(<ProfileScreen />);
  await waitFor(() => expect(screen.getByRole('header', { name: 'Profile' })).toBeOnTheScreen());
  await act(async () => {});
};
const row = (name: RegExp) => screen.getByLabelText(name);

afterEach(async () => {
  await act(async () => setLanguage('en'));
});

beforeEach(() => {
  jest.clearAllMocks();
  mockFeatures.logIn = false;
  mockAsked = null;
  mockMe = { id: 'u1', isGuest: true, createdAt: '' };
  mockApi.fetchMemory.mockResolvedValue(memory);
  mockApi.fetchKaiChat.mockResolvedValue({ translationOn: true } as Awaited<ReturnType<typeof api.fetchKaiChat>>);
});

describe('Profile (Figma P1)', () => {
  test('loading, then you: name, languages, level and the daily minimum (b20)', async () => {
    let answer!: (p: ProfileView) => void;
    mockApi.fetchProfile.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await render(<ProfileScreen />);
    expect(screen.getByLabelText('Loading your profile…')).toBeOnTheScreen();
    await act(async () => answer(maya));
    expect(screen.getByText('Maya')).toBeOnTheScreen();
    expect(screen.getByText('M')).toBeOnTheScreen();
    expect(screen.getByText('Learning English · speaks Spanish')).toBeOnTheScreen();
    expect(screen.getByText('LEVEL B1')).toBeOnTheScreen();
    expect(screen.getByText('AT LEAST 4 MIN A DAY')).toBeOnTheScreen(); // b20: was 10 WORDS A DAY
  });

  test('error: a message, and Try again loads once more', async () => {
    mockApi.fetchProfile.mockRejectedValueOnce(new Error('down')).mockResolvedValue(maya);
    await render(<ProfileScreen />);
    await waitFor(() => expect(screen.getByText('Could not load your profile.')).toBeOnTheScreen());
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByText('Maya')).toBeOnTheScreen());
  });

  // Hamid, 2026-12-14: the line written from the Kai chat is not shown any more; the box says the goal they picked.
  test('the goal box says the goal the learner picked, not the line written from the Kai chat', async () => {
    await shown();
    expect(screen.getByText('YOUR GOAL')).toBeOnTheScreen();
    expect(screen.getByTestId('profile-goal')).toHaveTextContent('Work');
    expect(screen.queryByText(/job interview on 20 January/)).toBeNull();
  });

  test('Change on the goal box opens the Kai chat, where the plan and the goal are changed', async () => {
    await shown();
    await fireEvent.press(screen.getByRole('button', { name: 'Change' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/kai');
  });

  // Build 18 (Hamid, 2026-12-09, feedback item 121): the daily word reminder is a row now, off until the learner turns it on.
  test('the settings rows, with their values; the daily word reminder is off at first; no voice row', async () => {
    await shown();
    expect(row(/^Languages, English · Spanish$/)).toBeOnTheScreen();
    expect(row(/^Practice time, At least 4 min$/)).toBeOnTheScreen(); // b20: was Words a day
    expect(row(/^App language, English$/)).toBeOnTheScreen();
    expect(row(/^Lock screen widget, How to set it up$/)).toBeOnTheScreen();
    expect(row(/^Translations in chat, On$/)).toBeOnTheScreen();
    await waitFor(() => expect(row(/^Daily word reminder, Off$/)).toBeOnTheScreen());
    expect(screen.queryByText(/^Voice/)).toBeNull();
    expect(screen.queryByText(/subscription/i)).toBeNull();
  });

  // b20-practice-minutes: the Words a day row is gone; the Practice time row (2, 3, 4) is tested in practice-minutes-2a.test.tsx.
  test('a save that fails puts the old value back and says so', async () => {
    await shown();
    mockApi.saveDailyMinutes.mockRejectedValue(new Error('down')); // b20: was words a day
    await fireEvent.press(row(/^Practice time, At least 4 min$/));
    await fireEvent.press(screen.getByRole('button', { name: '2 min' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Could not save. Try again.'));
    expect(row(/^Practice time, At least 4 min$/)).toBeOnTheScreen();
  });

  // V2 stream F2: the translations are in the app, so a beginner's Profile is in their own language and a pick
  // changes the page at once. (Before F2 this test said the page stays in English and the pick is only saved.)
  test('App language: a beginner’s page is in their own language; a pick is saved and changes the page at once', async () => {
    mockApi.fetchProfile.mockResolvedValue({ ...maya, level: 'beginner', cefr: 'A1' });
    await render(<ProfileScreen />);
    await waitFor(() => expect(screen.getByRole('header', { name: es['tabs.profile'] })).toBeOnTheScreen());
    expect(getLanguage()).toBe('es');
    const spanishRow = new RegExp(`^${es['profile.settings.appLanguage']}, Español$`);
    expect(row(spanishRow)).toBeOnTheScreen();
    mockApi.saveAppLanguage.mockResolvedValue({ ...maya, level: 'beginner', cefr: 'A1', appLanguage: 'target' });
    await fireEvent.press(row(spanishRow));
    await fireEvent.press(screen.getByRole('button', { name: 'English' }));
    expect(mockApi.saveAppLanguage).toHaveBeenCalledWith('target');
    await waitFor(() => expect(row(/^App language, English$/)).toBeOnTheScreen());
    expect(screen.getByRole('header', { name: 'Profile' })).toBeOnTheScreen();
    expect(getLanguage()).toBe('en');
  });

  test('App language: a save that fails puts the page back in the language it was in', async () => {
    await shown();
    mockApi.saveAppLanguage.mockRejectedValue(new Error('down'));
    await fireEvent.press(row(/^App language, English$/));
    await fireEvent.press(screen.getByRole('button', { name: 'Español' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Could not save. Try again.'));
    expect(row(/^App language, English$/)).toBeOnTheScreen();
    expect(getLanguage()).toBe('en');
  });

  test('Lock screen widget opens the how-to page', async () => {
    await shown();
    await fireEvent.press(row(/^Lock screen widget/));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/widget-how-to', params: { from: 'profile' } });
  });

  test('Translations in chat is the chat’s own switch: a tap turns it off and saves it', async () => {
    await shown();
    mockApi.setKaiTranslation.mockResolvedValue(undefined);
    await fireEvent.press(screen.getByRole('switch', { name: 'Translations in chat, On' }));
    expect(mockApi.setKaiTranslation).toHaveBeenCalledWith(false);
    expect(screen.getByRole('switch', { name: 'Translations in chat, Off' })).toBeOnTheScreen();
  });

  test('the switch could not be read: the row shows no value and a tap changes nothing', async () => {
    mockApi.fetchKaiChat.mockRejectedValue(new Error('down'));
    await shown();
    expect(screen.queryByRole('switch', { name: /Translations in chat/ })).toBeNull(); // round 5: Sounds and vibration is a switch too
    expect(row(/^Translations in chat$/)).toBeOnTheScreen();
  });

  test('Account tonight: guest only. No "Save your progress" row, so nothing opens the log in page', async () => {
    await shown();
    expect(screen.queryByText('Save your progress')).toBeNull();
    expect(screen.getByRole('button', { name: 'Delete account' })).toBeOnTheScreen();
  });

  test('Delete account asks once in plain words; Cancel (no answer) deletes nothing', async () => {
    await shown();
    await fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
    expect(mockAsked).toMatchObject({ title: 'Delete account?', message: 'This removes your plan, your words and your progress from this phone and from our server. It cannot be undone.', yesLabel: 'Delete' });
    expect(mockDeleteAccount).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  test('Delete: everything is removed, then the first intro card opens', async () => {
    let done!: () => void;
    mockDeleteAccount.mockReturnValue(new Promise<void>((resolve) => (done = resolve)));
    await shown();
    await fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
    await act(async () => mockAsked!.yes());
    expect(row(/^Delete account, Deleting…$/)).toBeOnTheScreen(); // and no second tap while it runs
    expect(screen.queryByRole('button', { name: /Delete account/ })).toBeNull();
    await act(async () => done());
    expect(mockDeleteAccount).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).toHaveBeenCalledWith('/onboarding/intro');
  });

  test('Delete failed: a message, the learner stays on Profile and can try again', async () => {
    mockDeleteAccount.mockRejectedValue(new Error('down'));
    await shown();
    await fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
    await act(async () => mockAsked!.yes());
    expect(screen.getByText('Could not delete your account. Check your connection and try again.')).toBeOnTheScreen();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Delete account' })).toBeOnTheScreen();
  });

  test('with the log in flag on: a guest can save their progress (the log in page)', async () => {
    mockFeatures.logIn = true;
    await shown();
    await fireEvent.press(screen.getByRole('button', { name: 'Save your progress, Sign in' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/login');
    expect(screen.getByText('Delete account')).toBeOnTheScreen();
  });

  // Log in (Hamid, 2026-12-14, Figma P1b): a logged-in learner's row says "Saved" (and how), and Log out is new.
  test('with the log in flag on: a learner who is logged in sees "Saved", no way to the log in page, and Log out', async () => {
    mockFeatures.logIn = true;
    mockMe = { id: 'u1', isGuest: false, createdAt: '' };
    await shown();
    expect(row(/^Save your progress, Saved$/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /Save your progress/ })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Log out' }));
    expect(mockAsked).toMatchObject({ title: 'Log out?', message: 'Your progress stays saved in your account. Log in again to get it back.', yesLabel: 'Log out' });
    await act(async () => mockAsked!.yes());
    expect(mockLogOut).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).toHaveBeenCalledWith('/onboarding/intro');
  });

  test('a guest has no Log out row', async () => {
    mockFeatures.logIn = true;
    await shown();
    expect(screen.queryByRole('button', { name: 'Log out' })).toBeNull();
  });

  // V3 batch 4 (Hamid's yes, 2026-12-08): "Your memory" became "Your garden" (Figma P1): the six plant stages with the
  // words at each and the Planted · Growing · Mastered legend (SRS and growth, 2026-12-09; it was New · Mastered). The three totals are now in its spoken line.
  test('Your garden: the six stages with their counts, the legend, and the three totals', async () => {
    await shown();
    expect(screen.getByText('YOUR GARDEN')).toBeOnTheScreen();
    expect(screen.getAllByTestId('garden-count', { includeHiddenElements: true }).map((n) => n.props.children)).toEqual(['40', '62', '48', '41', '29', '140']);
    expect(screen.getByLabelText('Words at each stage: planted 40, growing 180, mastered 140')).toBeOnTheScreen();
    for (const name of ['Planted', 'Growing', 'Mastered']) expect(screen.getByText(name, { includeHiddenElements: true })).toBeOnTheScreen();
    // Build 12 feedback, item 83: no line over the four middle stages and no "Learning" label.
    expect(screen.queryByText('Learning', { includeHiddenElements: true })).toBeNull();
  });

  test('a learner with no words yet: zeros, never a blank', async () => {
    mockApi.fetchMemory.mockResolvedValue({ byStage: [0, 0, 0, 0, 0, 0], new: 0, learning: 0, mastered: 0, gapsInDays: [1, 3, 7, 14, 30] });
    await shown();
    expect(screen.getAllByTestId('garden-count', { includeHiddenElements: true }).map((n) => n.props.children)).toEqual(['0', '0', '0', '0', '0', '0']);
  });

  test('the memory numbers fail: the rest of the page still shows', async () => {
    mockApi.fetchMemory.mockRejectedValue(new Error('down'));
    await shown();
    expect(screen.getByText('Maya')).toBeOnTheScreen();
    expect(screen.queryByTestId('garden-stage', { includeHiddenElements: true })).toBeNull();
  });

  test('no name yet: the card says "You"', async () => {
    await shown({ ...maya, name: null });
    expect(screen.getByText('You')).toBeOnTheScreen();
    expect(screen.getByText('Y')).toBeOnTheScreen();
  });
});

describe('Profile texts', () => {
  test('the goal: their own reason when they typed one, else the goal they picked; never the line from the Kai chat', () => {
    const told = { targetNote: 'ready for a job interview' };
    expect(goalLine({ goal: 'work', goalOther: null, ...told }, t)).toBe('Work');
    expect(goalLine({ goal: 'other', goalOther: 'for my wife', ...told }, t)).toBe('For my wife');
    expect(goalLine({ goal: 'travel', goalOther: null }, t)).toBe('Travel');
    expect(goalLine({ goal: 'exam', goalOther: null }, t)).toBe('Pass an exam');
    expect(goalLine({ goal: 'something new', goalOther: null }, t)).toBe('Learn more words');
  });
  test('the level: the word test’s level, else the one they picked', () => {
    expect(levelName({ cefr: 'B1', level: 'intermediate' }, t)).toBe('B1');
    expect(levelName({ cefr: null, level: 'brand_new' }, t)).toBe('Brand new');
  });
  test('the app language follows the level until the learner picks one', () => {
    expect(appLanguageOf({ appLanguage: null, level: 'brand_new' })).toBe('native');
    expect(appLanguageOf({ appLanguage: null, level: 'beginner' })).toBe('native');
    expect(appLanguageOf({ appLanguage: null, level: 'some_basics' })).toBe('target');
    expect(appLanguageOf({ appLanguage: 'native', level: 'advanced' })).toBe('native');
  });
});

describe('Log in (Figma P3)', () => {
  test('the title, the line and the three ways in; no progress bar', async () => {
    await render(<LoginScreen />);
    expect(screen.getByRole('header', { name: 'Log in' })).toBeOnTheScreen();
    expect(screen.getByText('So you never lose your progress.')).toBeOnTheScreen();
    for (const name of ['Continue with Apple', 'Continue with Google', 'Continue with email']) expect(screen.getByRole('button', { name })).toBeOnTheScreen();
    expect(screen.queryByRole('progressbar')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(mockRouter.back).toHaveBeenCalled();
  });
});

// The widget how-to page itself (videos, picture in picture, green boxes) is tested in widget-how-to.test.tsx.

// Language names are in the app's language: "Aprendes inglés", not "Aprendes English" (found by b4, 2026-12-08).
test('the languages line and row name the languages in the app language', async () => {
  await act(async () => setLanguage('es'));
  mockApi.fetchProfile.mockResolvedValue({ ...maya, appLanguage: 'native' }); // the app stays in Maya's Spanish
  await render(<ProfileScreen />);
  await waitFor(() => expect(screen.getByRole('header', { name: 'Perfil' })).toBeOnTheScreen());
  await act(async () => {});
  expect(screen.getByText('Aprendes inglés · hablas español')).toBeOnTheScreen();
  expect(row(/^Idiomas, Inglés · Español$/)).toBeOnTheScreen();
});
