import { useState } from 'react';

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
