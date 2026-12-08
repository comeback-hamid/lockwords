import sharp from 'sharp';

// AI task: the pictures of a deck. One image call draws every word of the deck as a grid on ONE sheet (Hamid, 2026-11-23:
// cheaper and faster than one call per card); the server then cuts the sheet into one picture per card (decks/cut-sheet.ts).
// Tried against the real API on 2026-11-23: 10 pictures in 21 s, 30 pictures in 28 s, the grid was exact both times.

export type PictureItem = { word: string; translation: string; pictureHint?: string | null };
export type Grid = { cols: number; rows: number };
export type SheetMaker = { sheet(items: PictureItem[], grid: Grid): Promise<Buffer> };

// A landscape sheet: the widest size the image API has.
export const SHEET = { width: 1536, height: 1024 } as const;
// One sheet holds a whole deck (the biggest deck has 30 words): decided by Hamid on 2026-11-23, for the cost. A lower
// number means more, smaller sheets made at the same time: sharper pictures and progress in steps, for more money.
// Hamid, 2026-12-05: at most 4 words a sheet (2 × 2), for sharper pictures. With 30 on a sheet a card picture was
// about 256 × 205 pixels, stretched about 4 times on a phone; with 4 it is about 640 × 512. A 30-word deck is now 8
// sheets, all drawn at the same time (decks/pictures.ts), so it takes about as long as one sheet; it costs about 8 times
// as much. The bigger grids stay for deck pictures (plan/own-pictures.ts draws up to 20 small deck pictures a sheet).
export const MAX_PER_SHEET = 4;
const GRIDS: Grid[] = [{ cols: 2, rows: 2 }, { cols: 4, rows: 3 }, { cols: 5, rows: 4 }, { cols: 6, rows: 5 }];

// One word alone (a single word kept in a "Random Words N" deck): no sheet, one small square image. The smallest size
// and the lowest quality the image API has. Tried against the real API on 2026-11-25: 13 s, the same look as a deck picture.
export const SINGLE: Grid = { cols: 1, rows: 1 };
export const SINGLE_SIZE = 1024;
const isSingle = (items: PictureItem[], grid: Grid) => items.length === 1 && grid.cols === 1 && grid.rows === 1;

export function gridFor(n: number): Grid {
  return GRIDS.find((g) => g.cols * g.rows >= n) ?? GRIDS.at(-1)!;
}

// How many items go on each sheet. Sheets are as even as they can be.
export function sheetSizes(n: number, max = MAX_PER_SHEET): number[] {
  const sheets = Math.max(1, Math.ceil(n / max));
  return Array.from({ length: sheets }, (_, i) => Math.floor(n / sheets) + (i < n % sheets ? 1 : 0));
}

// docs/design/ILLUSTRATION-STYLE.md, word for word (a test compares them). The V3 "paper garden" look since 2026-12-08
// (Figma r8NCAP58oDg6gIE0vaaFjl: soft gouache and cut-paper pictures, forest green, terracotta, ochre). Before: "Fresh
// accents" (2026-12-05, white doodles with bright accents). The background stays #fbf7ee so the app's picture box
// (colors.pictureBackground) still matches; the V3 look work may move both to the Figma paper colour together.
export const PICTURE_BACKGROUND = '#fbf7ee';
export const ILLUSTRATION_STYLE =
  'Soft hand-drawn storybook illustration in the V3 "paper garden" look: like gouache and cut paper on warm paper, with a light paper grain. Thin, slightly uneven dark brown outlines (#3a2e24) on the main shapes, gentle and rounded; simple rounded shapes. Soft matte fills with a fine grainy texture and only a very gentle darker tone on one side; no hard shadows, no shine. Warm paper background (#fbf7ee), with at most a soft cream ground patch (#f4eddc) under the object. A calm, earthy palette: forest green (#3f7d3a) and deep green (#24512a) for main objects, leaf green (#7bb661) for plants, terracotta (#c2532d) for warm accents, ochre (#e9b83a) and butter yellow (#f6e3ad) for highlights, cream (#fffdf7) and warm brown for paper, wood, bread and hair; sky blue (#9cc8dc) only for water and sky. 2–4 short ochre dash strokes may radiate around the key object. Simple friendly people: round faces, closed happy eyes or small dot eyes, rosy cheeks, dark brown hair, clothes in forest green, terracotta or ochre. Props drawn with the same soft line. No text of any kind: no letters, no numbers, no signs, no labels; a phone, laptop or other screen is blank or shows one simple icon, never an error, warning or loading screen. Generous empty space, uncluttered, centered composition. Warm, calm and cozy. Avoid: photorealism, 3D renders, glossy or plastic look, neon or bright saturated colours, pure black outlines, thick cartoon outlines, flat vector clip art, strong gradients, hard shadows, busy backgrounds, anime.';

// Who is in a picture (round 3 part I, Hamid 2026-12-05: "use fewer humans, so the deck and card pictures look
// different from each other"). People only when the item is about people; everything else without them.
export const PEOPLE_RULE =
  'People: most pictures have no people at all. Show a person only when the item is about people and cannot be shown without one: two people talking, a job, or a feeling shown on a face. Every other item (food, shops, money, travel, transport, places, home, things, hobbies, sport, health, routines, plans, time, work tasks, technology, weather, nature) shows objects, places, animals, nature, symbols or a scene with no people in it: no people, no faces, no hands.';

// Every picture is drawn whole (bug of 2026-12-07: a sunrise whose hills ended in a flat, straight edge, and sleeves
// and bodies cut off by a straight line, looked cut off on the card).
export const WHOLE_RULE =
  'Draw every picture whole, with nothing cut off: whole objects, whole animals, whole people from head to feet, or a hand that ends in a rounded wrist. Ground, hills, grass, water and roads end in soft rounded shapes inside the picture: never a straight cut edge, never a flat bottom line, never a rectangle or a strip that looks cut out of a bigger scene.';

