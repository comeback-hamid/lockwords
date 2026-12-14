import type { components } from '@/api/schema';
import { Text } from '@/components/app-text';
import { useT, type TextKey, type Translate } from '@/i18n';
import { colors, type } from '@/theme/theme';

// The word info line (Hamid, 2026-12-14; docs/product.md 7.2; Figma 6154:3822, 6154:3949): one quiet line at the
// bottom of the card back, "noun · everyday · B1". The server sends codes; the words are app texts, shown in the
// app's language. The level code (A1 … C2) is never translated.
export type WordInfo = components['schemas']['WordInfo'];

// The codes this build has a text for. A code from a newer server that is not here is left out of the line.
const POS: Record<string, TextKey> = {
  noun: 'wordInfo.pos.noun',
  verb: 'wordInfo.pos.verb',
  adjective: 'wordInfo.pos.adjective',
  adverb: 'wordInfo.pos.adverb',
  phrase: 'wordInfo.pos.phrase',
  pronoun: 'wordInfo.pos.pronoun',
  preposition: 'wordInfo.pos.preposition',
  conjunction: 'wordInfo.pos.conjunction',
  determiner: 'wordInfo.pos.determiner',
  interjection: 'wordInfo.pos.interjection',
  number: 'wordInfo.pos.number',
};
const REGISTER: Record<string, TextKey> = {
  everyday: 'wordInfo.register.everyday',
  formal: 'wordInfo.register.formal',
  casual: 'wordInfo.register.casual',
  rude: 'wordInfo.register.rude',
};
const NOTE: Record<string, TextKey> = {
  irregular: 'wordInfo.note.irregular',
  uncountable: 'wordInfo.note.uncountable',
  irregular_plural: 'wordInfo.note.irregularPlural',
  uk: 'wordInfo.note.uk',
  us: 'wordInfo.note.us',
};
const LEVEL = /^[ABC][12]$/;
const MAX_PARTS = 3;
const DOT = ' · ';

const has = (map: Record<string, TextKey>, code: string | undefined): code is string => code !== undefined && Object.hasOwn(map, code);

// The parts of the line, in order: part of speech · register · level. At most three. A special fact (irregular,
// uncountable, UK…) takes the place of the register, never a fourth part; "rude" stays, because a learner must know
// it before they use the word. The server already sends it this way; the app keeps the rule for any server.
export function infoParts(info: WordInfo | null | undefined, t: Translate): string[] {
  if (!info) return [];
  const parts: string[] = [];
  if (has(POS, info.pos)) parts.push(t(POS[info.pos]!));
  const rude = info.register === 'rude';
  if (has(NOTE, info.note) && !rude) parts.push(t(NOTE[info.note]!));
  else if (has(REGISTER, info.register)) parts.push(t(REGISTER[info.register]!));
  if (info.level && LEVEL.test(info.level)) parts.push(info.level);
  return parts.slice(0, MAX_PARTS);
}

// Plain gray text, one line, not a button. Nothing at all for a word with no info (an older word).
export function WordInfoLine({ info }: { info: WordInfo | null | undefined }) {
  const t = useT();
  const parts = infoParts(info, t);
  if (parts.length === 0) return null;
  return (
    <Text testID="word-info" numberOfLines={1} style={[type.caption, { color: colors.muted, flex: 1 }]}>
      {parts.join(DOT)}
    </Text>
  );
}
