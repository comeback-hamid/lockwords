import { readPhotos } from './photos-read';

// The testimonials' photos, on the iPhone only (nothing is sold elsewhere, so no other app carries them). They are real
// people and this repository is public, so the photos are NOT in it: the build scripts read them from a private folder
// on the Mac (scripts/testimonial-photos.mjs, docs/paywall.md) and pass them in here. No photo = the first letter.
export const PHOTOS = readPhotos(process.env.EXPO_PUBLIC_TESTIMONIAL_PHOTOS);
