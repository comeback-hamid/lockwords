import { readPhotos } from './photos-read';

// Android and the web: no photos in a release (photos.ios.ts says why). In development the web may show them.
export const PHOTOS = __DEV__ ? readPhotos(process.env.EXPO_PUBLIC_TESTIMONIAL_PHOTOS) : {};
