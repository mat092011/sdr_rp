/**
 * `C6c` — the proper nouns a general recogniser mangles, all of them known before the rep opens
 * their mouth. Deepgram Keyterm Prompting biases the model toward them for the whole call.
 *
 * Two halves. *Who is being called*: the persona's name, title and company, plus the product being
 * pitched — prod calls on 2026-08-10 lost exactly these (an AI/ШІ/ИИ that came back as "шиї", a
 * company name spelled out phonetically). And *who is calling*: the seller's own company, which is
 * the one proper noun said in every single call and was missing until 2026-08-18, when "Neurobound"
 * came back as "Nearbound" on a staging run where every other term was right.
 *
 * The gateway appends its static sales vocabulary after this list and caps the total, so the terms
 * here — the ones that change per call — keep priority under the cap.
 *
 * Pure and exported so the assembly is testable without mounting the call screen.
 */
export interface SttKeytermSources {
  personaName?: string | null;
  personaTitle?: string | null;
  personaCompany?: string | null;
  productName?: string | null;
  /** The tenant's own company (`tenants.company_name`), not the workspace label. */
  sellerCompany?: string | null;
}

export function buildSttKeyterms(sources: SttKeytermSources): string[] {
  const ordered = [
    sources.personaName,
    sources.personaTitle,
    sources.personaCompany,
    sources.productName,
    sources.sellerCompany,
  ];

  const seen = new Set<string>();
  const terms: string[] = [];
  for (const raw of ordered) {
    if (typeof raw !== 'string') continue;
    const term = raw.trim();
    // A repeated term buys no extra bias and costs a slot under the gateway's cap — the seller's
    // company and the product name are frequently the same word.
    if (!term || seen.has(term.toLowerCase())) continue;
    seen.add(term.toLowerCase());
    terms.push(term);
  }
  return terms;
}
