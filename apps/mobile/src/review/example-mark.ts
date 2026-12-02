// Which part of the example is colored on the card back: the text as the example writes it.
// A phrase ("user experience", "follow up") is colored whole when the example has it, also with another
// capital letter ("Hello, I am Sara." for "hello"). Only when it is not there do we drop the first part
// (an article: "la cuenta" → "cuenta").
export function exampleMark(word: string, example: string): string {
  const at = example.toLowerCase().indexOf(word.toLowerCase());
  if (at >= 0 && word.length > 0) return example.slice(at, at + word.length);
  return word.replace(/^\S+\s+/, '');
}
