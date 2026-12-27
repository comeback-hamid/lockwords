import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Text } from '@/components/app-text';
import { LangText } from '@/components/lang-text';
import { useLanguage } from '@/i18n';
import { widgetPlace } from '@/widgets/how-to';
import { lockScreen, paper, paywallLook, paywallType, pure, radius, type } from '@/theme/theme';

import { longDate } from './trial-dates';

export type PhoneWord = { word: string; translation: string };
const look = paywallLook.phone;
// The wallpaper has its size in points: "100%" leaves out the screen's side padding, and a dark band stayed at the right.
const screenWidth = look.width - 2 * look.frame;
const screenHeight = look.height - look.frame;
const LOCK = '🔒';
const home = look.home;
const ICONS = [home.icon1, home.icon2, home.icon2, home.icon1];

// Figma "Phone" on step 1: an iPhone lock screen with the learner's two hard words in the widget's big style, melting
// into the page. A picture: screen readers hear the two words, not the clock. Android has no lock screen widget, so
// there it is a home screen with the widget and a row of app icons (paywall-android, Hamid 2026-12-21).
export function PaywallPhone({ words, small, now }: { words: PhoneWord[]; small: boolean; now: Date }) {
  const language = useLanguage();
  const scale = small ? look.smallWidth / look.width : 1;
  const onHome = widgetPlace() === 'home';
  const cards = (
    <View style={[styles.widgets, onHome && styles.homeWidgets]}>
      {words.map((w) => (
        <View key={w.word} style={styles.widget}>
          <LangText style={[paywallType.phoneWord, styles.white]} numberOfLines={1} adjustsFontSizeToFit>
            {w.word}
          </LangText>
          <LangText style={[paywallType.phoneMeaning, styles.white]} numberOfLines={1} adjustsFontSizeToFit>
            {w.translation}
          </LangText>
        </View>
      ))}
    </View>
  );
  return (
    <View
      testID="paywall-phone"
      accessible
      accessibilityRole="image"
      accessibilityLabel={words.map((w) => `${w.word}: ${w.translation}`).join(', ')}
      style={{ width: look.width * scale, height: look.height * scale }}>
      <View style={[styles.phone, { transform: [{ scale }] }]}>
        <View style={styles.screen}>
          <Svg testID="paywall-phone-wallpaper" style={styles.wallpaper} width={screenWidth} height={screenHeight}>
            <Defs>
              <LinearGradient id="paywall-screen" x1="0.1" y1="0" x2="0.9" y2="1">
                <Stop offset="0.14" stopColor={look.screen[0]} />
                <Stop offset="0.54" stopColor={look.screen[1]} />
                <Stop offset="0.86" stopColor={look.screen[2]} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#paywall-screen)" />
          </Svg>
          {onHome ? (
            <View testID="paywall-phone-home" style={styles.homeScreen}>
              <View style={styles.status}>
                <Text style={[type.captionStrong, styles.white]}>9:41</Text>
                <View style={styles.camera} />
                <Text style={[type.captionStrong, styles.white, styles.hidden]}>9:41</Text>
              </View>
              {cards}
              <View style={styles.icons}>
                {ICONS.map((color, i) => (
                  <View key={i} style={[styles.icon, { backgroundColor: color }]} />
                ))}
              </View>
            </View>
          ) : (
            <>
              <View style={styles.island} />
              <Text style={paywallType.phoneLock}>{LOCK}</Text>
              <Text style={[type.captionStrong, styles.white, styles.center]} numberOfLines={1} adjustsFontSizeToFit>
                {longDate(now, language)}
              </Text>
              <Text style={[paywallType.phoneClock, styles.white]}>9:41</Text>
              {cards}
            </>
          )}
        </View>
        <Svg style={styles.fade} width={look.width + 4} height={look.height - look.fadeFrom + 2}>
          <Defs>
            <LinearGradient id="paywall-fade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={paper.page} stopOpacity={0} />
              <Stop offset="0.85" stopColor={paper.page} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#paywall-fade)" />
        </Svg>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  phone: { width: look.width, height: look.height, paddingTop: look.frame, paddingHorizontal: look.frame, borderTopLeftRadius: look.radius, borderTopRightRadius: look.radius, borderBottomLeftRadius: look.radius, borderBottomRightRadius: look.radius, backgroundColor: look.frameColor, transformOrigin: 'top left' },
  screen: { flex: 1, alignItems: 'center', borderRadius: look.screenRadius, overflow: 'hidden', paddingHorizontal: 10 },
  wallpaper: { position: 'absolute', left: 0, top: 0, width: screenWidth, height: screenHeight },
  island: { width: look.island.width, height: look.island.height, marginTop: look.island.top, marginBottom: 5, borderRadius: radius.pill, backgroundColor: pure.black },
  white: { color: lockScreen.text },
  center: { textAlign: 'center' },
  widgets: { flexDirection: 'row', gap: 8, marginTop: 8 },
  widget: { width: look.widgetWidth, height: look.widgetHeight, paddingHorizontal: 10, justifyContent: 'center', alignItems: 'flex-start', gap: 2, borderRadius: look.widgetRadius, backgroundColor: look.widget },
  homeScreen: { alignSelf: 'stretch', alignItems: 'center' },
  status: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: home.statusSide - 10, marginTop: home.cameraTop },
  camera: { width: home.camera, height: home.camera, borderRadius: radius.pill, backgroundColor: pure.black },
  hidden: { opacity: 0 },
  homeWidgets: { marginTop: home.widgetTop },
  icons: { flexDirection: 'row', gap: home.iconGap, marginTop: home.iconsTop },
  icon: { width: home.icon, height: home.icon, borderRadius: home.iconRadius },
  fade: { position: 'absolute', left: -2, top: look.fadeFrom } // a little wider than the phone: no dark edge stays,
});