// No text in a picture (bug of 2026-12-08: pictures said "HOTEL" and "TAXI", and a phone showed "Something went wrong /
// Try again", which on a card looked like a real app error). Hamid's "error card".
export const NO_TEXT_RULE =
  'No text anywhere in any picture: no letters, no numbers, no words, no signs, no labels, no price tags, no logos. Shops, hotels, taxis and buildings have no sign with words. A phone, laptop, TV or any other screen shows a blank screen or one simple icon (a heart, a sun, a check mark), never an error, warning or loading screen and never a message.';

// What to draw for one card: the picture idea the word maker wrote, or the word with its translation.
const subject = (i: PictureItem) => (i.pictureHint?.trim() || `${i.word} (${i.translation})`).replace(/\s+/g, ' ').slice(0, 160);

export function sheetPrompt(items: PictureItem[], grid: Grid): string {
  const empty = grid.cols * grid.rows - items.length;
  return [
    `A sheet of ${items.length} separate small pictures laid out as an exact grid of ${grid.cols} columns and ${grid.rows} rows on one plain warm off-white (${PICTURE_BACKGROUND}) background.`,
    'Every cell has the same size. Each picture is small and simple: it sits in the middle of its own cell and fills about two thirds of it, so there is a wide empty band between neighbours. No picture touches or crosses into another cell.',
    WHOLE_RULE,
    NO_TEXT_RULE,
    'No grid lines, no borders, no frames, no numbers, no letters, no words anywhere.',
    `Fill the cells left to right, top to bottom, in this order: ${items.map((item, n) => `${n + 1}. ${subject(item)}`).join(' ')}`,
    ...(empty > 0 ? [`The last ${empty} cell${empty > 1 ? 's' : ''} stay empty.`] : []),
    `Each picture shows the meaning of its item so a language learner remembers the word: one object or one simple scene. ${PEOPLE_RULE} Colours: warm paper cream, forest green and terracotta, with ochre and butter yellow highlights; sky blue only for water and sky. Style: ${ILLUSTRATION_STYLE}`,
  ].join(' ');
}

export function singlePrompt(item: PictureItem): string {
  return [
    `One small, simple picture on a plain warm off-white (${PICTURE_BACKGROUND}) background: ${subject(item)}.`,
    'The picture sits in the middle and fills about two thirds of the image, with a wide empty band around it.',
    WHOLE_RULE,
    NO_TEXT_RULE,
    'No borders, no frames, no numbers, no letters, no words anywhere.',
    `It shows the meaning so a language learner remembers the word: one object or one simple scene. ${PEOPLE_RULE} Colours: warm paper cream, forest green and terracotta, with ochre and butter yellow highlights; sky blue only for water and sky. Style: ${ILLUSTRATION_STYLE}`,
  ].join(' ');
}

export const IMAGE_MODEL = 'gpt-image-2.5-sunburst';
const IMAGE_TIMEOUT_MS = 90_000;
type Fetch = typeof fetch;

// The real image model (OpenAI Images API). Used only when OPENAI_API_KEY is set; tests pass a fake fetch.
export function openaiSheetMaker(apiKey: string, fetchFn: Fetch = fetch, model = IMAGE_MODEL): SheetMaker {
  return {
    async sheet(items, grid) {
      const res = await fetchFn('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isSingle(items, grid)
            ? { model, prompt: singlePrompt(items[0]!), n: 1, size: `${SINGLE_SIZE}x${SINGLE_SIZE}`, quality: 'low' }
            : { model, prompt: sheetPrompt(items, grid), n: 1, size: `${SHEET.width}x${SHEET.height}`, quality: 'medium' },
        ),
        signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`image model answered ${res.status}`);
      const body = (await res.json()) as { data?: { b64_json?: string }[] };
      const b64 = body.data?.[0]?.b64_json;
      if (!b64) throw new Error('image model sent no picture');
      return Buffer.from(b64, 'base64');
    },
  };
}

// Stands in for the image model in tests and in local runs with no OPENAI_API_KEY: one plain shape per cell.
// `delayMs` lets a local run show the wait. A function is read at each call (a test run changes it: `routes/dev-pictures.ts`).
const SHAPES = [
  (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#aceebb" stroke="#1f2328" stroke-width="6"/>`,
  (x: number, y: number, r: number) => `<rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" rx="18" fill="#e6e9ec" stroke="#1f2328" stroke-width="6"/>`,
  (x: number, y: number, r: number) => `<path d="M${x} ${y - r} L${x + r} ${y + r} L${x - r} ${y + r} Z" fill="#4ac26b" stroke="#1f2328" stroke-width="6" stroke-linejoin="round"/>`,
];
export function fixtureSheetMaker(delayMs: number | (() => number) = 0): SheetMaker {
  return {
    async sheet(items, grid) {
      const wait = typeof delayMs === 'function' ? delayMs() : delayMs;
      if (wait) await new Promise((r) => setTimeout(r, wait));
      const size = isSingle(items, grid) ? { width: SINGLE_SIZE, height: SINGLE_SIZE } : SHEET;
      const w = size.width / grid.cols, h = size.height / grid.rows;
      const cells = items.map((_, i) => SHAPES[i % SHAPES.length]!((i % grid.cols) * w + w / 2, Math.floor(i / grid.cols) * h + h / 2, Math.min(w, h) / 4)).join('');
      return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}"><rect width="100%" height="100%" fill="${PICTURE_BACKGROUND}"/>${cells}</svg>`)).png().toBuffer();
    },
  };
}
