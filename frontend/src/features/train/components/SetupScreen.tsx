import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CallType, Difficulty } from '../../../types';
import type { CallConfig } from '../useCallSession';

export const CARD_STYLE = {
  background: 'rgba(8, 16, 48, 0.6)',
  border: '1px solid rgba(77, 120, 255, 0.15)',
  backdropFilter: 'blur(16px)',
  WebkitBackdropFilter: 'blur(16px)',
};

export const INPUT_STYLE = {
  background: 'rgba(3, 11, 26, 0.7)',
  border: '1px solid rgba(77, 120, 255, 0.3)',
  color: '#f0f4ff',
};

export const CALL_TYPE_IDS: CallType[] = ['cold_call', 'discovery', 'demo', 'closing', 'negotiation', 'objection_handling'];

// Map call type ids to their pillars (pillar key set stays code-driven; translated in UI)
export const CALL_TYPE_PILLARS: Record<CallType, string[]> = {
  cold_call: ['hook', 'permission', 'qualification', 'valueTeaser', 'nextStep'],
  discovery: ['questionQuality', 'activeListening', 'painUncovering', 'stakeholderMapping', 'nextSteps'],
  demo: ['personalization', 'storytelling', 'featureBenefit', 'handlingQuestions', 'callToAction'],
  closing: ['trialClose', 'urgency', 'objectionHandling', 'valueReaffirmation', 'commitment'],
  negotiation: ['anchoring', 'concessions', 'valueVsPrice', 'walkAway', 'dealStructure'],
  objection_handling: ['listensFirst', 'acknowledgment', 'reframe', 'evidence', 'moveForward'],
};

export const DIFFICULTY_IDS: { id: Difficulty; key: 'warm' | 'realistic' | 'brutal'; color: string; activeColor: string }[] = [
  { id: 1, key: 'warm', color: 'rgba(34,197,94,0.12)', activeColor: 'rgba(34,197,94,0.25)' },
  { id: 2, key: 'realistic', color: 'rgba(234,179,8,0.12)', activeColor: 'rgba(234,179,8,0.25)' },
  { id: 3, key: 'brutal', color: 'rgba(239,68,68,0.12)', activeColor: 'rgba(239,68,68,0.25)' },
];

export const DIFFICULTY_BORDER: Record<Difficulty, { active: string; inactive: string; text: string }> = {
  1: { active: '2px solid rgba(34,197,94,0.6)', inactive: '2px solid rgba(34,197,94,0.2)', text: '#4ade80' },
  2: { active: '2px solid rgba(234,179,8,0.6)', inactive: '2px solid rgba(234,179,8,0.2)', text: '#fbbf24' },
  3: { active: '2px solid rgba(239,68,68,0.6)', inactive: '2px solid rgba(239,68,68,0.2)', text: '#f87171' },
};

const LANGUAGE_OPTIONS = ['en', 'fr', 'es', 'de', 'pt'] as const;

interface SetupScreenProps {
  onStart: (config: CallConfig) => void;
  initialPersona?: { name: string; title: string; company: string };
  initialCallType?: CallType;
  initialDifficulty?: Difficulty;
  campaignName?: string;
  campaignContext?: CallConfig['campaignContext'];
}

