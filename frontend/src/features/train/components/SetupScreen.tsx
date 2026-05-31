import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { CallType, Difficulty } from '../../../types';
import type { CallConfig } from '../useCallSession';

export const CARD_STYLE = {
  background: 'rgba(8, 16, 48, 0.6)',
  border: '1px solid rgb(var(--brand-rgb) / 0.15)',
  backdropFilter: 'blur(16px)',
  WebkitBackdropFilter: 'blur(16px)',
};

export const INPUT_STYLE = {
  background: 'rgba(3, 11, 26, 0.7)',
  border: '1px solid rgb(var(--brand-rgb) / 0.3)',
  color: '#f0f4ff',
};

export const ALL_CALL_TYPES: CallType[] = [
  'cold_call', 'discovery', 'demo', 'closing', 'negotiation', 'objection_handling',
];

const DIFFICULTY_COLORS: Record<Difficulty, { color: string; activeColor: string }> = {
  1: { color: 'rgba(34,197,94,0.12)', activeColor: 'rgba(34,197,94,0.25)' },
  2: { color: 'rgba(234,179,8,0.12)', activeColor: 'rgba(234,179,8,0.25)' },
  3: { color: 'rgba(239,68,68,0.12)', activeColor: 'rgba(239,68,68,0.25)' },
};

export const DIFFICULTY_BORDER: Record<Difficulty, { active: string; inactive: string; text: string }> = {
  1: { active: '2px solid rgba(34,197,94,0.6)', inactive: '2px solid rgba(34,197,94,0.2)', text: '#4ade80' },
  2: { active: '2px solid rgba(234,179,8,0.6)', inactive: '2px solid rgba(234,179,8,0.2)', text: '#fbbf24' },
  3: { active: '2px solid rgba(239,68,68,0.6)', inactive: '2px solid rgba(239,68,68,0.2)', text: '#f87171' },
};

const DIFFICULTY_KEY: Record<Difficulty, 'warm' | 'realistic' | 'brutal'> = {
  1: 'warm',
  2: 'realistic',
  3: 'brutal',
};

interface SetupScreenProps {
  onStart: (config: CallConfig) => void;
  // Called (debounced) whenever the config settles, so the opener can be prefetched
  // speculatively before the user clicks Start. Optional — no-op when omitted.
  onConfigPrefetch?: (config: CallConfig) => void;
  initialPersona?: { name: string; title: string; company: string };
  initialCallType?: CallType;
  initialDifficulty?: Difficulty;
  campaignName?: string;
  campaignContext?: CallConfig['campaignContext'];
  campaignId?: string;
}

