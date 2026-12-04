// Round 2 (docs/v2/round-2.md, part 3): "Give me an example" is always new. An example Kai gives in Make a sentence or
// in an answer about a word is never the example on the back of the card and never one Kai gave for that word before.
// The route gives the model the list to stay away from (`avoid`), checks the answer here, and asks again when it repeats.

// What two sentences are compared by: their words, without case, marks, emoji and the ** / * of bold.
const words = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
const SAME = 0.8; // share of words two sentences have in common from which they count as the same example

// 0 = nothing in common, 1 = the same words.
export function likeness(a: string, b: string): number {
  const x = new Set(words(a)), y = new Set(words(b));
  if (!x.size || !y.size) return 0;
  const both = [...x].filter((w) => y.has(w)).length;
  return both / (x.size + y.size - both);
}
export const sameExample = (a: string, b: string) => likeness(a, b) >= SAME;

type Answer = { lines: string[]; examples?: string[] | null };
// How close an answer comes to an example it must not repeat: 1 when one of them is named in `examples`, or stands
// word for word inside Kai's lines (a model can forget to name it).
function closest(answer: Answer, avoid: string[]): number {
  const said = ` ${words(answer.lines.join(' ')).join(' ')} `;
  let worst = 0;
  for (const old of avoid) {
    const plain = words(old).join(' ');
    if (plain && said.includes(` ${plain} `)) return 1;
    for (const example of answer.examples ?? []) worst = Math.max(worst, likeness(example, old));
  }
  return worst;
}
export const repeats = (answer: Answer, avoid: string[]) => closest(answer, avoid) >= SAME;

export const RE_ASKS = 2;
// Asks, and asks again (at most twice) while the answer repeats an old example. The first new answer is sent. When
// every try repeats, the one least like the old examples is sent: the learner never gets an error for this.
export async function askNew<T extends Answer>(ask: () => Promise<T>, avoid: string[]): Promise<T> {
  let best: { answer: T; score: number } | null = null;
  for (let attempt = 0; attempt <= RE_ASKS; attempt++) {
    let answer: T;
    try {
      answer = await ask();
    } catch (error) {
      if (!best) throw error; // the first call failed: the route says so, as before
      break;
    }
    const score = closest(answer, avoid);
    if (score < SAME) return answer;
    if (!best || score < best.score) best = { answer, score };
  }
  return best!.answer;
}

// The examples of an answer worth keeping: named by the model, not empty, each once.
export function namedExamples(answer: Answer): string[] {
  const out: string[] = [];
  for (const example of answer.examples ?? []) {
    const text = example.replaceAll('*', '').trim().slice(0, 300);
    if (words(text).length >= 2 && !out.some((kept) => sameExample(kept, text))) out.push(text);
  }
  return out;
}

// "Example" in the languages the app is in (and a few more). The stand-in asker reads it too.
export const EXAMPLE_WORD = /example|مثال|نمونه|ejemplo|exemple|exemplo|esempio|beispiel|örnek|пример|приклад|例|예문|예시|उदाहरण|contoh|ví dụ|przykład|ตัวอย่าง|উদাহরণ/i;
const ASK_WORDS = 8; // a longer text is a sentence, not an ask

// In Make a sentence: is the typed text an ask for an example ("another example", "یک مثال دیگر"), not a try at a
// sentence? Short, says "example", and does not use the card's word. Such a text is never judged: Kai gives a new
// example. Asks this misses (other wordings, other languages) are left to the judge, which is told the same rule.
export function asksForExample(text: string, word: string): boolean {
  const said = text.normalize('NFKC').toLowerCase();
  const bare = word.normalize('NFKC').toLowerCase().replaceAll('*', '').trim();
  if (!EXAMPLE_WORD.test(said) || EXAMPLE_WORD.test(bare)) return false;
  if (bare && said.includes(bare)) return false;
  return words(said).length <= ASK_WORDS;
}
