import { useId, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../contexts/AuthContext';
import { useTenant } from '../../contexts/TenantContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useLocale } from '../../contexts/LocaleContext';
import { userApi, tenantApi } from '../../api/gateway';
import { qk } from '../../api/queryKeys';
import { STATIC_QUERY } from '../../api/queryDefaults';
import { authClient } from '../../lib/authClient';
import { formatDate } from '../../lib/format';
import { inputClass } from '../../lib/styles';
import { Button, PageHeader, Section, Spinner } from '../../components/ui';
import { ToggleGroup, ToggleGroupItem } from '../../components/ui/base';
import { Field } from './components/Field';
import { AccountHistory } from './components/AccountHistory';
import { BuyerSegments } from './components/BuyerSegments';
import { CapabilityRegistry } from './components/CapabilityRegistry';
import { ProofLibrary } from './components/ProofLibrary';
import { BRAND, LANGUAGE_LABELS, type SupportedLanguage } from '../../i18n';

/**
 * An inline editor's label, control slot, messages and actions — the shape Account repeats five
 * times. Before, each copy had its own `text-xs text-red-400` error (a dark-theme palette red that
 * measured under 3:1 on the light card), none of the controls had a label tied to them, and the
 * messages were silent to a screen reader.
 */
function InlineEditor({
  label,
  hint,
  error,
  saving,
  saveLabel,
  savingLabel,
  cancelLabel,
  onSave,
  onCancel,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  saving: boolean;
  saveLabel: string;
  savingLabel: string;
  cancelLabel: string;
  onSave: () => void;
  onCancel: () => void;
  children: (control: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-label font-medium text-content-secondary">
        {label}
      </label>
      {children({
        id,
        'aria-describedby': error ? `${id}-error` : hint ? `${id}-hint` : undefined,
        'aria-invalid': error ? true : undefined,
      })}
      {hint && (
        <p id={`${id}-hint`} className="text-caption text-content-faint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-caption text-danger-on">
          {error}
        </p>
      )}
      <div className="flex gap-2 pt-1">
        <Button size="sm" onClick={onSave} disabled={saving} aria-busy={saving}>
          {saving ? savingLabel : saveLabel}
        </Button>
        <Button variant="quiet" size="sm" onClick={onCancel}>
          {cancelLabel}
        </Button>
      </div>
    </div>
  );
}

/** The read state of an editable field: its value, or a quiet "not set", and an Edit action. */
function ReadRow({ value, empty, editLabel, onEdit, multiline }: { value?: string | null; empty: string; editLabel?: string; onEdit?: () => void; multiline?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <p className={`min-w-0 flex-1 text-label ${multiline ? 'whitespace-pre-wrap' : ''} ${value ? 'text-content-secondary' : 'text-content-muted'}`}>
        {value || empty}
      </p>
      {onEdit && editLabel && (
        <Button variant="secondary" size="sm" onClick={onEdit}>
          {editLabel}
        </Button>
      )}
    </div>
  );
}

export function ProfilePage() {
  const { t, i18n } = useTranslation(['profile', 'common']);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, signOut } = useAuth();
  const { tenant, role, refresh: refreshTenant } = useTenant();

  const [nameEdit, setNameEdit] = useState(false);
  const [nameValue, setNameValue] = useState('');
  const [nameError, setNameError] = useState('');

  const [aboutMeEdit, setAboutMeEdit] = useState(false);
  const [aboutMeValue, setAboutMeValue] = useState('');
  const [aboutMeError, setAboutMeError] = useState('');

  const [aboutOrgEdit, setAboutOrgEdit] = useState(false);
  const [aboutOrgValue, setAboutOrgValue] = useState('');
  const [aboutOrgError, setAboutOrgError] = useState('');
  const [aboutOrgSaving, setAboutOrgSaving] = useState(false);

  const [companyNameEdit, setCompanyNameEdit] = useState(false);
  const [companyNameValue, setCompanyNameValue] = useState('');
  const [companyNameError, setCompanyNameError] = useState('');

  const [pwMode, setPwMode] = useState(false);
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState(false);

  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [deleteInput, setDeleteInput] = useState('');

  const { data: profile, isLoading } = useQuery({
    queryKey: qk.me,
    queryFn: userApi.getMe,
    ...STATIC_QUERY,
  });

  const updateMutation = useMutation({
    mutationFn: userApi.updateMe,
    onSuccess: (data) => {
      queryClient.setQueryData(qk.me, data);
      setNameEdit(false);
      setNameError('');
      setAboutMeEdit(false);
      setAboutMeError('');
      setCompanyNameEdit(false);
      setCompanyNameError('');
    },
    onError: (_, vars) => {
      // Keyed on which field the request carried, so a failure is reported under the form the user
      // was actually editing rather than against the name field by default.
      if ('aboutMe' in vars) setAboutMeError(t('aboutMe.error'));
      else if ('companyName' in vars) setCompanyNameError(t('companyName.error'));
      else setNameError(t('name.updateError'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: userApi.deleteMe,
    onSuccess: async () => {
      await signOut();
      navigate('/');
    },
    onError: () => setDeleteInput(''),
  });

  const handleNameSave = () => {
    if (!nameValue.trim()) return setNameError(t('name.emptyError'));
    updateMutation.mutate({ fullName: nameValue.trim() });
  };

  const handleAboutMeSave = () => {
    updateMutation.mutate({ aboutMe: aboutMeValue.trim() || null });
  };

  const handleAboutOrgSave = async () => {
    setAboutOrgSaving(true);
    setAboutOrgError('');
    try {
      await tenantApi.updateMe({ about: aboutOrgValue.trim() || null });
      await refreshTenant();
      setAboutOrgEdit(false);
    } catch {
      setAboutOrgError(t('aboutOrg.error'));
    } finally {
      setAboutOrgSaving(false);
    }
  };

  const handleCompanyNameSave = () => {
    updateMutation.mutate({ companyName: companyNameValue.trim() || null });
  };

  const handlePasswordChange = async () => {
    setPwError('');
    setPwSuccess(false);
    if (!pw.next || pw.next.length < 8) return setPwError(t('password.errors.tooShort'));
    if (pw.next !== pw.confirm) return setPwError(t('password.errors.mismatch'));
    const { error } = await authClient.changePassword({
      newPassword: pw.next,
      currentPassword: pw.current,
      revokeOtherSessions: true,
    });
    if (error) return setPwError(error.message ?? t('password.errors.wrongCurrent'));
    setPwSuccess(true);
    setPw({ current: '', next: '', confirm: '' });
    setTimeout(() => { setPwMode(false); setPwSuccess(false); }, 2000);
  };

  const { theme, setTheme } = useTheme();
  const { language, setLanguage, supported } = useLocale();
  const languageId = useId();
  const deleteInputId = useId();

  // Formatted in the interface language. It was pinned to `en-US`, so a German account read
  // "August 23, 2026" under a German label.
  const joinedDate = profile?.createdAt
    ? formatDate(profile.createdAt, i18n.language, { year: 'numeric', month: 'long', day: 'numeric' })
    : '—';

  const canEditOrg = role === 'owner' || role === 'admin' || role === 'superadmin';

  if (isLoading) {
    return (
      <div role="status" aria-label={t('loading')} className="flex h-64 items-center justify-center">
        <Spinner />
      </div>
    );
  }

  // The three password fields, labelled. They were placeholder-only, and the middle one asked for
  // `password.nextPlaceholder` — a key that does not exist — so it rendered its own key as the hint.
  const passwordFields = [
    { key: 'current', label: t('password.currentLabel'), autoComplete: 'current-password', hint: undefined },
    { key: 'next', label: t('password.newLabel'), autoComplete: 'new-password', hint: t('password.newHint') },
    { key: 'confirm', label: t('password.confirmLabel'), autoComplete: 'new-password', hint: undefined },
  ] as const;

  return (
    <div className="mx-auto w-[min(1100px,92%)] py-8">
      <PageHeader
        className="mb-6"
        title={t('title')}
        actions={
          <Button variant="quiet" size="sm" onClick={() => navigate(-1)}>
            <svg className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            {t('back')}
          </Button>
        }
      />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {/* Left column — account & settings */}
        <div className="space-y-4">
          <Section title={t('profileSection')}>
            <div className="space-y-5">
              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label={t('fields.email')} value={user?.email ?? ''} />
                <Field label={t('fields.role')} value={role ? t(`common:roles.${role}`, { defaultValue: role }) : '—'} />
                <Field label={t('fields.workspace')} value={tenant?.name ?? '—'} />
                <Field label={t('fields.joined')} value={joinedDate} />
              </dl>

              <div className="border-t border-brand-border pt-4">
                {nameEdit ? (
                  <InlineEditor
                    label={t('fields.fullName')}
                    error={nameError}
                    saving={updateMutation.isPending}
                    saveLabel={t('name.save')}
                    savingLabel={t('name.saving')}
                    cancelLabel={t('name.cancel')}
                    onSave={handleNameSave}
                    onCancel={() => { setNameEdit(false); setNameError(''); }}
                  >
                    {(control) => (
                      <input
                        {...control}
                        autoFocus
                        type="text"
                        autoComplete="name"
                        value={nameValue}
                        onChange={(e) => setNameValue(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleNameSave()}
                        placeholder={t('fields.fullNamePlaceholder')}
                        className={`w-full ${inputClass}`}
                      />
                    )}
                  </InlineEditor>
                ) : (
                  <div className="flex items-end justify-between gap-4">
                    <Field label={t('fields.fullName')} value={profile?.fullName ?? ''} as="div" />
                    <Button variant="secondary" size="sm" onClick={() => { setNameEdit(true); setNameValue(profile?.fullName ?? ''); }}>
                      {t('name.edit')}
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </Section>

          <Section title={t('preferences.title')}>
            <div className="space-y-5">
              {/* A native select and a two-option group, replacing a hand-rolled dropdown with its own
                  outside-click listener and a sun/moon button that announced "Toggle light/dark mode"
                  without saying which one you were in. */}
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <div className="min-w-0">
                  <label htmlFor={languageId} className="text-label font-medium text-content-primary">
                    {t('preferences.language')}
                  </label>
                  <p className="mt-0.5 text-caption text-content-muted">{t('preferences.languageHint', { brand: BRAND })}</p>
                </div>
                <select
                  id={languageId}
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                  className={`w-auto min-w-36 ${inputClass}`}
                >
                  {supported.map((lang) => (
                    <option key={lang} value={lang}>
                      {LANGUAGE_LABELS[lang]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <div className="min-w-0">
                  <p className="text-label font-medium text-content-primary">{t('preferences.theme')}</p>
                  <p className="mt-0.5 text-caption text-content-muted">{t('preferences.themeHint')}</p>
                </div>
                <ToggleGroup
                  value={[theme]}
                  onValueChange={(next) => {
                    const picked = next[0];
                    if (picked === 'light' || picked === 'dark') setTheme(picked);
                  }}
                  aria-label={t('preferences.theme')}
                >
                  <ToggleGroupItem value="light">{t('common:theme.lightShort')}</ToggleGroupItem>
                  <ToggleGroupItem value="dark">{t('common:theme.darkShort')}</ToggleGroupItem>
                </ToggleGroup>
              </div>
            </div>
          </Section>

          <Section title={t('password.title')}>
            {pwMode ? (
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handlePasswordChange();
                }}
              >
                {/* Current password is required: changing a password now proves
                    knowledge of the old one, so a hijacked session cannot lock
                    the owner out. */}
                {passwordFields.map((field) => (
                  <div key={field.key}>
                    <label htmlFor={`pw-${field.key}`} className="mb-1.5 block text-label font-medium text-content-secondary">
                      {field.label}
                    </label>
                    <input
                      id={`pw-${field.key}`}
                      type="password"
                      autoComplete={field.autoComplete}
                      value={pw[field.key]}
                      onChange={(e) => setPw((p) => ({ ...p, [field.key]: e.target.value }))}
                      aria-describedby={field.hint ? `pw-${field.key}-hint` : undefined}
                      className={`w-full ${inputClass}`}
                    />
                    {field.hint && (
                      <p id={`pw-${field.key}-hint`} className="mt-1.5 text-caption text-content-faint">
                        {field.hint}
                      </p>
                    )}
                  </div>
                ))}
                {pwError && <p role="alert" className="text-caption text-danger-on">{pwError}</p>}
                {pwSuccess && <p role="status" className="text-caption text-success-on">{t('password.success')}</p>}
                <div className="flex gap-2 pt-1">
                  <Button type="submit" size="sm">
                    {t('password.update')}
                  </Button>
                  <Button
                    variant="quiet"
                    size="sm"
                    onClick={() => { setPwMode(false); setPwError(''); setPw({ current: '', next: '', confirm: '' }); }}
                  >
                    {t('password.cancel')}
                  </Button>
                </div>
              </form>
            ) : (
              <ReadRow value={t('password.masked')} empty="" editLabel={t('password.change')} onEdit={() => setPwMode(true)} />
            )}
          </Section>

          <Section title={t('danger.title')}>
            {!deleteConfirm ? (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-label font-medium text-content-primary">{t('danger.lead')}</p>
                  <p className="mt-0.5 text-caption text-content-muted">{t('danger.description')}</p>
                </div>
                <Button variant="danger" size="sm" onClick={() => setDeleteConfirm(true)}>
                  {t('danger.delete')}
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                {/* On the state tokens: this block was `bg-red-900/20` with `text-red-300`, a dark-only
                    recipe that turned into pale pink on pale pink in the light theme — on the one
                    warning in the app about losing everything. */}
                <div role="alert" className="rounded-card border border-danger-border bg-danger-surface p-3">
                  <p className="text-label font-semibold text-danger-on">{t('danger.warningTitle')}</p>
                  <p className="mt-1 text-caption text-danger-on">
                    {t('danger.warningBody')} {t('danger.warningType')}
                  </p>
                </div>
                <label htmlFor={deleteInputId} className="sr-only">
                  {t('danger.inputLabel')}
                </label>
                <input
                  id={deleteInputId}
                  autoFocus
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  value={deleteInput}
                  onChange={(e) => setDeleteInput(e.target.value)}
                  placeholder={t('danger.placeholder')}
                  className={`w-full ${inputClass.replace('border-brand/30', 'border-danger-border')}`}
                />
                <div className="flex gap-2">
                  <Button
                    variant="dangerSolid"
                    size="sm"
                    onClick={() => deleteMutation.mutate()}
                    disabled={deleteInput !== 'DELETE' || deleteMutation.isPending}
                    aria-busy={deleteMutation.isPending}
                  >
                    {deleteMutation.isPending ? t('danger.confirming') : t('danger.confirm')}
                  </Button>
                  <Button variant="quiet" size="sm" onClick={() => { setDeleteConfirm(false); setDeleteInput(''); }}>
                    {t('danger.cancel')}
                  </Button>
                </div>
              </div>
            )}
          </Section>
        </div>

        {/* Right column — bio & organisation context */}
        <div className="space-y-4">
          <Section title={t('aboutMe.title')}>
            {aboutMeEdit ? (
              <InlineEditor
                label={t('aboutMe.title')}
                error={aboutMeError}
                saving={updateMutation.isPending}
                saveLabel={t('aboutMe.save')}
                savingLabel={t('aboutMe.saving')}
                cancelLabel={t('aboutMe.cancel')}
                onSave={handleAboutMeSave}
                onCancel={() => { setAboutMeEdit(false); setAboutMeError(''); }}
              >
                {(control) => (
                  <textarea
                    {...control}
                    autoFocus
                    rows={4}
                    value={aboutMeValue}
                    onChange={(e) => setAboutMeValue(e.target.value)}
                    placeholder={t('aboutMe.placeholder')}
                    className={`w-full resize-y ${inputClass}`}
                  />
                )}
              </InlineEditor>
            ) : (
              <ReadRow
                multiline
                value={profile?.aboutMe}
                empty={t('aboutMe.empty')}
                editLabel={t('aboutMe.edit')}
                onEdit={() => { setAboutMeEdit(true); setAboutMeValue(profile?.aboutMe ?? ''); }}
              />
            )}
          </Section>

          {/* Company name — the rep's own employer as they say it out loud, not the workspace label
              on the tenant. Train sends it to the speech recogniser as a keyterm, so a made-up or
              foreign-sounding name is transcribed instead of guessed at phonetically. Personal and
              self-service, like About me above: nobody should need an admin to fix the spelling of
              their own company. */}
          <Section title={t('companyName.title')}>
            {companyNameEdit ? (
              <InlineEditor
                label={t('companyName.title')}
                hint={t('companyName.hint')}
                error={companyNameError}
                saving={updateMutation.isPending}
                saveLabel={t('companyName.save')}
                savingLabel={t('companyName.saving')}
                cancelLabel={t('companyName.cancel')}
                onSave={handleCompanyNameSave}
                onCancel={() => { setCompanyNameEdit(false); setCompanyNameError(''); }}
              >
                {(control) => (
                  <input
                    {...control}
                    autoFocus
                    type="text"
                    autoComplete="organization"
                    maxLength={100}
                    value={companyNameValue}
                    onChange={(e) => setCompanyNameValue(e.target.value)}
                    placeholder={t('companyName.placeholder')}
                    className={`w-full ${inputClass}`}
                  />
                )}
              </InlineEditor>
            ) : (
              <ReadRow
                value={profile?.companyName}
                empty={t('companyName.empty')}
                editLabel={t('companyName.edit')}
                onEdit={() => { setCompanyNameEdit(true); setCompanyNameValue(profile?.companyName ?? ''); }}
              />
            )}
          </Section>

          <Section title={t('aboutOrg.title')}>
            {aboutOrgEdit && canEditOrg ? (
              <InlineEditor
                label={t('aboutOrg.title')}
                error={aboutOrgError}
                saving={aboutOrgSaving}
                saveLabel={t('aboutOrg.save')}
                savingLabel={t('aboutOrg.saving')}
                cancelLabel={t('aboutOrg.cancel')}
                onSave={() => void handleAboutOrgSave()}
                onCancel={() => { setAboutOrgEdit(false); setAboutOrgError(''); }}
              >
                {(control) => (
                  <textarea
                    {...control}
                    autoFocus
                    rows={4}
                    value={aboutOrgValue}
                    onChange={(e) => setAboutOrgValue(e.target.value)}
                    placeholder={t('aboutOrg.placeholder')}
                    className={`w-full resize-y ${inputClass}`}
                  />
                )}
              </InlineEditor>
            ) : (
              <ReadRow
                multiline
                value={tenant?.about}
                empty={t('aboutOrg.empty')}
                editLabel={canEditOrg ? t('aboutOrg.edit') : undefined}
                onEdit={canEditOrg ? () => { setAboutOrgEdit(true); setAboutOrgValue(tenant?.about ?? ''); } : undefined}
              />
            )}
          </Section>

          {/* Reviewed product capabilities. Sits directly after the organisation
              narrative because it is what supersedes it at generation time: the
              narrative is source material, these are the claims the product is
              allowed to make. */}
          <CapabilityRegistry canEdit={canEditOrg} />
          <BuyerSegments canEdit={canEditOrg} />
          <AccountHistory />

          {/* Proof sits after capabilities because it is scoped to them: a proof
              unit with no capability attached is never used. */}
          <ProofLibrary canEdit={canEditOrg} />
        </div>
      </div>
    </div>
  );
}
