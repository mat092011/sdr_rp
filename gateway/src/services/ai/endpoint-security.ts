import { lookup } from 'node:dns/promises';
import net from 'node:net';

function normalizeBaseUrl(rawUrl: string): string {
  return new URL(rawUrl).toString().replace(/\/$/, '');
}

function isPrivateIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const octets = ip.split('.').map(Number);
    const a = octets[0] ?? -1;
    const b = octets[1] ?? -1;
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  if (version === 6) {
    const normalized = ip.toLowerCase();
    return normalized === '::1' || normalized === '::' || normalized.startsWith('fe80:') ||
      normalized.startsWith('fc') || normalized.startsWith('fd');
  }
  return true;
}

export async function validateProviderBaseUrl(rawUrl: string): Promise<string> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error('Provider endpoint must be a valid HTTPS URL');
  }
  if (url.protocol !== 'https:' || url.username || url.password || !url.hostname) {
    throw new Error('Provider endpoint must be a public HTTPS URL without credentials');
  }
  const host = url.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost')) {
    throw new Error('Provider endpoint must not target localhost');
  }
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error('Provider endpoint must not target a private address');
  } else {
    try {
      const records = await lookup(host, { all: true, verbatim: true });
      if (records.length === 0 || records.some((record) => isPrivateIp(record.address))) {
        throw new Error('Provider endpoint must resolve only to public addresses');
      }
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('Provider endpoint')) throw error;
      throw new Error('Provider endpoint host could not be resolved');
    }
  }
  return normalizeBaseUrl(url.toString());
}
