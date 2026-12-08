// The learner's name in every Kai prompt (bug of 2026-12-07: learning Arabic, Kai wrote "يا حامد" for "Hamid"; his
// name is حمید). A name in Latin letters can stand for more than one name in another script, so Kai never guesses:
// it writes the name exactly as the learner typed it, also inside a line in another alphabet.
export function nameRule(name: string | null | undefined): string {
  const n = name?.trim();
  if (!n) return '';
  return `The learner's name is "${n}". Write it exactly as the learner typed it, letter for letter, in every line and every translation, also in a line written in another script. Never spell or translate it into another alphabet (a name in Latin letters can stand for different names in Arabic or Persian script).`;
}
