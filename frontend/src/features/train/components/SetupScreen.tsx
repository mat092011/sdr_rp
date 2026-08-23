import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { CallType, Difficulty, Gender } from '../../../types';
import type { CallConfig } from '../useCallSession';
import { openerIdentity } from '../openers';
import { Select } from '../../../components/ui';
import { ToggleGroup, ToggleGroupItem, RadioGroup } from '../../../components/ui/base';
import { inputClass, DIFFICULTY_STYLES } from '../../../lib/styles';

const ALL_CALL_TYPES: CallType[] = ['cold_call', 'discovery', 'demo', 'closing', 'negotiation'];
const GENDERS: Gender[] = ['female', 'male'];
const DIFFICULTIES: Difficulty[] = [1, 2, 3];
const LANGUAGES = ['en', 'de', 'ru', 'uk'] as const;

const DIFFICULTY_KEY: Record<Difficulty, 'warm' | 'realistic' | 'brutal'> = {
  1: 'warm',
  2: 'realistic',
  3: 'brutal',
};

/**
 * Call setup (T1) — the screen before a call starts. A single centred column.
 *
 * Recomposed on Base UI (§7 step 3) rather than restyled. The three pickers were hand-rolled button
 * grids: five, three and two separate tab stops, no arrow-key movement, and nothing telling a screen
 * reader that pressing one un-presses the others.
 *
 * They are not all the same control, and the difference is the reason there are two primitives here.
 * Call type and prospect gender are `ToggleGroup` — a row of equal options where the pressed one is
 * the answer. Difficulty is a `RadioGroup`, because each option carries a description and the set
 * must always have exactly one member: a toggle group can be emptied by pressing the pressed half,
 * and "no difficulty" is not a state a call can start in.
 *
 * The language control stays a native `<select>`. §4.1 lists Base UI's `Select`, and the adoption
 * rule is per screen rather than per component — a native select is already keyboard-accessible,
 * already announces correctly, and gets the platform picker on mobile, so replacing it with a
 * portalled listbox would be work spent to end up level.
 */

interface SetupScreenProps {
  onStart: (config: CallConfig) => void;
  initialPersona?: { name: string; title: string; company: string };
  initialCallType?: CallType;
  initialDifficulty?: Difficulty;
  campaignName?: string;
  campaignContext?: CallConfig['campaignContext'];
  campaignId?: string;
}

