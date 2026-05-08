import { supabase } from '../lib/supabase';
import { useUiStore } from '../store/ui.store';
const GATEWAY_URL = import.meta.env.VITE_GATEWAY_URL || 'http://localhost:3001';
class GatewayError extends Error {
    constructor(statusCode, code, message) {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
        this.name = 'GatewayError';
    }
}
async function getToken() {
    const { data: { session }, } = await supabase.auth.getSession();
    return session?.access_token ?? null;
}
async function gatewayFetch(path, options = {}) {
    const token = await getToken();
    const headers = {
        ...options.headers,
    };
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }
    if (!(options.body instanceof FormData)) {
        headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(`${GATEWAY_URL}${path}`, { ...options, headers });
    if (res.status === 401) {
        const body = (await res.json().catch(() => ({})));
        throw new GatewayError(401, body.error?.code ?? 'UNAUTHORIZED', body.error?.message ?? 'Unauthorized');
    }
    if (res.status === 403) {
        const body = (await res.json());
        if (body.error?.code === 'DEMO_LIMIT_EXCEEDED' ||
            body.error?.code === 'DEMO_EXPIRED') {
            useUiStore.getState().openUpgradeModal(body.error.message);
            throw new GatewayError(403, body.error.code, body.error.message ?? 'Limit exceeded');
        }
        throw new GatewayError(403, body.error?.code ?? 'FORBIDDEN', body.error?.message ?? 'Forbidden');
    }
    if (!res.ok) {
        const body = (await res.json().catch(() => ({})));
        throw new GatewayError(res.status, body.error?.code ?? 'REQUEST_ERROR', body.error?.message ?? `Request failed with status ${res.status}`);
    }
    return res.json();
}
// --- User self endpoint ---
export const userApi = {
    getMe: () => gatewayFetch('/users/me'),
    updateMe: (data) => gatewayFetch('/users/me', {
        method: 'PATCH',
        body: JSON.stringify(data),
    }),
    deleteMe: () => gatewayFetch('/users/me', { method: 'DELETE' }),
};
// --- Tenant endpoints ---
export const tenantApi = {
    getMe: () => gatewayFetch('/tenants/me'),
    updateMe: (data) => gatewayFetch('/tenants/me', {
        method: 'PATCH',
        body: JSON.stringify(data),
    }),
    list: () => gatewayFetch('/tenants'),
    create: (data) => gatewayFetch('/tenants', {
        method: 'POST',
        body: JSON.stringify(data),
    }),
    update: (id, data) => gatewayFetch(`/tenants/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
    }),
    getUsers: (tenantId) => gatewayFetch(`/tenants/${tenantId}/users`),
    inviteUser: (tenantId, data) => gatewayFetch(`/tenants/${tenantId}/users`, {
        method: 'POST',
        body: JSON.stringify(data),
    }),
    updateUser: (tenantId, userId, data) => gatewayFetch(`/tenants/${tenantId}/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
    }),
    setAiKeys: (tenantId, keys) => gatewayFetch(`/tenants/${tenantId}/ai-keys`, {
        method: 'PUT',
        body: JSON.stringify(keys),
    }),
    getAiKeyStatus: (tenantId) => gatewayFetch(`/tenants/${tenantId}/ai-keys`),
    listAllUsers: () => gatewayFetch('/admin/users'),
    assignOrphanedUser: (userId, data) => gatewayFetch(`/admin/users/${userId}/assign`, {
        method: 'POST',
        body: JSON.stringify(data),
    }),
};
// --- AI endpoints ---
export const aiApi = {
    generateEmails: (data) => gatewayFetch('/ai/generate-emails', {
        method: 'POST',
        body: JSON.stringify(data),
    }),
    research: (data) => gatewayFetch('/ai/research', {
        method: 'POST',
        body: JSON.stringify(data),
    }),
    chat: (data) => gatewayFetch('/ai/chat', {
        method: 'POST',
        body: JSON.stringify(data),
    }),
    coach: (data) => gatewayFetch('/ai/coach', {
        method: 'POST',
        body: JSON.stringify(data),
    }),
    transcribe: async (audioBlob) => {
        const token = await getToken();
        const formData = new FormData();
        formData.append('file', audioBlob, 'audio.webm');
        const res = await fetch(`${GATEWAY_URL}/ai/transcribe`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: formData,
        });
        if (!res.ok)
            throw new GatewayError(res.status, 'TRANSCRIBE_ERROR', 'Transcription failed');
        return res.json();
    },
    tts: async (text, voice = 'nova') => {
        const token = await getToken();
        const res = await fetch(`${GATEWAY_URL}/ai/tts`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ text, voice }),
        });
        if (!res.ok)
            throw new GatewayError(res.status, 'TTS_ERROR', 'Text-to-speech failed');
        return res.blob();
    },
};
// --- Usage endpoints ---
export const usageApi = {
    getSummary: () => gatewayFetch('/usage/summary'),
    getEvents: (params) => {
        const q = new URLSearchParams();
        if (params?.page)
            q.set('page', String(params.page));
        if (params?.limit)
            q.set('limit', String(params.limit));
        if (params?.feature)
            q.set('feature', params.feature);
        return gatewayFetch(`/usage/events?${q}`);
    },
    getAdminUsage: () => gatewayFetch('/admin/usage'),
    getTenantUsage: (tenantId) => gatewayFetch(`/admin/tenants/${tenantId}/usage`),
};
// --- Reports endpoints ---
export const reportsApi = {
    getAll: (params) => {
        const q = new URLSearchParams();
        if (params?.page)
            q.set('page', String(params.page));
        if (params?.limit)
            q.set('limit', String(params.limit));
        return gatewayFetch(`/reports?${q}`);
    },
    getOne: (id) => gatewayFetch(`/reports/${id}`),
};
// --- Train prompt endpoints ---
export const trainPromptsApi = {
    getOverrides: (tenantId) => gatewayFetch(`/tenants/${tenantId}/train-prompts`),
    setOverride: (tenantId, key, promptText) => gatewayFetch(`/tenants/${tenantId}/train-prompts/${key}`, {
        method: 'PUT',
        body: JSON.stringify({ promptText }),
    }),
    deleteOverride: (tenantId, key) => gatewayFetch(`/tenants/${tenantId}/train-prompts/${key}`, { method: 'DELETE' }),
    getGlobalDefaults: () => gatewayFetch('/admin/train-prompts'),
    setGlobalDefault: (key, promptText) => gatewayFetch(`/admin/train-prompts/${key}`, {
        method: 'PUT',
        body: JSON.stringify({ promptText }),
    }),
};
// --- Campaign endpoints ---
export const campaignApi = {
    list: () => gatewayFetch('/campaigns'),
    get: (id) => gatewayFetch(`/campaigns/${id}`),
    create: (data) => gatewayFetch('/campaigns', {
        method: 'POST',
        body: JSON.stringify(data),
    }),
    update: (id, data) => gatewayFetch(`/campaigns/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
    }),
    delete: (id) => gatewayFetch(`/campaigns/${id}`, { method: 'DELETE' }),
    chat: (data) => gatewayFetch('/ai/campaign-chat', { method: 'POST', body: JSON.stringify(data) }),
};
export { GatewayError };
