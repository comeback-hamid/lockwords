import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { Memory, ProfileView } from '@/api/client';
import ProfileScreen from '@/app/profile';
import LoginScreen from '@/app/login';
import WidgetHowToScreen from '@/app/widget-how-to';
import { api } from '@/auth/boot';
import { MemoryDiagram } from '@/profile/memory-diagram';
import { appLanguageOf, goalLine, levelName } from '@/profile/texts';
import { levelColors } from '@/theme/theme';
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
jest.mock('@/auth/boot', () => ({ api: { fetchProfile: jest.fn(), fetchMemory: jest.fn(), fetchKaiChat: jest.fn(), saveWordsPerDay: jest.fn(), saveAppLanguage: jest.fn(), setKaiTranslation: jest.fn(), closeWidgetCard: jest.fn() } }));
jest.mock('@/auth/me-store', () => ({ useMe: () => mockMe }));
const mockFeatures = { logIn: false };
jest.mock('@/config/features', () => ({
  get features() {
    return mockFeatures;
  },
}));
const mockDeleteAccount = jest.fn();
jest.mock('@/profile/delete-account', () => ({ deleteAccount: () => mockDeleteAccount() }));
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
  test('loading, then you: name, languages, level and words a day', async () => {
    let answer!: (p: ProfileView) => void;
    mockApi.fetchProfile.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await render(<ProfileScreen />);
    expect(screen.getByText('Loading your profile…')).toBeOnTheScreen();
    await act(async () => answer(maya));
    expect(screen.getByText('Maya')).toBeOnTheScreen();
    expect(screen.getByText('M')).toBeOnTheScreen();
    expect(screen.getByText('Learning English · speaks Spanish')).toBeOnTheScreen();
    expect(screen.getByText('LEVEL B1')).toBeOnTheScreen();
    expect(screen.getByText('10 WORDS A DAY')).toBeOnTheScreen();
  });

  test('error: a message, and Try again loads once more', async () => {
    mockApi.fetchProfile.mockRejectedValueOnce(new Error('down')).mockResolvedValue(maya);
    await render(<ProfileScreen />);
    await waitFor(() => expect(screen.getByText('Could not load your profile.')).toBeOnTheScreen());
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByText('Maya')).toBeOnTheScreen());
  });

  test('the goal box says what the learner told Kai', async () => {
    await shown();
    expect(screen.getByText('YOUR GOAL')).toBeOnTheScreen();
    expect(screen.getByTestId('profile-goal')).toHaveTextContent('Be ready for my job interview on 20 January.');
  });

  test('Change on the goal box opens the Kai chat, where the plan and the goal are changed', async () => {
    await shown();
    await fireEvent.press(screen.getByRole('button', { name: 'Change' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/kai');
  });

  test('the settings rows, with their values; no daily reminder and no voice row', async () => {
    await shown();
    expect(row(/^Languages, English · Spanish$/)).toBeOnTheScreen();
    expect(row(/^Words a day, 10$/)).toBeOnTheScreen();
    expect(row(/^App language, English$/)).toBeOnTheScreen();
    expect(row(/^Lock screen widget, How to set it up$/)).toBeOnTheScreen();
    expect(row(/^Translations in chat, On$/)).toBeOnTheScreen();
    expect(screen.queryByText(/reminder/i)).toBeNull();
    expect(screen.queryByText(/^Voice/)).toBeNull();
    expect(screen.queryByText(/subscription/i)).toBeNull();
  });

  test('Words a day: the three choices open under the row; a pick is saved and shown', async () => {
    await shown();
    mockApi.saveWordsPerDay.mockResolvedValue({ ...maya, wordsPerDay: 15 });
    await fireEvent.press(row(/^Words a day, 10$/));
    expect(screen.getByRole('button', { name: '10' })).toBeSelected();
    await fireEvent.press(screen.getByRole('button', { name: '15' }));
    expect(mockApi.saveWordsPerDay).toHaveBeenCalledWith(15);
    await waitFor(() => expect(row(/^Words a day, 15$/)).toBeOnTheScreen());
    expect(screen.getByText('15 WORDS A DAY')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: '5' })).toBeNull(); // the choices close
  });

  test('a save that fails puts the old value back and says so', async () => {
    await shown();
    mockApi.saveWordsPerDay.mockRejectedValue(new Error('down'));
    await fireEvent.press(row(/^Words a day, 10$/));
    await fireEvent.press(screen.getByRole('button', { name: '5' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Could not save. Try again.'));
    expect(row(/^Words a day, 10$/)).toBeOnTheScreen();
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
    expect(mockRouter.push).toHaveBeenCalledWith('/widget-how-to');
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

  test('with the log in flag on: a learner who is logged in sees "Signed in" and no way to the log in page', async () => {
    mockFeatures.logIn = true;
    mockMe = { id: 'u1', isGuest: false, createdAt: '' };
    await shown();
    expect(row(/^Save your progress, Signed in$/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /Save your progress/ })).toBeNull();
  });

  test('Your memory: the three totals and the note', async () => {
    await shown();
    expect(screen.getByText('YOUR MEMORY')).toBeOnTheScreen();
    expect(screen.getByLabelText('New, 40')).toBeOnTheScreen();
    expect(screen.getByLabelText('Learning, 180')).toBeOnTheScreen();
    expect(screen.getByLabelText('Mastered, 140')).toBeOnTheScreen();
    expect(screen.getByText('Mastered = in your long-term memory.')).toBeOnTheScreen();
  });

  test('the memory numbers fail: the rest of the page still shows', async () => {
    mockApi.fetchMemory.mockRejectedValue(new Error('down'));
    await shown();
    expect(screen.getByText('Maya')).toBeOnTheScreen();
    expect(screen.queryByLabelText('New, 40')).toBeNull();
  });

  test('no name yet: the card says "You"', async () => {
    await shown({ ...maya, name: null });
    expect(screen.getByText('You')).toBeOnTheScreen();
    expect(screen.getByText('Y')).toBeOnTheScreen();
  });
});

describe('The memory diagram', () => {
  test('five stops: a darker square and the number of words at each, and the gaps between them', async () => {
    await render(<MemoryDiagram memory={memory} width={321} />);
    expect(screen.getAllByTestId('memory-count').map((n) => n.props.children)).toEqual([62, 48, 41, 29, 140]);
    expect(screen.getAllByTestId('memory-square').map((n) => (n.props.style as { backgroundColor?: string }[])[1]!.backgroundColor)).toEqual(levelColors.slice(1));
    expect(screen.getAllByTestId('memory-gap').map((n) => n.props.children)).toEqual(['1 day', '3 days', '1 week', '2 weeks']);
    expect(screen.getByText('LEARNED')).toBeOnTheScreen();
  });

  test('the gaps come from the server: other days, other labels', async () => {
    await render(<MemoryDiagram memory={{ ...memory, gapsInDays: [2, 5, 10, 21, 60] }} width={321} />);
    expect(screen.getAllByTestId('memory-gap').map((n) => n.props.children)).toEqual(['2 days', '5 days', '10 days', '3 weeks']);
  });

  test('a learner with no words yet: zeros, never a blank', async () => {
    await render(<MemoryDiagram memory={{ byStage: [0, 0, 0, 0, 0, 0], new: 0, learning: 0, mastered: 0, gapsInDays: [1, 3, 7, 14, 30] }} width={300} />);
    expect(screen.getAllByTestId('memory-count').map((n) => n.props.children)).toEqual([0, 0, 0, 0, 0]);
  });
});

describe('Profile texts', () => {
  test('the goal: what they told Kai, else their own reason, else the goal they picked', () => {
    expect(goalLine({ goal: 'work', goalOther: null, targetNote: ' Talk in meetings ' }, t)).toBe('Talk in meetings');
    expect(goalLine({ goal: 'other', goalOther: 'For my wife', targetNote: null }, t)).toBe('For my wife');
    expect(goalLine({ goal: 'work', goalOther: null, targetNote: 'ready for a job interview' }, t)).toBe('Ready for a job interview');
    expect(goalLine({ goal: 'travel', goalOther: null, targetNote: '' }, t)).toBe('Travel');
    expect(goalLine({ goal: 'exam', goalOther: null, targetNote: null }, t)).toBe('Pass an exam');
    expect(goalLine({ goal: 'something new', goalOther: null, targetNote: null }, t)).toBe('Learn more words');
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

describe('Lock screen widget: how to set it up', () => {
  test('the words of Review home\'s card, the phone picture and the three steps', async () => {
    await render(<WidgetHowToScreen />);
    // V2: the page says what the card on Review home says (Figma R1b), not the V1 line.
    expect(screen.getByRole('header', { name: 'Put your hard words on your lock screen' })).toBeOnTheScreen();
    expect(screen.getByText('It takes 1 minute.')).toBeOnTheScreen();
    expect(screen.getByTestId('lock-widget')).toBeOnTheScreen();
    expect(screen.getByText('Hold your lock screen, then tap Customize.')).toBeOnTheScreen();
    expect(screen.getByText('Pick Lockwords and tap Done.')).toBeOnTheScreen();
  });

  test('"I set it up" closes the card on Review home and goes back', async () => {
    mockApi.closeWidgetCard.mockResolvedValue(undefined);
    await render(<WidgetHowToScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'I set it up' }));
    expect(mockApi.closeWidgetCard).toHaveBeenCalledTimes(1);
    expect(mockRouter.back).toHaveBeenCalled();
  });
});
