import { Pressable, StyleSheet } from 'react-native';

import { Text } from '@/components/app-text';
import { tap } from '@/feel/haptics';
import { colors, layout, radius, type } from '@/theme/theme';

type Props = { label: string; onPress(): void; disabled?: boolean; testID?: string };

// Figma Button/Primary (V3 Paper/Button): 56 tall, green, with a hard 3 pt dark green edge at the bottom. One per screen.
// A press gives a light tap (off with the Sounds and vibration switch).
export function ButtonPrimary({ label, onPress, disabled = false, testID }: Props) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        tap('light'); // build 12 (item 90): every main button answers the finger with a light tap
        onPress();
      }}
      style={({ pressed }) => [styles.primary, pressed && styles.pressed, disabled && styles.disabled]}>
      <Text style={[type.button, styles.primaryLabel]}>{label}</Text>
    </Pressable>
  );
}

// Figma V3 text link ("I already have an account", "I don't know any of these", "Show my result"): green
// Paper/Small strong text, no underline, a 44 tall hit area.
export function TextLink({ label, onPress }: Omit<Props, 'disabled'>) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.link} hitSlop={4}>
      <Text style={[type.smallStrong, styles.linkLabel]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  primary: {
    height: layout.buttonHeight,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderBottomWidth: 3,
    borderBottomColor: colors.buttonLift,
    backgroundColor: colors.button,
  },
  pressed: { backgroundColor: colors.buttonPressed },
  disabled: { opacity: 0.4 },
  primaryLabel: { color: colors.white },
  link: { height: layout.minTapTarget, alignItems: 'center', justifyContent: 'center' },
  linkLabel: { color: colors.button },
});
