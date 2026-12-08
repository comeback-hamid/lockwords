import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import type { KaiWord } from '@/api/client';
import { Text } from '@/components/app-text';
import { PlantStage } from '@/components/plant-stage';
import { plainText } from '@/components/chat/kai-text';
import { Icon } from '@/components/icon';
import { LangText } from '@/components/lang-text';
import { useT } from '@/i18n';
import { card as cardSize, colors, layout, radius, space, type } from '@/theme/theme';

// Figma KT2 and KT3 (contract 13c): under a word Kai explains, "+ Add to my words". Added: a small card with the word,
// its meaning and "Added to My words. It comes in your next round." A word the learner has says "In My words".
// onAdd resolves with what happened and rejects when adding failed.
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

  if (state === 'added')
    return (
      <View testID="added-word-card" style={styles.card}>
        <View style={styles.wordRow}>
          <PlantStage stage={0} size={cardSize.plant} />
          <LangText style={[type.bodyStrong, styles.ink]}>{plainText(word.word)}</LangText>
        </View>
        <LangText style={[type.callout, styles.muted]}>{plainText(word.translation)}</LangText>
        <View style={styles.addedRow}>
          <Icon name="check" size={16} color={colors.greenText} />
          <Text style={[type.calloutMedium, styles.green, styles.addedText]}>{t('kai.tab.added')}</Text>
        </View>
      </View>
    );
  if (state === 'already')
    return (
      <View style={[styles.pill, styles.pillDone]}>
        <Icon name="check" size={16} color={colors.greenText} />
        <Text style={[type.calloutMedium, styles.green]}>{t('kai.tab.inMyWords')}</Text>
      </View>
    );
  return (
    <View style={styles.wrap}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('kai.tab.addToMyWords')} accessibilityState={{ busy: state === 'busy' }} disabled={state === 'busy'} onPress={() => void add()} style={({ pressed }) => [styles.pill, pressed && styles.pressed]}>
        {state === 'busy' ? <ActivityIndicator size="small" color={colors.greenText} /> : <Icon name="plus" size={16} color={colors.greenText} />}
        <Text style={[type.calloutMedium, styles.green]}>{t('kai.tab.addToMyWords')}</Text>
      </Pressable>
      {failed ? <Text style={[type.caption, styles.failed]}>{t('chat.word.failed')}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'flex-start', gap: space[4] },
  pill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: space[4], minHeight: layout.minTapTarget, paddingHorizontal: space[16], borderRadius: radius.pill, borderWidth: 1, borderColor: colors.button, backgroundColor: colors.surface },
  pillDone: { borderColor: colors.greenBg, backgroundColor: colors.greenBg },
  pressed: { backgroundColor: colors.greenBg },
  card: { alignSelf: 'stretch', padding: space[16], gap: space[4], borderRadius: radius.sheet, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  wordRow: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  square: { width: cardSize.levelSquare, height: cardSize.levelSquare, borderRadius: radius.badge / 2 },
  addedRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space[4], paddingTop: space[4] },
  addedText: { flexShrink: 1 },
  ink: { color: colors.text },
  muted: { color: colors.muted },
  green: { color: colors.greenText },
  failed: { color: colors.hard },
});
