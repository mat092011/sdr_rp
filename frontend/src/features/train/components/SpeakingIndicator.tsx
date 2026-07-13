import { useTranslation } from 'react-i18next';

interface SpeakingIndicatorProps {
  speaking: { user: boolean; prospect: boolean };
  personaName: string;
}

function SpeakingChip({ active, label }: { active: boolean; label: string }) {
  return (
    <div
      className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium text-content-muted"
      style={{
        background: 'rgb(var(--surface-card) / 0.6)',
        border: `1px solid rgb(var(--${active ? 'ok' : 'brand'}-rgb) / ${active ? '0.4' : '0.15'})`,
      }}
    >
      <span className={`h-2 w-2 rounded-full ${active ? 'bg-green-400 animate-pulse' : 'bg-content-faint'}`} />
      {label}
    </div>
  );
}

export function SpeakingIndicator({ speaking, personaName }: SpeakingIndicatorProps) {
  const { t } = useTranslation('train');
  return (
    <div className="flex flex-wrap gap-2">
      <SpeakingChip active={speaking.user} label={t('session.speaking.you')} />
      <SpeakingChip
        active={speaking.prospect}
        label={t('session.speaking.prospect', { name: personaName })}
      />
    </div>
  );
}
