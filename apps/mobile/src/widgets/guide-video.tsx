import { useVideoPlayer, VideoView, isPictureInPictureSupported } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { AppState, Image, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { ButtonPrimary } from '@/components/button';
import { useReduceMotion } from '@/components/use-reduce-motion';
import { useT, type TextKey } from '@/i18n';
import { colors, paper, radius, sheetShadow, space, type } from '@/theme/theme';

// One part of the iOS widget how-to page (openspec widget-guide-page): the step video (English only, muted, in a loop)
// and a big button. The button moves the video to a picture in picture window, so the learner can follow it while
// they set the widget up. iOS does not let an app close itself, so a line under the button says the next move.
export type WidgetKind = 'lock' | 'home';
type VideoKind = WidgetKind | 'android'; // V3: the Android home screen video, made on an Android phone

const VIDEO = { lock: require('../../assets/widget/steps-lock-en.mp4'), home: require('../../assets/widget/steps-home-en.mp4'), android: require('../../assets/widget/steps-android-en.mp4') };
const STILL = { lock: require('../../assets/widget/steps-lock-first.jpg'), home: require('../../assets/widget/steps-home-first.jpg'), android: require('../../assets/widget/steps-android-first.jpg') };
const TEXT: Record<VideoKind, { button: TextKey; next: TextKey; watch: TextKey; play: TextKey }> = {
  lock: { button: 'profile.widget.setUpLock', next: 'profile.widget.nextLock', watch: 'profile.widget.watchLock', play: 'profile.widget.playLock' },
  home: { button: 'profile.widget.setUpHome', next: 'profile.widget.nextHome', watch: 'profile.widget.watchHome', play: 'profile.widget.playHome' },
  android: { button: 'profile.widget.setUpHomeAndroid', next: 'profile.widget.nextHomeAndroid', watch: 'profile.widget.watchHomeAndroid', play: 'profile.widget.playHomeAndroid' }, // Google's own name for the home screen
};

// `onSetUp` (Android): the button runs it in place of picture in picture; false = it could not, so the line says to
// watch the video.
export function GuideVideo({ kind, onSetUp }: { kind: VideoKind; onSetUp?: () => boolean }) {
  const t = useT();
  const texts = TEXT[kind];
  const reduceMotion = useReduceMotion();
  const view = useRef<VideoView>(null);
  const [failed, setFailed] = useState(false);
  const [line, setLine] = useState<TextKey | null>(null);
  const floating = useRef(false);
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
  // Back in the app: the small window closes and the video plays on the page again.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && floating.current) void view.current?.stopPictureInPicture().catch(() => {});
    });
    return () => sub.remove();
  }, []);

  const setUp = async () => {
    if (onSetUp) return void (onSetUp() ? setLine(null) : setLine(texts.watch));
    player.play();
    if (!failed && isPictureInPictureSupported()) {
      try {
        await view.current?.startPictureInPicture();
        floating.current = true;
        return setLine(texts.next);
      } catch {
        // falls through to the line that says to watch first
      }
    }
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
              ref={view}
              testID={`guide-video-${kind}`}
              player={player}
              style={styles.video}
              contentFit="contain"
              nativeControls={false}
              allowsPictureInPicture
              onPictureInPictureStart={() => (floating.current = true)}
              onPictureInPictureStop={() => {
                floating.current = false;
                player.play();
              }}
            />
          )}
        </Pressable>
      </View>
      <ButtonPrimary label={t(texts.button)} onPress={() => void setUp()} />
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
