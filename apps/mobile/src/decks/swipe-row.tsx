import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Text } from '@/components/app-text';
import { useT } from '@/i18n';
import { nameWhenShown } from '@/platform/hidden-name';
import { LTR } from '@/platform/left-to-right';
import { colors, type } from '@/theme/theme';

export const DELETE_WIDTH = 86; // the red Delete button behind a row (Figma D2, D3)
const HINT_WIDTH = 56; // how far the hint slides the row
const HINT_MS = 380;
const HINT_HOLD_MS = 500;
const CLICK_AFTER_SWIPE_MS = 400; // a browser sends a click when the mouse is let go after a swipe: it is not a tap

export type RowAction = { name: string; label: string; run(): void };
type Props = {
  label: string; // what a screen reader says for the row
  deleteLabel: string;
  open: boolean;
  onOpen(): void;
  onClose(): void;
  onDelete(): void;
  onPress?: () => void; // a tap on the row while it is closed
  actions?: RowAction[]; // more screen reader actions next to "Delete" (move up, move down)
  hint?: boolean; // true once: slide left a little, show Delete, slide back
  divider?: boolean;
  role?: 'button';
  rowStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>; // the whole row, Delete included (V3: a deck card in Edit)
  trailing?: ReactNode; // sits next to the row, not inside it: on iOS an `accessible` row hides every button inside it
  children: ReactNode;
};

// A row that slides left to show the red Delete behind it (a word of a deck, a deck in Edit). A clear sideways pull is
// ours; up and down belongs to the list. Screen readers and tests get the same thing as the row's "Delete" action.
export function SwipeRow({ label, deleteLabel, open, onOpen, onClose, onDelete, onPress, actions = [], hint = false, divider = false, role, rowStyle, style, trailing, children }: Props) {
  const t = useT();
  const [x] = useState(() => new Animated.Value(0));
  const live = useRef({ open, onOpen, onClose });
  const swipedAt = useRef(0);
  useEffect(() => {
    live.current = { open, onOpen, onClose };
  });
  const settle = useCallback((toOpen: boolean) => Animated.spring(x, { toValue: toOpen ? -DELETE_WIDTH : 0, useNativeDriver: false, bounciness: 0 }).start(), [x]);
  useEffect(() => settle(open), [open, settle]);
  useEffect(() => {
    if (!hint) return;
    const slide = Animated.sequence([
      Animated.timing(x, { toValue: -HINT_WIDTH, duration: HINT_MS, useNativeDriver: false }),
      Animated.delay(HINT_HOLD_MS),
      Animated.timing(x, { toValue: 0, duration: HINT_MS, useNativeDriver: false }),
    ]);
    slide.start();
    return () => slide.stop();
  }, [hint, x]);
  // eslint-disable-next-line react-hooks/refs -- `live` is read later, inside the gesture callbacks, not during render
  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => x.setValue(Math.max(-DELETE_WIDTH, Math.min(0, (live.current.open ? -DELETE_WIDTH : 0) + g.dx))),
      onPanResponderRelease: (_e, g) => {
        swipedAt.current = Date.now();
        const at = (live.current.open ? -DELETE_WIDTH : 0) + g.dx;
        const toOpen = at < -DELETE_WIDTH / 2 || g.vx < -0.5;
        settle(toOpen); // also when nothing changes for the parent: the row goes back to where it belongs
        if (toOpen) live.current.onOpen();
        else live.current.onClose();
      },
      onPanResponderTerminate: () => settle(live.current.open),
    }),
  );
  const all: RowAction[] = [{ name: 'delete', label: t('common.delete'), run: onDelete }, ...actions];
  return (
    <View style={[styles.wrap, divider && styles.divider, style]}>
      {/* The row slides to the left on every phone, so Delete waits at the right, also where the page is mirrored. */}
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, LTR]}>
        <Pressable
          testID="swipe-row-delete"
          accessibilityRole="button"
          accessibilityLabel={nameWhenShown(deleteLabel, open)}
          accessibilityElementsHidden={!open}
          importantForAccessibility={open ? 'yes' : 'no-hide-descendants'}
          onPress={onDelete}
          style={styles.delete}
        >
          <Text style={[type.bodyStrong, styles.deleteLabel]}>{t('common.delete')}</Text>
        </Pressable>
      </View>
      <Animated.View {...pan.panHandlers} style={[styles.slide, { transform: [{ translateX: x }] }]}>
        <Pressable
          accessible
          accessibilityRole={role}
          accessibilityLabel={label}
          accessibilityActions={all.map(({ name, label: said }) => ({ name, label: said }))}
          onAccessibilityAction={(e) => all.find((a) => a.name === e.nativeEvent.actionName)?.run()}
          onPress={() => {
            if (Date.now() - swipedAt.current < CLICK_AFTER_SWIPE_MS) return;
            if (open) onClose();
            else onPress?.();
          }}
          style={[styles.row, rowStyle]}
        >
          {children}
        </Pressable>
        {trailing}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.surface },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  slide: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface },
  delete: { position: 'absolute', top: 0, bottom: 0, right: 0, width: DELETE_WIDTH, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.hard },
  deleteLabel: { color: colors.white },
});
