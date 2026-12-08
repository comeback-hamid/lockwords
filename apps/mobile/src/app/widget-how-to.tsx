import { Redirect, useRouter } from 'expo-router';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '@/auth/boot';
import { Text } from '@/components/app-text';
import { ButtonPrimary } from '@/components/button';
import { Icon } from '@/components/icon';
import { LockPhone } from '@/components/lock-phone';
import { useT, type TextKey } from '@/i18n';
import { Kai } from '@/kai/kai';
import { colors, layout, space, type } from '@/theme/theme';
import { GuideVideo, type WidgetKind } from '@/widgets/guide-video';
import { widgetSetupShown, widgetTexts } from '@/widgets/how-to';
import { useInstalledWidgets } from '@/widgets/installed';
import { WidgetDoneBox } from '@/widgets/widget-done-box';

// How to put the widgets on the phone. It opens from the green card on Review home ("Set up the widget") and from
// Profile → Lock screen widget, and says what that card says (Figma R1b).
// iOS (openspec widget-guide-page, Hamid 2026-12-05): two parts, lock screen and home screen. A part shows its step
// video and a "Set up" button, or a green box once that widget is on the phone. No step list: the steps are in the
// videos. No "I set it up": the app finds the widget itself (src/widgets/installed.ts).
// Android: a drawn phone and the three home screen steps; "I set it up" tells the server, so the card goes away.
export default function WidgetHowToScreen() {
  if (!widgetSetupShown()) return <Redirect href="/profile" />; // web: no widgets (an old link lands on Profile)
  return Platform.OS === 'ios' ? <IosGuide /> : <AndroidHowTo />;
}

const PARTS: { kind: WidgetKind; titleKey: TextKey; doneKey: TextKey }[] = [
  { kind: 'lock', titleKey: 'profile.widget.lockPart', doneKey: 'profile.widget.lockDone' },
  { kind: 'home', titleKey: 'profile.widget.homePart', doneKey: 'profile.widget.homeDone' },
];

function IosGuide() {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const installed = useInstalledWidgets(); // null = unknown: both parts show their video
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));
  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={back} style={styles.back}>
          <Icon name="back" size={24} color={colors.text} />
        </Pressable>
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, space[24]) }]}>
        <View style={styles.head}>
          <View style={styles.title}>
            <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={[type.title, styles.ink]}>
              {t('profile.widget.pageTitle')}
            </Text>
            <Text style={[type.body, styles.muted]}>{t('review.widgetCard.line')}</Text>
          </View>
          <Kai size={84} />
        </View>
        {PARTS.map((part) =>
          installed?.[part.kind] ? (
            <WidgetDoneBox key={part.kind} testID={`widget-done-${part.kind}`} label={t(part.doneKey)} />
          ) : (
            <View key={part.kind} style={styles.part}>
              <Text accessibilityRole="header" style={[type.headline, styles.ink]}>
                {t(part.titleKey)}
              </Text>
              <GuideVideo kind={part.kind} />
            </View>
          ),
        )}
      </ScrollView>
    </View>
  );
}

function AndroidHowTo() {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const texts = widgetTexts(); // Android: the home screen, not the lock screen
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));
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
  part: { gap: space[12], paddingTop: space[8] },
});
