import { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/app-text';
import { tell } from '@/platform/dialog';

import type { LanguageCheck } from '@/api/client';
import { api } from '@/auth/boot';
import { Icon } from '@/components/icon';
import { CodeBadge, OptionBox } from '@/components/option-box';
import { QuestionScreen } from '@/components/question-screen';
import { TextField } from '@/components/text-field';
import { useLanguage, useT } from '@/i18n';
import { languageNameIn } from '@/i18n/language-names';
import { colors, layout, radius, sheetShadow, space, type } from '@/theme/theme';

import { LANGUAGES } from './languages';
import type { LanguageChoice } from './store';

type Props = {
  title: string;
  step: number; // the n in "n/10"
  back: boolean;
  initial: LanguageChoice | null;
  // A line that blocks this choice (O1c: the language being learned), or null.
  blocked?(choice: LanguageChoice): string | null;
  onContinue(choice: LanguageChoice): void;
  link?: { label: string; onPress(): void }; // O1: "I already have an account" under Continue (Figma 6062:10232)
};

// A checked language: a listed one keeps its code; any other keeps only the server's English name.
const toChoice = (l: NonNullable<LanguageCheck['language']>): LanguageChoice => (l.listed ? { code: l.code, name: l.name } : { code: null, name: l.name });

// O1 "I'm learning", O1b (Other text box) and O1c "I speak" are the same screen. A typed language is checked by the server.
export function LanguageScreen({ title, step, back, initial, blocked, onContinue, link }: Props) {
  const t = useT();
  const app = useLanguage();
  // Names in the app's language; the choice itself keeps the English name the server reads.
  const nameOf = (l: LanguageChoice) => languageNameIn(l.code ?? l.name, app);
  const [picked, setPicked] = useState<string | null>(initial ? (initial.code ?? 'other') : null);
  const [other, setOther] = useState(initial && !initial.code ? initial.name : '');
  const [checking, setChecking] = useState(false);
  const [suggestion, setSuggestion] = useState<LanguageChoice | null>(null);
  const [blockLine, setBlockLine] = useState<string | null>(null);

  const listed = LANGUAGES.find((l) => l.code === picked);
  const typed = picked === 'other' ? other.trim() : '';
  const line = listed ? (blocked?.(listed) ?? null) : blockLine;

  const pick = (value: string) => {
    setPicked(value);
    setSuggestion(null);
    setBlockLine(null);
  };
  const edit = (text: string) => {
    setOther(text);
    setSuggestion(null);
    setBlockLine(null);
  };
  // Goes on unless the choice is blocked; a blocked one shows its line.
  const finish = (choice: LanguageChoice) => {
    const stop = blocked?.(choice) ?? null;
    setSuggestion(null);
    if (stop) setBlockLine(stop);
    else onContinue(choice);
  };

  async function check() {
    setChecking(true);
    let answer: LanguageCheck | null = null;
    try {
      answer = await api.checkLanguage(typed);
    } catch {
      // No network or AI: never stop onboarding. Keep the text as typed.
    }
    setChecking(false);
    if (!answer) return finish({ code: null, name: typed });
    if (answer.result === 'unknown' || !answer.language) return tell(t('onboarding.language.notRecognisedTitle'), t('onboarding.language.notRecognised'));
    if (answer.result === 'suggestion') {
      // The box sits under the text field: close the keyboard so it can be seen.
      Keyboard.dismiss();
      return setSuggestion(toChoice(answer.language));
    }
    finish(toChoice(answer.language));
  }

  const ready = listed ? !line : typed.length > 0;
  const onPress = () => {
    if (listed) finish(listed);
    else if (typed) void check();
  };

  return (
    <QuestionScreen
      step={step}
      back={back}
      title={title}
      message={line ?? undefined}
      link={link}
      button={{ label: checking ? t('onboarding.language.checking') : t('common.continue'), disabled: !ready || checking, onPress }}>
      <View style={{ gap: space[8] }}>
        <OptionBox
          value={picked}
          onChange={pick}
          options={[
            ...LANGUAGES.map((l) => ({ value: l.code, label: languageNameIn(l.code, app, true), leading: (selected: boolean) => <CodeBadge code={l.code} selected={selected} /> })),
            { value: 'other', label: t('common.other'), leading: (selected: boolean) => <Icon name="pencil" color={selected ? colors.greenText : colors.text2} /> },
          ]}
        />
        {picked === 'other' ? <TextField label={title} accessibilityLabel={t('onboarding.language.name')} value={other} onChangeText={edit} /> : null}
        {suggestion ? (
          <View style={styles.suggestion}>
            <Text style={[type.bodyStrong, styles.suggestionText]}>{t('onboarding.language.didYouMean', { language: nameOf(suggestion) })}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('onboarding.language.yes', { language: nameOf(suggestion) })} onPress={() => finish(suggestion)} style={styles.yes}>
              <Text style={[type.button, styles.yesText]}>{t('onboarding.language.yes', { language: nameOf(suggestion) })}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </QuestionScreen>
  );
}

const styles = StyleSheet.create({
  suggestion: { gap: space[12], padding: space[16], borderRadius: radius.control, backgroundColor: colors.greenBg },
  suggestionText: { color: colors.greenText },
  // Figma Button/Secondary (O1b 6062:10410): not a second primary button, a white raised control with dark text.
  yes: { height: layout.minTapTarget, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control, backgroundColor: colors.surface, ...sheetShadow },
  yesText: { color: colors.text },
});
