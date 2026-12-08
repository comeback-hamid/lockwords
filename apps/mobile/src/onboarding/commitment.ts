import * as SecureStore from '@/platform/key-store';

// The commitment after the first round (Figma O14b, docs/product.md 7.0): a goal of 5, 10 or 15 days in a row.
// It is asked once, in onboarding only, and kept on the phone ('none' = "Not now"). The server has no field for it yet.
export const COMMIT_KEY = 'lockwords.commitment'; // listed in SECURE_KEYS, so a fresh install and Delete account clear it
export const COMMIT_DAYS = [5, 10, 15] as const;
export type CommitDays = (typeof COMMIT_DAYS)[number];

export async function commitAsked(): Promise<boolean> {
  return (await SecureStore.getItemAsync(COMMIT_KEY)) !== null;
}

export async function saveCommitment(days: CommitDays | null): Promise<void> {
  await SecureStore.setItemAsync(COMMIT_KEY, days === null ? 'none' : String(days));
}
