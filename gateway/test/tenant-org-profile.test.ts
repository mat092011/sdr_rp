import { describe, it, expect } from 'bun:test';
import { organisationUpdates } from '../src/routes/tenants/index.js';

// The profile page saves the company name and the organisation narrative from two separate forms
// against one endpoint. Before `company_name` existed the handler wrote `.set({ about })` on every
// request, which was harmless with a single field and would have blanked the narrative the moment a
// second one arrived. These pin the distinction the fix rests on: `null` clears, `undefined` is
// silence.
describe('organisationUpdates', () => {
  it('names only the company name when only the company name was sent', () => {
    expect(organisationUpdates({ companyName: 'Neurobound' })).toEqual({ company_name: 'Neurobound' });
  });

  it('names only the narrative when only the narrative was sent', () => {
    expect(organisationUpdates({ about: 'We sell pipelines.' })).toEqual({ about: 'We sell pipelines.' });
  });

  it('treats null as a value to write, so a field can be cleared', () => {
    expect(organisationUpdates({ companyName: null })).toEqual({ company_name: null });
  });

  it('writes nothing for an empty body, so the caller can skip the query entirely', () => {
    expect(organisationUpdates({})).toEqual({});
  });

  it('writes both when both were sent', () => {
    expect(organisationUpdates({ about: 'Pipelines.', companyName: 'Neurobound' })).toEqual({
      about: 'Pipelines.',
      company_name: 'Neurobound',
    });
  });
});
