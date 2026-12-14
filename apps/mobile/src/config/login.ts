// Log in settings (docs/product.md 8). Public values: they ship inside every copy of the app.
export const GOOGLE = {
  // Google Cloud project lockwords-515012, Google Auth Platform → Clients.
  webClientId: '86814685767-i9sp0ttv8s10nf09umbrk3qavgub6a2o.apps.googleusercontent.com',
  iosClientId: '86814685767-ar3uemc68v0ee41ffnkghn98hlgdbujo.apps.googleusercontent.com',
};

// Which way runs how on each platform. iPhone: Apple's and Google's own sheets. Android: Google's sheet, Apple through
// Supabase's page in an in-app browser. Web: both through Supabase's page.
// `appleOutsideIphone`: Apple on Android and the web needs an Apple Services ID and its key in Supabase (Hamid,
// docs/tech-debt.md). Until then the button says "Not ready yet" there.
export const loginSetup = {
  appleOutsideIphone: false,
};

// How long we wait for Google before we say it cannot be reached (Iran without a VPN; openspec login).
export const GOOGLE_WAIT_MS = 10_000;
