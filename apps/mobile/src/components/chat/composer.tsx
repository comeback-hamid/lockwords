import { requestRecordingPermissionsAsync } from 'expo-audio';
import { useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { track, type Events } from '@/analytics';
import type { VoicePlace } from '@/analytics/events';
import { Text } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { useT } from '@/i18n';
import { micRefused } from '@/platform/dialog';
import { sendOnEnter } from '@/platform/enter-key';
import { noteActivity } from '@/practice/activity-note';
import { useGrowingTextBox } from '@/platform/grow-text-box';
import { fontFor } from '@/theme/script-font';
import { colors, layout, radius, space, type } from '@/theme/theme';

import { directionStyle } from './direction';
import { closeKeyboard } from './keyboard';
import { markSpokenSend } from './spoken-send';
import { addSpoken, transcribeRecording } from './voice';
import { VoiceRecorder } from './voice-recorder';

// How tall the text grows before it scrolls inside the box (Hamid, 2026-11-24).
const MAX_LINES = 6;
const LINE = type.callout.lineHeight;
const INPUT_MIN = 36;
const INPUT_MAX = MAX_LINES * LINE + space[12];

// Figma Composer: text box + one round button (mic when empty, green send when there is text).
// The mic (every chat): tap it and speak; the box becomes the recorder (X, the wave, Stop). Stop writes what was said
// into the box, where the learner can change it before sending. `mic={false}` leaves the mic out.
// The box grows with its text up to six lines, then the text scrolls inside it.
// `defaultValue` puts a text back in the box. `canSend={false}` (Kai is still answering): the learner can keep typing,
// the text stays in the box, and send waits. onTextChange: the screen hears typing (Kai listens while there is text).
// Return on the keyboard sends the text (when it can) and always closes the keyboard.
// In a browser Enter sends and Shift+Enter is a new line (`sendOnEnter`).
// The typed text is aligned by its own script (Persian to the right); the empty box by the script of its hint.
// `area` (Figma V3 PR7, Make a sentence on a card): a tall pressed-in box with no line, the text at the top and the
// round button at the bottom right; no page band around it.
// `where`: which chat box it is, for the mic's events (docs/events.md, "The mic"). Without it nothing is counted.
type Props = { where?: VoicePlace; placeholder: string; onSend(text: string): void; maxLength?: number; mic?: boolean; defaultValue?: string; canSend?: boolean; onTextChange?(text: string): void; area?: boolean };
export function Composer({ where, placeholder, onSend, maxLength = 80, mic = true, defaultValue = '', canSend = true, onTextChange, area = false }: Props) {
  const t = useT();
  const [text, setTextState] = useState(defaultValue);
  const [voice, setVoice] = useState<'off' | 'recording' | 'writing'>('off');
  const [note, setNote] = useState<string | null>(null);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [spoken, setSpoken] = useState(false); // the mic wrote some of the text that is in the box now
  const setText = (t: string) => {
    if (t.trim() === '') setSpoken(false);
    setTextState(t);
    onTextChange?.(t);
  };
  // A browser's text box does not grow by itself: its height follows the text here (nothing on the phone).
  useGrowingTextBox(input, voice === 'off' ? text : '', INPUT_MIN, INPUT_MAX);
  const ready = text.trim() !== '';
  // The empty box goes by its hint: a Persian hint with "Kai" in it was drawn from left to right, its words in the
  // wrong order (Hamid, 2026-12-15).
  const shown = text || placeholder;
  const send = () => {
    if (!ready || !canSend) return;
    markSpokenSend(spoken);
    onSend(text.trim());
    setText('');
  };

  const failed = (reason: Events['voice_failed']['reason']) => where && track('voice_failed', { where, reason });
  async function startVoice() {
    setNote(null);
    closeKeyboard();
    try {
      const { granted } = await requestRecordingPermissionsAsync();
      if (granted) {
        if (where) track('voice_started', { where });
        setVoice('recording');
      } else {
        failed('no_permission');
        setNote(micRefused());
      }
    } catch {
      failed('no_mic');
      setNote(t('chat.voice.noMic'));
    }
  }
  async function write(uri: string | null) {
    if (!uri) {
      failed('not_recorded');
      setVoice('off');
      return setNote(t('chat.voice.notRecorded'));
    }
    setVoice('writing');
    const since = Date.now();
    try {
      const said = await transcribeRecording(uri);
      if (said) {
        if (where) track('voice_written', { where, seconds: Math.round((Date.now() - since) / 100) / 10 });
        setText(addSpoken(text, said).slice(0, maxLength));
        setSpoken(true);
      } else {
        failed('heard_nothing');
        setNote(t('chat.voice.heardNothing'));
      }
    } catch {
      failed('not_written');
      setNote(t('chat.voice.failed')); // build 12 (item 92): the AI could not write it; the note says what to do
    }
    setVoice('off');
  }

  return (
    <View testID="composer" style={area ? styles.areaBar : styles.bar}>
      {note ? <Text style={[type.label, styles.note]}>{note}</Text> : null}
      <View testID="composer-box" style={[styles.box, area && styles.area, ready && voice === 'off' && (area ? styles.areaActive : styles.boxActive)]}>
        {voice === 'recording' ? (
          <VoiceRecorder onCancel={() => {
              if (where) track('voice_cancelled', { where });
              setVoice('off');
            }} onStop={(uri) => void write(uri)} />
        ) : voice === 'writing' ? (
          <View style={styles.writing} accessibilityLabel={t('chat.voice.writingSpoken')}>
            <ActivityIndicator color={colors.button} />
            <Text style={[type.callout, styles.muted]}>{t('chat.voice.writing')}</Text>
          </View>
        ) : (
          <>
            <TextInput
              ref={input}
              accessibilityLabel={t('chat.composer.message')}
              value={text}
              onChangeText={(next) => {
                noteActivity(); // typing keeps the practice clock going
                setText(next);
              }}
              onSubmitEditing={() => {
                send();
                input.current?.blur(); // the box itself lets go, also when another view took the keyboard call
                closeKeyboard();
              }}
              submitBehavior="blurAndSubmit"
              multiline
              {...sendOnEnter(send)}
              placeholder={placeholder}
              placeholderTextColor={colors.muted}
              maxLength={maxLength}
              returnKeyType="send"
              style={[area ? type.body : type.callout, styles.input, area && styles.areaInput, directionStyle(shown), fontFor(text, area ? type.body : type.callout)]}
              selectionColor={colors.button}
            />
            {ready ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t('chat.composer.send')} accessibilityState={{ disabled: !canSend }} onPress={send} style={[styles.round, styles.send, !canSend && styles.waiting]}>
                <Icon name="send" color={colors.white} />
              </Pressable>
            ) : !mic ? null : (
              <Pressable accessibilityRole="button" accessibilityLabel={t('chat.composer.voice')} onPress={() => void startVoice()} style={styles.mic}>
                <Icon name="mic" color={colors.text2} />
              </Pressable>
            )}
          </>
        )}
      </View>
    </View>
  );
}