export function SetupScreen({
  onStart,
  initialPersona,
  initialCallType,
  initialDifficulty,
  campaignName,
  campaignContext,
  campaignId,
}: SetupScreenProps) {
  const { t } = useTranslation('train');
  const [callType, setCallType] = useState<CallType>(initialCallType ?? 'cold_call');
  const [difficulty, setDifficulty] = useState<Difficulty>(initialDifficulty ?? 2);
  const [language, setLanguage] = useState('en');
  const [personaTitle, setPersonaTitle] = useState(initialPersona?.title ?? '');
  const [personaCompany, setPersonaCompany] = useState(initialPersona?.company ?? '');
  const [gender, setGender] = useState<Gender>('female');

  const handleStart = () => {
    onStart({
      callType,
      persona: {
        // Name is fixed per (language × gender) so the pre-recorded opener pronounces it correctly.
        name: openerIdentity(language, gender).name,
        title: personaTitle || 'VP of Sales',
        company: personaCompany || 'Prospect Corp',
        gender,
      },
      language,
      difficulty,
      campaignContext,
      campaignId,
    });
  };

  const callInfo = useMemo(
    () => t(`callTypeInfo.${callType}`, { returnObjects: true }) as { description: string; pillars: string[] },
    [t, callType],
  );
  const difficultyTips = useMemo(
    () => t(`difficulty.${DIFFICULTY_KEY[difficulty]}.tips`, { returnObjects: true }) as string[],
    [t, difficulty],
  );
  const difficultyStyle = DIFFICULTY_STYLES[difficulty];

  return (
    <div className="mx-auto w-[min(680px,92%)] space-y-5 py-8">
      <header>
        {campaignId && (
          <Link
            to={`/campaigns/${campaignId}`}
            className="mb-3 inline-flex items-center gap-1 text-label text-content-muted transition-colors hover:text-content-primary"
          >
            ← {t('setup.backToCampaign')}
          </Link>
        )}
        <h1 className="text-heading font-semibold text-content-primary">{t('setup.title')}</h1>
        <p className="mt-0.5 text-label text-content-muted">{t('setup.subtitle')}</p>
        {campaignName && (
          <p className="mt-3 inline-flex items-center gap-2 rounded-control border border-success-border bg-success-surface px-3 py-1.5 text-caption text-success-on">
            {t('setup.practising', { name: campaignName })}
          </p>
        )}
      </header>

      <div className="space-y-6 rounded-panel border border-brand-border bg-surface-card/60 p-6 backdrop-blur-card">
        {/* ── Call type ────────────────────────────────────────────────────── */}
        <section>
          <h2 className="mb-2 text-label font-semibold text-content-primary">{t('setup.callType')}</h2>
          <ToggleGroup
            value={[callType]}
            onValueChange={(next) => {
              const picked = next[0];
              if (ALL_CALL_TYPES.includes(picked as CallType)) setCallType(picked as CallType);
            }}
            aria-label={t('setup.callType')}
            className="flex-wrap"
          >
            {ALL_CALL_TYPES.map((ct) => (
              <ToggleGroupItem key={ct} value={ct}>
                {t(`callTypes.${ct}`)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

          <div className="mt-3 space-y-2 rounded-card border border-brand-border bg-surface-page/40 px-4 py-3">
            <p className="text-caption text-content-secondary">{callInfo.description}</p>
            <div className="flex flex-wrap gap-1.5">
              {callInfo.pillars.map((pillar) => (
                <span
                  key={pillar}
                  className="rounded-control bg-brand-surface px-2 py-0.5 text-caption font-medium text-brand-on"
                >
                  {pillar}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* ── Difficulty ───────────────────────────────────────────────────── */}
        <section>
          <h2 className="mb-2 text-label font-semibold text-content-primary">{t('setup.difficulty')}</h2>
          <RadioGroup
            value={difficulty}
            onValueChange={(next) => setDifficulty(next as Difficulty)}
            aria-label={t('setup.difficulty')}
            className="grid grid-cols-1 gap-2 sm:grid-cols-3"
          >
            {DIFFICULTIES.map((id) => {
              const style = DIFFICULTY_STYLES[id];
              const active = difficulty === id;
              const key = DIFFICULTY_KEY[id];
              return (
                <RadioGroup.Item
                  key={id}
                  value={id}
                  className="rounded-control px-3 py-2.5"
                  style={{
                    background: active ? style.activeColor : style.color,
                    border: active ? style.borderActive : style.borderInactive,
                  }}
                >
                  <span
                    className="block text-label font-semibold"
                    style={{ color: active ? 'rgb(var(--text-primary))' : style.text }}
                  >
                    {t(`difficulty.${key}.label`)}
                  </span>
                  <span className="mt-0.5 block text-caption text-content-secondary">
                    {t(`difficulty.${key}.desc`)}
                  </span>
                </RadioGroup.Item>
              );
            })}
          </RadioGroup>

          <ul
            className="mt-3 space-y-1 rounded-card px-4 py-3"
            style={{ background: difficultyStyle.color, border: difficultyStyle.borderInactive }}
          >
            {difficultyTips.map((tip) => (
              <li key={tip} className="flex items-start gap-2 text-caption text-content-secondary">
                <span aria-hidden="true" className="mt-0.5 shrink-0" style={{ color: difficultyStyle.text }}>
                  ›
                </span>
                {tip}
              </li>
            ))}
          </ul>
        </section>

        {/* ── Prospect ─────────────────────────────────────────────────────── */}
        <section>
          <h2 className="mb-2 text-label font-semibold text-content-primary">
            {t('setup.prospectDetails')}{' '}
            <span className="font-normal text-content-muted">{t('setup.optional')}</span>
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              aria-label={t('setup.titlePlaceholder')}
              placeholder={t('setup.titlePlaceholder')}
              value={personaTitle}
              onChange={(e) => setPersonaTitle(e.target.value)}
              className={inputClass}
            />
            <input
              type="text"
              aria-label={t('setup.companyPlaceholder')}
              placeholder={t('setup.companyPlaceholder')}
              value={personaCompany}
              onChange={(e) => setPersonaCompany(e.target.value)}
              className={inputClass}
            />
          </div>

          {/* Gender drives the prospect voice *and* the fixed name — each (language × gender) pair
              has its own pre-recorded opener, so the two cannot be chosen independently. */}
          <div className="mt-3">
            <span className="mb-1.5 block text-caption font-medium text-content-muted">
              {t('setup.gender')}
            </span>
            <ToggleGroup
              value={[gender]}
              onValueChange={(next) => {
                const picked = next[0];
                if (GENDERS.includes(picked as Gender)) setGender(picked as Gender);
              }}
              aria-label={t('setup.gender')}
            >
              {GENDERS.map((g) => (
                <ToggleGroupItem key={g} value={g}>
                  {openerIdentity(language, g).name} ({t(`setup.genders.${g}`)})
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        </section>

        {/* ── Language ─────────────────────────────────────────────────────── */}
        <Select
          label={t('setup.language')}
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
        >
          {LANGUAGES.map((code) => (
            <option key={code} value={code} style={{ background: 'rgb(var(--surface-page))' }}>
              {t(`setup.languages.${code}`)}
            </option>
          ))}
        </Select>

        <button
          onClick={handleStart}
          className="w-full rounded-card py-3 text-label font-semibold text-white transition-opacity hover:opacity-90"
          style={{ background: 'var(--brand-gradient)' }}
        >
          {t('setup.start')}
        </button>
      </div>
    </div>
  );
}
