import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { authClient, useSessionSafe } from '../lib/authClient';
import { AuthContext } from './AuthContext';
import type { AuthSession } from './AuthContext';

export function AuthProvider({ children }: { children: ReactNode }) {
  const { data, isPending } = useSessionSafe();
  const queryClient = useQueryClient();
  const wasSignedIn = useRef(false);

  // Memoised so the sign-out effect below doesn't re-run on every render.
  const session: AuthSession | null = useMemo(
    () =>
      data?.user
        ? {
            user: {
              id: data.user.id,
              email: data.user.email,
              name: data.user.name,
              image: data.user.image,
            },
          }
        : null,
    [data?.user],
  );

  useEffect(() => {
    if (session) {
      wasSignedIn.current = true;
      return;
    }
    // Drop the previous user's cached data on sign-out so the next login starts
    // from a clean slate (prevents stale role/tenant context).
    if (wasSignedIn.current) {
      wasSignedIn.current = false;
      queryClient.clear();
    }
  }, [session, queryClient]);

  const signOut = useCallback(async () => {
    await authClient.signOut();
    queryClient.clear();
  }, [queryClient]);

  return (
    <AuthContext.Provider
      value={{ session, user: session?.user ?? null, isLoading: isPending, signOut }}
    >
      {children}
    </AuthContext.Provider>
  );
}
