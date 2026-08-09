import { supabase } from './supabase';
import type { Profile } from './supabase';


// ─── Sign In ──────────────────────────────────────────────────────────────────

export async function signIn(email: string, password: string): Promise<{ profile: Profile; token: string }> {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);

  const userId = data.user.id;
  const token = data.session.access_token;

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();

  if (profileError || !profile) {
    throw new Error('Profile not found. Please contact your administrator.');
  }

  return { profile: profile as Profile, token };
}

// ─── Sign Up ──────────────────────────────────────────────────────────────────

export async function signUp(email: string, password: string, fullName: string): Promise<{ profile: Profile; token: string }> {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } },
  });

  if (error) throw new Error(error.message);
  if (!data.user) throw new Error('Sign up failed. Please try again.');

  const userId = data.user.id;
  const token = data.session?.access_token ?? '';

  // Wait briefly for the DB trigger to create the profile
  await new Promise((resolve) => setTimeout(resolve, 1500));

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();

  if (profileError || !profile) {
    throw new Error('Profile creation failed. Please try again.');
  }

  return { profile: profile as Profile, token };
}

// ─── Sign Out ─────────────────────────────────────────────────────────────────

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(error.message);
}

// ─── Restore Session ──────────────────────────────────────────────────────────

export async function restoreSession(): Promise<Profile | null> {
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) return null;

  const userId = sessionData.session.user.id;

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();

  return profile ? (profile as Profile) : null;
}
