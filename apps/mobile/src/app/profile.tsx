import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Memory, ProfileView } from '@/api/client';
import { api } from '@/auth/boot';
import { useMe } from '@/auth/me-store';
import { Text } from '@/components/app-text';
import { rememberTranslation } from '@/components/chat/use-translation';
import { Icon } from '@/components/icon';
import { LangText } from '@/components/lang-text';
import { LoadError, Loading } from '@/components/load-state';
import { features } from '@/config/features';
import { useFeelSetting } from '@/feel';
import { useT } from '@/i18n';
import { applyAppLanguage, ownName } from '@/i18n/app-language';
import { startRoute } from '@/onboarding/flow';
import { confirmAction } from '@/platform/dialog';
import { deleteAccount } from '@/profile/delete-account';
import { MemoryDiagram } from '@/profile/memory-diagram';
import { appLanguageOf, goalLine, levelName } from '@/profile/texts';
import { colors, layout, radius, space, type } from '@/theme/theme';
import { widgetSetupShown, widgetTexts } from '@/widgets/how-to';

const WORDS_A_DAY = [5, 10, 15] as const;
const CARD_PAD = space[16] + 1;
type Open = 'words' | 'appLanguage' | null;

// Profile (Figma P1): you, your goal, settings, account and "Your memory". Round 5: a page with a back arrow, opened
// by the round Profile button on the Kai tab (it was a tab before).
export default function ProfileScreen() {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const me = useMe();
  const [profile, setProfile] = useState<ProfileView | null>(null);
  const [memory, setMemory] = useState<Memory | null>(null);
  const [feel, setFeel] = useFeelSetting();
  const [translations, setTranslations] = useState<boolean | null>(null); // null = not known (the chat did not load)
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<Open>(null);
  const [problem, setProblem] = useState(false);
  const [deleting, setDeleting] = useState<'no' | 'running' | 'failed'>('no');
  const [width, setWidth] = useState(0);
  const loads = useRef(0);

  const load = useCallback(() => {
    const mine = ++loads.current;
    const newest = () => mine === loads.current;
    api.fetchProfile().then(
      (p) => newest() && (setProfile(p), setFailed(false)),
      () => newest() && setFailed(true),
    );
    // The memory numbers and the chat's switch are extras: the page shows without them.
    api.fetchMemory().then(
      (m) => newest() && setMemory(m),
      () => {},
    );
    api.fetchKaiChat().then(
      (chat) => newest() && setTranslations(chat.translationOn),
      () => {},
    );
  }, []);
  // Each time the tab shows: a round moves the memory numbers, and the chat can change its switch.
  useFocusEffect(load);
  // The app is in the profile's language: at once after a tap on App language, and back again if the save fails.
  useEffect(() => {
    if (profile) applyAppLanguage(profile);
  }, [profile]);

  // A setting changes at once; a save that fails puts the old value back.
  async function save(next: ProfileView, call: () => Promise<ProfileView>) {
    const before = profile;
    setOpen(null);
    setProblem(false);
    setProfile(next);
    try {
      setProfile(await call());
    } catch {
      setProfile(before);
      setProblem(true);
    }
  }
  async function toggleTranslations() {
    if (translations === null) return;
    const on = !translations;
    setProblem(false);
    setTranslations(on);
    try {
      await api.setKaiTranslation(on);
      rememberTranslation(on); // the Kai tab stays open under Profile: it follows at once (batch 0, L42)
    } catch {
      setTranslations(!on);
      setProblem(true);
    }
  }

  // Delete account: one question, then everything goes (the server first) and the app starts again as a new guest.
  function askDelete() {
    confirmAction(t('profile.account.deleteTitle'), t('profile.account.deleteMessage'), t('common.delete'), () => void remove());
  }
  async function remove() {
    setDeleting('running');
    try {
      await deleteAccount();
      router.replace(startRoute(false));
    } catch {
      setDeleting('failed');
    }
  }

  // Back to the Kai tab. A page opened by a link has nothing behind it.
  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/kai'));
  const topBar = (
    <View style={styles.topBar}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={back} style={styles.back}>
        <Icon name="back" size={24} color={colors.text} />
      </Pressable>
    </View>
  );
  if (!profile)
    return (
      <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        {topBar}
        <View style={[styles.root, styles.center]}>{failed ? <LoadError withKai message={t('profile.loadFailed')} onRetry={() => (setFailed(false), load())} /> : <Loading label={t('profile.loading')} />}</View>
      </View>
    );

  const name = profile.name?.trim() || t('profile.you.noName');
  const appLanguage = appLanguageOf(profile);
  // Each language in its own letters, so the row can be read in either app language.
  const languageName = { native: ownName(profile.nativeLanguage, profile.nativeName), target: ownName(profile.learningLanguage, profile.learningName) };
  return (
    // The page scrolls under the home bar, never under the status bar.
    <View style={[styles.root, { paddingTop: insets.top }]}>
    {topBar}
    <ScrollView contentContainerStyle={[styles.content, { paddingTop: space[8], paddingBottom: insets.bottom + space[24] }]}>
      <Text accessibilityRole="header" style={[type.title, styles.ink]}>
        {t('tabs.profile')}
      </Text>

      <View style={[styles.card, styles.you]}>
        <View style={styles.avatar}>
          <LangText style={[type.headline, styles.green]}>{[...name][0]?.toUpperCase()}</LangText>
        </View>
        <View style={styles.youTexts}>
          <LangText style={[type.headline, styles.ink]} numberOfLines={1}>
            {name}
          </LangText>
          <Text style={[type.callout, styles.muted]}>{t('profile.you.languages', { learning: profile.learningName, speaks: profile.nativeName })}</Text>
          <View style={styles.chips}>
            <Text style={[type.label, styles.text2, styles.chip]}>{t('profile.you.level', { level: levelName(profile, t) }).toUpperCase()}</Text>
            <Text style={[type.label, styles.text2, styles.chip]}>{t('profile.you.wordsADay', { count: profile.wordsPerDay })}</Text>
          </View>
        </View>
      </View>

      <View style={[styles.card, styles.goal]}>
        <View style={styles.goalHead}>
          <Text style={[type.label, styles.muted]}>{t('profile.goal.title')}</Text>
          {/* Figma P1: "Change" on the right. The goal is changed by telling Kai, so it opens the Kai chat. */}
          <Pressable accessibilityRole="button" accessibilityLabel={t('profile.goal.change')} onPress={() => router.push('/kai')} hitSlop={space[12]}>
            <Text style={[type.calloutMedium, styles.green]}>{t('profile.goal.change')}</Text>
          </Pressable>
        </View>
        <LangText testID="profile-goal" style={[type.body, styles.ink]}>
          {goalLine(profile, t)}
        </LangText>
      </View>

      <Text style={[type.label, styles.muted]}>{t('profile.settings.title')}</Text>
      <View style={styles.box}>
        <Row label={t('profile.settings.languages')} value={t('profile.settings.languagesValue', { learning: profile.learningName, speaks: profile.nativeName })} />
        <Row label={t('profile.settings.wordsADay')} value={String(profile.wordsPerDay)} open={open === 'words'} onPress={() => setOpen(open === 'words' ? null : 'words')}>
          <Choices
            options={WORDS_A_DAY.map((n) => ({ key: String(n), label: String(n), on: profile.wordsPerDay === n, pick: () => void save({ ...profile, wordsPerDay: n }, () => api.saveWordsPerDay(n)) }))}
          />
        </Row>
        <Row label={t('profile.settings.appLanguage')} value={languageName[appLanguage]} open={open === 'appLanguage'} onPress={() => setOpen(open === 'appLanguage' ? null : 'appLanguage')}>
          <Choices
            options={(['native', 'target'] as const).map((which) => ({ key: which, label: languageName[which], on: appLanguage === which, pick: () => void save({ ...profile, appLanguage: which }, () => api.saveAppLanguage(which)) }))}
          />
        </Row>
        {widgetSetupShown() ? <Row label={t(widgetTexts().row)} value={t('profile.settings.widgetValue')} onPress={() => router.push('/widget-how-to')} /> : null}
        <Row
          label={t('profile.settings.translations')}
          value={translations === null ? '' : translations ? t('profile.settings.on') : t('profile.settings.off')}
          role="switch"
          checked={translations ?? undefined}
          onPress={translations === null ? undefined : () => void toggleTranslations()}
        />
        {/* Round 5, part B: the gentle taps and short sounds (R13's src/feel), on at first. */}
        <Row label={t('profile.settings.feel')} value={feel ? t('profile.settings.on') : t('profile.settings.off')} role="switch" checked={feel} onPress={() => setFeel(!feel)} last />
      </View>
      {problem ? (
        <Text accessibilityRole="alert" style={[type.callout, styles.danger]}>
          {t('profile.saveFailed')}
        </Text>
      ) : null}

      <Text style={[type.label, styles.muted]}>{t('profile.account.title')}</Text>
      <View style={styles.box}>
        {/* The log in row is behind a flag (src/config/features.ts): while it is off the app is guest only. */}
        {!features.logIn ? null : me && !me.isGuest ? <Row label={t('profile.account.save')} value={t('profile.account.signedIn')} /> : <Row label={t('profile.account.save')} value={t('profile.account.signIn')} onPress={() => router.push('/login')} />}
        <Row label={t('profile.account.delete')} value={deleting === 'running' ? t('profile.account.deleting') : undefined} danger last onPress={deleting === 'running' ? undefined : askDelete} />
      </View>
      {deleting === 'failed' ? (
        <Text accessibilityRole="alert" style={[type.callout, styles.danger]}>
          {t('profile.account.deleteFailed')}
        </Text>
      ) : null}

      <Text style={[type.label, styles.muted]}>{t('profile.memory.title')}</Text>
      <View style={[styles.card, styles.memory]} onLayout={(e) => setWidth(e.nativeEvent.layout.width - 2 * CARD_PAD - 2)}>
        <Text style={[type.callout, styles.text2]}>{t('profile.memory.intro')}</Text>
        {memory && width > 0 ? <MemoryDiagram memory={memory} width={width} /> : null}
        {memory ? (
          <>
            <View style={styles.rule} />
            <View style={styles.totals}>
              <Total n={memory.new} label={t('profile.memory.new')} />
              <Total n={memory.learning} label={t('profile.memory.learning')} />
              <Total n={memory.mastered} label={t('profile.memory.mastered')} green />
            </View>
            <Text style={[type.caption, styles.muted, styles.centerText]}>{t('profile.memory.note')}</Text>
          </>
        ) : null}
      </View>
    </ScrollView>
    </View>
  );
}

