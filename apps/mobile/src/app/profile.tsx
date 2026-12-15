import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Memory, ProfileView } from '@/api/client';
import { api } from '@/auth/boot';
import { useMe } from '@/auth/me-store';
import { Text } from '@/components/app-text';
import { Garden } from '@/components/garden';
import { rememberTranslation } from '@/components/chat/use-translation';
import { Icon, type IconName } from '@/components/icon';
import { LangText } from '@/components/lang-text';
import { LoadError, Waiting } from '@/components/load-state';
import { usePracticeWait } from '@/practice/session';
import { openPage, PRIVACY_URL, TERMS_URL } from '@/config/legal';
import { features } from '@/config/features';
import { useFeelSetting } from '@/feel';
import { useLanguage, useT } from '@/i18n';
import { applyAppLanguage, ownName } from '@/i18n/app-language';
import { languageNameIn } from '@/i18n/language-names';
import { setReminderMinutes } from '@/notifications/sync';
import { useReminderSwitch } from '@/notifications/use-reminder';
import { startRoute } from '@/onboarding/flow';
import { confirmAction } from '@/platform/dialog';
import { deleteAccount, logOut } from '@/profile/delete-account';
import { loginKind, type LoginKind } from '@/auth/login-kind';
import { appleCodeForDelete } from '@/auth/ways/native';
import { appLanguageOf, goalLine, levelName } from '@/profile/texts';
import { colors, layout, ochre, radius, sheetShadow, space, terra, type } from '@/theme/theme';
import { widgetSetupShown, widgetTexts } from '@/widgets/how-to';

const MINUTES = [2, 3, 4] as const; // b20-practice-minutes: the daily minimum
const CARD_PAD = space[16] + 1;
const AVATAR = 56;
type Open = 'minutes' | 'appLanguage' | null;