export function SetupScreen({ onStart, onConfigPrefetch, initialPersona, initialCallType, initialDifficulty, campaignName, campaignContext, campaignId }: SetupScreenProps) {
  const { t } = useTranslation('train');
  const [callType, setCallType] = useState<CallType>(initialCallType ?? 'cold_call');
  const [difficulty, setDifficulty] = useState<Difficulty>(initialDifficulty ?? 2);
  const [language, setLanguage] = useState('en');
  const [personaName, setPersonaName] = useState(initialPersona?.name ?? '');
  const [personaTitle, setPersonaTitle] = useState(initialPersona?.title ?? '');
  const [personaCompany, setPersonaCompany] = useState(initialPersona?.company ?? '');

  const buildConfig = useCallback((): CallConfig => ({
    callType,
    persona: {
      name: personaName || 'Alex Morgan',
      title: personaTitle || 'VP of Sales',
      company: personaCompany || 'Prospect Corp',
    },
    language,
    difficulty,
    campaignContext,
    campaignId,
  }), [callType, personaName, personaTitle, personaCompany, language, difficulty, campaignContext, campaignId]);

  const handleStart = () => {
    onStart(buildConfig());
  };

  // Debounced speculative prefetch: once the config has been stable for a moment, warm the
  // opener so it plays near-instantly on Start. Re-fires (cancelling the prior) on any change.
  useEffect(() => {
    if (!onConfigPrefetch) return;
    const id = setTimeout(() => onConfigPrefetch(buildConfig()), 1200);
    return () => clearTimeout(id);
  }, [onConfigPrefetch, buildConfig]);

  const currentCallInfo = t(`callTypeInfo.${callType}`, { returnObjects: true }) as { description: string; pillars: string[] };
  const currentDifficultyTips = t(`difficulty.${DIFFICULTY_KEY[difficulty]}.tips`, { returnObjects: true }) as string[];
  const currentDifficultyDesc = t(`difficulty.${DIFFICULTY_KEY[difficulty]}.desc`);
  const currentDifficultyColors = DIFFICULTY_COLORS[difficulty];
  const currentDifficultyBorders = DIFFICULTY_BORDER[difficulty];

  return (
    <div className="max-w-[min(900px,92%)] mx-auto px-[clamp(1rem,2.5vw,2rem)] py-8">
      <div className="mb-6">
        {campaignId && (
          <Link
            to={`/campaigns/${campaignId}`}
            className="inline-flex items-center gap-1 text-sm text-brand-300 hover:text-brand-50 mb-3 transition-colors"
          >
            ← {t('setup.backToCampaign', { defaultValue: 'Back to campaign' })}
          </Link>
        )}
        <h1 className="text-2xl font-bold text-brand-50">{t('setup.title')}</h1>
        <p className="text-sm text-brand-300 mt-1">{t('setup.subtitle')}</p>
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

      <div className="rounded-2xl p-6 space-y-6" style={CARD_STYLE}>
        {/* Call type */}
        <div>
          <label className="block text-sm font-semibold text-brand-50 mb-2">{t('setup.callType')}</label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {ALL_CALL_TYPES.map((ct) => (
              <button
                key={ct}
                type="button"
                onClick={() => setCallType(ct)}
                className="py-2 px-3 rounded-lg text-sm font-medium transition-all"
                style={{
                  background: callType === ct ? 'rgba(0, 51, 230, 0.2)' : 'rgba(3, 11, 26, 0.5)',
                  border: callType === ct
                    ? '2px solid rgba(0, 120, 255, 0.5)'
                    : '2px solid rgb(var(--brand-rgb) / 0.15)',
                  color: callType === ct ? '#f0f4ff' : '#85a8ff',
                }}
              >
                {t(`callTypes.${ct}`)}
              </button>
            ))}
          </div>
          {/* Call type info */}
          <div
            className="mt-3 rounded-xl px-4 py-3 space-y-2"
            style={{ background: 'rgba(0, 51, 230, 0.08)', border: '1px solid rgb(var(--brand-rgb) / 0.15)' }}
          >
            <p className="text-xs text-brand-300">{currentCallInfo.description}</p>
            <div className="flex flex-wrap gap-1.5">
              {currentCallInfo.pillars.map((pillar) => (
                <span
                  key={pillar}
                  className="text-xs px-2 py-0.5 rounded-md font-medium"
                  style={{ background: 'rgb(var(--brand-rgb) / 0.15)', color: '#a5b8ff' }}
                >
                  {pillar}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Difficulty */}
        <div>
          <label className="block text-sm font-semibold text-[#f0f4ff] mb-2">{t('setup.difficulty')}</label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {([1, 2, 3] as Difficulty[]).map((id) => {
              const borders = DIFFICULTY_BORDER[id];
              const colors = DIFFICULTY_COLORS[id];
              const isActive = difficulty === id;
              const key = DIFFICULTY_KEY[id];
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDifficulty(id)}
                  className="text-left px-3 py-2.5 rounded-lg transition-all"
                  style={{
                    background: isActive ? colors.activeColor : colors.color,
                    border: isActive ? borders.active : borders.inactive,
                  }}
                >
                  <p className="text-sm font-semibold" style={{ color: isActive ? '#f0f4ff' : borders.text }}>
                    {t(`difficulty.${key}.label`)}
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: isActive ? 'rgba(240,244,255,0.7)' : 'rgba(133,168,255,0.7)' }}>
                    {t(`difficulty.${key}.desc`)}
                  </p>
                </button>
              );
            })}
          </div>
          {/* Difficulty tips */}
          <div
            className="mt-3 rounded-xl px-4 py-3"
            style={{ background: currentDifficultyColors.color, border: `1px solid ${currentDifficultyBorders.inactive}` }}
            data-desc={currentDifficultyDesc}
          >
            <ul className="space-y-1">
              {currentDifficultyTips.map((tip) => (
                <li key={tip} className="flex items-start gap-2 text-xs" style={{ color: 'rgba(240,244,255,0.65)' }}>
                  <span style={{ color: currentDifficultyBorders.text }} className="mt-0.5 flex-shrink-0">›</span>
                  {tip}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Prospect details */}
        <div>
          <label className="block text-sm font-semibold text-brand-50 mb-2">
            {t('setup.prospectDetails')} <span className="text-[#3a5299] font-normal">{t('setup.optional')}</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder={t('setup.namePlaceholder')}
              value={personaName}
              onChange={(e) => setPersonaName(e.target.value)}
              className="px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
              style={INPUT_STYLE}
            />
            <input
              type="text"
              placeholder={t('setup.titlePlaceholder')}
              value={personaTitle}
              onChange={(e) => setPersonaTitle(e.target.value)}
              className="px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
              style={INPUT_STYLE}
            />
            <input
              type="text"
              placeholder={t('setup.companyPlaceholder')}
              value={personaCompany}
              onChange={(e) => setPersonaCompany(e.target.value)}
              className="px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
              style={INPUT_STYLE}
            />
          </div>
        </div>

        {/* Language */}
        <div>
          <label className="block text-sm font-semibold text-brand-50 mb-2">{t('setup.language')}</label>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6]"
            style={INPUT_STYLE}
          >
            <option value="en" style={{ background: '#030b1a' }}>{t('setup.languages.en')}</option>
            <option value="ru" style={{ background: '#030b1a' }}>{t('setup.languages.ru')}</option>
            <option value="uk" style={{ background: '#030b1a' }}>{t('setup.languages.uk')}</option>
          </select>
        </div>

        <button
          onClick={handleStart}
          className="w-full text-white font-semibold py-3 rounded-xl text-sm transition-all"
          style={{
            background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
            boxShadow: '0 4px 20px rgba(0, 51, 230, 0.35)',
          }}
        >
          {t('setup.start')}
        </button>
      </div>
    </div>
  );
}
