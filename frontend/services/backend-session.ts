interface BackendUser {
  id: string;
  displayName?: string;
  role?: string;
}

const listeners = new Set<() => void>();

export function notifyBackendSessionChange() {
  listeners.forEach(listener => listener());
}

function readBackendSession(): { token: string; user: BackendUser } | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const token = localStorage.getItem('moodflow_token');
    const user = JSON.parse(localStorage.getItem('moodflow_user') || 'null');
    return token && typeof user?.id === 'string' && user.id.trim() ? { token, user } : null;
  } catch { return null; }
}

/** Cached identity is for routing only; the server verifies the token on every write. */
export function getBackendSession(): { token: string; userId: string } | null {
  const session = readBackendSession();
  return session ? { token: session.token, userId: session.user.id } : null;
}

export function getBackendProfile() {
  const user = readBackendSession()?.user;
  return user ? {
    userId: user.id,
    userName: user.displayName || 'Người nghe',
    userRole: user.role === 'admin' ? 'admin' as const : 'user' as const,
  } : null;
}

export function saveBackendSession(token: string, user: BackendUser) {
  if (typeof token !== 'string' || !token.trim() || typeof user?.id !== 'string' || !user.id.trim()) {
    throw new Error('Máy chủ chưa trả đủ thông tin đăng nhập.');
  }
  if (typeof localStorage === 'undefined') throw new Error('Thiết bị chưa hỗ trợ lưu phiên đăng nhập backend.');
  localStorage.setItem('moodflow_user', JSON.stringify(user));
  localStorage.setItem('moodflow_token', token);
  notifyBackendSessionChange();
}

export function clearBackendSession() {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem('moodflow_token');
    localStorage.removeItem('moodflow_user');
  }
  notifyBackendSessionChange();
}

/** The browser's storage event only fires in other tabs; notify this tab explicitly too. */
export function onBackendSessionChange(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === 'moodflow_user' || event.key === 'moodflow_token') listener();
  };
  if (typeof window !== 'undefined') window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
  };
}
