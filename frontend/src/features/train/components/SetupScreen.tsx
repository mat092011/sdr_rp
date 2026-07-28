import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { CallType, Difficulty, Gender } from '../../../types';
import type { CallConfig } from '../useCallSession';
import { Card } from '../../../components/ui';
import { inputClass, DIFFICULTY_STYLES } from '../../../lib/styles';

const ALL_CALL_TYPES: CallType[] = [
  'cold_call', 'discovery', 'demo', 'closing', 'negotiation',
];

const GENDERS: Gender[] = ['female', 'male'];

const DIFFICULTY_KEY: Record<Difficulty, 'warm' | 'realistic' | 'brutal'> = {
  1: 'warm',
  2: 'realistic',
  3: 'brutal',
};

interface SetupScreenProps {
  onStart: (config: CallConfig) => void;
  initialPersona?: { name: string; title: string; company: string };
  initialCallType?: CallType;
  initialDifficulty?: Difficulty;
  campaignName?: string;
  campaignContext?: CallConfig['campaignContext'];
  campaignId?: string;
}

export function SetupScreen({ onStart, initialPersona, initialCallType, initialDifficulty, campaignName, campaignContext, campaignId }: SetupScreenProps) {
  const { t } = useTranslation('train');
  const [callType, setCallType] = useState<CallType>(initialCallType ?? 'cold_call');
  const [difficulty, setDifficulty] = useState<Difficulty>(initialDifficulty ?? 2);
  const [language, setLanguage] = useState('en');
  const [personaName, setPersonaName] = useState(initialPersona?.name ?? '');
  const [personaTitle, setPersonaTitle] = useState(initialPersona?.title ?? '');
  const [personaCompany, setPersonaCompany] = useState(initialPersona?.company ?? '');
  const [gender, setGender] = useState<Gender>('female');

  const handleStart = () => {
    // Defensive: state is already constrained by the pickers, but guard before sending upstream.
    const safeCallType = ALL_CALL_TYPES.includes(callType) ? callType : 'cold_call';
    const safeDifficulty = ([1, 2, 3] as Difficulty[]).includes(difficulty) ? difficulty : 2;
    onStart({
      callType: safeCallType,
      persona: {
        name: personaName || 'Alex Morgan',
        title: personaTitle || 'VP of Sales',
        company: personaCompany || 'Prospect Corp',
        gender,
      },
      language,
      difficulty: safeDifficulty,
      campaignContext,
      campaignId,
    });
  };

  const currentCallInfo = useMemo(
    () => t(`callTypeInfo.${callType}`, { returnObjects: true }) as { description: string; pillars: string[] },
    [t, callType],
  );
  const currentDifficultyTips = useMemo(
    () => t(`difficulty.${DIFFICULTY_KEY[difficulty]}.tips`, { returnObjects: true }) as string[],
    [t, difficulty],
  );
  const currentDifficultyDesc = useMemo(() => t(`difficulty.${DIFFICULTY_KEY[difficulty]}.desc`), [t, difficulty]);
  const currentDifficulty = DIFFICULTY_STYLES[difficulty];

  return (
    <div className="max-w-[min(1040px,92%)] mx-auto px-[clamp(1rem,2.5vw,2rem)] py-8">
      <div className="mb-6">
        {campaignId && (
          <Link
            to={`/campaigns/${campaignId}`}
            className="inline-flex items-center gap-1 text-sm text-content-muted hover:text-content-primary mb-3 transition-colors"
          >
            ← {t('setup.backToCampaign', { defaultValue: 'Back to campaign' })}
          </Link>
        )}
        <h1 className="text-2xl font-bold text-content-primary">{t('setup.title')}</h1>
        <p className="text-sm text-content-muted mt-1">{t('setup.subtitle')}</p>
        {campaignName && (
          <div
            style={{ background: 'rgba(0,180,100,0.08)', border: '1px solid rgba(0,180,100,0.2)' }}
            className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-[#00c875]"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            {t('setup.practising', { name: campaignName })}
          </div>
        )}
      </div>

      <Card className="rounded-2xl p-6 space-y-5">
        {/* Call type */}
        <div>
          <label className="block text-sm font-semibold text-content-primary mb-2">{t('setup.callType')}</label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {ALL_CALL_TYPES.map((ct) => (
              <button
                key={ct}
                type="button"
                onClick={() => setCallType(ct)}
                className="py-2 px-3 rounded-lg text-sm font-medium transition-all"
                style={{
                  background: callType === ct ? 'rgb(var(--brand-600-rgb) / 0.2)' : 'rgb(var(--surface-page) / 0.5)',
                  border: callType === ct
                    ? '2px solid rgb(var(--accent-rgb) / 0.5)'
                    : '2px solid rgb(var(--brand-rgb) / 0.15)',
                  color: callType === ct ? 'rgb(var(--text-primary))' : 'rgb(var(--text-muted))',
                }}
              >
                {t(`callTypes.${ct}`)}
              </button>
            ))}
          </div>
          {/* Call type info */}
          <div
            className="mt-3 rounded-xl px-4 py-3 space-y-2"
            style={{ background: 'rgb(var(--brand-600-rgb) / 0.08)', border: '1px solid rgb(var(--brand-rgb) / 0.15)' }}
          >
            <p className="text-xs text-content-muted">{currentCallInfo.description}</p>
            <div className="flex flex-wrap gap-1.5">
              {currentCallInfo.pillars.map((pillar) => (
                <span
                  key={pillar}
                  className="text-xs px-2 py-0.5 rounded-md font-medium"
                  style={{ background: 'rgb(var(--brand-rgb) / 0.15)', color: 'rgb(var(--brand-text))' }}
                >
                  {pillar}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Difficulty */}
        <div>
          <label className="block text-sm font-semibold text-content-primary mb-2">{t('setup.difficulty')}</label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {([1, 2, 3] as Difficulty[]).map((id) => {
              const d = DIFFICULTY_STYLES[id];
              const isActive = difficulty === id;
              const key = DIFFICULTY_KEY[id];
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDifficulty(id)}
                  className="text-left px-3 py-2.5 rounded-lg transition-all"
                  style={{
                    background: isActive ? d.activeColor : d.color,
                    border: isActive ? d.borderActive : d.borderInactive,
                  }}
                >
                  <p className="text-sm font-semibold" style={{ color: isActive ? 'rgb(var(--text-primary))' : d.text }}>
                    {t(`difficulty.${key}.label`)}
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: isActive ? 'rgb(var(--text-primary) / 0.7)' : 'rgb(var(--text-muted) / 0.7)' }}>
                    {t(`difficulty.${key}.desc`)}
                  </p>
                </button>
              );
            })}
          </div>
          {/* Difficulty tips */}
          <div
            className="mt-3 rounded-xl px-4 py-3"
            style={{ background: currentDifficulty.color, border: currentDifficulty.borderInactive }}
            data-desc={currentDifficultyDesc}
          >
            <ul className="space-y-1">
              {currentDifficultyTips.map((tip) => (
                <li key={tip} className="flex items-start gap-2 text-xs" style={{ color: 'rgb(var(--text-primary) / 0.65)' }}>
                  <span style={{ color: currentDifficulty.text }} className="mt-0.5 flex-shrink-0">›</span>
                  {tip}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Prospect details */}
        <div>
          <label className="block text-sm font-semibold text-content-primary mb-2">
            {t('setup.prospectDetails')} <span className="text-content-faint font-normal">{t('setup.optional')}</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder={t('setup.namePlaceholder')}
              value={personaName}
              onChange={(e) => setPersonaName(e.target.value)}
              className={inputClass}
            />
            <input
              type="text"
              placeholder={t('setup.titlePlaceholder')}
              value={personaTitle}
              onChange={(e) => setPersonaTitle(e.target.value)}
              className={inputClass}
            />
            <input
              type="text"
              placeholder={t('setup.companyPlaceholder')}
              value={personaCompany}
              onChange={(e) => setPersonaCompany(e.target.value)}
              className={inputClass}
            />
          </div>
          {/* Gender — drives the prospect voice (and keeps pronouns consistent). */}
          <div className="mt-3">
            <span className="block text-xs font-medium text-content-muted mb-1.5">{t('setup.gender')}</span>
            <div className="inline-grid grid-cols-2 gap-2">
              {GENDERS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGender(g)}
                  className="py-2 px-5 rounded-lg text-sm font-medium transition-all"
                  style={{
                    background: gender === g ? 'rgb(var(--brand-600-rgb) / 0.2)' : 'rgb(var(--surface-page) / 0.5)',
                    border: gender === g
                      ? '2px solid rgb(var(--accent-rgb) / 0.5)'
                      : '2px solid rgb(var(--brand-rgb) / 0.15)',
                    color: gender === g ? 'rgb(var(--text-primary))' : 'rgb(var(--text-muted))',
                  }}
                >
                  {t(`setup.genders.${g}`)}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Language */}
        <div>
          <label className="block text-sm font-semibold text-content-primary mb-2">{t('setup.language')}</label>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className={inputClass}
          >
            <option value="en" style={{ background: 'rgb(var(--surface-page))' }}>{t('setup.languages.en')}</option>
            <option value="de" style={{ background: 'rgb(var(--surface-page))' }}>{t('setup.languages.de')}</option>
            <option value="ru" style={{ background: 'rgb(var(--surface-page))' }}>{t('setup.languages.ru')}</option>
            <option value="uk" style={{ background: 'rgb(var(--surface-page))' }}>{t('setup.languages.uk')}</option>
          </select>
        </div>

        <button
          onClick={handleStart}
          className="w-full text-white font-semibold py-3 rounded-xl text-sm transition-all"
          style={{
            background: 'var(--brand-gradient)',
            boxShadow: '0 4px 20px rgb(var(--brand-600-rgb) / 0.35)',
          }}
        >
          {t('setup.start')}
        </button>
      </Card>
    </div>
  );
}
