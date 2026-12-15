import { isUnseen, wordsGrowth } from '@/review/growth';
import { keepDeck, keptDeck } from '@/decks/plan-cache';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Deck } from '@/api/client';
import { api } from '@/auth/boot';
import { Text } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { LangText } from '@/components/lang-text';
import { LoadError, Waiting } from '@/components/load-state';
import { useLoad } from '@/components/use-load';
import { REFRESH_FOR_MS, REFRESH_MS } from '@/decks/refresh';
import { CardBackPopup } from '@/decks/card-back';
import { pictureFromParams } from '@/decks/picture-params';
import { DeckPicture } from '@/decks/plan-view';
import { PRACTICE_GAP, PracticeButton, practiceRoom } from '@/decks/practice-button';
import { PlantStage } from '@/components/plant-stage';
import { SwipeRow } from '@/decks/swipe-row';
import { useT } from '@/i18n';
import { usePracticeWait } from '@/practice/session';
import { colors, layout, radius, space, type } from '@/theme/theme';
import { shownTitle } from '@/i18n/app-language';

type Card = Deck['cards'][number];

// A deck's words (Figma D3, D3b, D4). A prepared deck: a tap on a word opens its card alone: the review card's back side.
// V3: each word shows its plant stage (a seed until its first review). No row of plants under the name (Figma D3).
// A deck that is not prepared yet shows the words only. A pull to the left removes a word. There is no button to
// start the deck: it starts when its turn comes, or sooner when the learner moves it up in Edit. b20: a floating
// Practice button opens the Practice tab (practice follows the plan's order, never "this deck only").
// Build 12 (item 104): above the word list there is one line of text at most (the hint); the paragraph on how the
// words come is gone. Build 12 (item 105): the page draws at once from the deck read ahead (`plan-cache.ts`) and reads
// it again in the background, so "Loading words…" shows only for a deck never read before.
export default function DeckScreen() {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // place, of: "DECK 6 OF 40", given by the Decks tab. A deck opened from somewhere else has none.
  // kind, picture: the deck's picture on top (round 5, part E), handed over by the Decks tab.
  const { id, place, of, kind, picture } = useLocalSearchParams<{ id: string; place?: string; of?: string; kind?: 'plan' | 'own' | 'random'; picture?: string }>();
  const topPicture = pictureFromParams({ kind, picture });
  const load = useCallback(() => api.fetchDeck(id), [id]);
  const { data: deck, failed, retry, refresh } = useLoad(load, false, keptDeck(id));
  usePracticeWait(!deck); // a wait never takes from the learner's time
  useEffect(() => {
    if (deck) keepDeck(deck);
  }, [deck]);
  // Batch 0 (2026-12-08): "Kai is making the cards" stayed until the learner left and came back. While the server
  // makes this deck's cards, read it again every few seconds, for a few minutes at most.
  const refreshUntil = useRef(0); // set when the page shows
  useEffect(() => {
    refreshUntil.current = Date.now() + REFRESH_FOR_MS;
  }, []);
  const making = deck?.state === 'preparing';
  useEffect(() => {
    if (!making || Date.now() >= refreshUntil.current) return;
    const timer = setTimeout(refresh, REFRESH_MS);
    return () => clearTimeout(timer);
  }, [deck, making, refresh]);
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set()); // words removed here; a failed call puts the word back in its place
  const [openId, setOpenId] = useState<string | null>(null); // the one row that shows its Delete button
  const [shownId, setShownId] = useState<string | null>(null); // the word whose card is open
  const [problem, setProblem] = useState<string | null>(null);
  // A "Too easy" word left the deck (V2): it is not in the list.
  const cards = deck ? deck.cards.filter((c) => !gone.has(c.id) && !c.known) : [];
  // V1 decks have no `state`: all their cards are made.
  const prepared = deck ? (deck.state ?? 'ready') === 'ready' : false;
  const hasCard = (c: Card) => prepared && c.cardReady !== false;
  const learning = cards.filter((c) => c.stage > 0).length;
  const growth = wordsGrowth(cards); // SRS and growth: "12 PLANTED · 8 TO GO" (null = an older server)
  const shown = cards.find((c) => c.id === shownId) ?? null;

  async function removeWord(cardId: string) {
    setOpenId(null);
    setProblem(null);
    setGone((all) => new Set(all).add(cardId));
    try {
      await api.removeCard(cardId);
    } catch {
      setGone((all) => new Set([...all].filter((g) => g !== cardId)));
      setProblem(t('deck.page.removeWordFailed'));
    }
  }
  // Back to where the learner came from. A deck opened by a link has nothing behind it.
  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/decks'));
  const grown = !(!prepared && place && of) && !!growth && growth.planted > 0; // the counts say how many words: the line stays on one line
  const status = !prepared && place && of ? t('deck.page.place', { place, of }) : growth && growth.planted > 0 ? t('deck.page.growth', { planted: growth.planted, toGo: growth.toGo }) : growth ? t('deck.page.allNew') : learning > 0 ? t('deck.page.learning', { count: learning }) : t('deck.page.allNew');

  const practiceBottom = insets.bottom + PRACTICE_GAP;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={back} style={styles.back}>
          <Icon name="back" size={24} color={colors.greenText} />
        </Pressable>
      </View>
      <ScrollView testID="deck-words" contentContainerStyle={[styles.content, { paddingBottom: practiceRoom(practiceBottom) }]}>
        {failed ? (
          <LoadError withKai message={t('deck.page.loadFailed')} onRetry={retry} />
        ) : !deck ? (
          <Waiting label={t('deck.page.loading')} />
        ) : (
          <>
            <View style={styles.head}>
              {/* Figma V3 D3: the title and its meta line on the left, the deck's picture (72 pt) on the right. */}
              <View testID="deck-head" style={styles.headRow}>
                <View style={styles.headTexts}>
                  <LangText accessibilityRole="header" style={[type.title, styles.ink]}>
                    {shownTitle(deck)}
                  </LangText>
                  <Text style={[type.label, styles.muted, styles.meta]}>{grown ? t('deck.page.metaGrowth', { level: deck.cefr, status }) : t('deck.page.meta', { words: t('common.words', { count: cards.length }).toUpperCase(), level: deck.cefr, status })}</Text>
                </View>
                {topPicture ? <DeckPicture deck={topPicture} size={TOP_PICTURE} inRow={false} /> : null}
              </View>
            </View>
            {problem ? (
              <Text accessibilityRole="alert" style={[type.callout, styles.danger]}>
                {problem}
              </Text>
            ) : null}
            {cards.length === 0 ? (
              <Text style={[type.callout, styles.muted]}>{t('deck.page.empty')}</Text>
            ) : (
              <View style={styles.list}>
                <Text testID="deck-hint" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[type.caption, styles.muted, styles.hint]}>{prepared ? t('deck.page.tapHint') : deck.state === 'preparing' ? t('deck.page.preparing') : t('deck.page.notPrepared')}</Text>
                <View style={styles.box}>
                  {cards.map((card, i) => (
                    <SwipeRow
                      key={card.id}
                      label={card.translation ? t('deck.row.label', { word: card.word, meaning: card.translation }) : card.word}
                      deleteLabel={t('deck.row.delete', { word: card.word })}
                      role={hasCard(card) ? 'button' : undefined}
                      open={openId === card.id}
                      onOpen={() => setOpenId(card.id)}
                      onClose={() => setOpenId((now) => (now === card.id ? null : now))}
                      onPress={hasCard(card) ? () => setShownId(card.id) : undefined}
                      onDelete={() => void removeWord(card.id)}
                      divider={i < cards.length - 1}
                      rowStyle={styles.row}
                    >
                      <PlantStage stage={card.stage} unseen={isUnseen(card)} size={26} testID="word-square" />
                      <LangText style={[type.bodyStrong, styles.ink]}>{card.word}</LangText>
                      <LangText numberOfLines={1} style={[type.callout, styles.muted, styles.meaning]}>
                        {card.translation}
                      </LangText>
                    </SwipeRow>
                  ))}
                </View>
              </View>
            )}
          </>
        )}
      </ScrollView>
      {shown ? null : <PracticeButton from="deck" bottom={practiceBottom} />}
      <CardBackPopup card={shown} onClose={() => setShownId(null)} />
    </View>
  );
}

const TOP_PICTURE = 72; // Figma V3 D3: the same frame as the Decks list, on the right of the title

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  topBar: { height: 44, paddingLeft: 2, flexDirection: 'row', alignItems: 'center' },
  back: { width: layout.minTapTarget, height: layout.minTapTarget, alignItems: 'center', justifyContent: 'center' },
  danger: { color: colors.hard },
  content: { paddingHorizontal: layout.sideMargin, paddingTop: space[16], gap: space[24] },
  head: { gap: space[8] },
  headRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space[12] },
  headTexts: { flex: 1, gap: space[4] },
  // The lines of the page stay on the title's edge when the app is in Persian or Arabic (the page is not mirrored).
  meta: { paddingTop: space[8], textAlign: 'left' },
  hint: { textAlign: 'left' },
  list: { gap: space[12] },
  ink: { color: colors.text },
  muted: { color: colors.muted },
  box: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.control, backgroundColor: colors.surface, overflow: 'hidden' },
  row: { minHeight: 52, gap: space[12], paddingHorizontal: space[16] },
  square: { width: 12, height: 12, borderRadius: 3, borderWidth: 1, borderColor: colors.divider },
  meaning: { flex: 1 },
});
