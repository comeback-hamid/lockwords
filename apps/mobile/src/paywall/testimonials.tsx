import { ScrollView, StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { useRowSide } from '@/components/row-side';
import { useT, type TextKey } from '@/i18n';
import { green, ink, paper, paywallLook, paywallType, sheetShadow, space, type } from '@/theme/theme';

// Three learners' words (Hamid, 2026-12-14). No photos in the app yet: the Figma ones are placeholders and this
// repository is public, so a circle with the first letter stands in. When each person's written OK and photo are there
// (config/purchases.ts), the photo takes the circle's place.
const PEOPLE: { id: string; quote: TextKey; who: TextKey }[] = [
  { id: 'mina', quote: 'paywall.quote.mina', who: 'paywall.quote.minaWho' },
  { id: 'lucas', quote: 'paywall.quote.lucas', who: 'paywall.quote.lucasWho' },
  { id: 'sofia', quote: 'paywall.quote.sofia', who: 'paywall.quote.sofiaWho' },
];

// "Mina · Taiwan 🇹🇼 · Learning English" is too long for one line of the card: who and where on the first line, what they
// learn on the second. Nothing is ever cut; a longer line wraps.
const DOT = ' · ';
export function twoLines(who: string): string {
  const at = who.lastIndexOf(DOT);
  return at < 0 ? who : `${who.slice(0, at)}\n${who.slice(at + DOT.length)}`;
}

export function Testimonials() {
  const t = useT();
  const side = useRowSide(); // the circle stays next to its name, also in a right-to-left app
  return (
    <ScrollView testID="paywall-quotes" horizontal showsHorizontalScrollIndicator={false} style={styles.row} contentContainerStyle={styles.content} snapToInterval={paywallLook.quoteWidth + paywallLook.rowGap} decelerationRate="fast">
      {PEOPLE.map((p) => (
        <View key={p.id} style={styles.card}>
          <Text style={[paywallType.quote, styles.ink]}>{t(p.quote)}</Text>
          <View testID={`paywall-who-${p.id}`} style={[styles.who, side.row]}>
            <View style={styles.face} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Text style={[type.captionStrong, styles.letter]}>{Array.from(t(p.who))[0]}</Text>
            </View>
            <Text style={[type.caption, styles.soft, styles.name]}>{twoLines(t(p.who))}</Text>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { alignSelf: 'stretch', flexGrow: 0, marginHorizontal: -paywallLook.side },
  content: { paddingHorizontal: paywallLook.side, paddingVertical: space[4], gap: paywallLook.rowGap },
  card: { width: paywallLook.quoteWidth, justifyContent: 'space-between', gap: 10, paddingHorizontal: space[16], paddingVertical: 14, borderRadius: paywallLook.quoteRadius, backgroundColor: paper.sheet, ...sheetShadow },
  ink: { color: ink.primary },
  soft: { color: ink.secondary },
  who: { alignItems: 'center', gap: space[8] },
  face: { width: paywallLook.face, height: paywallLook.face, borderRadius: paywallLook.face / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: green.pale },
  letter: { color: green.deep, textAlign: 'center' },
  name: { flex: 1 },
});
