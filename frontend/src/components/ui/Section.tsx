import type { ReactNode } from 'react';
import { Card } from './Card';

/** Titled card section. Shared between Profile and Campaign detail. */
export function Section({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <Card className="rounded-xl p-6">
      <h2 className="text-sm font-semibold text-content-primary mb-4">{title}</h2>
      {children}
    </Card>
  );
}
