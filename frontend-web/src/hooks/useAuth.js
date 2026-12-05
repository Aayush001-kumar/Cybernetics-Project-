'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

const STORAGE_KEY = 'carelink_session';

export function getStoredSession() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveStoredSession(session) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearStoredSession() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(STORAGE_KEY);
}

export function useAuth({ requiredRole } = {}) {
  const router = useRouter();
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const stored = getStoredSession();
    setSession(stored);
    setReady(true);

    if (requiredRole) {
      if (!stored?.idToken) {
        router.replace('/login');
        return;
      }
      const allowed = Array.isArray(requiredRole) ? requiredRole : [requiredRole];
      if (!allowed.includes(stored?.user?.role)) {
        router.replace('/');
      }
    }
  }, [requiredRole, router]);

  const logout = useCallback(() => {
    clearStoredSession();
    setSession(null);
    router.push('/login');
  }, [router]);

  return {
    session,
    token: session?.idToken || '',
    user: session?.user || null,
    ready,
    logout,
    setSession: (next) => {
      saveStoredSession(next);
      setSession(next);
    },
  };
}
