import { useState } from 'react';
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

export const CALL_TYPES: { id: CallType; label: string }[] = [
  { id: 'cold_call', label: 'Cold Call' },
  { id: 'discovery', label: 'Discovery' },
  { id: 'demo', label: 'Product Demo' },
  { id: 'closing', label: 'Closing' },
  { id: 'negotiation', label: 'Negotiation' },
  { id: 'objection_handling', label: 'Objection Handling' },
];

export const CALL_TYPE_INFO: Record<CallType, { description: string; pillars: string[] }> = {
  cold_call: {
    description: 'Interrupt a stranger, earn 30 seconds, book the meeting.',
    pillars: ['Hook', 'Permission to Talk', 'Qualification', 'Value Teaser', 'Next Step'],
  },
  discovery: {
    description: 'Uncover pain, map stakeholders, earn the demo.',
    pillars: ['Question Quality', 'Active Listening', 'Pain Uncovering', 'Stakeholder Mapping', 'Next Steps'],
  },
  demo: {
    description: 'Show the product through the lens of their pain.',
    pillars: ['Personalization', 'Storytelling', 'Feature → Benefit', 'Handling Questions', 'Call to Action'],
  },
  closing: {
    description: 'Remove final blockers and get a decision.',
    pillars: ['Trial Close', 'Urgency', 'Objection Handling', 'Value Reaffirmation', 'Commitment'],
  },
  negotiation: {
    description: 'Protect value while building a deal both sides want.',
    pillars: ['Anchoring', 'Concessions', 'Value vs Price', 'Walk-Away Discipline', 'Deal Structure'],
  },
  objection_handling: {
    description: 'Defuse resistance and move the deal forward.',
    pillars: ['Listens First', 'Acknowledgment', 'Reframe', 'Evidence', 'Move Forward'],
  },
};

export const DIFFICULTIES: { id: Difficulty; label: string; desc: string; tips: string[]; color: string; activeColor: string }[] = [
  {
    id: 1, label: 'Warm', desc: 'Open, curious, easy to engage',
    tips: ['Asks clarifying questions', 'Willing to share context', 'Open to scheduling next steps'],
    color: 'rgba(34,197,94,0.12)', activeColor: 'rgba(34,197,94,0.25)',
  },
  {
    id: 2, label: 'Realistic', desc: 'Skeptical, guarded, standard resistance',
    tips: ['Busy — limited patience', 'Pushes back on price and timing', 'Needs a clear reason to continue'],
    color: 'rgba(234,179,8,0.12)', activeColor: 'rgba(234,179,8,0.25)',
  },
  {
    id: 3, label: 'Brutal', desc: 'Hostile, dismissive, looking for an exit',
    tips: ['Tries to end call immediately', 'Dismisses claims and social proof', 'Compares you aggressively to competitors'],
    color: 'rgba(239,68,68,0.12)', activeColor: 'rgba(239,68,68,0.25)',
  },
];

export const DIFFICULTY_BORDER: Record<Difficulty, { active: string; inactive: string; text: string }> = {
  1: { active: '2px solid rgba(34,197,94,0.6)', inactive: '2px solid rgba(34,197,94,0.2)', text: '#4ade80' },
  2: { active: '2px solid rgba(234,179,8,0.6)', inactive: '2px solid rgba(234,179,8,0.2)', text: '#fbbf24' },
  3: { active: '2px solid rgba(239,68,68,0.6)', inactive: '2px solid rgba(239,68,68,0.2)', text: '#f87171' },
};

interface SetupScreenProps {
  onStart: (config: CallConfig) => void;
  initialPersona?: { name: string; title: string; company: string };
  initialCallType?: CallType;
  initialDifficulty?: Difficulty;
  campaignName?: string;
  campaignContext?: CallConfig['campaignContext'];
}

