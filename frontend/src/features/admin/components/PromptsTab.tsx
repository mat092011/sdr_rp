import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GlobalPromptsTab } from './GlobalPromptsTab';
import { AiPromptsTab } from './AiPromptsTab';

type PromptsCategory = 'train' | 'generate' | 'research' | 'sequences' | 'coach' | 'campaign_chat';

const CATEGORIES: { id: PromptsCategory; i18nKey: string }[] = [
  { id: 'train', i18nKey: 'train' },
  { id: 'generate', i18nKey: 'generate' },
  { id: 'research', i18nKey: 'research' },
  { id: 'sequences', i18nKey: 'sequences' },
  { id: 'coach', i18nKey: 'coach' },
  { id: 'campaign_chat', i18nKey: 'campaignChat' },
];

export function PromptsTab() {
  const { t } = useTranslation('admin');
  const [active, setActive] = useState<PromptsCategory>('train');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-1 p-1 bg-surface-input/60 rounded-lg w-fit">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            onClick={() => setActive(c.id)}
            className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
              active === c.id ? 'bg-surface-card text-content-primary' : 'text-content-muted hover:text-content-primary'
            }`}
          >
            {t(`superAdmin.promptCategories.${c.i18nKey}`)}
          </button>
        ))}
      </div>

      {active === 'train' ? <GlobalPromptsTab /> : <AiPromptsTab category={active} />}
    </div>
  );
}
