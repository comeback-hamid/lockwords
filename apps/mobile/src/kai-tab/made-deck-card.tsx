import { Pressable, StyleSheet, View } from 'react-native';

import type { ChatDeck } from '@/api/client';
import { Text } from '@/components/app-text';
import { LangText } from '@/components/lang-text';
import { DeckPicture } from '@/decks/plan-view';
import { useT } from '@/i18n';
import { colors, layout, radius, space, type } from '@/theme/theme';

// Figma KT4: a deck Kai made in the chat. The framed picture place (as on Decks), the name, "20 words · all new" and
// Open deck. The chat's deck has no picture yet, so the frame shows the empty picture, as on Decks.
export function MadeDeckCard({ deck, onOpen }: { deck: ChatDeck; onOpen(): void }) {
  const t = useT();
  return (
    <View testID="made-deck-card" style={styles.card}>
      <View style={styles.top}>
        <DeckPicture deck={{ kind: 'own' }} inRow={false} />
        <View style={styles.texts}>
          <LangText style={[type.bodyStrong, styles.ink]}>{deck.title}</LangText>
          <Text style={[type.caption, styles.muted]}>{t('kai.tab.deckMeta', { n: deck.wordCount })}</Text>
        </View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('deck.card.open')} onPress={onOpen} style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}>
        <Text style={[type.button, styles.white]}>{t('deck.card.open')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: 'stretch', padding: space[16], gap: space[16], borderRadius: radius.sheet, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  top: { flexDirection: 'row', alignItems: 'center', gap: space[16] },
  texts: { flex: 1, gap: 2 },
  button: { height: layout.buttonHeight, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.button },
  buttonPressed: { backgroundColor: colors.buttonPressed },
  ink: { color: colors.text },
  muted: { color: colors.muted },
  white: { color: colors.white },
});