// Profile (Figma P1): you, your goal, settings, account and "Your memory". Round 5: a page with a back arrow, opened
// by the round Profile button on the Kai tab (it was a tab before).
export default function ProfileScreen() {
  const t = useT();
  const app = useLanguage(); // language names are in the app's language: "Aprendes inglés"
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const me = useMe();
  const [profile, setProfile] = useState<ProfileView | null>(null);
  const [memory, setMemory] = useState<Memory | null>(null);
  const [feel, setFeel] = useFeelSetting();
  const reminder = useReminderSwitch(); // the daily word reminder (item 121); no row in a browser
  const [translations, setTranslations] = useState<boolean | null>(null); // null = not known (the chat did not load)
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<Open>(null);
  const [problem, setProblem] = useState(false);
  const [deleting, setDeleting] = useState<'no' | 'running' | 'failed'>('no');
  const [kind, setKind] = useState<LoginKind>(null); // how this learner logged in (null: a guest)
  useEffect(() => void loginKind().then(setKind), [me]);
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
  usePracticeWait(!profile); // a wait never takes from the learner's time
  // The app is in the profile's language: at once after a tap on App language, and back again if the save fails.
  useEffect(() => {
    if (profile) applyAppLanguage(profile);
    if (profile?.dailyMinutes) void setReminderMinutes(profile.dailyMinutes); // the reminders say the saved minutes (none saved: the 2-minute promise)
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
      // An Apple login: Apple asks once more, so the server can revoke Apple's token (Apple's rule).
      await deleteAccount(kind?.way === 'apple' ? ((await appleCodeForDelete()) ?? undefined) : undefined);
      router.replace(startRoute(false));
    } catch {
      setDeleting('failed');
    }
  }

  // Log out: one question; the account stays saved, this phone starts again as a new guest at the welcome screen.
  function askLogOut() {
    confirmAction(t('profile.account.logOutTitle'), t('profile.account.logOutMessage'), t('profile.account.logOut'), () => void logOut().then(() => router.replace(startRoute(false))));
  }

  // Back to the Kai tab. A page opened by a link has nothing behind it.
  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/kai'));
  const topBar = (
    <View style={styles.topBar}>
      {/* Figma V3 P1: "‹ Kai" in green: the page goes back to the Kai tab. */}
      <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={back} hitSlop={space[8]} style={styles.back}>
        <Icon name="back" size={24} color={colors.greenText} />
        <Text style={[type.bodyStrong, styles.green]}>{t('tabs.kai')}</Text>
      </Pressable>
    </View>
  );
  if (!profile)
    return (
      <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        {topBar}
        <View style={[styles.root, styles.center]}>{failed ? <LoadError withKai message={t('profile.loadFailed')} onRetry={() => (setFailed(false), load())} /> : <Waiting label={t('profile.loading')} />}</View>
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

      <View testID="profile-you" style={[styles.card, styles.you]}>
        {/* The Kai tab's Profile button, bigger: a terracotta circle with the first letter in white. */}
        <View testID="profile-avatar" style={styles.avatar}>
          <LangText style={[type.heading, styles.onAvatar]}>{[...name][0]?.toUpperCase()}</LangText>
        </View>
        <View style={styles.youTexts}>
          <LangText style={[type.heading, styles.ink]} numberOfLines={1}>
            {name}
          </LangText>
          <Text style={[type.small, styles.text2]}>{t('profile.you.languages', { learning: languageNameIn(profile.learningLanguage ?? profile.learningName, app), speaks: languageNameIn(profile.nativeLanguage ?? profile.nativeName, app) })}</Text>
          <View style={styles.chips}>
            <Text style={[type.label, styles.chip, styles.chipLevel]}>{t('profile.you.level', { level: levelName(profile, t) }).toUpperCase()}</Text>
            <Text style={[type.label, styles.chip, styles.chipWords]}>{t('profile.you.minutes', { minutes: profile.dailyMinutes ?? 4 })}</Text>
          </View>
        </View>
      </View>

      <View testID="profile-goal-box" style={[styles.card, styles.goal]}>
        <View style={styles.goalHead}>
          <Text style={[type.label, styles.muted]}>{t('profile.goal.title')}</Text>
          {/* Figma P1: "Change" on the right. The goal is changed by telling Kai, so it opens the Kai chat. */}
          <Pressable accessibilityRole="button" accessibilityLabel={t('profile.goal.change')} onPress={() => router.push('/kai')} hitSlop={space[12]}>
            <Text style={[type.smallStrong, styles.green]}>{t('profile.goal.change')}</Text>
          </Pressable>
        </View>
        <LangText testID="profile-goal" style={[type.body, styles.ink]}>
          {goalLine(profile, t)}
        </LangText>
      </View>

      <Text style={[type.label, styles.muted]}>{t('profile.settings.title')}</Text>
      <View testID="profile-settings" style={styles.box}>
        <Row icon="globe" label={t('profile.settings.languages')} value={t('profile.settings.languagesValue', { learning: languageNameIn(profile.learningLanguage ?? profile.learningName, app, true), speaks: languageNameIn(profile.nativeLanguage ?? profile.nativeName, app, true) })} />
        <Row icon="books" label={t('profile.settings.practiceTime')} value={t('profile.settings.practiceTimeValue', { minutes: profile.dailyMinutes ?? 4 })} open={open === 'minutes'} onPress={() => setOpen(open === 'minutes' ? null : 'minutes')}>
          <Choices
            options={MINUTES.map((n) => ({ key: String(n), label: t('profile.settings.minutesChoice', { minutes: n }), on: (profile.dailyMinutes ?? 4) === n, pick: () => void save({ ...profile, dailyMinutes: n }, () => api.saveDailyMinutes(n)) }))}
          />
        </Row>
        <Row icon="globe" label={t('profile.settings.appLanguage')} value={languageName[appLanguage]} open={open === 'appLanguage'} onPress={() => setOpen(open === 'appLanguage' ? null : 'appLanguage')}>
          <Choices
            options={(['native', 'target'] as const).map((which) => ({ key: which, label: languageName[which], on: appLanguage === which, pick: () => void save({ ...profile, appLanguage: which }, () => api.saveAppLanguage(which)) }))}
          />
        </Row>
        {widgetSetupShown() ? <Row icon="lock" label={t(widgetTexts().row)} value={t('profile.settings.widgetValue')} onPress={() => router.push({ pathname: '/widget-how-to', params: { from: 'profile' } })} /> : null}
        <Row
          icon="sparkle"
          label={t('profile.settings.translations')}
          value={translations === null ? '' : translations ? t('profile.settings.on') : t('profile.settings.off')}
          role="switch"
          checked={translations ?? undefined}
          onPress={translations === null ? undefined : () => void toggleTranslations()}
        />
        {/* Build 18 (item 121): one notification a day with a word. On asks the phone's permission when it was not given. */}
        {reminder.on === null ? null : <Row icon="bulb" label={t('profile.settings.reminder')} value={reminder.on ? t('profile.settings.on') : t('profile.settings.off')} role="switch" checked={reminder.on} onPress={reminder.toggle} />}
        {/* Round 5, part B: the gentle taps and short sounds (R13's src/feel), on at first. */}
        <Row icon="speaker" label={t('profile.settings.feel')} value={feel ? t('profile.settings.on') : t('profile.settings.off')} role="switch" checked={feel} onPress={() => setFeel(!feel)} last />
      </View>
      {problem ? (
        <Text accessibilityRole="alert" style={[type.callout, styles.danger]}>
          {t('profile.saveFailed')}
        </Text>
      ) : null}

      <Text style={[type.label, styles.muted]}>{t('profile.account.title')}</Text>
      <View testID="profile-account" style={styles.box}>
        {/* Log in (docs/product.md 8; behind src/config/features.ts). Logged in: how (Figma P1b), and Log out. */}
        {!features.logIn ? null : me && !me.isGuest ? (
          <>
            <Row strong label={t('profile.account.save')} value={!kind ? t('profile.account.saved') : t('profile.account.savedWith', { way: kind.way === 'email' ? (kind.email ?? '') : t(kind.way === 'apple' ? 'profile.account.apple' : 'profile.account.google') })} />
            <Row label={t('profile.account.logOut')} onPress={askLogOut} />
          </>
        ) : (
          <Row strong label={t('profile.account.save')} value={t('profile.account.signIn')} onPress={() => router.push('/login')} />
        )}
        <Row label={t('profile.account.delete')} value={deleting === 'running' ? t('profile.account.deleting') : undefined} danger last onPress={deleting === 'running' ? undefined : askDelete} />
      </View>
      {deleting === 'failed' ? (
        <Text accessibilityRole="alert" style={[type.callout, styles.danger]}>
          {t('profile.account.deleteFailed')}
        </Text>
      ) : null}

      {/* Apple's rule 5.1.1(i): the privacy policy is inside the app too (2026-12-15). They open in the browser. */}
      <Text style={[type.label, styles.muted]}>{t('legal.title').toLocaleUpperCase(app)}</Text>
      <View testID="profile-legal" style={styles.box}>
        <Row label={t('legal.privacy')} onPress={() => openPage(PRIVACY_URL)} />
        <Row label={t('legal.terms')} onPress={() => openPage(TERMS_URL)} last />
      </View>

      {/* V3 (Figma P1 "your garden"): the six plant stages and the legend. The numbers are the server's. */}
      <View testID="profile-garden" style={[styles.card, styles.memory]}>
        <Text style={[type.label, styles.muted]}>{t('profile.memory.title')}</Text>
        <Text style={[type.small, styles.text2]}>{t('profile.memory.intro')}</Text>
        {memory ? (
          <View style={styles.garden}>
            <Garden counts={memory.planted ?? memory.byStage} />
          </View>
        ) : null}
      </View>
    </ScrollView>
    </View>
  );
}

