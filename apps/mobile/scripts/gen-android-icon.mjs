// Writes Android's launcher icon (iOS and the web get theirs from scripts/gen-app-icon.mjs). Run: npm run android-icon:gen
// 1. The launcher icon: the app icon's two word cards (a dark card on top of a green one, Hamid's sketch, 2026-11-25),
//    as an "adaptive icon": a see-through front picture over the paper background (app.json, adaptiveIcon). Android cuts
//    the icon to its own shape (circle, squircle…), so the cards stay inside the middle 61 % of the picture.
// 2. The themed icon (Android 13+): the same cards in one color, the system tints them.
// The splash pictures (with the V3 Kai) come from scripts/gen-splash.mjs.
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';

const SIZE = 1024;
const INK = '#2a2a22'; // ink.primary (V3)
const LEAF = '#7bb661'; // green.leaf (V3)

// The two cards, with the measures of scripts/gen-app-icon.mjs made smaller to fit the safe zone:
// the pair is 480 px wide (690 px in the iOS icon), so its rounded corners stay inside a circle of 61 %.
const K = 480 / 690;
const CARD = 480 * K; // one card's side
const STEP = 210 * K; // how far the green card sits down and to the right of the dark one
const RADIUS = 110 * K;
const START = (SIZE - CARD - STEP) / 2;
const card = (at, fill, opacity = 1) => `<rect x="${at}" y="${at}" width="${CARD}" height="${CARD}" rx="${RADIUS}" fill="${fill}" fill-opacity="${opacity}"/>`;
const picture = (inside) => `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">${inside}</svg>`;
const write = async (name, inside) => writeFileSync(new URL(`../assets/images/${name}`, import.meta.url), await sharp(Buffer.from(picture(inside))).png().toBuffer());
await write('android-icon-foreground.png', card(START + STEP, LEAF) + card(START, INK));
// One color: the card behind is half as strong, so the two cards still read as two.
await write('android-icon-monochrome.png', card(START + STEP, '#000000', 0.5) + card(START, '#000000'));
console.log('wrote the Android icon (two cards: foreground and monochrome)');
