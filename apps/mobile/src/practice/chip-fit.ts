// The end cards' word chips (Hamid, 2026-12-14): "show just about 8 words, and for the rest say '+10 words'. Never let
// the words overflow." The card measures its chips and the room under its line; this pure function says how many words
// to show. It packs the chips as flex-wrap does: left to right in rows, `gap` between chips and between rows, a row as
// tall as its tallest chip (a long word can wrap inside its chip). Right-to-left packs the same way, mirrored.
export type ChipBox = { width: number; height: number };

export function fitChips({ chips, more, area, gap, max }: { chips: readonly ChipBox[]; more: (left: number) => ChipBox; area: { width: number; height: number }; gap: number; max: number }): number {
  const n = chips.length;
  if (n === 0) return 0;
  for (let k = Math.min(max, n); k > 1; k--) {
    const boxes = k === n ? chips : [...chips.slice(0, k), more(n - k)];
    if (fits(boxes, area, gap)) return k;
  }
  return 1; // never an empty card: one word and the "+N more" chip
}

function fits(boxes: readonly ChipBox[], area: { width: number; height: number }, gap: number): boolean {
  let used = 0; // height of the rows before this one, with their gaps
  let x = 0;
  let row = 0; // height of the row being filled
  for (const b of boxes) {
    const w = Math.min(b.width, area.width);
    if (x > 0 && x + gap + w > area.width) {
      used += row + gap;
      x = w;
      row = b.height;
    } else {
      x = x > 0 ? x + gap + w : w;
      row = Math.max(row, b.height);
    }
  }
  return used + row <= area.height + 0.5;
}
