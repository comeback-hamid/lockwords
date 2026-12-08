import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { api } from '@/auth/boot';
import { useT } from '@/i18n';
import { colors, layout, radius, sheetShadow, terra, type } from '@/theme/theme';

// The round Profile button at the top right of the Kai tab (V3 Figma "Profile button" 6007:212): a terracotta circle
// with the first letter of the learner's name. No name yet (or the profile does not load): the people icon.
export function ProfileButton({ onPress }: { onPress(): void }) {
  const t = useT();
  const initial = useInitial();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('tabs.profile')} onPress={onPress} hitSlop={2} style={({ pressed }) => [styles.button, initial ? styles.letter : styles.plain, pressed && styles.pressed]}>
      {initial ? (
        <Text style={[type.headlineSmall, styles.initial]}>{initial}</Text>
      ) : (
        <View testID="profile-button-icon">
          <Icon name="people" size={24} color={colors.muted} />
        </View>
      )}
    </Pressable>
  );
}

function useInitial() {
  const [initial, setInitial] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    Promise.resolve()
      .then(() => api.fetchProfile())
      .then((p) => {
        const first = p?.name?.trim().charAt(0);
        if (live) setInitial(first ? first.toLocaleUpperCase() : null);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return initial;
}

const SIZE = 40; // with hitSlop it is a full tap target
const styles = StyleSheet.create({
  button: { width: SIZE, height: SIZE, minWidth: SIZE, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', marginTop: (layout.minTapTarget - SIZE) / 2 },
  plain: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  letter: { borderWidth: 2.5, borderColor: colors.surface, backgroundColor: terra.terracotta, ...sheetShadow },
  pressed: { opacity: 0.85 },
  initial: { color: colors.surface },
});
