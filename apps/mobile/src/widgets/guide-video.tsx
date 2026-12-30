import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { ButtonPrimary } from '@/components/button';
import { useReduceMotion } from '@/components/use-reduce-motion';
import { useT, type TextKey } from '@/i18n';
import { colors, paper, radius, sheetShadow, space, type } from '@/theme/theme';

// One part of the iOS widget how-to page (openspec widget-guide-page): the step video (English only, muted, in a loop)
// and a big button. The button plays the video and shows a line that says to watch it and what to do next. No picture in
// picture: it needs the `audio` background mode, and Apple rejected build 31 for that (rule 2.5.4, 2026-12-30).
export type WidgetKind = 'lock' | 'home';
type VideoKind = WidgetKind | 'android'; // V3: the Android home screen video, made on an Android phone

const VIDEO = { lock: require('../../assets/widget/steps-lock-en.mp4'), home: require('../../assets/widget/steps-home-en.mp4'), android: require('../../assets/widget/steps-android-en.mp4') };
const STILL = { lock: require('../../assets/widget/steps-lock-first.jpg'), home: require('../../assets/widget/steps-home-first.jpg'), android: require('../../assets/widget/steps-android-first.jpg') };
const TEXT: Record<VideoKind, { button: TextKey; watch: TextKey; play: TextKey }> = {
  lock: { button: 'profile.widget.setUpLock', watch: 'profile.widget.watchLock', play: 'profile.widget.playLock' },
  home: { button: 'profile.widget.setUpHome', watch: 'profile.widget.watchHome', play: 'profile.widget.playHome' },
  android: { button: 'profile.widget.setUpHomeAndroid', watch: 'profile.widget.watchHomeAndroid', play: 'profile.widget.playHomeAndroid' }, // Google's own name for the home screen
};

// `onSetUp` (Android): the button runs it first; false = it could not, so the line says to watch the video.
export function GuideVideo({ kind, onSetUp }: { kind: VideoKind; onSetUp?: () => boolean }) {
  const t = useT();
  const texts = TEXT[kind];
  const reduceMotion = useReduceMotion();
  const [failed, setFailed] = useState(false);
  const [line, setLine] = useState<TextKey | null>(null);
  const player = useVideoPlayer(VIDEO[kind], (p) => {
    p.loop = true;
    p.muted = true;
  });

  // Reduce Motion: the video waits on its first picture until it is tapped.
  useEffect(() => {
    if (reduceMotion) player.pause();
    else player.play();
  }, [player, reduceMotion]);
  useEffect(() => {
    const sub = player.addListener('statusChange', ({ status }) => status === 'error' && setFailed(true));
    return () => sub.remove();
  }, [player]);

  const setUp = () => {
    if (onSetUp) return onSetUp() ? setLine(null) : setLine(texts.watch);
    player.play();
    setLine(texts.watch);
  };

  return (
    <View style={styles.part}>
      <View testID={`guide-card-shadow-${kind}`} style={styles.lift}>
        <Pressable testID={`guide-card-${kind}`} accessibilityRole="button" accessibilityLabel={t(texts.play)} onPress={() => player.play()} style={styles.frame}>
          {failed ? (
            <Image testID={`guide-still-${kind}`} source={STILL[kind]} style={styles.video} resizeMode="contain" />
          ) : (
            <VideoView
              testID={`guide-video-${kind}`}
              player={player}
              style={styles.video}
              contentFit="contain"
              nativeControls={false}
            />
          )}
        </Pressable>
      </View>
      <ButtonPrimary label={t(texts.button)} onPress={setUp} />
      {line ? <Text style={[type.callout, styles.line]}>{t(line)}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  part: { gap: space[12] },
  // V3 (Figma W2a): the video fills a paper card with round corners; the video's own background is the same paper.
  // Figma W2a/W2b: 16 pt corners and the soft sheet shadow (on an outer view: the frame clips).
  lift: { borderRadius: radius.control, ...sheetShadow },
  frame: { borderRadius: radius.control, overflow: 'hidden', backgroundColor: paper.sunk },
  video: { width: '100%', aspectRatio: 16 / 9 },
  line: { color: colors.muted, textAlign: 'center' },
});
