import { useCallback, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { scrollTo, useAnimatedRef, useAnimatedStyle, useFrameCallback, useScrollOffset, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { PlanDeck } from '@/api/client';
import { useT } from '@/i18n';
import { colors, decksLook, lift, sheetShadow, space } from '@/theme/theme';
import { shownTitle } from '@/i18n/app-language';

import { canMove, moveRange } from './order';
import { DECK_ROW_HEIGHT, DECK_ROW_STEP, DeckPicture, DeckTexts, useDeckLine } from './plan-view';
import { SwipeRow } from './swipe-row';

const H = DECK_ROW_STEP; // a card and the gap under it (V3, Figma D2)
const EDGE = 72; // a finger this close to the list's top or bottom scrolls the list
const SCROLL_STEP = 9; // points per frame
const SETTLE_MS = 140;

// Where the dragged row would land now. `offset` = how far it moved from its own place.
function landing(from: number, offset: number, lo: number, hi: number) {
  'worklet';
  return Math.max(lo, Math.min(hi, Math.round(from + offset / H)));
}

type Drag = { active: SharedValue<number>; y: SharedValue<number>; startScroll: SharedValue<number>; scroll: SharedValue<number>; lo: SharedValue<number>; hi: SharedValue<number>; fingerY: SharedValue<number> };
type Props = {
  decks: PlanDeck[];
  bottomSpace?: number;
  hintId?: string | null; // the deck whose row plays the slide hint now
  onMove(from: number, to: number): void;
  onDelete(deck: PlanDeck): void;
};

// The plan's rows in Edit mode (Figma D2): a handle on the right drags a row to a new place, and a pull to the left
// shows Delete. A started deck and the single-word decks have no handle: they keep their place.
export function EditList({ decks, bottomSpace = 0, hintId = null, onMove, onDelete }: Props) {
  const ref = useAnimatedRef<Animated.ScrollView>();
  const scroll = useScrollOffset(ref);
  const active = useSharedValue(-1);
  const y = useSharedValue(0);
  const startScroll = useSharedValue(0);
  const lo = useSharedValue(0);
  const hi = useSharedValue(0);
  const fingerY = useSharedValue(0);
  const top = useSharedValue(0);
  const height = useSharedValue(0);
  const count = useSharedValue(decks.length);
  const [openId, setOpenId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const frame = useRef<ComponentRef<typeof View>>(null);

  // The new order is drawn: every row is back at its own place, with no shift left over from the drag.
  useLayoutEffect(() => {
    active.set(-1);
    y.set(0);
    count.set(decks.length);
  }, [decks, active, y, count]);

  // While a row is held near the top or the bottom, the list scrolls under it.
  useFrameCallback(() => {
    'worklet';
    if (active.get() < 0 || height.get() <= 0) return;
    const at = fingerY.get() - top.get();
    const step = at < EDGE ? -SCROLL_STEP : at > height.get() - EDGE ? SCROLL_STEP : 0;
    if (!step) return;
    const max = Math.max(0, count.get() * H + bottomSpace - height.get());
    const next = Math.max(0, Math.min(max, scroll.get() + step));
    if (next !== scroll.get()) scrollTo(ref, 0, next, false);
  });

  const drop = useCallback(
    (from: number, to: number) => {
      setDragging(false);
      if (from === to) {
        active.set(-1);
        y.set(0);
      } else onMove(from, to);
    },
    [onMove, active, y],
  );
  const drag: Drag = { active, y, startScroll, scroll, lo, hi, fingerY };

  return (
    <GestureHandlerRootView style={styles.root}>
      {/* Where the list is on the screen: the finger's place is given in screen points. */}
      <View ref={frame} style={styles.root} onLayout={() => frame.current?.measureInWindow((_x, pageY, _w, h) => (top.set(pageY), height.set(h)))}>
      <Animated.ScrollView ref={ref} testID="plan-edit-rows" scrollEnabled={!dragging} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: bottomSpace }}>
        {decks.map((deck, index) => (
          <EditRow
            key={deck.id}
            deck={deck}
            index={index}
            range={moveRange(decks, index)}
            drag={drag}
            open={openId === deck.id}
            hint={hintId === deck.id}
            onOpen={() => setOpenId(deck.id)}
            onClose={() => setOpenId((now) => (now === deck.id ? null : now))}
            onGrab={() => (setOpenId(null), setDragging(true))}
            onDrop={drop}
            onMove={onMove}
            onDelete={() => (setOpenId(null), onDelete(deck))}
          />
        ))}
      </Animated.ScrollView>
      </View>
    </GestureHandlerRootView>
  );
}

type RowProps = { deck: PlanDeck; index: number; range: [number, number]; drag: Drag; open: boolean; hint: boolean; onOpen(): void; onClose(): void; onGrab(): void; onDrop(from: number, to: number): void; onMove(from: number, to: number): void; onDelete(): void };

function EditRow({ deck, index, range, drag, open, hint, onOpen, onClose, onGrab, onDrop, onMove, onDelete }: RowProps) {
  const t = useT();
  const line = useDeckLine();
  const { active, y, startScroll, scroll, lo, hi, fingerY } = drag;
  const movable = canMove(deck) && range[0] !== range[1];
  const [first, last] = range;

  const pan = usePanGesture({
    enabled: movable,
    minDistance: 1,
    onActivate: (e) => {
      'worklet';
      if (active.get() >= 0) return;
      lo.set(first);
      hi.set(last);
      startScroll.set(scroll.get());
      y.set(0);
      fingerY.set(e.absoluteY);
      active.set(index);
      scheduleOnRN(onGrab);
    },
    onUpdate: (e) => {
      'worklet';
      if (active.get() !== index) return;
      y.set(e.translationY);
      fingerY.set(e.absoluteY);
    },
    onFinalize: () => {
      'worklet';
      if (active.get() !== index) return;
      const moved = scroll.get() - startScroll.get();
      const to = landing(index, y.get() + moved, lo.get(), hi.get());
      // The row slides into its new place, then React draws the new order.
      y.set(
        withTiming((to - index) * H - moved, { duration: SETTLE_MS }, () => {
          'worklet';
          scheduleOnRN(onDrop, index, to);
        }),
      );
    },
  });

  const style = useAnimatedStyle(() => {
    const held = active.get();
    if (held < 0) return { transform: [{ translateY: 0 }], zIndex: 0, shadowOpacity: sheetShadow.shadowOpacity };
    const offset = y.get() + scroll.get() - startScroll.get();
    if (held === index) return { transform: [{ translateY: offset }], zIndex: 2, shadowOpacity: lift.shadowOpacity };
    // The rows between the held row's old place and where it would land make room for it.
    const to = landing(held, offset, lo.get(), hi.get());
    const shift = held < index && index <= to ? -H : to <= index && index < held ? H : 0;
    return { transform: [{ translateY: withTiming(shift, { duration: SETTLE_MS }) }], zIndex: 0, shadowOpacity: sheetShadow.shadowOpacity };
  });

  const actions = [
    ...(movable && index > first ? [{ name: 'moveUp', label: t('decks.edit.moveUp'), run: () => onMove(index, index - 1) }] : []),
    ...(movable && index < last ? [{ name: 'moveDown', label: t('decks.edit.moveDown'), run: () => onMove(index, index + 1) }] : []),
  ];
  return (
    <Animated.View style={[styles.lifted, style]}>
      <SwipeRow
        label={`${shownTitle(deck)}, ${line(deck)}`}
        deleteLabel={t('deck.row.delete', { word: shownTitle(deck) })}
        open={open}
        hint={hint}
        onOpen={onOpen}
        onClose={onClose}
        onDelete={onDelete}
        actions={actions}
        style={styles.card}
        rowStyle={styles.row}
        trailing={
          movable ? (
            <GestureDetector gesture={pan}>
              <View testID="drag-handle" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.handle}>
                {[0, 1, 2].map((bar) => (
                  <View key={bar} style={styles.bar} />
                ))}
              </View>
            </GestureDetector>
          ) : (
            <View style={styles.handle} />
          )
        }
      >
        <DeckPicture deck={deck} />
        <DeckTexts deck={deck} />
      </SwipeRow>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  // The shadow is on this outer view: the card inside clips its corners (the red Delete behind it).
  lifted: { ...sheetShadow, height: DECK_ROW_HEIGHT, marginBottom: decksLook.rowGap, marginHorizontal: decksLook.listSide, borderRadius: decksLook.rowRadius, backgroundColor: colors.surface },
  card: { flex: 1, borderRadius: decksLook.rowRadius, overflow: 'hidden' },
  row: { height: DECK_ROW_HEIGHT, gap: space[12] + 2, paddingLeft: space[12] },
  handle: { width: 18 + 2 * space[16], height: DECK_ROW_HEIGHT, alignItems: 'center', justifyContent: 'center', gap: space[4], backgroundColor: colors.surface },
  bar: { width: 18, height: 2, borderRadius: 1, backgroundColor: colors.muted },
});
