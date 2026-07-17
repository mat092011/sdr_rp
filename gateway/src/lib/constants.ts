// The always-present system tenant that owns the super-admin account. It can
// never be deleted, and super-admins fall back to it whenever their own tenant
// is missing or unassigned. Mirrors the UUID seeded in supabase/seed.sql and
// scripts/create-local-admin.ts.
export const PLATFORM_TENANT_ID = '00000000-0000-0000-0000-000000000001';

// Suggested client wait (seconds) in retryable AI error envelopes (502/504).
export const AI_RETRY_AFTER_SECONDS = 3;
