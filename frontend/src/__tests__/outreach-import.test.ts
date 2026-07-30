import { describe, expect, it } from 'vitest';
import {
  buildOutreachImportUrl,
  type OutreachImportPayload,
} from '../features/generate/outreach-import';

function decodePayload(url: string): OutreachImportPayload {
  const encoded = new URL(url).hash.replace('#payload=', '');
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const bytes = Uint8Array.from(atob(padded), (character) =>
    character.charCodeAt(0),
  );
  return JSON.parse(new TextDecoder().decode(bytes)) as OutreachImportPayload;
}

describe('buildOutreachImportUrl', () => {
  it('keeps the sequence in the URL fragment and preserves Unicode', () => {
    const types: OutreachImportPayload['sequence'][number]['type'][] = [
      'Problem Email',
      'Bubble Up',
      'Make It Real',
      'Second Problem',
      'Breakup',
    ];
    const payload: OutreachImportPayload = {
      version: 1,
      source: 'neurobound',
      importId: '4afce189-e3d9-4721-a118-b775fe775861',
      prospect: {
        name: 'Олексій Крисюк',
        email: 'oleksii@example.com',
        title: 'VP Sales',
        company: 'Acme',
      },
      sequence: Array.from({ length: 5 }, (_, index) => ({
        email: index + 1,
        sendDay: index + 1,
        type: types[index],
        subject: `Subject ${index + 1}`,
        body: `Привіт ${index + 1}`,
      })),
    };

    const url = buildOutreachImportUrl(payload, 'https://outreach.example/');

    expect(
      url.startsWith('https://outreach.example/imports/neurobound#payload='),
    ).toBe(true);
    expect(new URL(url).search).toBe('');
    expect(decodePayload(url)).toEqual(payload);
  });
});