type RowProps = { icon?: IconName; strong?: boolean; label: string; value?: string; onPress?: () => void; open?: boolean; danger?: boolean; last?: boolean; role?: 'switch'; checked?: boolean; children?: ReactNode };

// One line of a settings box (Figma "Row · …"): a name, its value and an arrow. `children` open under it.
// A row with no `onPress` is there to be read: its page is not built yet.
function Row({ icon, strong = false, label, value, onPress, open = false, danger = false, last = false, role, checked, children }: RowProps) {
  const body = (
    <>
      {icon ? <Icon name={icon} color={colors.text2} /> : null}
      <Text style={[strong || danger ? type.bodyStrong : type.body, danger ? styles.danger : styles.ink, styles.rowLabel]} numberOfLines={1}>
        {label}
      </Text>
      {value ? (
        <LangText style={[type.small, styles.muted]} numberOfLines={1}>
          {value}
        </LangText>
      ) : null}
      {danger ? null : <Icon name="next" color={colors.subtle} />}
    </>
  );
  const spoken = value ? `${label}, ${value}` : label;
  return (
    <View>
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
      {last ? null : <View testID="profile-row-line" style={styles.divider} />}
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

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  center: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: layout.sideMargin },
  topBar: { height: 44, paddingLeft: 2, flexDirection: 'row', alignItems: 'center' },
  back: { minHeight: layout.minTapTarget, flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: space[8] },
  content: { paddingHorizontal: layout.sideMargin, gap: space[16] },
  ink: { color: colors.text },
  text2: { color: colors.text2 },
  muted: { color: colors.muted },
  green: { color: colors.greenText },
  danger: { color: colors.hard },
  centerText: { textAlign: 'center' },
  // Figma V3 P1: paper sheets with a soft shadow, no line.
  card: { borderRadius: radius.sheet, backgroundColor: colors.surface, paddingHorizontal: CARD_PAD + 1, paddingVertical: space[16], ...sheetShadow },
  you: { flexDirection: 'row', alignItems: 'center', gap: space[12] + 2 },
  avatar: { width: AVATAR, height: AVATAR, borderRadius: radius.pill, borderWidth: 3.5, borderColor: colors.surface, backgroundColor: terra.terracotta, alignItems: 'center', justifyContent: 'center', ...sheetShadow },
  onAvatar: { color: colors.surface },
  youTexts: { flex: 1, gap: space[4] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[8] - 2, paddingTop: space[4] },
  chip: { paddingHorizontal: space[8], paddingVertical: space[4], borderRadius: radius.badge, overflow: 'hidden' },
  chipLevel: { backgroundColor: colors.greenBg, color: colors.greenText },
  chipWords: { backgroundColor: ochre.butter, color: colors.text },
  goal: { gap: space[8] + 2 },
  goalHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  box: { borderRadius: radius.sheet, backgroundColor: colors.surface, paddingVertical: space[4], ...sheetShadow },
  // Figma P1: the line is inset on both sides, like the row's text.
  divider: { height: 1, marginHorizontal: space[16] + 4, backgroundColor: colors.divider },
  row: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: space[12], paddingHorizontal: CARD_PAD + 1 },
  // The row is not mirrored for Persian or Arabic: the name stays on the left edge, its value on the right.
  rowLabel: { flex: 1, textAlign: 'left' },
  pressed: { backgroundColor: colors.canvas },
  choices: { flexDirection: 'row', gap: space[8], paddingHorizontal: space[16], paddingBottom: space[12] },
  choice: { flex: 1, height: layout.minTapTarget, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control, backgroundColor: colors.chip },
  choiceOn: { backgroundColor: colors.greenBg },
  memory: { gap: space[12] },
  garden: { backgroundColor: colors.greenBg, borderRadius: radius.control, paddingHorizontal: space[8], paddingTop: space[8] + 2, paddingBottom: space[8] + 2 },
});
