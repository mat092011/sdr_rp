export const MATRIX_CALL_TYPES: { id: string; label: string }[] = [
  { id: 'cold_call', label: 'Cold Call' },
  { id: 'discovery', label: 'Discovery' },
  { id: 'demo', label: 'Demo' },
  { id: 'closing', label: 'Closing' },
  { id: 'negotiation', label: 'Negotiation' },
];

// `color`/`textColor` used to ride along here for a matrix view that rendered each
// difficulty as a tinted cell. That view is gone; the prompt list is text.
export const MATRIX_DIFFICULTIES: { id: string; label: string }[] = [
  { id: 'warm', label: 'Warm' },
  { id: 'realistic', label: 'Realistic' },
  { id: 'brutal', label: 'Brutal' },
];
