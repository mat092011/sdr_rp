export const MATRIX_CALL_TYPES: { id: string; label: string }[] = [
  { id: 'cold_call', label: 'Cold Call' },
  { id: 'discovery', label: 'Discovery' },
  { id: 'demo', label: 'Demo' },
  { id: 'closing', label: 'Closing' },
  { id: 'negotiation', label: 'Negotiation' },
];

export const MATRIX_DIFFICULTIES: { id: string; label: string; color: string; textColor: string }[] = [
  { id: 'warm', label: 'Warm', color: 'bg-ok/10 border-ok/30', textColor: 'text-ok-text' },
  { id: 'realistic', label: 'Realistic', color: 'bg-warn/10 border-warn/30', textColor: 'text-warn-text' },
  { id: 'brutal', label: 'Brutal', color: 'bg-bad/10 border-bad/30', textColor: 'text-bad-text' },
];
