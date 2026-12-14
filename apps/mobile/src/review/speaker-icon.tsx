import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { useSoundState } from '@/review/sound-state';
import { opacity } from '@/theme/theme';

// The icon inside every word speaker button (Hamid, 2026-12-14: never the phone's voice). While the word's sound is
// being made or loaded it is a small spinner; when there is no sound it is the speaker, faded ("no sound"), and a tap
// tries again. The button around it stays the same, so its place and its name never change.
export function SpeakerIcon({ word, color }: { word: string; color: string }) {
  const state = useSoundState(word);
  if (state === 'loading') return <ActivityIndicator testID="speaker-loading" size="small" color={color} />;
  return (
    <View testID={state === 'none' ? 'speaker-none' : undefined} style={state === 'none' ? styles.none : undefined}>
      <Icon name="speaker" color={color} />
    </View>
  );
}

const styles = StyleSheet.create({ none: { opacity: opacity.disabled } });
