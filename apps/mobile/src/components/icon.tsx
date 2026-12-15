import { I18nManager, Platform } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { iconPaths } from './icon-paths';

export type IconName = keyof typeof iconPaths;

// An icon is decoration: screen readers skip it. A browser has its own word for that.
const HIDDEN = Platform.OS === 'web' ? { 'aria-hidden': true } : ({ accessibilityElementsHidden: true, importantForAccessibility: 'no' } as const);

// A right-to-left Android phone puts the back arrow on the right and a row's arrow on the left: there they point the other way.
const TURNED = { transform: [{ scaleX: -1 }] };

// Octicons (Figma Icon/16 and Icon/24). Add a name in scripts/gen-icons.mjs, then `npm run icons:gen`.
export function Icon({ name, size = 16, color }: { name: IconName; size?: 16 | 24; color: string }) {
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={(name === 'back' || name === 'next') && I18nManager.isRTL ? TURNED : undefined} {...HIDDEN}>
      {iconPaths[name][size].map((d) => (
        <Path key={d} d={d} fill={color} />
      ))}
    </Svg>
  );
}
