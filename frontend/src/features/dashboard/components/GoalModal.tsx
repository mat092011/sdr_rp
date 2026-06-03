import { useState } from 'react';

// ─── Goals ──────────────────────────────────────────────────────────────────

export interface Goals {
  daily: number;
  weekly: number;
  monthly: number;
}

export const DEFAULT_GOALS: Goals = { daily: 5, weekly: 25, monthly: 100 };
export const goalsKey = (userId: string) => `nb_goals_${userId}`;

export function useGoals(userId: string) {
  const [goals, setGoals] = useState<Goals>(() => {
    try {
      const raw = localStorage.getItem(goalsKey(userId));
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && parsed.daily && parsed.weekly && parsed.monthly ? parsed : DEFAULT_GOALS;
    } catch {
      return DEFAULT_GOALS;
    }
  });

  const save = (g: Goals) => {
    localStorage.setItem(goalsKey(userId), JSON.stringify(g));
    setGoals(g);
  };

  return { goals, save };
}

// ─── Goal Modal ──────────────────────────────────────────────────────────────

export function GoalModal({
  goals,
  onSave,
  onClose,
}: {
  goals: Goals;
  onSave: (g: Goals) => void;
  onClose: () => void;
}) {
  const [daily, setDaily] = useState(String(goals.daily));
  const [weekly, setWeekly] = useState(String(goals.weekly));
  const [monthly, setMonthly] = useState(String(goals.monthly));

  const handleSave = () => {
    const d = Math.max(1, parseInt(daily) || 1);
    const w = Math.max(1, parseInt(weekly) || 1);
    const m = Math.max(1, parseInt(monthly) || 1);
    onSave({ daily: d, weekly: w, monthly: m });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgb(var(--surface-page) / 0.8)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl p-6 space-y-5"
        style={{
          background: 'rgb(var(--surface-card) / 0.95)',
          border: '1px solid rgb(var(--brand-rgb) / 0.25)',
          backdropFilter: 'blur(20px)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base font-semibold" style={{ color: 'rgb(var(--text-primary))' }}>
          Set Goals
        </h3>
        <p className="text-xs" style={{ color: 'rgb(var(--text-muted))' }}>
          Target number of calls to complete each period.
        </p>

        {[
          { label: 'Daily goal', value: daily, set: setDaily },
          { label: 'Weekly goal', value: weekly, set: setWeekly },
          { label: 'Monthly goal', value: monthly, set: setMonthly },
        ].map(({ label, value, set }) => (
          <div key={label} className="space-y-1">
            <label className="text-xs font-medium" style={{ color: 'rgb(var(--text-muted))' }}>
              {label}
            </label>
            <input
              type="number"
              min="1"
              value={value}
              onChange={(e) => set(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-brand-400"
              style={{
                background: 'rgb(var(--brand-rgb) / 0.08)',
                border: '1px solid rgb(var(--brand-rgb) / 0.2)',
                color: 'rgb(var(--text-primary))',
              }}
            />
          </div>
        ))}

        <div className="flex gap-2 pt-1">
          <button
            onClick={onClose}
            className="flex-1 py-2 rounded-xl text-sm font-medium transition-colors"
            style={{
              background: 'rgb(var(--brand-rgb) / 0.08)',
              border: '1px solid rgb(var(--brand-rgb) / 0.15)',
              color: 'rgb(var(--text-muted))',
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="flex-1 py-2 rounded-xl text-sm font-medium transition-colors"
            style={{
              background: 'rgb(var(--brand-600-rgb) / 0.25)',
              border: '1px solid rgb(var(--accent-rgb) / 0.4)',
              color: 'rgb(var(--text-primary))',
            }}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
