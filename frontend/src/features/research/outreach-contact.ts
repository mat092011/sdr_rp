export interface OutreachContact {
  name: string;
  email: string;
  title: string;
  company: string;
}

interface OutreachContactPayload {
  version: 1;
  source: "outreach";
  prospect: OutreachContact;
}

const MAX_CONTACT_FRAGMENT_LENGTH = 8_192;
const MAX_FIELD_LENGTH = 320;

function decodeBase64Url(value: string): string {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const bytes = Uint8Array.from(atob(padded), (character) =>
    character.charCodeAt(0),
  );
  return new TextDecoder().decode(bytes);
}

function isContact(value: unknown): value is OutreachContact {
  if (!value || typeof value !== "object") return false;
  const contact = value as Record<string, unknown>;
  return ["name", "email", "title", "company"].every((field) => {
    const fieldValue = contact[field];
    return (
      typeof fieldValue === "string" &&
      fieldValue.trim().length > 0 &&
      fieldValue.length <= MAX_FIELD_LENGTH
    );
  });
}

export function parseOutreachContactFragment(
  hash: string,
): OutreachContact | null {
  if (!hash || hash.length > MAX_CONTACT_FRAGMENT_LENGTH) return null;

  try {
    const encoded = new URLSearchParams(hash.replace(/^#/, "")).get("contact");
    if (!encoded) return null;

    const payload = JSON.parse(
      decodeBase64Url(encoded),
    ) as Partial<OutreachContactPayload>;
    if (
      payload.version !== 1 ||
      payload.source !== "outreach" ||
      !isContact(payload.prospect)
    ) {
      return null;
    }

    return {
      name: payload.prospect.name.trim(),
      email: payload.prospect.email.trim().toLowerCase(),
      title: payload.prospect.title.trim(),
      company: payload.prospect.company.trim(),
    };
  } catch {
    return null;
  }
}
