import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { LockPhone } from '@/components/lock-phone';
import { useT } from '@/i18n';
import { Kai } from '@/kai/kai';
import { colors, layout, space, type } from '@/theme/theme';

// How to put the lock screen widget on the phone, opened from Profile → Lock screen widget.
// The same picture and words as the screen after the first round, without that screen's "what comes next".
export default function WidgetHowToScreen() {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'));
  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={back} style={styles.back}>
          <Icon name="back" size={24} color={colors.text} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space[24] }]}>
        <View style={styles.head}>
          <Text accessibilityRole="header" style={[type.title, styles.ink, styles.title]}>
            {t('profile.widget.title')}
          </Text>
          <Kai size={84} />
        </View>
        <LockPhone word={t('profile.widget.sampleWord')} translation={t('profile.widget.sampleMeaning')} highlight />
        {(['profile.widget.stepOne', 'profile.widget.stepTwo', 'profile.widget.stepThree'] as const).map((key, i) => (
          <View key={key} style={styles.step}>
            <Text style={[type.label, styles.number]}>{i + 1}</Text>
            <Text style={[type.body, styles.ink, styles.stepText]}>{t(key)}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  topBar: { height: 44, paddingLeft: 2, flexDirection: 'row', alignItems: 'center' },
  back: { width: layout.minTapTarget, height: layout.minTapTarget, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: layout.sideMargin, paddingTop: space[16], gap: space[16] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  title: { flex: 1 },
  ink: { color: colors.text },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: space[12] },
  number: { width: 24, height: 24, borderRadius: 12, overflow: 'hidden', textAlign: 'center', lineHeight: 24, backgroundColor: colors.greenBg, color: colors.greenText },
  stepText: { flex: 1 },
});
