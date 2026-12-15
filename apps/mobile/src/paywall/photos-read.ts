export type Photos = Partial<Record<string, string>>;

// {"mina":"data:image/jpeg;base64,…"}: only real picture data is taken; anything else leaves the letter.
export function readPhotos(json: string | undefined): Photos {
  if (!json) return {};
  try {
    const all = JSON.parse(json) as Record<string, unknown> | null;
    return Object.fromEntries(Object.entries(all ?? {}).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1].startsWith('data:image/jpeg;base64,')));
  } catch {
    return {};
  }
}