export function SetupScreen({ onStart, initialPersona, initialCallType, initialDifficulty, campaignName, campaignContext }: SetupScreenProps) {
  const { t } = useTranslation();
  const [callType, setCallType] = useState<CallType>(initialCallType ?? 'cold_call');
  const [difficulty, setDifficulty] = useState<Difficulty>(initialDifficulty ?? 2);
  const [language, setLanguage] = useState('en');
  const [personaName, setPersonaName] = useState(initialPersona?.name ?? '');
  const [personaTitle, setPersonaTitle] = useState(initialPersona?.title ?? '');
  const [personaCompany, setPersonaCompany] = useState(initialPersona?.company ?? '');

  const handleStart = () => {
    onStart({
      callType,
      persona: {
        name: personaName || 'Alex Morgan',
        title: personaTitle || 'VP of Sales',
        company: personaCompany || 'Prospect Corp',
      },
      language,
      difficulty,
      campaignContext,
    });
  };

  const currentDifficulty = DIFFICULTY_IDS.find((d) => d.id === difficulty)!;
  const currentBorders = DIFFICULTY_BORDER[difficulty];

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#f0f4ff]">{t('train.title')}</h1>
        <p className="text-sm text-[#85a8ff] mt-1">{t('train.subtitle')}</p>
        {campaignName && (
          <div
            style={{ background: 'rgba(0,180,100,0.08)', border: '1px solid rgba(0,180,100,0.2)' }}
            className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-[#00c875]"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            {t('train.practising', { name: campaignName })}
          </div>
        )}
      </div>

      <div className="rounded-2xl p-6 space-y-6" style={CARD_STYLE}>
        {/* Call type */}
        <div>
          <label className="block text-sm font-semibold text-[#f0f4ff] mb-2">{t('train.callType')}</label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {CALL_TYPE_IDS.map((ctId) => (
              <button
                key={ctId}
                type="button"
                onClick={() => setCallType(ctId)}
                className="py-2 px-3 rounded-lg text-sm font-medium transition-all"
                style={{
                  background: callType === ctId ? 'rgba(0, 51, 230, 0.2)' : 'rgba(3, 11, 26, 0.5)',
                  border: callType === ctId
                    ? '2px solid rgba(0, 120, 255, 0.5)'
                    : '2px solid rgba(77, 120, 255, 0.15)',
                  color: callType === ctId ? '#f0f4ff' : '#85a8ff',
                }}
              >
                {t(`callType.${ctId}`)}
              </button>
            ))}
          </div>
          {/* Call type info */}
          <div
            className="mt-3 rounded-xl px-4 py-3 space-y-2"
            style={{ background: 'rgba(0, 51, 230, 0.08)', border: '1px solid rgba(77, 120, 255, 0.15)' }}
          >
            <p className="text-xs text-[#85a8ff]">{t(`callTypeInfo.${callType}.description`)}</p>
            <div className="flex flex-wrap gap-1.5">
              {CALL_TYPE_PILLARS[callType].map((pillar) => (
                <span
                  key={pillar}
                  className="text-xs px-2 py-0.5 rounded-md font-medium"
                  style={{ background: 'rgba(77, 120, 255, 0.15)', color: '#a5b8ff' }}
                >
                  {t(`callTypeInfo.${callType}.pillars.${pillar}`)}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Difficulty */}
        <div>
          <label className="block text-sm font-semibold text-[#f0f4ff] mb-2">{t('train.difficulty')}</label>
          <div className="grid grid-cols-3 gap-2">
            {DIFFICULTY_IDS.map((d) => {
              const borders = DIFFICULTY_BORDER[d.id];
              const isActive = difficulty === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDifficulty(d.id)}
                  className="text-left px-3 py-2.5 rounded-lg transition-all"
                  style={{
                    background: isActive ? d.activeColor : d.color,
                    border: isActive ? borders.active : borders.inactive,
                  }}
                >
                  <p className="text-sm font-semibold" style={{ color: isActive ? '#f0f4ff' : borders.text }}>
                    {t(`difficulty.${d.key}.label`)}
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: isActive ? 'rgba(240,244,255,0.7)' : 'rgba(133,168,255,0.7)' }}>
                    {t(`difficulty.${d.key}.desc`)}
                  </p>
                </button>
              );
            })}
          </div>
          {/* Difficulty tips */}
          <div
            className="mt-3 rounded-xl px-4 py-3"
            style={{ background: currentDifficulty.color, border: `1px solid ${currentBorders.inactive}` }}
          >
            <ul className="space-y-1">
              {[1, 2, 3].map((tipNum) => (
                <li key={tipNum} className="flex items-start gap-2 text-xs" style={{ color: 'rgba(240,244,255,0.65)' }}>
                  <span style={{ color: currentBorders.text }} className="mt-0.5 flex-shrink-0">›</span>
                  {t(`difficulty.${currentDifficulty.key}.tip${tipNum}`)}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Prospect details */}
        <div>
          <label className="block text-sm font-semibold text-[#f0f4ff] mb-2">
            {t('train.prospectDetails')} <span className="text-[#3a5299] font-normal">{t('train.optional')}</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder={t('train.namePlaceholder')}
              value={personaName}
              onChange={(e) => setPersonaName(e.target.value)}
              className="px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
              style={INPUT_STYLE}
            />
            <input
              type="text"
              placeholder={t('train.titlePlaceholder')}
              value={personaTitle}
              onChange={(e) => setPersonaTitle(e.target.value)}
              className="px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
              style={INPUT_STYLE}
            />
            <input
              type="text"
              placeholder={t('train.companyPlaceholder')}
              value={personaCompany}
              onChange={(e) => setPersonaCompany(e.target.value)}
              className="px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
              style={INPUT_STYLE}
            />
          </div>
        </div>

        {/* Language */}
        <div>
          <label className="block text-sm font-semibold text-[#f0f4ff] mb-2">{t('common.language')}</label>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6]"
            style={INPUT_STYLE}
          >
            {LANGUAGE_OPTIONS.map((lang) => (
              <option key={lang} value={lang} style={{ background: '#030b1a' }}>
                {t(`train.language.${lang}`)}
              </option>
            ))}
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
          {t('train.startCall')}
        </button>
      </div>
    </div>
  );
}
