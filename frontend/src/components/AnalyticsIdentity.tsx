import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useTenant } from '../contexts/TenantContext';
import { analyticsEnabled, getAnalytics, onAnalyticsReady } from '../lib/analytics';

/**
 * Ties PostHog's identity to the signed-in user, and — just as importantly —
 * unties it on sign-out. Without the `reset()`, the next person to sign in on a
 * shared machine inherits the previous user's distinct id and their events land
 * on the wrong person.
 *
 * Identity and tenant are two effects rather than one because they arrive at
 * different times: the user is known as soon as the session resolves, while the
 * tenant is fetched after. Waiting for both would drop the events in between.
 *
 * Renders nothing; it exists to sit inside TenantProvider, the innermost place
 * where both are available.
 */
export function AnalyticsIdentity() {
  const { user } = useAuth();
  const { tenant, role } = useTenant();

  // Both contexts hand back fresh objects on every refresh, so a bare dependency
  // would re-send on each one. Remembering what was last sent keeps these to
  // genuine changes.
  const identifiedAs = useRef<string | null>(null);
  const groupedAs = useRef<string | null>(null);

  // The SDK loads in its own chunk, so on a cold visit both effects below would
  // run, find no client and return — and nothing would ever call them again,
  // leaving a signed-in user permanently unidentified. This flips when the client
  // lands and re-runs them.
  const [ready, setReady] = useState(false);
  useEffect(() => onAnalyticsReady(() => setReady(true)), []);

  useEffect(() => {
    const analytics = getAnalytics();
    if (!analyticsEnabled || !analytics) return;

    if (!user) {
      if (identifiedAs.current) {
        identifiedAs.current = null;
        groupedAs.current = null;
        analytics.reset();
      }
      return;
    }

    if (identifiedAs.current === user.id) return;
    identifiedAs.current = user.id;
    // The id alone, deliberately: no email and no name. PostHog does not need
    // either to be useful — the id is the join key back to Postgres, which is
    // where the person's details live and where a human reads them. Keeping PII
    // out of the analytics provider is a hard requirement of the self-serve demo
    // and costs nothing anywhere else.
    analytics.identify(user.id);
  }, [user, ready]);

  useEffect(() => {
    const analytics = getAnalytics();
    if (!analyticsEnabled || !analytics || !user || !tenant) return;
    if (groupedAs.current === tenant.id) return;
    groupedAs.current = tenant.id;

    // Role belongs to the person within the tenant, so it is set once both are known.
    analytics.setPersonProperties({ role, tenant_id: tenant.id });
    // Tenant as a group, so usage reads per customer and not only per seat.
    analytics.group('tenant', tenant.id, { name: tenant.name, plan: tenant.plan });
  }, [user, tenant, role, ready]);

  return null;
}
