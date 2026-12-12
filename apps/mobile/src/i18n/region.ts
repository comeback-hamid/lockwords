// "en_IR" → "IR", "en_US@calendar=persian" → "US", "fa-IR" → "IR", "zh-Hant-TW" → "TW", "en" → null.
export function regionOf(locale: string | null | undefined): string | null {
  if (!locale) return null;
  const parts = locale.split('@')[0]!.split(/[-_]/).slice(1);
  return parts.find((part) => /^[A-Za-z]{2}$/.test(part))?.toUpperCase() ?? null;
}
