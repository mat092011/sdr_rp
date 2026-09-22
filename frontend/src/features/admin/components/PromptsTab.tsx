import { useState } from 'react';
import { ToggleGroup, ToggleGroupItem } from '../../../components/ui/base';
import { GlobalPromptsTab } from './GlobalPromptsTab';
import { AiPromptsTab } from './AiPromptsTab';

const CATEGORIES = [
  { id: 'train', label: 'Train' },
  { id: 'generate', label: 'Generate' },
  { id: 'research', label: 'Research' },
  { id: 'sequences', label: 'Sequences' },
  { id: 'coach', label: 'Coach' },
  { id: 'campaign_chat', label: 'Campaign Chat' },
] as const;

type PromptsCategory = (typeof CATEGORIES)[number]['id'];

function isCategory(value: string | undefined): value is PromptsCategory {
  return CATEGORIES.some((c) => c.id === value);
}

export function PromptsTab() {
  const [active, setActive] = useState<PromptsCategory>('train');

  return (
    <div className="space-y-5">
      {/* This was six buttons wearing the toggle-pill's own material — the tinted track, the
          raised active item — written out by hand and missing what the material implies: one tab
          stop instead of six, arrow keys between them, and a pressed state assistive tech can
          read. The shared control is the same object with those included. */}
      <ToggleGroup
        className="w-fit"
        value={[active]}
        onValueChange={(next) => {
          const picked = next[0];
          if (isCategory(picked)) setActive(picked);
        }}
        aria-label="Prompt category"
      >
        {CATEGORIES.map(({ id, label }) => (
          <ToggleGroupItem key={id} value={id}>
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      {active === 'train' ? <GlobalPromptsTab /> : <AiPromptsTab category={active} />}
    </div>
  );
}
