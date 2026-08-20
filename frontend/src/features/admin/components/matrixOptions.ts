export const MATRIX_CALL_TYPES: { id: string; label: string }[] = [
  { id: 'cold_call', label: 'Cold Call' },
  { id: 'discovery', label: 'Discovery' },
  { id: 'demo', label: 'Demo' },
  { id: 'closing', label: 'Closing' },
  { id: 'negotiation', label: 'Negotiation' },
];

export const MATRIX_DIFFICULTIES: { id: string; label: string; color: string; textColor: string }[] = [
  { id: 'warm', label: 'Warm', color: 'bg-success-surface border-success-border', textColor: 'text-success-on' },
  { id: 'realistic', label: 'Realistic', color: 'bg-warning-surface border-warning-border', textColor: 'text-warning-on' },
  { id: 'brutal', label: 'Brutal', color: 'bg-danger-surface border-danger-border', textColor: 'text-danger-on' },
];
