import { createAuthClient } from 'better-auth/react';
import { magicLinkClient } from 'better-auth/client/plugins';

const GATEWAY_URL = import.meta.env.VITE_GATEWAY_URL as string;
if (!GATEWAY_URL) throw new Error('VITE_GATEWAY_URL is required');

// The session lives in an httpOnly cookie scoped to the shared parent domain, so
// there is no token for the browser to hold — every request just needs credentials.
export const authClient = createAuthClient({
  baseURL: `${GATEWAY_URL}/api/auth`,
  fetchOptions: { credentials: 'include' },
  plugins: [magicLinkClient()],
});

export const { signIn, signOut, signUp, useSession } = authClient;
