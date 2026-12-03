import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { LangText } from '@/components/lang-text';
import { useT } from '@/i18n';
import { CardBackAlone, type BackOfCard } from '@/review/flashcard';
import { roundFrame } from '@/review/frame';
import { colors, layout, radius, space, type } from '@/theme/theme';

// What the pop-up shows: the back of one card. The deck page has all of it in each word of `GET /v1/decks/{id}`.
export type WordBack = BackOfCard & { id: string };

const CLOSE = 40;

// One word's card alone, over the deck's list (Figma D3b). It is the review card's back side: the same component, in
// a box of the same size as the card in a round (round 2, part 4), so the ratio and the picture crop are the same.
// Only "Make a sentence" is not there. No flip, no swipe. The speaker works; the X closes it.
export function CardBackPopup({ card, deckTitle, onClose }: { card: WordBack | null; deckTitle: string; onClose(): void }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  if (!card) return null;
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose} statusBarTranslucent>
      {/* The same room around the card as in a round inside the Review tab: the two bars above it, the row of answers
          and the tab bar under it. The X sits where the round has its bars. */}
      <View testID="card-popup" style={[styles.shade, { paddingTop: insets.top, paddingBottom: layout.tabBarClearance }]}>
        <Pressable accessible={false} onPress={onClose} style={styles.dim} />
        <View testID="card-popup-top" style={styles.top}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={onClose} hitSlop={space[8]} style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
            <Icon name="close" color={colors.text} />
          </Pressable>
        </View>
        <View testID="card-popup-box" style={styles.box}>
          <CardBackAlone card={card} />
          {/* The deck's name sits on the card's top edge, as on a review card. */}
          <View style={styles.deck}>
            <Icon name="deck" color={colors.text2} />
            <LangText numberOfLines={1} style={[type.captionStrong, styles.ink]}>
              {deckTitle}
            </LangText>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  shade: { flex: 1, paddingHorizontal: layout.sideMargin },
  dim: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: colors.text, opacity: 0.55 }, // a tap next to the card closes it too
  top: { height: roundFrame.bar * 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  close: { width: CLOSE, height: CLOSE, borderRadius: radius.pill, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: colors.chip },
  box: { flex: 1, marginTop: roundFrame.cardTop, marginBottom: roundFrame.cardBottom + roundFrame.actions },
  deck: { position: 'absolute', top: roundFrame.chipTop, left: roundFrame.chipLeft, maxWidth: '70%', height: roundFrame.chipHeight, flexDirection: 'row', alignItems: 'center', gap: space[8], paddingHorizontal: space[12], borderRadius: radius.pill, backgroundColor: colors.chip, borderWidth: 1, borderColor: colors.line },
  ink: { color: colors.text },
});