const BOX = 48; // Figma V3 composer text box: 48 tall, radius 24
const AREA = 140; // Figma V3 PR7: the sentence box on a card
const AREA_MOST = 220;

const styles = StyleSheet.create({
  // Figma V3 composer (K1): no line over it, the page color around a white box 48 tall with round ends.
  bar: { paddingHorizontal: layout.sideMargin, paddingTop: space[8], backgroundColor: colors.canvas },
  // The round button stays at the bottom while the box grows.
  box: { minHeight: BOX, flexDirection: 'row', alignItems: 'flex-end', gap: space[8], paddingLeft: space[16], paddingRight: 6, paddingVertical: space[4] - 1, borderRadius: BOX / 2, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  boxActive: { borderWidth: 2, borderColor: colors.button, paddingVertical: space[4] - 2, paddingLeft: space[16] - 1, paddingRight: 5 },
  input: { flex: 1, minHeight: INPUT_MIN, maxHeight: INPUT_MAX, paddingTop: space[8] - 1, paddingBottom: space[8] - 1, color: colors.text },
  round: { width: 36, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.chip },
  send: { backgroundColor: colors.button },
  // Figma PR7: the sentence box on a card, paper/sunk, at least 140 tall, corners 22.
  // Build 12 (item 100): it takes the room the card has left (up to AREA_MOST), so it is never squeezed.
  areaBar: { flexGrow: 1, maxHeight: AREA_MOST },
  areaInput: { alignSelf: 'stretch', maxHeight: undefined, textAlignVertical: 'top' },
  area: { flexGrow: 1, minHeight: AREA, alignItems: 'flex-end', paddingLeft: space[16], paddingRight: space[8], paddingVertical: space[8], borderRadius: 22, borderWidth: 0, backgroundColor: colors.chip },
  areaActive: { borderWidth: 2, borderColor: colors.button, paddingVertical: space[8] - 2, paddingLeft: space[16] - 2, paddingRight: space[8] - 2 },
  mic: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }, // Figma: a plain mic icon, no circle
  waiting: { opacity: 0.4 },
  writing: { flex: 1, height: 36, flexDirection: 'row', alignItems: 'center', gap: space[8] },
  muted: { color: colors.muted },
  note: { color: colors.hard, paddingBottom: space[8] - 2 },
});
