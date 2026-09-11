import { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { CallType, Difficulty, Gender } from '../../../types';
import type { CallConfig } from '../useCallSession';
import { openerIdentity } from '../openers';
import { Button, PageHeader, Select, TextInput } from '../../../components/ui';
import { ToggleGroup, ToggleGroupItem, RadioGroup } from '../../../components/ui/base';
import { DIFFICULTY_STYLES } from '../../../lib/styles';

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
    <div className="mx-auto w-[min(680px,92%)] space-y-6 py-8">
      <PageHeader
        title={t('setup.title')}
        description={t('setup.subtitle')}
        back={campaignId ? { to: `/campaigns/${campaignId}`, label: t('setup.backToCampaign') } : undefined}
        meta={
          campaignName ? (
            <span className="inline-flex items-center rounded-pill border border-success-border bg-success-surface px-2.5 py-0.5 text-caption font-medium text-success-on">
              {t('setup.practising', { name: campaignName })}
            </span>
          ) : undefined
        }
      />

      <div className="space-y-7 rounded-panel border border-brand-border bg-surface-card/60 p-5 backdrop-blur-card sm:p-6">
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

          {/* Directly under the picker rather than boxed: it describes the pressed option, and a
              bordered box inside the setup panel read as a second card nested in the first. */}
          <div className="mt-3 space-y-2">
            <p className="text-label text-content-secondary">{callInfo.description}</p>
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

          <ul className="mt-3 space-y-1 rounded-card px-4 py-3" style={{ background: difficultyStyle.color }}>
            {difficultyTips.map((tip) => (
              <li key={tip} className="flex items-start gap-2.5 text-caption text-content-secondary">
                {/* A drawn mark in the difficulty's own colour rather than a `›` glyph, whose
                    size and baseline changed with every font fallback the four locales hit. */}
                <span
                  aria-hidden="true"
                  className="mt-[0.45em] size-1.5 shrink-0 rounded-pill"
                  style={{ background: difficultyStyle.text }}
                />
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
          {/* Labelled fields, not placeholder-as-label: the placeholder vanished on the first
              keystroke, and with it the only statement of what the field was for. */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <TextInput
              label={t('setup.titleLabel')}
              placeholder={t('setup.titlePlaceholder')}
              value={personaTitle}
              maxLength={120}
              onChange={(e) => setPersonaTitle(e.target.value)}
            />
            <TextInput
              label={t('setup.companyLabel')}
              placeholder={t('setup.companyPlaceholder')}
              value={personaCompany}
              maxLength={120}
              onChange={(e) => setPersonaCompany(e.target.value)}
            />
          </div>

          {/* Gender drives the prospect voice *and* the fixed name — each (language × gender) pair
              has its own pre-recorded opener, so the two cannot be chosen independently. */}
          <div className="mt-4">
            <span className="mb-1.5 block text-label font-medium text-content-secondary">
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

        <Button size="lg" block onClick={handleStart}>
          {t('setup.start')}
        </Button>
      </div>
    </div>
  );
}
