import type { ReactNode } from 'react';
import { Card } from './Card';

/** Titled card section. Shared between Account and Team Admin's organisation tab. */
export function Section({ title, children, action }: { title: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <Card className="rounded-panel p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-label font-semibold text-content-primary">{title}</h2>
        {action}
      </div>
      {children}
    </Card>
  );
}
