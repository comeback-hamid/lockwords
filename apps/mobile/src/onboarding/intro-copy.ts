// Intro card 3 (build 12 feedback, item 81): "Swipe right: less review" shows what the swipe does ("less review") in
// bold. Every translation keeps the colon (":" or the full-width "："), so the line is split at the first one: the part
// after it is the bold one. A line with no colon has no bold part.
export function boldAfterColon(line: string): [string, string] {
  const i = line.search(/[:：]/);
  if (i < 0) return [line, ''];
  const rest = line.slice(i + 1);
  const space = rest.length - rest.trimStart().length;
  return [line.slice(0, i + 1) + rest.slice(0, space), rest.slice(space)];
}
