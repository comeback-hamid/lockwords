// Kai's animated figure is not needed in screen tests. Kai's canvas becomes a plain view that keeps its props, so tests can read the state.
jest.mock('@/kai/kai-canvas', () => {
  const { View } = jest.requireActual('react-native');
  return { KaiCanvas: (props: Record<string, unknown>) => <View testID="kai-canvas" {...props} /> };
});

// Reanimated does not load in Jest. The fade-in wrapper becomes a plain view.
jest.mock('@/components/fade-in', () => {
  const { View } = jest.requireActual('react-native');
  return { FadeIn: ({ children }: { children: unknown }) => <View>{children}</View> };
});

// Kai's typing (dots for about a second per bubble) is off in screen tests, so they read Kai's lines at once.
// __tests__/kai-typing.test.tsx turns it on to test the typing itself.
require('@/components/chat/use-kai-typing').setTypingForTests(false);

// The word card moves with Reanimated and Gesture Handler. In Jest both run as plain JavaScript (no UI thread):
// worklets are called like functions, and an animation jumps to its end value.
jest.mock('react-native-worklets', () => require('react-native-worklets/lib/module/mock'));
require('react-native-gesture-handler/jestSetup');
require('react-native-reanimated').setUpTests();
// Kai's frame loop does not run in Jest: there are no frames here, and Reanimated's stand-in for the loop breaks when a
// test switches between fake and real timers. The moves themselves are plain functions (__tests__/kai-engine.test.ts).
jest.mock('@/kai/v3/frames', () => ({ useFrames: () => ({ setActive: () => {} }) }));

// Intro card 4's art (Hamid's "How a word grows") moves about 50 groups on every frame for 12 s: in Jest each frame
// costs Reanimated's test mode a lot, and the screen tests only read its texts. So it is a plain view here;
// __tests__/grow-intro.test.tsx draws the real art (jest.unmock).
jest.mock('@/onboarding/grow/grow-art', () => {
  const { View } = jest.requireActual('react-native');
  const actual = jest.requireActual('@/onboarding/grow/grow-art');
  return { ...actual, GrowArt: () => <View testID="grow-art" /> };
});

// The mic in the chat box records with expo-audio, a native part that does not load in Jest. The permission is
// granted and the recorder is a plain object; a test that needs more mocks `@/components/chat/voice-recorder`.
jest.mock('expo-audio', () => ({
  RecordingPresets: { LOW_QUALITY: {}, HIGH_QUALITY: {} },
  requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
  setAudioModeAsync: jest.fn(async () => {}),
  // A word's sound file (src/review/speak.ts) is never loaded in Jest, so every speaker uses the phone's voice;
  // `__tests__/speak-voice.test.ts` has its own players.
  createAudioPlayer: jest.fn(() => ({ isLoaded: false, play: jest.fn(), pause: jest.fn(), seekTo: jest.fn(async () => {}), remove: jest.fn() })),
  useAudioRecorder: () => ({ prepareToRecordAsync: jest.fn(async () => {}), record: jest.fn(), stop: jest.fn(async () => {}), uri: 'file:///voice.m4a', getStatus: () => ({ isRecording: true, durationMillis: 0, metering: -20 }) }),
}));

// Taps (src/feel/haptics.ts) are native: a stand-in that records them. `__tests__/feel.test.tsx` checks the kinds.
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => {}),
  notificationAsync: jest.fn(async () => {}),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy', Soft: 'soft', Rigid: 'rigid' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

// The phone's rating prompt (src/rate/ask.ts) is native. In Jest the phone has none, so nothing is ever asked;
// `__tests__/rate-prompt.test.ts` turns it on.
jest.mock('expo-store-review', () => ({
  isAvailableAsync: jest.fn(async () => false),
  hasAction: jest.fn(async () => false),
  requestReview: jest.fn(async () => {}),
  storeUrl: jest.fn(() => null),
}));

// Log in (src/auth/ways/native.ts): Apple's and Google's sheets are native. In Jest the learner closes them; a test
// that needs a token mocks them itself.
jest.mock('expo-apple-authentication', () => ({
  signInAsync: jest.fn(async () => Promise.reject(Object.assign(new Error('closed'), { code: 'ERR_REQUEST_CANCELED' }))),
  isAvailableAsync: jest.fn(async () => true),
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
}));
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: { configure: jest.fn(), hasPlayServices: jest.fn(async () => true), signIn: jest.fn(async () => ({ type: 'cancelled', data: null })), signOut: jest.fn(async () => null) },
  isCancelledResponse: (r: { type: string }) => r.type === 'cancelled',
  isErrorWithCode: (e: unknown) => typeof (e as { code?: unknown })?.code === 'string',
  statusCodes: { SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED', IN_PROGRESS: 'IN_PROGRESS', PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE', SIGN_IN_REQUIRED: 'SIGN_IN_REQUIRED' },
}));

