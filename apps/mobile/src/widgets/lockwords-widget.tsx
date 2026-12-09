import { Circle, HStack, Image, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import { aspectRatio, clipShape, containerBackground, font, foregroundStyle, frame, kerning, lineLimit, minimumScaleFactor, multilineTextAlignment, offset, opacity, resizable, widgetAccentedRenderingMode, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { WidgetProps } from './timeline';

// The Lockwords widget (V3 Figma page "5 · Profile and widgets": W1, W3, W3b, the five-looks story). Hard words only.
// Four sizes: next to the date and rectangular on the lock screen, small and medium on the home screen.
// This function runs in the widget's own small runtime: no hooks, no network, no values from outside the function.
// Everything it shows comes in `props` (src/widgets/timeline.ts), put there by the app (src/widgets/sync.ts).
const Lockwords = (props: WidgetProps, environment: WidgetEnvironment) => {
  'widget';
  const isWord = props.kind === 'word';
  // Next to the date: one line of text. iOS decides the font.
  if (environment.widgetFamily === 'accessoryInline') {
    return <Text modifiers={[widgetURL(props.url)]}>{isWord ? `${props.word} · ${props.meaning}` : props.word}</Text>;
  }
  // Persian, Arabic and Hebrew start at the right.
  const side = (t: string) => (/[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/.test(t) ? 'trailing' : 'leading');
  const wide = (t: string) => [frame({ maxWidth: 10000, alignment: side(t) }), multilineTextAlignment(side(t))];
  // V3 (Figma W1, W3): the word's plant stage icon next to the word.
  const plant = (size: number, accented: boolean) =>
    props.plant ? <Image uiImage={props.plant} modifiers={[resizable(), widgetAccentedRenderingMode(accented ? 'accentedDesaturated' : 'fullColor'), frame({ width: size, height: size })]} /> : null;
  // A long word or phrase (more than about 12 letters) on the home screen gets a smaller font and may take two lines;
  // it also shrinks a little more when it still does not fit, so it is never cut ("a burning sensat…", walkthrough
  // 2026-12-08). A short word keeps one line at its full size.
  const long = [...props.word].length > 12;
  const wordLine = (size: number, plantSize: number, color: string | null, accented: boolean, lines = 1) => (
    <HStack spacing={6} modifiers={[frame({ maxWidth: 10000, alignment: side(props.word) })]}>
      <Text modifiers={[font({ size, weight: 'semibold' }), ...(color ? [foregroundStyle(color)] : []), lineLimit(lines), minimumScaleFactor(0.6), multilineTextAlignment(side(props.word))]}>{props.word}</Text>
      {isWord ? plant(plantSize, accented) : null}
    </HStack>
  );
  // The five looks of a hard word as small round dots: filled up to this look (Figma "look 3 of 5").
  const dots = (on: string, off: string, size: number, offOpacity = 1) =>
    isWord ? (
      <HStack spacing={4}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Circle key={n} modifiers={[frame({ width: size, height: size }), foregroundStyle(n <= props.look ? on : off), opacity(n <= props.look ? 1 : offOpacity)]} />
        ))}
      </HStack>
    ) : null;
  // Home screen, small (158×158) and medium (338×158): the Paper notebook colors, light or dark with the phone.
  // Typed here because this function cannot read the app's theme (it runs alone in the widget).
  if (environment.widgetFamily === 'systemSmall' || environment.widgetFamily === 'systemMedium') {
    const medium = environment.widgetFamily === 'systemMedium';
    const dark = environment.colorScheme === 'dark';
    // A tinted or clear home screen: iOS takes our colors away and keeps only how strong each part is.
    const tinted = environment.widgetRenderingMode === 'accented';
    const c = dark
      ? { card: '#25281f', text: '#f2ede0', muted: '#cbc5b4', label: '#f09b79', brand: '#8fc47f', dotOn: '#8fc47f', dotOff: '#45493c' }
      : { card: '#fffdf7', text: '#2a2a22', muted: '#4e4c42', label: '#a8431f', brand: '#356d31', dotOn: '#356d31', dotOff: '#e2d9c4' };
    const kaiFile = props.kaiColor ?? '';
    const kai = (width: number, height: number) => (kaiFile ? <Image uiImage={kaiFile} modifiers={[resizable(), widgetAccentedRenderingMode('accentedDesaturated'), aspectRatio({ contentMode: 'fit' }), frame({ width, height })]} /> : null);
    const picture = (width: number, height: number) =>
      props.picture ? <Image uiImage={props.picture} modifiers={[resizable(), widgetAccentedRenderingMode('desaturated'), aspectRatio({ contentMode: 'fill' }), frame({ width, height }), clipShape('roundedRectangle', 14), opacity(tinted ? 0.55 : 1)]} /> : null;
    const label = (
      <Text modifiers={[font({ size: 10, weight: 'medium', design: 'monospaced' }), kerning(0.6), foregroundStyle(isWord ? c.label : c.brand), lineLimit(1)]}>{isWord ? 'HARD WORD' : 'LOCKWORDS'}</Text>
    );
    const meaning = (lines: number) => <Text modifiers={[font({ size: 13 }), foregroundStyle(c.muted), lineLimit(lines), minimumScaleFactor(0.8), ...wide(props.meaning)]}>{props.meaning}</Text>;
    const background = [containerBackground(c.card, 'widget'), widgetURL(props.url)];
    const fill = frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' });
    if (!medium) {
      // Small, with the word's picture: the picture on top, then the word with its plant, the meaning and the dots.
      if (isWord && props.picture) {
        return (
          <VStack alignment="leading" spacing={4} modifiers={[...background, fill]}>
            {picture(126, long ? 50 : 58)}
            {long ? wordLine(16, 16, c.text, true, 2) : wordLine(19, 16, c.text, true)}
            {meaning(1)}
            <Spacer minLength={0} />
            {dots(c.dotOn, c.dotOff, 6)}
          </VStack>
        );
      }
      // No picture (or no hard words): the text on top, Kai in the bottom right corner, a little over the edge.
      return (
        <ZStack alignment="bottomTrailing" modifiers={background}>
          <VStack alignment="leading" spacing={3} modifiers={[fill]}>
            {label}
            {long ? wordLine(17, 16, c.text, true, 2) : wordLine(isWord ? 20 : 18, 16, c.text, true)}
            {meaning(2)}
            <Spacer minLength={0} />
            {dots(c.dotOn, c.dotOff, 6)}
          </VStack>
          {kai(64, 64) ? <VStack modifiers={[offset({ x: 10, y: 10 })]}>{kai(64, 64)}</VStack> : null}
        </ZStack>
      );
    }
    // Medium: the word's picture on the left and the text beside it; with no picture, the text and Kai on the right.
    const text = (
      <VStack alignment="leading" spacing={3} modifiers={[fill]}>
        {label}
        {long ? wordLine(18, 18, c.text, true, 2) : wordLine(24, 18, c.text, true)}
        {meaning(1)}
        {isWord && props.example ? (
          <Text markdownEnabled modifiers={[font({ size: 12 }), foregroundStyle(c.text), lineLimit(2), minimumScaleFactor(0.85), ...wide(props.example)]}>
            {props.example}
          </Text>
        ) : null}
        <Spacer minLength={0} />
        {dots(c.dotOn, c.dotOff, 6)}
      </VStack>
    );
    if (isWord && props.picture) {
      return (
        <HStack alignment="top" spacing={12} modifiers={background}>
          {picture(118, 126)}
          {text}
        </HStack>
      );
    }
    return (
      <HStack alignment="bottom" spacing={8} modifiers={background}>
        {text}
        {kai(92, 100)}
      </HStack>
    );
  }
  // Lock screen, rectangular (160×72; Figma W1): the word with its plant, the meaning, five dots for the look. No Kai.
  return (
    <VStack alignment="leading" spacing={2} modifiers={[frame({ maxWidth: 10000, alignment: 'leading' }), widgetURL(props.url)]}>
      {wordLine(17, 14, null, true)}
      <Text modifiers={[font({ size: 14 }), opacity(0.82), lineLimit(1), minimumScaleFactor(0.75), ...wide(props.meaning)]}>{props.meaning}</Text>
      {dots('#ffffff', '#ffffff', 6, 0.35)}
    </VStack>
  );
};

export default createWidget<WidgetProps>('Lockwords', Lockwords, { kind: 'empty', word: 'No hard words', meaning: 'Swipe left in Review', look: 0, kai: '', url: 'lockwords://review' });
