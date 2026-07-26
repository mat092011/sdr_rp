import { describe, expect, it } from "vitest";
import { parseOutreachContactFragment } from "../features/research/outreach-contact";

function encodeBase64Url(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

describe("parseOutreachContactFragment", () => {
  it("decodes and normalizes an Outreach contact", () => {
    const encoded = encodeBase64Url(
      JSON.stringify({
        version: 1,
        source: "outreach",
        prospect: {
          name: " Олексій Крисюк ",
          email: "OLEKSII@example.com",
          title: "VP Sales",
          company: "Acme",
        },
      }),
    );

    expect(parseOutreachContactFragment(`#contact=${encoded}`)).toEqual({
      name: "Олексій Крисюк",
      email: "oleksii@example.com",
      title: "VP Sales",
      company: "Acme",
    });
  });

  it("rejects malformed and untrusted payloads", () => {
    expect(
      parseOutreachContactFragment("#contact=not-valid-base64"),
    ).toBeNull();
    expect(
      parseOutreachContactFragment(
        `#contact=${encodeBase64Url(
          JSON.stringify({
            version: 1,
            source: "another-app",
            prospect: {
              name: "Ada Lovelace",
              email: "ada@example.com",
              title: "CTO",
              company: "Analytical Engines",
            },
          }),
        )}`,
      ),
    ).toBeNull();
  });
});
