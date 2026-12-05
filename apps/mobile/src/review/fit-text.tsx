import { useState } from 'react';
import type { StyleProp, TextLayoutEvent, TextStyle } from 'react-native';

import { LangText } from '@/components/lang-text';

// Round 3, part F (docs/v2/round-3.md): a quick check's question and options are always shown in full. A text that
// does not fit gets one type step smaller, then at most a second one (theme sizes only: `steps` holds the three).
// If it still does not fit, it takes more lines: never cut, never smaller than two steps.
// "Fits" = at most `maxLines` lines, and (when `maxHeight` is given) no taller than that.
export type Steps = readonly [TextStyle, TextStyle, TextStyle];

// The step to try next, after a layout at `step` gave `lines` lines that are `height` tall. Pure, for tests.
export function nextStep(step: number, lines: number, height: number, maxLines: number, maxHeight?: number): number {
  const fits = lines <= maxLines && (maxHeight === undefined || height <= maxHeight + 0.5);
  return fits || step >= 2 ? step : step + 1;
}

type Props = { text: string; steps: Steps; maxLines: number; maxHeight?: number; style?: StyleProp<TextStyle>; testID?: string };

export function FitText({ text, steps, maxLines, maxHeight, style, testID }: Props) {
  // The step is kept per text, so a new text (the next check) starts at full size again.
  const [fit, setFit] = useState({ text, step: 0 });
  const step = fit.text === text ? fit.step : 0;
  const size = steps[step]!;
  const onTextLayout = (e: TextLayoutEvent) => {
    const { lines } = e.nativeEvent;
    const height = lines.reduce((sum, l) => sum + l.height, 0);
    const next = nextStep(step, lines.length, height, maxLines, maxHeight);
    if (next !== step) setFit({ text, step: next });
  };
  return (
    <LangText testID={testID} onTextLayout={onTextLayout} style={[size, style]}>
      {text}
    </LangText>
  );
}