type RowProps = { label: string; value?: string; onPress?: () => void; open?: boolean; danger?: boolean; last?: boolean; role?: 'switch'; checked?: boolean; children?: ReactNode };

// One line of a settings box (Figma "Row · …"): a name, its value and an arrow. `children` open under it.
// A row with no `onPress` is there to be read: its page is not built yet.
function Row({ label, value, onPress, open = false, danger = false, last = false, role, checked, children }: RowProps) {
  const body = (
    <>
      <Text style={[type.body, danger ? styles.danger : styles.ink, styles.rowLabel]} numberOfLines={1}>
        {label}
      </Text>
      {value ? (
        <LangText style={[type.callout, styles.muted]} numberOfLines={1}>
          {value}
        </LangText>
      ) : null}
      {danger ? null : <Icon name="next" color={colors.subtle} />}
    </>
  );
  const spoken = value ? `${label}, ${value}` : label;
  return (
    <View style={!last && styles.divider}>
      {onPress ? (
        <Pressable accessibilityRole={role ?? 'button'} accessibilityLabel={spoken} accessibilityState={role === 'switch' ? { checked } : { expanded: children ? open : undefined }} onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
          {body}
        </Pressable>
      ) : (
        <View accessible accessibilityLabel={spoken} style={styles.row}>
          {body}
        </View>
      )}
      {open ? children : null}
    </View>
  );
}

