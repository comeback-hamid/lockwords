import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '@/auth/boot';
import { Text } from '@/components/app-text';
import { ButtonPrimary } from '@/components/button';
import { Icon } from '@/components/icon';
import { LockPhone } from '@/components/lock-phone';
import { useT } from '@/i18n';
import { Kai } from '@/kai/kai';
import { colors, layout, space, type } from '@/theme/theme';
import { widgetTexts } from '@/widgets/how-to';

// How to put the lock screen widget on the phone (V2). It opens from the green card on Review home ("Set up the
// widget") and from Profile → Lock screen widget. It says what that card says (Figma R1b), shows the widget on a drawn
// lock screen, and the three steps. "I set it up" tells the server, so the card on Review home goes away.
export default function WidgetHowToScreen() {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const texts = widgetTexts(); // Android: the home screen, not the lock screen
  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'));
  const done = () => {
    void Promise.resolve().then(() => api.closeWidgetCard()).catch(() => {}); // not saved: the card shows again next time
    back();
  };
  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={back} style={styles.back}>
          <Icon name="back" size={24} color={colors.text} />
        </Pressable>
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <View style={styles.head}>
          <View style={styles.title}>
            <Text accessibilityRole="header" style={[type.title, styles.ink]}>
              {t(texts.title)}
            </Text>
            <Text style={[type.body, styles.muted]}>{t('review.widgetCard.line')}</Text>
          </View>
          <Kai size={84} />
        </View>
        <LockPhone word={t('profile.widget.sampleWord')} translation={t('profile.widget.sampleMeaning')} highlight />
        {texts.steps.map((key, i) => (
          <View key={key} style={styles.step}>
            <Text style={[type.label, styles.number]}>{i + 1}</Text>
            <Text style={[type.body, styles.ink, styles.stepText]}>{t(key)}</Text>
          </View>
        ))}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space[16]) }]}>
        <ButtonPrimary label={t('profile.widget.done')} onPress={done} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  topBar: { height: 44, paddingLeft: 2, flexDirection: 'row', alignItems: 'center' },
  back: { width: layout.minTapTarget, height: layout.minTapTarget, alignItems: 'center', justifyContent: 'center' },
  scroll: { flex: 1 },
  content: { paddingHorizontal: layout.sideMargin, paddingTop: space[16], paddingBottom: space[24], gap: space[16] },
  footer: { paddingHorizontal: layout.sideMargin, paddingTop: space[12] },
  muted: { color: colors.muted },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  title: { flex: 1, gap: space[8] },
  ink: { color: colors.text },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: space[12] },
  number: { width: 24, height: 24, borderRadius: 12, overflow: 'hidden', textAlign: 'center', lineHeight: 24, backgroundColor: colors.greenBg, color: colors.greenText },
  stepText: { flex: 1 },
});
