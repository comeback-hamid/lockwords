import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useT, type TextKey } from '@/i18n';
import { colors, levelColors, radius, space, type } from '@/theme/theme';

import { WEB } from './web-layout';

// b20: the names come from the same keys as the phone's tab bar (My plan · Practice · Kai).
const TABS: Record<string, { label: TextKey; icon: number; iconOpen: number }> = {
  // V3: a full-color icon when open, a gray one when not (the same pictures as the phone's tab bar).
  decks: { label: 'tabs.decks', icon: require('../../assets/tabs/decks-off.png'), iconOpen: require('../../assets/tabs/decks-on.png') },
  review: { label: 'tabs.review', icon: require('../../assets/tabs/review-off.png'), iconOpen: require('../../assets/tabs/review-on.png') },
  kai: { label: 'tabs.kai', icon: require('../../assets/tabs/kai-off.png'), iconOpen: require('../../assets/tabs/kai-on.png') },
  profile: { label: 'tabs.profile', icon: require('../../assets/tabs/profile.png'), iconOpen: require('../../assets/tabs/profile.png') }, // a tab until round 5
};
export type TabName = 'decks' | 'review' | 'kai' | 'profile';

// `onOpen` gets the tab's route key (the navigator's own name for it).
type Props = { state: { index: number; routes: { key: string; name: string }[] }; dot: boolean; onOpen(routeKey: string): void; side?: boolean };

// The web app's tab bar (Figma Tab bar): the same three tabs, icons and colors as the phone's system bar.
// Drawn by us, because a browser has no system tab bar. `dot` = the red dot on Review.
export function WebTabBar({ state, dot, onOpen, side = false }: Props) {
  const t = useT();
  if (side) return <SideBar state={state} dot={dot} onOpen={onOpen} />;
  return (
    <View accessibilityRole="tablist" style={styles.bar}>
      {state.routes.map((route, i) => {
        const tab = TABS[route.name as TabName];
        if (!tab) return null;
        const open = state.index === i;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={t(tab.label)}
            accessibilityState={{ selected: open }}
              aria-selected={open} // the browser reads this one
            onPress={() => (open ? undefined : onOpen(route.key))}
            style={styles.tab}>
            <View>
              <Image source={open ? tab.iconOpen : tab.icon} style={styles.icon} contentFit="contain" />
              {route.name === 'review' && dot ? <View accessibilityLabel={t('tabs.newWordsDot')} style={styles.dot} /> : null}
            </View>
            <Text style={[open ? type.tabActive : type.tab, styles.label, { color: open ? colors.button : colors.muted }]}>{t(tab.label)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// A wide window (Figma Web · Side bar): the same three tabs as rows on the left, under the name.
function SideBar({ state, dot, onOpen }: Props) {
  const t = useT();
  return (
    <View style={styles.side}>
      <View style={styles.brand}>
        <View style={styles.mark}>
          <View style={styles.markBack} />
          <View style={styles.markFront} />
        </View>
        <Text style={[type.bodyStrong, { color: colors.text }]}>Lockwords</Text>
      </View>
      <View accessibilityRole="tablist" style={styles.rows}>
        {state.routes.map((route, i) => {
          const tab = TABS[route.name as TabName];
          if (!tab) return null;
          const open = state.index === i;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={t(tab.label)}
              accessibilityState={{ selected: open }}
              aria-selected={open} // the browser reads this one
              onPress={() => (open ? undefined : onOpen(route.key))}
              style={[styles.row, open && styles.rowOpen]}>
              <View>
                <Image source={open ? tab.iconOpen : tab.icon} style={styles.icon} contentFit="contain" />
                {route.name === 'review' && dot ? <View accessibilityLabel={t('tabs.newWordsDot')} style={styles.dot} /> : null}
              </View>
              <Text style={[open ? type.bodyStrong : type.body, { color: open ? colors.text : colors.text2 }]}>{t(tab.label)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  side: { flex: 1, width: WEB.rail, backgroundColor: colors.surface, borderRightWidth: 1, borderRightColor: colors.divider, paddingHorizontal: space[16], paddingTop: space[24], gap: space[24] },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space[8], paddingHorizontal: space[12] },
  mark: { width: 24, height: 24 },
  markBack: { position: 'absolute', left: 0, top: 0, width: 16, height: 16, borderRadius: 4, backgroundColor: colors.text },
  markFront: { position: 'absolute', right: 0, bottom: 0, width: 16, height: 16, borderRadius: 4, backgroundColor: levelColors[3] },
  rows: { gap: space[4] },
  row: { height: 48, flexDirection: 'row', alignItems: 'center', gap: space[12], paddingHorizontal: space[12], borderRadius: radius.control },
  rowOpen: { backgroundColor: colors.chip },
  bar: { height: 64, flexDirection: 'row', backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.divider },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
  icon: { width: 30, height: 30 }, // V3 icons are drawn in a 32 box with room around the glyph
  // A line taller than the font: the browser cut the letters under the line (g, p) at the font's own height.
  label: { lineHeight: 16 },
  dot: { position: 'absolute', top: -2, right: -4, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.hard },
});
