import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { useT } from '@/i18n';
import { Kai, type KaiState } from '@/kai/kai';
import { colors, layout, lift, radius, space } from '@/theme/theme';

import { useReportFlag } from './report-flag';
import { ReportFlag, type ChatReport } from './report-message';

// Figma Kai header: one big Kai on top of every chat, messages scroll under it. No title, no small avatars.
// Kai is live (src/kai): the state moves, blinks and plays its effect. Still SVGs stay only for widgets.
// Figma V3 Kai chat header: 96 tall, Kai 84 tall at its middle (the Kai box is 28 wide for 20 tall).
const KAI_WIDTH = Math.round((84 * 28) / 20);
const HEADER = 96;
// The back arrow (24 pt at x 16, y 36) and the controls on the right sit level with Kai.
const BACK_TOP = 26;
const CONTROL_TOP = 32;
// The chat behind the Kai button (Figma K1, round 4): a small Kai in a short header, so the chat has the room.
// Whole points per Kai unit (28 wide) keep the pixels crisp.
const COMPACT_KAI = 84;
const COMPACT_HEIGHT = 80;

// `right` is a small control at the top right, next to Kai (the translation button on New words); `left` one at the top
// left when there is no back button (the Kai tab: the translation button left, Profile right).
// talking / listening: Kai speaks or listens right now (see `Kai`); they show over a resting pose only.
// progress (0 to 1) feeds Kai's `making` state while a deck is made. A new playKey plays the same state again.
// report (Android only, when the server shows it): the chat's report flag, next to the translation switch.
export function KaiHeader({ report, pose = 'idle', talking, listening, back = true, icon = 'back', onBack, left, right, progress, playKey, compact = false }: { report?: ChatReport; compact?: boolean; pose?: KaiState; talking?: boolean; listening?: boolean; back?: boolean; icon?: 'back' | 'close'; onBack?: () => void; left?: ReactNode; right?: ReactNode; progress?: number; playKey?: number }) {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const flag = useReportFlag() && report ? <ReportFlag report={report} /> : null;
  const besides = (control: ReactNode, side: 'left' | 'right') =>
    flag ? (
      <View style={styles.beside}>
        {side === 'left' ? control : flag}
        {side === 'left' ? flag : control}
      </View>
    ) : (
      control
    );
  // The Kai tab has its translation switch on the left; the other chats on the right.
  const onLeft = compact && !back ? besides(left, 'left') : left;
  const onRight = compact && !back ? right : besides(right, 'right');
  return (
    <View testID={compact ? 'kai-header-compact' : 'kai-header'} style={[styles.header, { paddingTop: insets.top, height: (compact ? COMPACT_HEIGHT : HEADER) + insets.top }]}>
      {back ? (
        <Pressable accessibilityRole="button" accessibilityLabel={icon === 'close' ? t('common.close') : t('common.back')} onPress={() => (onBack ? onBack() : router.back())} style={[styles.back, { top: insets.top + (compact ? 0 : BACK_TOP) }, compact && styles.backCompact]}>
          {/* Figma K1: the X sits in a gray circle. */}
          <View style={compact ? styles.circle : undefined}>
            <Icon name={icon} size={compact ? 16 : 24} color={colors.text} />
          </View>
        </Pressable>
      ) : null}
      {!back && onLeft ? <View style={[styles.left, { top: insets.top + (compact ? space[8] : CONTROL_TOP) }]}>{onLeft}</View> : null}
      {onRight ? <View style={[styles.right, { top: insets.top + (compact ? space[8] : CONTROL_TOP) }]}>{onRight}</View> : null}
      <Kai state={pose} talking={talking} listening={listening} size={compact ? COMPACT_KAI : KAI_WIDTH} progress={progress} playKey={playKey} />
    </View>
  );
}

const styles = StyleSheet.create({
  // Figma V3 Kai chat header (6061:6937): a paper band over the page, with a soft shadow under it.
  header: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, zIndex: 1, ...lift, shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
  right: { position: 'absolute', right: layout.sideMargin },
  left: { position: 'absolute', left: layout.sideMargin },
  beside: { flexDirection: 'row', alignItems: 'center', height: 36 }, // as tall as the switch, so it stays where it was
  backCompact: { left: space[12], marginTop: space[4] },
  circle: { width: 40, height: 40, borderRadius: radius.pill, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center' },
  back: { position: 'absolute', left: 6, width: layout.minTapTarget, height: layout.minTapTarget, alignItems: 'center', justifyContent: 'center' },
});
