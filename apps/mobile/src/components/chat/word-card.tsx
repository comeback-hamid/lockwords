import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import type { KaiWord } from '@/api/client';
import { Text } from '@/components/app-text';
import { LTR } from '@/platform/left-to-right';
import { LangText } from '@/components/lang-text';
import { Icon } from '@/components/icon';
import { useT } from '@/i18n';
import { loadVoice, sayWord } from '@/review/speak';
import { SpeakerIcon } from '@/review/speaker-icon';
import { colors, layout, radius, space, type } from '@/theme/theme';

import { directionStyle, isRtl } from './direction';
import { KaiText, plainText } from './kai-text';

// Figma Word card (N6): a single word Kai gave in the chat. The meaning and the example's translation always show,
// also when the chat's translations are off. One button adds the word to the Random Words deck the server named.
// onAdd: resolves with what happened, rejects when adding failed.
// Each text is aligned by its own script; the speaker sits after the word (on the left of a right-to-left word).
type Props = { word: KaiWord; onAdd(): Promise<'added' | 'already'> };
type State = 'idle' | 'busy' | 'added' | 'already';

// The example with the word marked by **. Kai marks it; with no marks we look for the word itself.
function markedExample(example: string, word: string): string {
  if (example.includes('**')) return example;
  const at = example.toLowerCase().indexOf(word.toLowerCase());
  return at < 0 ? example : `${example.slice(0, at)}**${example.slice(at, at + word.length)}**${example.slice(at + word.length)}`;
}

export function WordCard({ word, onAdd }: Props) {
  const t = useT();
  const [state, setState] = useState<State>(word.added ? 'added' : word.already ? 'already' : 'idle');
  const [failed, setFailed] = useState(false);
  // The word's sound (made on the server, never the phone's voice) is asked for when the card shows, so the first tap
  // on the speaker plays it with no wait. Kai's word cards have no sound of their own (2026-12-14).
  useEffect(() => loadVoice(null, word.word), [word.word]);
  const example = markedExample(word.example, word.word);
  // The server's other texts never show stars either.
  const [shownWord, meaning, exampleMeaning] = [word.word, word.translation, word.exampleTranslation].map(plainText) as [string, string, string];
  const done = state === 'added' || state === 'already';
  const label = state === 'added' ? t('chat.word.added') : state === 'already' ? t('chat.word.already') : t('chat.word.addTo', { deck: word.addTo });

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

  return (
    <View style={styles.card}>
      <View testID="word-row" style={[styles.wordRow, isRtl(word.word) && styles.wordRowRtl, LTR]}>
        <LangText style={[type.headline, styles.word, directionStyle(shownWord)]}>{shownWord}</LangText>
        <Pressable accessibilityRole="button" accessibilityLabel={t('word.say')} onPress={() => sayWord(word.word)} hitSlop={space[4]} style={({ pressed }) => [styles.speaker, pressed && styles.speakerPressed]}>
          <SpeakerIcon word={word.word} color={colors.text2} />
        </Pressable>
      </View>
      <LangText style={[type.callout, styles.muted, directionStyle(meaning)]}>{meaning}</LangText>
      <View testID="word-card-divider" style={styles.divider} />
      <KaiText accessibilityLabel={plainText(example)} text={example} style={[type.body, styles.ink, directionStyle(word.example)]} boldStyle={[type.bodyStrong, styles.green]} boldTestID="example-word" />
      <LangText style={[type.caption, styles.muted, directionStyle(exampleMeaning)]}>{exampleMeaning}</LangText>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ disabled: state !== 'idle', busy: state === 'busy' }}
          disabled={state !== 'idle'}
          onPress={() => void add()}
          style={({ pressed }) => [styles.add, pressed && styles.addPressed, done && styles.addDone]}
        >
          {state === 'busy' ? (
            <ActivityIndicator size="small" color={colors.white} />
          ) : state === 'added' ? (
            <View testID="added-check">
              <Icon name="check" color={colors.greenText} />
            </View>
          ) : state === 'idle' ? (
            <Icon name="plus" color={colors.white} />
          ) : null}
          <Text style={[type.calloutMedium, done ? styles.green : styles.white]}>{label}</Text>
        </Pressable>
      </View>
      {failed ? <Text style={[type.caption, styles.failed]}>{t('chat.word.failed')}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: 'stretch', marginRight: space[24], paddingHorizontal: 14, paddingTop: 14, paddingBottom: space[12], gap: space[4], borderRadius: radius.control, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  wordRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  wordRowRtl: { flexDirection: 'row-reverse' },
  word: { flex: 1, color: colors.text },
  speakerPressed: { backgroundColor: colors.line }, // darker while the finger is on it
  speaker: { width: 36, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.chip },
  ink: { color: colors.text },
  muted: { color: colors.muted },
  green: { color: colors.greenText },
  white: { color: colors.white },
  divider: { height: 1, alignSelf: 'stretch', backgroundColor: colors.divider },
  actions: { flexDirection: 'row', paddingTop: space[8] },
  add: { height: layout.minTapTarget, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: space[16], borderRadius: radius.control, backgroundColor: colors.button },
  addPressed: { backgroundColor: colors.buttonPressed },
  addDone: { backgroundColor: colors.greenBg },
  failed: { color: colors.hard, paddingTop: space[4] },
});
