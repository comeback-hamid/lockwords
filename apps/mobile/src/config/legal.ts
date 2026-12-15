import { Linking } from 'react-native';

// The public legal pages (site/). Apple asks for the privacy policy inside the app too (review rule 5.1.1(i)).
export const PRIVACY_URL = 'https://lockwords.io/privacy';
export const TERMS_URL = 'https://lockwords.io/terms';

// A phone with no browser, or one that refuses: nothing happens, the app goes on.
export const openPage = (url: string) => void Linking.openURL(url).catch(() => {});
