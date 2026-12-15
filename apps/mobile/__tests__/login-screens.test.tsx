import { act, fireEvent, render, screen } from '@testing-library/react-native';

import LoginScreen, { isReady } from '@/app/login';
import LoginEmailScreen, { looksLikeEmail } from '@/app/login-email';

// Log in screens (openspec login-apple-google-email; Figma V3 P3, P3e, P3f, P3g). The rules live in src/auth/login.ts
// (login-rules.test.ts); here the screens: the buttons start the right way, and the learner reads a clear line.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismiss: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({}) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const mockTrack = jest.fn();
jest.mock('@/analytics', () => ({ track: (...a: unknown[]) => mockTrack(...a), identify: jest.fn() }));
const mockReachable = jest.fn(async () => true);
jest.mock('@/auth/login-deps', () => ({
  loginDeps: () => ({}),
  googleReachable: () => mockReachable(),
  trackResult: jest.fn(),
}));
const mockWithProvider = jest.fn();
const mockSend = jest.fn();
const mockVerify = jest.fn();
jest.mock('@/auth/login', () => ({
  loginWithProvider: (...a: unknown[]) => mockWithProvider(...a),
  sendEmailCode: (...a: unknown[]) => mockSend(...a),
  verifyEmailCode: (...a: unknown[]) => mockVerify(...a),
}));
jest.mock('@/auth/redirect', () => ({ startRedirect: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
  mockReachable.mockResolvedValue(true);
});

describe('Log in page (P3)', () => {
  test('counts the page, and email opens the email page', async () => {
    await render(<LoginScreen />);
    expect(mockTrack).toHaveBeenCalledWith('login_page_shown', { from: 'profile' });
    await fireEvent.press(screen.getByRole('button', { name: 'Continue with email' }));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/login-email', params: { from: 'profile' } });
  });

  test('Apple on the iPhone opens the sheet; done goes back', async () => {
    mockWithProvider.mockResolvedValue({ ok: true, kind: 'linked' });
    await render(<LoginScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Continue with Apple' }));
    expect(mockTrack).toHaveBeenCalledWith('login_started', { method: 'apple' });
    expect(mockWithProvider.mock.calls[0][0]).toBe('apple');
    expect(mockRouter.back).toHaveBeenCalled();
  });

  test('a saved account (switched) opens its plan', async () => {
    mockWithProvider.mockResolvedValue({ ok: true, kind: 'switched' });
    await render(<LoginScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(mockRouter.replace).toHaveBeenCalledWith('/');
  });

  test('Google cannot be reached: a clear line, no sheet', async () => {
    mockReachable.mockResolvedValue(false);
    await render(<LoginScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(screen.getByText("Google can't be reached right now. Try Apple or email.")).toBeOnTheScreen();
    expect(mockWithProvider).not.toHaveBeenCalled();
  });

  test('the learner closes the sheet: nothing is said', async () => {
    mockWithProvider.mockResolvedValue({ ok: false, reason: 'cancelled' });
    await render(<LoginScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Continue with Apple' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('Apple is ready on the iPhone; on Android and the web only once its setup is made', () => {
    expect(isReady('apple', 'ios')).toBe(true);
    expect(isReady('apple', 'android')).toBe(false);
    expect(isReady('google', 'web')).toBe(true);
    expect(isReady('email', 'android')).toBe(true);
  });
});

describe('Email page (P3e, P3f)', () => {
  test('an email that does not look right keeps the button off', () => {
    expect(looksLikeEmail('sara@mail.com')).toBe(true);
    expect(looksLikeEmail('sara@mail')).toBe(false);
    expect(looksLikeEmail('sara mail.com')).toBe(false);
  });

  test('email, then the 6-digit code; the code logs in and goes back past both pages', async () => {
    mockSend.mockResolvedValue({ ok: true, mode: 'link' });
    mockVerify.mockResolvedValue({ ok: true, kind: 'linked' });
    await render(<LoginEmailScreen />);
    await fireEvent.changeText(screen.getByTestId('login-email-input'), 'sara@mail.com');
    await fireEvent.press(screen.getByRole('button', { name: 'Send me a code' }));
    expect(mockSend.mock.calls[0][0]).toBe('sara@mail.com');
    expect(screen.getByText('We sent it to sara@mail.com.')).toBeOnTheScreen();
    await act(async () => fireEvent.changeText(screen.getByTestId('login-code-input'), '123456'));
    expect(mockVerify.mock.calls[0].slice(0, 3)).toEqual(['sara@mail.com', '123456', 'link']);
    expect(mockRouter.dismiss).toHaveBeenCalledWith(2);
  });

  test('a wrong or old code: one clear line, the boxes empty again', async () => {
    mockSend.mockResolvedValue({ ok: true, mode: 'signin' });
    mockVerify.mockResolvedValue({ ok: false, reason: 'code_wrong' });
    await render(<LoginEmailScreen />);
    await fireEvent.changeText(screen.getByTestId('login-email-input'), 'sara@mail.com');
    await fireEvent.press(screen.getByRole('button', { name: 'Send me a code' }));
    await act(async () => fireEvent.changeText(screen.getByTestId('login-code-input'), '000000'));
    expect(screen.getByText('That code is not right, or it is too old.')).toBeOnTheScreen();
    expect(screen.getByTestId('login-code-input').props.value).toBe('');
  });

  test('too many codes: the learner is told to wait', async () => {
    mockSend.mockResolvedValue({ ok: false, reason: 'too_many' });
    await render(<LoginEmailScreen />);
    await fireEvent.changeText(screen.getByTestId('login-email-input'), 'sara@mail.com');
    await fireEvent.press(screen.getByRole('button', { name: 'Send me a code' }));
    expect(screen.getByText('Too many codes. Wait a few minutes and try again.')).toBeOnTheScreen();
    expect(mockTrack).toHaveBeenCalledWith('login_failed', { method: 'email', reason: 'too_many' });
  });
});
