import { Image } from 'expo-image';
import { useEffect } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/app-text';
import { directionStyle } from '@/components/chat/direction';
import { Icon } from '@/components/icon';
import { LangText } from '@/components/lang-text';
import { useT } from '@/i18n';
import { loadVoice, sayWord, warmUpSpeech } from '@/review/speak';
import { wordLayout } from '@/review/word-size';
import { fontFor } from '@/theme/script-font';
import { card as tokens, colors, layout, levelColor, lift, radius, space, type } from '@/theme/theme';

// What the pop-up shows: the back of one card. The deck page has all of it in each word of `GET /v1/decks/{id}`.
export type WordBack = { id: string; word: string; translation: string; meaning?: string; example: string; exampleTranslation: string; imageUrl?: string | null; voiceUrl?: string | null; stage: number };

const CLOSE = 40;
const WORD_WIDTH = 230; // the room for the word between the level square and the speaker

// One word's card alone, over the deck's list (Figma D3b): the back side only, as big as the screen allows.
// No flip, no swipe, no "Make a sentence". The speaker works; the X closes it.
export function CardBackPopup({ card, deckTitle, onClose }: { card: WordBack | null; deckTitle: string; onClose(): void }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const voiceUrl = card?.voiceUrl;
  useEffect(() => {
    if (!card) return;
    warmUpSpeech(); // so the first tap on the speaker does not start late
    return loadVoice(voiceUrl);
  }, [card, voiceUrl]);
  if (!card) return null;
  const fit = wordLayout(card.word, WORD_WIDTH);
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose} statusBarTranslucent>
      <View testID="card-popup" style={[styles.shade, { paddingTop: insets.top + space[8], paddingBottom: Math.max(insets.bottom, space[16]) }]}>
        <Pressable accessible={false} onPress={onClose} style={styles.dim} />
        <View style={styles.top}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={onClose} hitSlop={space[8]} style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
            <Icon name="close" color={colors.text} />
          </Pressable>
        </View>
        <View style={styles.card}>
          <View style={styles.picture}>
            {card.imageUrl ? (
              <Image testID="card-picture" source={{ uri: card.imageUrl }} style={styles.fill} contentFit="cover" transition={150} />
            ) : (
              <View testID="card-picture-empty" style={[styles.fill, styles.pictureEmpty]}>
                <Icon name="image" size={24} color={colors.subtle} />
              </View>
            )}
          </View>
          <View style={styles.body}>
            <View style={styles.wordRow}>
              <View style={[styles.square, { backgroundColor: levelColor(card.stage) }]} />
              <View style={styles.word}>
                {fit.lines.map((text) => (
                  <LangText key={text} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={[type.wordXL, styles.ink, styles.center, { fontSize: fit.size, lineHeight: fit.size + tokens.wordLineGap }]}>
                    {text}
                  </LangText>
                ))}
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={t('word.say')} onPress={() => sayWord(card.word, card.voiceUrl)} hitSlop={space[8]} style={({ pressed }) => [styles.speaker, pressed && styles.pressed]}>
                <Icon name="speaker" color={colors.text2} />
              </Pressable>
            </View>
            {/* Higher levels read the meaning in the language they learn; everyone else the translation (as in Review). */}
            <LangText style={[type.headline, styles.text2, styles.center]}>{card.meaning ?? card.translation}</LangText>
            <View style={styles.rule} />
            <Text style={[type.body, styles.ink, fontFor(card.example, type.body), directionStyle(card.example)]}>{card.example}</Text>
            {card.exampleTranslation ? <Text style={[type.callout, styles.muted, fontFor(card.exampleTranslation, type.callout), directionStyle(card.exampleTranslation)]}>{card.exampleTranslation}</Text> : null}
          </View>
          {/* The deck's name sits on the card's top edge, as on a review card. */}
          <View style={styles.deck}>
            <Icon name="deck" color={colors.text2} />
            <LangText numberOfLines={1} style={[type.captionStrong, styles.text2]}>
              {deckTitle}
            </LangText>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  shade: { flex: 1, paddingHorizontal: layout.sideMargin - space[4] },
  dim: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: colors.text, opacity: 0.55 }, // a tap next to the card closes it too
  top: { height: CLOSE + space[12], alignItems: 'flex-end' },
  close: { width: CLOSE, height: CLOSE, borderRadius: radius.pill, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: colors.chip },
  card: { flex: 1, borderRadius: radius.card, backgroundColor: colors.surface, ...lift },
  picture: { flex: 1, minHeight: 160, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card, overflow: 'hidden', backgroundColor: colors.canvas, borderBottomWidth: 1, borderBottomColor: colors.divider },
  fill: { flex: 1 },
  pictureEmpty: { alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: space[24], paddingTop: space[24], paddingBottom: space[32], gap: space[8] },
  wordRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[12] },
  word: { flexShrink: 1 },
  square: { width: tokens.levelSquare, height: tokens.levelSquare, borderRadius: radius.badge - 2, borderWidth: 1, borderColor: colors.line },
  speaker: { width: tokens.speakerBack, height: tokens.speakerBack, borderRadius: radius.pill, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center' },
  rule: { height: 1, backgroundColor: colors.divider, marginVertical: space[8] },
  deck: { position: 'absolute', top: -14, left: space[24], maxWidth: '70%', height: 28, flexDirection: 'row', alignItems: 'center', gap: space[8] - 2, paddingHorizontal: space[12], borderRadius: radius.pill, backgroundColor: colors.chip, borderWidth: 1, borderColor: colors.line },
  ink: { color: colors.text },
  text2: { color: colors.text2 },
  muted: { color: colors.muted },
  center: { textAlign: 'center' },
});
