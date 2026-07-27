import type { SequenceEmail } from '../../types';

export interface OutreachImportPayload {
  version: 1;
  source: 'neurobound';
  importId: string;
  prospect: {
    name: string;
    email: string;
    title: string;
    company: string;
  };
  sequence: SequenceEmail[];
}

function encodeBase64Url(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function buildOutreachImportUrl(
  payload: OutreachImportPayload,
  outreachBaseUrl = import.meta.env.VITE_OUTREACH_URL ||
    'https://outreach-tool-olive.vercel.app',
): string {
  const baseUrl = outreachBaseUrl.replace(/\/+$/, '');
  return `${baseUrl}/imports/neurobound#payload=${encodeBase64Url(JSON.stringify(payload))}`;
}
