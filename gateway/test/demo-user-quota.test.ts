import { describe, expect, it } from 'bun:test';
import {
  quotaVerdict,
  resolveUserQuota,
  USER_QUOTA_EVENT_TYPES,
} from '../src/plugins/demo.plugin.js';
import { DEFAULT_DEMO_USER_QUOTA } from '../src/types/index.js';
import { quotaPatch } from '../src/services/demo.service.js';

/**
 * The self-serve demo hands AI credit to strangers, so the cap is the only thing
 * standing between the funnel and an unbounded bill. Three properties of it are
 * load-bearing and none of them would fail loudly if broken.
 */
describe('demo user quota — which events spend it', () => {
  it('counts a call from its reservation, not its report', () => {
    // /ai/coach writes `call_completed`, and it only runs when the user opens the
    // report afterwards. Counting that instead would mean a demo user who closes
    // the tab at the end of every call takes unlimited calls, for free.
    expect(USER_QUOTA_EVENT_TYPES.calls).toEqual(['call_started']);
    expect(USER_QUOTA_EVENT_TYPES.calls).not.toContain('call_completed');
  });

  it('does not charge for a generation that failed validation', () => {
    // Same reasoning as the per-tenant map (demo-quota.test.ts): the event is
    // recorded for measurement, but the seller never received the output.
    const counted = Object.values(USER_QUOTA_EVENT_TYPES).flat();
    expect(counted).not.toContain('email_generation_failed');
    expect(counted).not.toContain('sequence_generation_failed');
  });
});

describe('resolveUserQuota', () => {
  const tenantDefaults = { calls: 10, emails: 20, researches: 30, tokens: 40 };

  it('prefers a super-admin override over the tenant default', () => {
    const quota = resolveUserQuota({ calls: 99 }, tenantDefaults);
    expect(quota.calls).toBe(99);
    // Only the feature that was granted moves; the rest stay on the tenant value.
    expect(quota.emails).toBe(20);
  });

  it('falls back to the tenant default when there is no override', () => {
    expect(resolveUserQuota(null, tenantDefaults)).toEqual(tenantDefaults);
  });

  it('fails closed when the tenant settings say nothing', () => {
    // PATCH /tenants/:id replaces the settings JSON wholesale, so an admin who
    // edits the demo tenant without sending the merged object deletes
    // `demoUserQuota`. If absent meant unlimited, that one slip would unlock every
    // demo user at once. It has to mean "use the compiled-in floor".
    expect(resolveUserQuota(null, undefined)).toEqual(DEFAULT_DEMO_USER_QUOTA);
    expect(resolveUserQuota({}, {})).toEqual(DEFAULT_DEMO_USER_QUOTA);
  });

  it('treats a granted zero as a real limit, not as absent', () => {
    // `??` rather than `||` in the resolver is the whole difference: a super-admin
    // setting 0 is deliberately cutting someone off.
    expect(resolveUserQuota({ calls: 0 }, tenantDefaults).calls).toBe(0);
  });
});

describe('quotaVerdict', () => {
  it('is exhausted at the limit, not past it', () => {
    // A quota of 3 must allow exactly three, so the third call leaves used === 3
    // and the fourth is refused. Off by one here is a free call per demo user.
    expect(quotaVerdict(2, 3)).toEqual({ exhausted: false, remaining: 1 });
    expect(quotaVerdict(3, 3)).toEqual({ exhausted: true, remaining: 0 });
  });

  it('never reports negative remaining after an overrun', () => {
    // Two concurrent requests can both read used = limit - 1, so a small overrun
    // is possible by design. It must not surface as "-1 calls left".
    expect(quotaVerdict(5, 3)).toEqual({ exhausted: true, remaining: 0 });
  });
});

describe('quotaPatch — what one grant is allowed to touch', () => {
  it('leaves out a key the caller never sent', () => {
    // The admin form submits only the boxes that were filled in, under the promise
    // "leave a box empty to keep the current value". Writing the absent keys as NULL
    // dropped the other allowances and the notes back to the tenant default on every
    // save — silently, because the list then reads the tenant value as if it were the
    // granted one.
    expect(quotaPatch({ calls: 12 })).toEqual({ calls_granted: 12 });
  });

  it('clears an allowance only when null is explicit', () => {
    expect(quotaPatch({ calls: null })).toEqual({ calls_granted: null });
  });

  it('keeps a granted zero, which is a real limit', () => {
    expect(quotaPatch({ emails: 0 })).toEqual({ emails_granted: 0 });
  });

  it('writes nothing for an empty grant', () => {
    expect(quotaPatch({})).toEqual({});
  });

  it('maps every key to its column', () => {
    expect(quotaPatch({ calls: 1, emails: 2, researches: 3, tokens: 4, notes: 'why' })).toEqual({
      calls_granted: 1,
      emails_granted: 2,
      researches_granted: 3,
      tokens_granted: 4,
      notes: 'why',
    });
  });
});
