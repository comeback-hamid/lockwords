import { supabase } from '@/auth/supabase';

// How this learner logged in, for Profile ("Saved · Apple") and for Delete account (an Apple login gets its token
// revoked). From the session on the phone: no network. null = a guest.
export type LoginKind = { way: 'apple' | 'google' | 'email'; email: string | null } | null;

export async function loginKind(): Promise<LoginKind> {
  try {
    const user = (await supabase.auth.getSession()).data.session?.user;
    if (!user || user.is_anonymous) return null;
    const providers = (user.identities ?? []).map((i) => i.provider);
    const way = providers.includes('apple') ? 'apple' : providers.includes('google') ? 'google' : 'email';
    return { way, email: user.email ?? null };
  } catch {
    return null;
  }
}
