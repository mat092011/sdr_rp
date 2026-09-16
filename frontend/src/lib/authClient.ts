import { createAuthClient } from 'better-auth/react';
import { emailOTPClient, magicLinkClient } from 'better-auth/client/plugins';

const GATEWAY_URL = import.meta.env.VITE_GATEWAY_URL as string;
if (!GATEWAY_URL) throw new Error('VITE_GATEWAY_URL is required');

// The session lives in an httpOnly cookie scoped to the shared parent domain, so
// there is no token for the browser to hold — every request just needs credentials.
export const authClient = createAuthClient({
  baseURL: `${GATEWAY_URL}/api/auth`,
  fetchOptions: { credentials: 'include' },
  // emailOTPClient adds signIn.emailOtp, the demo funnel's only credential.
  // Sending the code is NOT done through this client — it goes via POST
  // /demo/signup, so the form and the consent it records cannot be skipped.
  plugins: [magicLinkClient(), emailOTPClient()],
});

export const { signIn, signOut, signUp, useSession } = authClient;

/**
 * `useSession` subscribes to a browser store with no server snapshot, which throws
 * during the landing-page prerender. The branch is a build-time constant, so each
 * bundle keeps exactly one implementation — the hook itself is never conditional.
 * Prerendered pages are always the signed-out tree, which is also what the client
 * renders on its first pass, so hydration matches.
 */
export const useSessionSafe: typeof useSession = import.meta.env.SSR
  ? ((() => ({ data: null, isPending: true, error: null, refetch: () => {} })) as unknown as typeof useSession)
  : useSession;
