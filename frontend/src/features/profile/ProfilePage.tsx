import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../contexts/AuthContext';
import { useTenant } from '../../contexts/TenantContext';
import { userApi, tenantApi } from '../../api/gateway';
import { qk } from '../../api/queryKeys';
import { STATIC_QUERY } from '../../api/queryDefaults';
import { authClient } from '../../lib/authClient';
import { formatDate } from '../../lib/format';
import { inputClass, btnXsPrimary, btnXsSecondary } from '../../lib/styles';
import { Section, Spinner } from '../../components/ui';
import { Field } from './components/Field';
import { AccountHistory } from './components/AccountHistory';
import { BuyerSegments } from './components/BuyerSegments';
import { CapabilityRegistry } from './components/CapabilityRegistry';
import { ProofLibrary } from './components/ProofLibrary';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';
import { ThemeToggle } from '../../components/ThemeToggle';
import { BRAND } from '../../i18n';

export function ProfilePage() {
  const { t } = useTranslation('profile');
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

  const joinedDate = profile?.createdAt
    ? formatDate(profile.createdAt, 'en-US', { year: 'numeric', month: 'long', day: 'numeric' })
    : '—';

  const canEditOrg = role === 'owner' || role === 'admin' || role === 'superadmin';

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="max-w-[min(1100px,92%)] mx-auto px-[clamp(1rem,2.5vw,2rem)] py-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-lg font-bold text-content-primary">{t('title')}</h1>
        <button
          onClick={() => navigate(-1)}
          className="text-xs text-content-muted hover:text-content-primary flex items-center gap-1"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          {t('back')}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* Left column — account & settings */}
        <div className="space-y-4">
          {/* Info */}
          <Section title={t('profileSection')}>
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label={t('fields.email')} value={user?.email ?? ''} />
                <Field label={t('fields.role')} value={role ?? '—'} />
                <Field label={t('fields.workspace')} value={tenant?.name ?? '—'} />
                <Field label={t('fields.joined')} value={joinedDate} />
              </div>

              {/* Full name */}
              <div className="pt-2 border-t border-brand/15">
                {nameEdit ? (
                  <div className="space-y-2">
                    <label className="text-xs text-content-muted">{t('fields.fullName')}</label>
                    <input
                      autoFocus
                      type="text"
                      value={nameValue}
                      onChange={e => setNameValue(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleNameSave()}
                      placeholder={t('fields.fullNamePlaceholder')}
                      className={`w-full ${inputClass}`}
                    />
                    {nameError && <p className="text-xs text-red-400">{nameError}</p>}
                    <div className="flex gap-2">
                      <button onClick={handleNameSave} disabled={updateMutation.isPending} className={btnXsPrimary}>
                        {updateMutation.isPending ? t('name.saving') : t('name.save')}
                      </button>
                      <button onClick={() => { setNameEdit(false); setNameError(''); }} className={btnXsSecondary}>
                        {t('name.cancel')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs text-content-muted">{t('fields.fullName')}</span>
                      <p className="text-sm font-medium text-content-primary mt-0.5">{profile?.fullName || '—'}</p>
                    </div>
                    <button
                      onClick={() => { setNameEdit(true); setNameValue(profile?.fullName ?? ''); }}
                      className="text-xs text-content-muted hover:text-content-primary font-medium"
                    >
                      {t('name.edit')}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </Section>

          {/* Preferences */}
          <Section title={t('preferences.title')}>
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-content-primary">{t('preferences.language')}</p>
                  <p className="text-xs text-content-muted mt-0.5">{t('preferences.languageHint', { brand: BRAND })}</p>
                </div>
                <LanguageSwitcher />
              </div>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-content-primary">{t('preferences.theme')}</p>
                  <p className="text-xs text-content-muted mt-0.5">{t('preferences.themeHint')}</p>
                </div>
                <ThemeToggle />
              </div>
            </div>
          </Section>

          {/* Password */}
          <Section title={t('password.title')}>
            {pwMode ? (
              <div className="space-y-3">
                <div className="space-y-2">
                  {/* Current password is required: changing a password now proves
                      knowledge of the old one, so a hijacked session cannot lock
                      the owner out. */}
                  {(['current', 'next', 'confirm'] as const).map(k => (
                    <input
                      key={k}
                      type="password"
                      value={pw[k]}
                      onChange={e => setPw(p => ({ ...p, [k]: e.target.value }))}
                      placeholder={t(`password.${k}Placeholder`)}
                      className={`w-full ${inputClass}`}
                    />
                  ))}
                </div>
                {pwError && <p className="text-xs text-red-400">{pwError}</p>}
                {pwSuccess && <p className="text-xs text-green-400">{t('password.success')}</p>}
                <div className="flex gap-2">
                  <button onClick={handlePasswordChange} className={btnXsPrimary}>
                    {t('password.update')}
                  </button>
                  <button
                    onClick={() => { setPwMode(false); setPwError(''); setPw({ current: '', next: '', confirm: '' }); }}
                    className={btnXsSecondary}
                  >
                    {t('password.cancel')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <p className="text-sm text-content-muted">{t('password.masked')}</p>
                <button
                  onClick={() => setPwMode(true)}
                  className="text-xs text-content-muted hover:text-content-primary font-medium"
                >
                  {t('password.change')}
                </button>
              </div>
            )}
          </Section>

          {/* Danger zone */}
          <Section title={t('danger.title')}>
            {!deleteConfirm ? (
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-content-primary font-medium">{t('danger.lead')}</p>
                  <p className="text-xs text-content-muted mt-0.5">{t('danger.description')}</p>
                </div>
                <button
                  onClick={() => setDeleteConfirm(true)}
                  className="px-3 py-1.5 bg-red-900/20 text-red-400 text-xs font-medium rounded-lg hover:bg-red-900/40 border border-red-400"
                >
                  {t('danger.delete')}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="p-3 bg-red-900/20 border border-red-800 rounded-lg">
                  <p className="text-sm font-semibold text-red-300">{t('danger.warningTitle')}</p>
                  <p className="text-xs text-red-400 mt-1">
                    {t('danger.warningBody')} {t('danger.warningType')}
                  </p>
                </div>
                <input
                  autoFocus
                  type="text"
                  value={deleteInput}
                  onChange={e => setDeleteInput(e.target.value)}
                  placeholder={t('danger.placeholder')}
                  className="w-full bg-surface-input/70 border border-red-700 text-content-primary placeholder-content-faint rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                />
                <div className="flex gap-2">
                  <button
                    onClick={() => deleteMutation.mutate()}
                    disabled={deleteInput !== 'DELETE' || deleteMutation.isPending}
                    className="px-3 py-1.5 bg-red-600 text-white text-xs font-medium rounded-lg hover:bg-red-700 disabled:opacity-40"
                  >
                    {deleteMutation.isPending ? t('danger.confirming') : t('danger.confirm')}
                  </button>
                  <button onClick={() => { setDeleteConfirm(false); setDeleteInput(''); }} className={btnXsSecondary}>
                    {t('danger.cancel')}
                  </button>
                </div>
              </div>
            )}
          </Section>
        </div>

        {/* Right column — bio & organisation context */}
        <div className="space-y-4">
          {/* About me */}
          <Section title={t('aboutMe.title')}>
            {aboutMeEdit ? (
              <div className="space-y-2">
                <textarea
                  autoFocus
                  rows={4}
                  value={aboutMeValue}
                  onChange={e => setAboutMeValue(e.target.value)}
                  placeholder={t('aboutMe.placeholder')}
                  className={`w-full ${inputClass} resize-none`}
                />
                {aboutMeError && <p className="text-xs text-red-400">{aboutMeError}</p>}
                <div className="flex gap-2">
                  <button onClick={handleAboutMeSave} disabled={updateMutation.isPending} className={btnXsPrimary}>
                    {updateMutation.isPending ? t('aboutMe.saving') : t('aboutMe.save')}
                  </button>
                  <button onClick={() => { setAboutMeEdit(false); setAboutMeError(''); }} className={btnXsSecondary}>
                    {t('aboutMe.cancel')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-start justify-between gap-4">
                <p className="text-sm text-content-secondary whitespace-pre-wrap flex-1">
                  {profile?.aboutMe || <span className="text-content-muted italic">{t('aboutMe.empty')}</span>}
                </p>
                <button
                  onClick={() => { setAboutMeEdit(true); setAboutMeValue(profile?.aboutMe ?? ''); }}
                  className="text-xs text-content-muted hover:text-content-primary font-medium flex-shrink-0"
                >
                  {t('aboutMe.edit')}
                </button>
              </div>
            )}
          </Section>

          {/* Company name — the rep's own employer as they say it out loud, not the workspace label
              on the tenant. Train sends it to the speech recogniser as a keyterm, so a made-up or
              foreign-sounding name is transcribed instead of guessed at phonetically. Personal and
              self-service, like About me above: nobody should need an admin to fix the spelling of
              their own company. */}
          <Section title={t('companyName.title')}>
            {companyNameEdit ? (
              <div className="space-y-2">
                <input
                  autoFocus
                  type="text"
                  maxLength={100}
                  value={companyNameValue}
                  onChange={e => setCompanyNameValue(e.target.value)}
                  placeholder={t('companyName.placeholder')}
                  className={`w-full ${inputClass}`}
                />
                <p className="text-xs text-content-muted">{t('companyName.hint')}</p>
                {companyNameError && <p className="text-xs text-red-400">{companyNameError}</p>}
                <div className="flex gap-2">
                  <button onClick={handleCompanyNameSave} disabled={updateMutation.isPending} className={btnXsPrimary}>
                    {updateMutation.isPending ? t('companyName.saving') : t('companyName.save')}
                  </button>
                  <button onClick={() => { setCompanyNameEdit(false); setCompanyNameError(''); }} className={btnXsSecondary}>
                    {t('companyName.cancel')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-start justify-between gap-4">
                <p className="text-sm text-content-secondary flex-1">
                  {profile?.companyName || <span className="text-content-muted italic">{t('companyName.empty')}</span>}
                </p>
                <button
                  onClick={() => { setCompanyNameEdit(true); setCompanyNameValue(profile?.companyName ?? ''); }}
                  className="text-xs text-content-muted hover:text-content-primary font-medium flex-shrink-0"
                >
                  {t('companyName.edit')}
                </button>
              </div>
            )}
          </Section>

          {/* About organisation */}
          <Section title={t('aboutOrg.title')}>
            {aboutOrgEdit && canEditOrg ? (
              <div className="space-y-2">
                <textarea
                  autoFocus
                  rows={4}
                  value={aboutOrgValue}
                  onChange={e => setAboutOrgValue(e.target.value)}
                  placeholder={t('aboutOrg.placeholder')}
                  className={`w-full ${inputClass} resize-none`}
                />
                {aboutOrgError && <p className="text-xs text-red-400">{aboutOrgError}</p>}
                <div className="flex gap-2">
                  <button onClick={handleAboutOrgSave} disabled={aboutOrgSaving} className={btnXsPrimary}>
                    {aboutOrgSaving ? t('aboutOrg.saving') : t('aboutOrg.save')}
                  </button>
                  <button onClick={() => { setAboutOrgEdit(false); setAboutOrgError(''); }} className={btnXsSecondary}>
                    {t('aboutOrg.cancel')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-start justify-between gap-4">
                <p className="text-sm text-content-secondary whitespace-pre-wrap flex-1">
                  {tenant?.about || <span className="text-content-muted italic">{t('aboutOrg.empty')}</span>}
                </p>
                {canEditOrg && (
                  <button
                    onClick={() => { setAboutOrgEdit(true); setAboutOrgValue(tenant?.about ?? ''); }}
                    className="text-xs text-content-muted hover:text-content-primary font-medium flex-shrink-0"
                  >
                    {t('aboutOrg.edit')}
                  </button>
                )}
              </div>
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
