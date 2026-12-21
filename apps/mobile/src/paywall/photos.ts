import { readPhotos } from './photos-read';

// The web: no photos in a release (nothing is sold there; photos.ios.ts says why). In development the web may show them.
export const PHOTOS = __DEV__ ? readPhotos(process.env.EXPO_PUBLIC_TESTIMONIAL_PHOTOS) : {};
