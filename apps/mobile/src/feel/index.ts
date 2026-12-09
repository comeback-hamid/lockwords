// The app's feel (round 5, part B): gentle taps, short sounds and the switch that turns both off.
// Call `tap` and `play` from screens; never `Vibration.vibrate` or an audio player for feedback.
export { tap, tapRoll, type TapKind } from '@/feel/haptics';
export { play, prepareSounds, type SoundName } from '@/feel/sounds';
export { FEEL_KEY, feelOn, loadFeel, setFeelOn, useFeelSetting } from '@/feel/setting';
