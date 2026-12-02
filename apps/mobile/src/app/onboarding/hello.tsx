import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { FadeIn } from '@/components/fade-in';
import { QuestionScreen } from '@/components/question-screen';
import { useT } from '@/i18n';
import { Kai } from '@/kai/kai';
import { useWaves } from '@/kai/use-waves';
import { colors, space, type } from '@/theme/theme';

// O0 Hello: the first screen of a fresh install, after the splash. A very big Kai waves and says who it is.
export default function HelloScreen() {
  const router = useRouter();
  const [waves, wave] = useWaves();
  const t = useT();
  return (
    <QuestionScreen back={false} button={{ label: t('onboarding.hello.start'), onPress: () => router.push('/onboarding/learning') }}>
      <View style={styles.kai}>
        <Kai state="greeting" playKey={waves} size={KAI_WIDTH} onPress={wave} />
      </View>
      <FadeIn delay={250}>
        <Text accessibilityRole="header" accessibilityLabel={t('onboarding.hello.titleSpoken')} style={[type.title, styles.title]}>
          {t('onboarding.hello.title')}
        </Text>
      </FadeIn>
    </QuestionScreen>
  );
}

// 11 points per Kai unit (the spec's view box is 28 wide): whole points keep the pixels crisp.
const KAI_WIDTH = 308;

const styles = StyleSheet.create({
  kai: { alignItems: 'center', marginTop: space[48] + space[16] },
  title: { color: colors.text, textAlign: 'center' },
});
