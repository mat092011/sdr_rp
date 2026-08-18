import { describe, it, expect } from 'vitest';
import { buildSttKeyterms } from '../features/train/sttKeyterms';

describe('buildSttKeyterms', () => {
  it('carries the seller\'s own company alongside the persona and product', () => {
    expect(
      buildSttKeyterms({
        personaName: 'Anna Weber',
        personaTitle: 'VP Sales',
        personaCompany: 'Acme Corp',
        productName: 'Pipeline Copilot',
        sellerCompany: 'Neurobound',
      }),
    ).toEqual(['Anna Weber', 'VP Sales', 'Acme Corp', 'Pipeline Copilot', 'Neurobound']);
  });

  // The gateway appends its static sales vocabulary after these and caps the total, so the order
  // here decides what survives the cap. Per-call proper nouns must stay in front.
  it('keeps the persona ahead of the seller company', () => {
    const terms = buildSttKeyterms({ personaName: 'Anna Weber', sellerCompany: 'Neurobound' });
    expect(terms.indexOf('Anna Weber')).toBeLessThan(terms.indexOf('Neurobound'));
  });

  it('drops absent, empty and whitespace-only terms rather than sending them', () => {
    expect(
      buildSttKeyterms({
        personaName: 'Anna Weber',
        personaTitle: '',
        personaCompany: '   ',
        productName: null,
        sellerCompany: undefined,
      }),
    ).toEqual(['Anna Weber']);
  });

  it('trims surrounding whitespace, which a pasted profile field carries', () => {
    expect(buildSttKeyterms({ sellerCompany: '  Neurobound \n' })).toEqual(['Neurobound']);
  });

  // A repeated term buys no extra bias and costs a slot under the gateway's cap. The seller's
  // company and the product name are frequently the same word.
  it('sends a term once when the product and the seller company match', () => {
    expect(buildSttKeyterms({ productName: 'Neurobound', sellerCompany: 'neurobound' })).toEqual([
      'Neurobound',
    ]);
  });

  it('returns nothing at all when the call carries no proper nouns', () => {
    expect(buildSttKeyterms({})).toEqual([]);
  });
});
