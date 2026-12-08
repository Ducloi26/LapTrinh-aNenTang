import { requireSupabase } from '@/services/supabase';

export interface AuthResult {
  accessToken: string;
  name: string;
}

export async function signIn(
  email: string,
  password: string
): Promise<AuthResult> {
  const { data, error } = await requireSupabase().auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error) throw error;
  if (!data.session) throw new Error('Không tạo được phiên đăng nhập.');

  return {
    accessToken: data.session.access_token,
    name:
      String(data.user.user_metadata?.name ?? '').trim() ||
      data.user.email ||
      'Bạn',
  };
}

export async function signUp(
  name: string,
  email: string,
  password: string
): Promise<AuthResult | null> {
  const { data, error } = await requireSupabase().auth.signUp({
    email: email.trim(),
    password,
    options: { data: { name: name.trim() } },
  });

  if (error) throw error;
  if (!data.session) return null;

  return {
    accessToken: data.session.access_token,
    name:
      String(data.user?.user_metadata?.name ?? '').trim() ||
      data.user?.email ||
      name.trim(),
  };
}

export async function signOut(): Promise<void> {
  const { error } = await requireSupabase().auth.signOut();
  if (error) throw error;
}
