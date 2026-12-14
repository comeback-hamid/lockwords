import type { Credential } from '@/auth/login';

// In a browser Apple and Google go through Supabase's own page (src/auth/redirect.ts): no sheets here.
export async function appleCredential(): Promise<Credential | null> {
  throw Object.assign(new Error('not in a browser'), { name: 'NotReady' });
}
export async function googleCredential(): Promise<Credential | null> {
  throw Object.assign(new Error('not in a browser'), { name: 'NotReady' });
}
export async function appleCodeForDelete(): Promise<string | null> {
  return null;
}
