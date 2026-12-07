import type { SupabaseClient } from '@supabase/supabase-js';
import { getBackendSession, onBackendSessionChange } from './backend-session';

/** Follow both login systems; a backend account always takes priority over a guest session. */
export function bindListeningAccount(
  auth: Pick<SupabaseClient['auth'], 'getSession' | 'onAuthStateChange'>,
  onAccount: (userId: string | null) => void,
  flush: () => Promise<void>,
) {
  let active = true;
  let authRevision = 0;
  let supabaseUserId: string | null = null;
  const sync = () => {
    if (active) onAccount(getBackendSession()?.userId ?? supabaseUserId);
  };
  const flushSoon = () => {
    // Supabase callbacks must finish before another auth operation is awaited.
    setTimeout(() => { if (active) void flush(); }, 0);
  };
  const { data: { subscription } } = auth.onAuthStateChange((_event, session) => {
    ++authRevision;
    supabaseUserId = session?.user.id ?? null;
    sync();
    flushSoon();
  });
  const offBackend = onBackendSessionChange(() => { sync(); flushSoon(); });
  sync();
  const revision = authRevision;
  void auth.getSession().then(({ data: { session } }) => {
    if (!active || revision !== authRevision) return;
    supabaseUserId = session?.user.id ?? null;
    sync();
  }).catch(() => { /* A backend session can still be used when Supabase auth is unavailable. */ });
  return () => { active = false; offBackend(); subscription.unsubscribe(); };
}
