import { AppState } from 'react-native';

// The app is on screen (Hamid, 2026-12-13: a tap when Kai sends a new text "to take attention"). A Kai line that
// arrives while the app is in the background or being left gives no tap. Its own file, so screens that mock `@/feel`
// in tests still get it.
export const inFront = () => AppState.currentState !== 'background' && AppState.currentState !== 'inactive';