export function SetupScreen({ onStart, initialPersona, initialCallType, initialDifficulty, campaignName, campaignContext }: SetupScreenProps) {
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

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#f0f4ff]">Call Simulator</h1>
        <p className="text-sm text-[#85a8ff] mt-1">
          Practice your sales calls with an AI prospect and get instant coaching.
        </p>
        {campaignName && (
          <div
            style={{ background: 'rgba(0,180,100,0.08)', border: '1px solid rgba(0,180,100,0.2)' }}
            className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-[#00c875]"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            Practising: {campaignName}
          </div>
        )}
      </div>

      <div className="rounded-2xl p-6 space-y-6" style={CARD_STYLE}>
        {/* Call type */}
        <div>
          <label className="block text-sm font-semibold text-[#f0f4ff] mb-2">Call type</label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {CALL_TYPES.map((ct) => (
              <button
                key={ct.id}
                type="button"
                onClick={() => setCallType(ct.id)}
                className="py-2 px-3 rounded-lg text-sm font-medium transition-all"
                style={{
                  background: callType === ct.id ? 'rgba(0, 51, 230, 0.2)' : 'rgba(3, 11, 26, 0.5)',
                  border: callType === ct.id
                    ? '2px solid rgba(0, 120, 255, 0.5)'
                    : '2px solid rgba(77, 120, 255, 0.15)',
                  color: callType === ct.id ? '#f0f4ff' : '#85a8ff',
                }}
              >
                {ct.label}
              </button>
            ))}
          </div>
          {/* Call type info */}
          <div
            className="mt-3 rounded-xl px-4 py-3 space-y-2"
            style={{ background: 'rgba(0, 51, 230, 0.08)', border: '1px solid rgba(77, 120, 255, 0.15)' }}
          >
            <p className="text-xs text-[#85a8ff]">{CALL_TYPE_INFO[callType].description}</p>
            <div className="flex flex-wrap gap-1.5">
              {CALL_TYPE_INFO[callType].pillars.map((pillar) => (
                <span
                  key={pillar}
                  className="text-xs px-2 py-0.5 rounded-md font-medium"
                  style={{ background: 'rgba(77, 120, 255, 0.15)', color: '#a5b8ff' }}
                >
                  {pillar}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Difficulty */}
        <div>
          <label className="block text-sm font-semibold text-[#f0f4ff] mb-2">Prospect difficulty</label>
          <div className="grid grid-cols-3 gap-2">
            {DIFFICULTIES.map((d) => {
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
                    {d.label}
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: isActive ? 'rgba(240,244,255,0.7)' : 'rgba(133,168,255,0.7)' }}>
                    {d.desc}
                  </p>
                </button>
              );
            })}
          </div>
          {/* Difficulty tips */}
          {(() => {
            const d = DIFFICULTIES.find((d) => d.id === difficulty)!;
            const borders = DIFFICULTY_BORDER[difficulty];
            return (
              <div
                className="mt-3 rounded-xl px-4 py-3"
                style={{ background: d.color, border: `1px solid ${borders.inactive}` }}
              >
                <ul className="space-y-1">
                  {d.tips.map((tip) => (
                    <li key={tip} className="flex items-start gap-2 text-xs" style={{ color: 'rgba(240,244,255,0.65)' }}>
                      <span style={{ color: borders.text }} className="mt-0.5 flex-shrink-0">›</span>
                      {tip}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })()}
        </div>

        {/* Prospect details */}
        <div>
          <label className="block text-sm font-semibold text-[#f0f4ff] mb-2">
            Prospect details <span className="text-[#3a5299] font-normal">(optional)</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="Name (e.g. Alex Morgan)"
              value={personaName}
              onChange={(e) => setPersonaName(e.target.value)}
              className="px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
              style={INPUT_STYLE}
            />
            <input
              type="text"
              placeholder="Title (e.g. VP of Sales)"
              value={personaTitle}
              onChange={(e) => setPersonaTitle(e.target.value)}
              className="px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
              style={INPUT_STYLE}
            />
            <input
              type="text"
              placeholder="Company"
              value={personaCompany}
              onChange={(e) => setPersonaCompany(e.target.value)}
              className="px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
              style={INPUT_STYLE}
            />
          </div>
        </div>

        {/* Language */}
        <div>
          <label className="block text-sm font-semibold text-[#f0f4ff] mb-2">Language</label>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6]"
            style={INPUT_STYLE}
          >
            <option value="en" style={{ background: '#030b1a' }}>English</option>
            <option value="fr" style={{ background: '#030b1a' }}>French</option>
            <option value="es" style={{ background: '#030b1a' }}>Spanish</option>
            <option value="de" style={{ background: '#030b1a' }}>German</option>
            <option value="pt" style={{ background: '#030b1a' }}>Portuguese</option>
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
          Start Call
        </button>
      </div>
    </div>
  );
}
