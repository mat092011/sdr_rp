import { describe, it, expect } from 'vitest';
import { qk } from '../api/queryKeys';
describe('queryKeys', () => {
    it('exposes stable static keys', () => {
        expect(qk.me).toEqual(['me']);
        expect(qk.tenantMe).toEqual(['tenant', 'me']);
        expect(qk.tenants).toEqual(['tenants']);
        expect(qk.adminUsers).toEqual(['admin-users']);
        expect(qk.adminUsage).toEqual(['admin-usage']);
        expect(qk.usageSummary).toEqual(['usage-summary']);
        expect(qk.usageStats).toEqual(['usage-stats']);
        expect(qk.trainPromptGlobals).toEqual(['train-prompt-globals']);
        expect(qk.campaigns).toEqual(['campaigns']);
    });
    it('builds parameterized keys', () => {
        expect(qk.tenantUsers('abc')).toEqual(['tenant-users', 'abc']);
        expect(qk.callReports(3)).toEqual(['call-reports', 3]);
        expect(qk.trainPromptOverrides('t1')).toEqual(['train-prompt-overrides', 't1']);
        expect(qk.trainPromptTenantDefaults('t1')).toEqual(['train-prompt-tenant-defaults', 't1']);
        expect(qk.campaign('c1')).toEqual(['campaign', 'c1']);
        expect(qk.aiKeyStatus('t1')).toEqual(['ai-key-status', 't1']);
    });
    it('returns equal arrays on repeated factory calls (structural equality for invalidation)', () => {
        expect(qk.tenantUsers('id')).toEqual(qk.tenantUsers('id'));
        expect(qk.callReports(1)).toEqual(qk.callReports(1));
    });
});