// The few values of one setting, shown under its row. The chosen one is green.
function Choices({ options }: { options: { key: string; label: string; on: boolean; pick(): void }[] }) {
  return (
    <View style={styles.choices}>
      {options.map((o) => (
        <Pressable key={o.key} accessibilityRole="button" accessibilityLabel={o.label} accessibilityState={{ selected: o.on }} onPress={o.pick} style={[styles.choice, o.on && styles.choiceOn]}>
          <LangText style={[type.calloutMedium, o.on ? styles.green : styles.text2]}>{o.label}</LangText>
        </Pressable>
      ))}
    </View>
  );
}

function Total({ n, label, green = false }: { n: number; label: string; green?: boolean }) {
  return (
    <View accessible accessibilityLabel={`${label}, ${n}`} style={styles.total}>
      <Text style={[type.headline, green ? styles.green : styles.ink]}>{n}</Text>
      <Text style={[type.caption, styles.text2]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  center: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: layout.sideMargin },
  topBar: { height: 44, paddingLeft: 2, flexDirection: 'row', alignItems: 'center' },
  back: { width: layout.minTapTarget, height: layout.minTapTarget, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: layout.sideMargin, gap: space[16] },
  ink: { color: colors.text },
  text2: { color: colors.text2 },
  muted: { color: colors.muted },
  green: { color: colors.greenText },
  danger: { color: colors.hard },
  centerText: { textAlign: 'center' },
  card: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.control, backgroundColor: colors.surface, padding: CARD_PAD },
  you: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  avatar: { width: 56, height: 56, borderRadius: radius.pill, backgroundColor: colors.greenBg, alignItems: 'center', justifyContent: 'center' },
  youTexts: { flex: 1, gap: space[4] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[8] - 2, paddingTop: space[4] },
  chip: { paddingHorizontal: space[8], paddingVertical: space[4], borderRadius: radius.badge, backgroundColor: colors.chip, overflow: 'hidden' },
  goal: { gap: space[8] },
  goalHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  box: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.control, backgroundColor: colors.surface, overflow: 'hidden' },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: space[8], paddingHorizontal: space[16] },
  // The row is not mirrored for Persian or Arabic: the name stays on the left edge, its value on the right.
  rowLabel: { flex: 1, textAlign: 'left' },
  pressed: { backgroundColor: colors.canvas },
  choices: { flexDirection: 'row', gap: space[8], paddingHorizontal: space[16], paddingBottom: space[12] },
  choice: { flex: 1, height: layout.minTapTarget, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control, backgroundColor: colors.chip },
  choiceOn: { backgroundColor: colors.greenBg },
  memory: { gap: space[12] },
  rule: { height: 1, backgroundColor: colors.divider },
  totals: { flexDirection: 'row' },
  total: { flex: 1, alignItems: 'center', gap: 2 },
});
