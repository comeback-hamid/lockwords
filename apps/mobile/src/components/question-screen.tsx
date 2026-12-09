import { useRouter } from 'expo-router';
import type { ComponentRef, ReactNode, Ref } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/app-text';
import { avoidKeyboard } from '@/components/chat/keyboard';
import { useT } from '@/i18n';
import { TOTAL_STEPS } from '@/onboarding/flow';
import { colors, layout, space, type } from '@/theme/theme';

import { ButtonPrimary, TextLink } from './button';
import { Icon } from './icon';

type Props = {
  step?: number; // no step = back button only (O2 Welcome)
  back?: boolean;
  title?: string;
  children: ReactNode;
  button: { label: string; onPress(): void; disabled?: boolean };
  link?: { label: string; onPress(): void };
  message?: string; // a short error line above the button
  // Optional: lets a screen watch and move the scroll (the word test's "See all words").
  scroll?: { ref?: Ref<ComponentRef<typeof ScrollView>> } & Pick<ScrollViewProps, 'onScroll' | 'onLayout' | 'onContentSizeChange'>;
};

// The frame of every onboarding question: Figma Top bar + Content + Footer.
export function QuestionScreen({ step, back = true, title, children, button, link, message, scroll }: Props) {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={[styles.root, { paddingTop: insets.top }]} behavior={avoidKeyboard()}>
      <View style={styles.topBar}>
        <View style={styles.back}>
          {back ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={() => router.back()} style={styles.back}>
              <Icon name="back" size={24} color={colors.text} />
            </Pressable>
          ) : null}
        </View>
        {step ? (
          <>
            <View testID="question-progress" style={styles.progress}>
              <View style={[styles.fill, { width: `${(step / TOTAL_STEPS) * 100}%` }]} />
            </View>
            <Text style={[type.caption, styles.counter]}>{t('onboarding.step', { step, total: TOTAL_STEPS })}</Text>
          </>
        ) : null}
      </View>
      <ScrollView
        testID="question-scroll"
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={64}
        {...scroll}>
        {title ? (
          <Text accessibilityRole="header" style={[type.title, styles.title]}>
            {title}
          </Text>
        ) : null}
        {children}
      </ScrollView>
      <View testID="question-footer" style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space[12]) }]}>
        {message ? <Text style={[type.caption, styles.message]}>{message}</Text> : null}
        <ButtonPrimary {...button} testID="question-continue" />
        <View style={styles.linkSlot}>{link ? <TextLink {...link} /> : null}</View>
      </View>
    </KeyboardAvoidingView>
  );
}

// Figma V3 question pages: 24 pt sides (the button is 345 wide on 393), a 6 pt progress track.
const SIDE = space[24];
const TRACK = 6;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  // Figma V3 Top bar: back at 10, the 6 pt track from 66 to 306, the counter (Paper/Caption) ending 24 from the edge.
  topBar: { height: 44, flexDirection: 'row', alignItems: 'center', gap: space[12], paddingLeft: space[8] + 2, paddingRight: SIDE },
  back: { width: layout.minTapTarget, height: layout.minTapTarget, alignItems: 'center', justifyContent: 'center' },
  progress: { flex: 1, height: TRACK, borderRadius: TRACK / 2, backgroundColor: colors.chip, overflow: 'hidden' },
  fill: { height: TRACK, borderRadius: TRACK / 2, backgroundColor: colors.button },
  counter: { width: 44, textAlign: 'right', color: colors.muted },
  scroll: { flex: 1 },
  // Figma: the title 15 pt under the top bar, the options 24 pt under the title, 24 pt sides.
  content: { paddingHorizontal: SIDE, paddingTop: space[12], paddingBottom: space[24], gap: space[24] },
  title: { color: colors.text },
  footer: { paddingHorizontal: SIDE },
  message: { color: colors.hard, textAlign: 'center', marginBottom: space[8] },
  linkSlot: { height: layout.minTapTarget, alignItems: 'center' },
});
