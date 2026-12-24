import { readPhotos } from './photos-read';

// Android sells Pro too (paywall-android), so its app carries the photos like the iPhone (photos.ios.ts says how).
export const PHOTOS = readPhotos(process.env.EXPO_PUBLIC_TESTIMONIAL_PHOTOS);