// The widget package is native (WidgetKit). Tests get a stand-in: a widget whose timeline calls do nothing.
jest.mock('expo-widgets', () => ({
  createWidget: () => ({ updateTimeline: jest.fn(), updateSnapshot: jest.fn(), reload: jest.fn() }),
  widgetsDirectory: 'file:///widgets/',
}));

// Analytics (src/analytics, docs/events.md) is off in Jest: no client is started, so `track` does nothing. The PostHog
// package is replaced too, so no test can reach the network by mistake. A test that checks events gives its own fake
// client (`setClient`) or its own tracker (`createApi({ analytics })`).
jest.mock('posthog-react-native', () => ({
  PostHog: jest.fn(() => ({ capture: jest.fn(), identify: jest.fn(), reset: jest.fn(), flush: jest.fn(async () => {}) })),
}));

// Crash reports (src/monitoring) are native too, and off in Jest. The package is replaced so no test can reach it or the
// network. `__tests__/monitoring.test.ts` gives its own fake.
jest.mock('@sentry/react-native', () => ({ init: jest.fn(), setTag: jest.fn() }));

// Over-the-air updates (src/updates/ota.ts) are native. Tests get a stand-in that is off, like a dev build:
// no update id, no channel, nothing downloads. `__tests__/ota-updates.test.ts` passes its own fake.
jest.mock('expo-updates', () => ({
  isEnabled: false,
  updateId: null,
  channel: null,
  isEmbeddedLaunch: false,
  latestContext: { isUpdatePending: false },
  addUpdatesStateChangeListener: jest.fn(() => ({ remove: jest.fn() })),
  reloadAsync: jest.fn(async () => {}),
}));

// Notifications are native. Tests get a stand-in: nothing was asked yet, nothing waits, nobody tapped one.
// `__tests__/notifications-device.test.ts` checks what the app hands to it.
jest.mock('expo-notifications', () => ({
  IosAuthorizationStatus: { NOT_DETERMINED: 0, DENIED: 1, AUTHORIZED: 2, PROVISIONAL: 3, EPHEMERAL: 4 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  AndroidImportance: { DEFAULT: 5 },
  getPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: true, status: 'undetermined', ios: { status: 0 } })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true, status: 'granted', ios: { status: 2 } })),
  setNotificationChannelAsync: jest.fn(async () => null),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => {}),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  setNotificationHandler: jest.fn(),
  getLastNotificationResponse: jest.fn(() => null),
  clearLastNotificationResponse: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
}));

// Build 12 (item 105): the plan and decks read ahead are kept in memory (`src/decks/plan-cache.ts`). Every test starts
// with nothing kept, as after a fresh start of the app.
beforeEach(() => {
  (jest.requireActual('@/decks/plan-cache') as typeof import('@/decks/plan-cache')).forgetPlan();
});

// The phone's languages, region and time zone (b20 language guess) are read from the machine running the tests unless
// a test sets them: none here, so every test starts the same. A test mocks this module itself to set them.
jest.mock('@/platform/phone-signals', () => ({ ...jest.requireActual('@/platform/phone-signals'), phoneSignals: jest.fn(() => ({ preferred: [], region: null, timeZone: null })) }));

// Buying is native (RevenueCat over the App Store). In Jest the app has no key, so no test reaches the real store;
// `__tests__/paywall-revenuecat.test.ts` checks what we hand to it and how its answers are read.
jest.mock('react-native-purchases', () => {
  const errors = jest.requireActual('@revenuecat/purchases-typescript-internal');
  const calls = ['configure', 'logIn', 'getOfferings', 'purchasePackage', 'restorePurchases', 'syncPurchases', 'getCustomerInfo', 'checkTrialOrIntroductoryPriceEligibility', 'setAttributes'];
  return { __esModule: true, default: Object.fromEntries(calls.map((c) => [c, jest.fn()])), PURCHASES_ERROR_CODE: errors.PURCHASES_ERROR_CODE, INTRO_ELIGIBILITY_STATUS: errors.INTRO_ELIGIBILITY_STATUS };
});
