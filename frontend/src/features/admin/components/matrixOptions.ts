export const MATRIX_CALL_TYPES: { id: string; label: string }[] = [
  { id: 'cold_call', label: 'Cold Call' },
  { id: 'discovery', label: 'Discovery' },
  { id: 'demo', label: 'Demo' },
  { id: 'closing', label: 'Closing' },
  { id: 'negotiation', label: 'Negotiation' },
];

export const MATRIX_DIFFICULTIES: { id: string; label: string; color: string; textColor: string }[] = [
  { id: 'warm', label: 'Warm', color: 'bg-green-900/30 border-green-700/50', textColor: 'text-green-400' },
  { id: 'realistic', label: 'Realistic', color: 'bg-yellow-900/30 border-yellow-700/50', textColor: 'text-yellow-400' },
  { id: 'brutal', label: 'Brutal', color: 'bg-red-900/30 border-red-700/50', textColor: 'text-red-400' },
];
