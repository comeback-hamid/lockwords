import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import type { KaiWord } from '@/api/client';
import { Text } from '@/components/app-text';
import { PlantStage } from '@/components/plant-stage';
import { plainText } from '@/components/chat/kai-text';
import { Icon } from '@/components/icon';
import { LangText } from '@/components/lang-text';
import { useT } from '@/i18n';
import { colors, layout, radius, space, type } from '@/theme/theme';

// The add-word card of the Kai tab (contract 13c; build 12, item 93): under a word Kai explains, one card with the
// word, its meaning and a big "Add to my words" button (the size of a primary button, so it is easy to hit).
// Added: the same card with "Added to My words. It comes in your next round." A word the learner has: "In My words".
// onAdd resolves with what happened and rejects when adding failed.
// Figma K3 "added word card" (6062:14778): a 24-point seed, a small check before the 13-point green line.
const SEED = space[24];
const CHECK = 16; // the smallest check icon

type Props = { word: KaiWord; onAdd(): Promise<'added' | 'already'> };

export function WordAdd({ word, onAdd }: Props) {
  const t = useT();
  const [state, setState] = useState<'idle' | 'busy' | 'added' | 'already'>(word.added ? 'added' : word.already ? 'already' : 'idle');
  const [failed, setFailed] = useState(false);

  async function add() {
    setState('busy');
    setFailed(false);
    try {
      setState(await onAdd());
    } catch {
      setState('idle');
      setFailed(true);
    }
  }

  const done = state === 'added' || state === 'already';
  return (
    <View testID={state === 'added' ? 'added-word-card' : 'word-add-card'} style={styles.card}>
      <View style={styles.wordRow}>
        <PlantStage stage={0} size={SEED} testID="added-word-seed" />
        <LangText style={[type.headlineSmall, styles.ink, styles.grow]}>{plainText(word.word)}</LangText>
      </View>
      <LangText style={[type.small, styles.secondary]}>{plainText(word.translation)}</LangText>
      {done ? (
        <View style={styles.doneRow}>
          <Icon name="check" size={CHECK} color={colors.button} />
          <Text style={[styles.doneLine, styles.grow]}>{t(state === 'added' ? 'kai.tab.added' : 'kai.tab.inMyWords')}</Text>
        </View>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={t('kai.tab.addToMyWords')} accessibilityState={{ busy: state === 'busy' }} disabled={state === 'busy'} onPress={() => void add()} style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
          {state === 'busy' ? <ActivityIndicator size="small" color={colors.white} /> : <Icon name="plus" color={colors.white} />}
          <Text style={[type.button, styles.white]}>{t('kai.tab.addToMyWords')}</Text>
        </Pressable>
      )}
      {failed ? <Text style={[type.caption, styles.failed]}>{t('chat.word.failed')}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: 'stretch', padding: space[16], gap: space[8], borderRadius: radius.sheet, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  wordRow: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  // The size and look of Button/Primary (`components/button.tsx`), with a plus before the label.
  add: { minHeight: layout.buttonHeight, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[8], marginTop: space[4], paddingHorizontal: space[16], borderRadius: radius.control, borderBottomWidth: 3, borderBottomColor: colors.buttonLift, backgroundColor: colors.button },
  pressed: { backgroundColor: colors.buttonPressed },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  doneLine: { ...type.caption, fontFamily: type.calloutMedium.fontFamily, color: colors.button }, // Figma: 13 medium, green/forest
  grow: { flexShrink: 1 },
  ink: { color: colors.text },
  secondary: { color: colors.text2 },
  white: { color: colors.white },
  failed: { color: colors.hard },
});
