import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import type { KaiWord } from '@/api/client';
import { Text } from '@/components/app-text';
import { plainText } from '@/components/chat/kai-text';
import { Icon } from '@/components/icon';
import { LangText } from '@/components/lang-text';
import { useT } from '@/i18n';
import { colors, layout, radius, space, type } from '@/theme/theme';

// Build 12, item 93 (contract 13g): the learner named several words at once (say 5, by voice). One table under Kai's
// line: a row per word with the word and its meaning only, and one "Add all" button for all of them.
// A word the learner has is checked from the start. After "Add all" every row is checked and the button goes.
// onAddAll resolves when the words are added and rejects when adding failed.
const CHECK = 16; // the smallest check icon

type Props = { words: KaiWord[]; onAddAll(): Promise<void> };

export function WordTable({ words, onAddAll }: Props) {
  const t = useT();
  const toAdd = words.some((w) => !w.added && !w.already);
  const [state, setState] = useState<'idle' | 'busy' | 'added'>(toAdd ? 'idle' : 'added');
  const [failed, setFailed] = useState(false);
  // "Added" only when this table added something: a table of words the learner had says "In My words".
  const allHad = words.every((w) => w.already && !w.added);

  async function addAll() {
    setState('busy');
    setFailed(false);
    try {
      await onAddAll();
      setState('added');
    } catch {
      setState('idle');
      setFailed(true);
    }
  }

  return (
    <View testID="word-table" style={styles.card}>
      {words.map((w, i) => {
        const [word, meaning] = [plainText(w.word), plainText(w.translation)];
        const have = state === 'added' || w.added || w.already;
        const had = w.already && state !== 'added';
        return (
          <View key={`${w.word}-${i}`} testID="word-table-row" accessible accessibilityLabel={[word, meaning, ...(had ? [t('kai.tab.inMyWords')] : [])].join(', ')} style={[styles.row, i > 0 && styles.rowLine]}>
            <LangText style={[type.headlineSmall, styles.ink, styles.word]}>{word}</LangText>
            <LangText style={[type.small, styles.secondary, styles.meaning]}>{meaning}</LangText>
            <View style={styles.checkPlace}>{have ? (
                <View testID="word-table-check">
                  <Icon name="check" size={CHECK} color={colors.button} />
                </View>
              ) : null}</View>
          </View>
        );
      })}
      {state === 'added' ? (
        <View style={styles.doneRow}>
          <Icon name="check" size={CHECK} color={colors.button} />
          <Text style={styles.doneLine}>{t(allHad ? 'kai.tab.inMyWords' : 'kai.tab.addedAll')}</Text>
        </View>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={t('kai.tab.addAll')} accessibilityState={{ busy: state === 'busy' }} disabled={state === 'busy'} onPress={() => void addAll()} style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
          {state === 'busy' ? <ActivityIndicator size="small" color={colors.white} /> : <Icon name="plus" color={colors.white} />}
          <Text style={[type.button, styles.white]}>{t('kai.tab.addAll')}</Text>
        </Pressable>
      )}
      {failed ? <Text style={[type.caption, styles.failed]}>{t('kai.tab.addAllFailed')}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: 'stretch', paddingHorizontal: space[16], paddingTop: space[4], paddingBottom: space[16], borderRadius: radius.sheet, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[12], minHeight: layout.minTapTarget, paddingVertical: space[8] },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
  word: { flex: 1 },
  meaning: { flex: 1 },
  checkPlace: { width: CHECK, alignItems: 'center' },
  // The size and look of Button/Primary (`components/button.tsx`), with a plus before the label.
  add: { minHeight: layout.buttonHeight, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[8], marginTop: space[8], paddingHorizontal: space[16], borderRadius: radius.control, borderBottomWidth: 3, borderBottomColor: colors.buttonLift, backgroundColor: colors.button },
  pressed: { backgroundColor: colors.buttonPressed },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: space[4], paddingTop: space[8] },
  doneLine: { ...type.caption, fontFamily: type.calloutMedium.fontFamily, color: colors.button, flexShrink: 1 },
  ink: { color: colors.text },
  secondary: { color: colors.text2 },
  white: { color: colors.white },
  failed: { color: colors.hard, paddingTop: space[4] },
});
