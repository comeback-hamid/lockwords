import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { useT } from '@/i18n';
import { CardBackAlone, type BackOfCard } from '@/review/flashcard';
import { roundFrame } from '@/review/frame';
import { colors, layout, radius, space } from '@/theme/theme';

// What the pop-up shows: the back of one card. The deck page has all of it in each word of `GET /v1/decks/{id}`.
export type WordBack = BackOfCard & { id: string };

const CLOSE = 40;

// One word's card alone, over the deck's list (Figma D3b). It is the review card's back side: the same component, in
// a box of the same size as the card in a round (round 2, part 4), so the ratio and the picture crop are the same.
// Only "Make a sentence" is not there. No flip, no swipe. The speaker works; the X closes it.
export function CardBackPopup({ card, onClose }: { card: WordBack | null; onClose(): void }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  if (!card) return null;
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose} statusBarTranslucent>
      {/* The same room around the card as in a round inside the Review tab (V3): the top bar above it, the row under
          it and the tab bar. The X sits where the round has its top bar. No deck chip on the card (V3, Figma D3b). */}
      <View testID="card-popup" style={[styles.shade, { paddingTop: insets.top, paddingBottom: layout.tabBarClearance }]}>
        <Pressable accessible={false} onPress={onClose} style={styles.dim} />
        <View testID="card-popup-top" style={styles.top}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={onClose} hitSlop={space[8]} style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
            <Icon name="close" color={colors.text} />
          </Pressable>
        </View>
        <View testID="card-popup-box" style={styles.box}>
          <CardBackAlone card={card} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  shade: { flex: 1, paddingHorizontal: layout.sideMargin },
  dim: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: colors.text, opacity: 0.55 }, // a tap next to the card closes it too
  top: { height: roundFrame.topBar, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  close: { width: CLOSE, height: CLOSE, borderRadius: radius.pill, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: colors.chip },
  box: { flex: 1, marginTop: roundFrame.cardTop, marginBottom: roundFrame.cardBottom + roundFrame.actions },
});
