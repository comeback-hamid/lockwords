// Figma O0d: "Swipe right: Got it, less review." shows its lead ("Swipe right:") in bold. Every translation keeps the
// colon (":" or the full-width "："), so the line is split at the first one. A line with no colon has no bold part.
export function boldLead(line: string): [string, string] {
  const i = line.search(/[:：]/);
  return i < 0 ? ['', line] : [line.slice(0, i + 1), line.slice(i + 1)];
}
