import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { useTenant } from '../../contexts/TenantContext';
import { userApi, tenantApi } from '../../api/gateway';
import { qk } from '../../api/queryKeys';
import { STATIC_QUERY } from '../../api/queryDefaults';
import { supabase } from '../../lib/supabase';
import { Section } from './components/Section';
import { Field } from './components/Field';

export function ProfilePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, signOut } = useAuth();
  const { tenant, role, refresh: refreshTenant } = useTenant();
  const { t, i18n } = useTranslation();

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
    },
    onError: (_, vars) => {
      if ('aboutMe' in vars) setAboutMeError(t('profile.saveFailed'));
      else setNameError(t('profile.nameUpdateFailed'));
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
    if (!nameValue.trim()) return setNameError(t('profile.nameEmpty'));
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
      setAboutOrgError(t('profile.saveFailed'));
    } finally {
      setAboutOrgSaving(false);
    }
  };

  const handlePasswordChange = async () => {
    setPwError('');
    setPwSuccess(false);
    if (!pw.next || pw.next.length < 8) return setPwError(t('profile.passwordShort'));
    if (pw.next !== pw.confirm) return setPwError(t('profile.passwordsMatch'));
    const { error } = await supabase.auth.updateUser({ password: pw.next });
    if (error) return setPwError(error.message);
    setPwSuccess(true);
    setPw({ current: '', next: '', confirm: '' });
    setTimeout(() => { setPwMode(false); setPwSuccess(false); }, 2000);
  };

  const locale = i18n.language?.startsWith('de') ? 'de-DE' : 'en-US';
  const joinedDate = profile?.createdAt
    ? new Date(profile.createdAt).toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' })
    : '—';

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64 text-sm text-gray-400">
        {t('common.loading')}
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-4">
      <div className="flex items-center justify-between mb-2">
        <h1 className="text-lg font-bold text-white">{t('profile.title')}</h1>
        <button
          onClick={() => navigate(-1)}
          className="text-xs text-gray-400 hover:text-white flex items-center gap-1"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          {t('common.back')}
        </button>
      </div>

      {/* Info */}
      <Section title={t('profile.profile')}>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label={t('common.email')} value={user?.email ?? ''} />
            <Field label={t('common.role')} value={role ?? '—'} />
            <Field label={t('profile.workspace')} value={tenant?.name ?? '—'} />
            <Field label={t('profile.joined')} value={joinedDate} />
          </div>

          {/* Full name */}
          <div className="pt-2 border-t border-gray-700">
            {nameEdit ? (
              <div className="space-y-2">
                <label className="text-xs text-gray-400">{t('profile.fullName')}</label>
                <input
                  autoFocus
                  type="text"
                  value={nameValue}
                  onChange={e => setNameValue(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleNameSave()}
                  placeholder={t('profile.namePlaceholder')}
                  className="w-full bg-gray-800 border border-gray-600 text-white placeholder-gray-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
                {nameError && <p className="text-xs text-red-400">{nameError}</p>}
                <div className="flex gap-2">
                  <button
                    onClick={handleNameSave}
                    disabled={updateMutation.isPending}
                    className="px-3 py-1.5 bg-brand-600 text-white text-xs font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50"
                  >
                    {updateMutation.isPending ? t('common.saving') : t('common.save')}
                  </button>
                  <button
                    onClick={() => { setNameEdit(false); setNameError(''); }}
                    className="px-3 py-1.5 text-gray-400 text-xs font-medium rounded-lg hover:bg-gray-800"
                  >
                    {t('common.cancel')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs text-gray-400">{t('profile.fullName')}</span>
                  <p className="text-sm font-medium text-white mt-0.5">{profile?.fullName || '—'}</p>
                </div>
                <button
                  onClick={() => { setNameEdit(true); setNameValue(profile?.fullName ?? ''); }}
                  className="text-xs text-brand-600 hover:text-brand-700 font-medium"
                >
                  {t('common.edit')}
                </button>
              </div>
            )}
          </div>
        </div>
      </Section>

      {/* About me */}
      <Section title={t('profile.aboutMe')}>
        {aboutMeEdit ? (
          <div className="space-y-2">
            <textarea
              autoFocus
              rows={4}
              value={aboutMeValue}
              onChange={e => setAboutMeValue(e.target.value)}
              placeholder={t('profile.aboutMePlaceholder')}
              className="w-full bg-gray-800 border border-gray-600 text-white placeholder-gray-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
            />
            {aboutMeError && <p className="text-xs text-red-400">{aboutMeError}</p>}
            <div className="flex gap-2">
              <button
                onClick={handleAboutMeSave}
                disabled={updateMutation.isPending}
                className="px-3 py-1.5 bg-brand-600 text-white text-xs font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50"
              >
                {updateMutation.isPending ? t('common.saving') : t('common.save')}
              </button>
              <button
                onClick={() => { setAboutMeEdit(false); setAboutMeError(''); }}
                className="px-3 py-1.5 text-gray-400 text-xs font-medium rounded-lg hover:bg-gray-800"
              >
                {t('common.cancel')}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-start justify-between gap-4">
            <p className="text-sm text-gray-300 whitespace-pre-wrap flex-1">
              {profile?.aboutMe || <span className="text-gray-400 italic">{t('profile.noBio')}</span>}
            </p>
            <button
              onClick={() => { setAboutMeEdit(true); setAboutMeValue(profile?.aboutMe ?? ''); }}
              className="text-xs text-brand-600 hover:text-brand-700 font-medium flex-shrink-0"
            >
              {t('common.edit')}
            </button>
          </div>
        )}
      </Section>

      {/* About organisation */}
      <Section title={t('profile.aboutOrg')}>
        {aboutOrgEdit && (role === 'owner' || role === 'admin' || role === 'superadmin') ? (
          <div className="space-y-2">
            <textarea
              autoFocus
              rows={4}
              value={aboutOrgValue}
              onChange={e => setAboutOrgValue(e.target.value)}
              placeholder={t('profile.aboutOrgPlaceholder')}
              className="w-full bg-gray-800 border border-gray-600 text-white placeholder-gray-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
            />
            {aboutOrgError && <p className="text-xs text-red-400">{aboutOrgError}</p>}
            <div className="flex gap-2">
              <button
                onClick={handleAboutOrgSave}
                disabled={aboutOrgSaving}
                className="px-3 py-1.5 bg-brand-600 text-white text-xs font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50"
              >
                {aboutOrgSaving ? t('common.saving') : t('common.save')}
              </button>
              <button
                onClick={() => { setAboutOrgEdit(false); setAboutOrgError(''); }}
                className="px-3 py-1.5 text-gray-400 text-xs font-medium rounded-lg hover:bg-gray-800"
              >
                {t('common.cancel')}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-start justify-between gap-4">
            <p className="text-sm text-gray-300 whitespace-pre-wrap flex-1">
              {tenant?.about || <span className="text-gray-400 italic">{t('profile.noOrgDesc')}</span>}
            </p>
            {(role === 'owner' || role === 'admin' || role === 'superadmin') && (
              <button
                onClick={() => { setAboutOrgEdit(true); setAboutOrgValue(tenant?.about ?? ''); }}
                className="text-xs text-brand-600 hover:text-brand-700 font-medium flex-shrink-0"
              >
                {t('common.edit')}
              </button>
            )}
          </div>
        )}
      </Section>

      {/* Password */}
      <Section title={t('profile.password')}>
        {pwMode ? (
          <div className="space-y-3">
            <div className="space-y-2">
              {(['next', 'confirm'] as const).map(k => (
                <input
                  key={k}
                  type="password"
                  value={pw[k]}
                  onChange={e => setPw(p => ({ ...p, [k]: e.target.value }))}
                  placeholder={k === 'next' ? t('profile.newPassword') : t('profile.confirmNewPassword')}
                  className="w-full bg-gray-800 border border-gray-600 text-white placeholder-gray-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              ))}
            </div>
            {pwError && <p className="text-xs text-red-400">{pwError}</p>}
            {pwSuccess && <p className="text-xs text-green-400">{t('profile.passwordUpdated')}</p>}
            <div className="flex gap-2">
              <button
                onClick={handlePasswordChange}
                className="px-3 py-1.5 bg-brand-600 text-white text-xs font-medium rounded-lg hover:bg-brand-700"
              >
                {t('profile.updatePassword')}
              </button>
              <button
                onClick={() => { setPwMode(false); setPwError(''); setPw({ current: '', next: '', confirm: '' }); }}
                className="px-3 py-1.5 text-gray-400 text-xs font-medium rounded-lg hover:bg-gray-800"
              >
                {t('common.cancel')}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-400">••••••••</p>
            <button
              onClick={() => setPwMode(true)}
              className="text-xs text-brand-600 hover:text-brand-700 font-medium"
            >
              {t('profile.change')}
            </button>
          </div>
        )}
      </Section>

      {/* Danger zone */}
      <Section title={t('profile.dangerZone')}>
        {!deleteConfirm ? (
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-white font-medium">{t('profile.deleteAccount')}</p>
              <p className="text-xs text-gray-400 mt-0.5">{t('profile.deleteDesc')}</p>
            </div>
            <button
              onClick={() => setDeleteConfirm(true)}
              className="px-3 py-1.5 bg-red-900/20 text-red-400 text-xs font-medium rounded-lg hover:bg-red-900/40 border border-red-400"
            >
              {t('common.delete')}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="p-3 bg-red-900/20 border border-red-800 rounded-lg">
              <p className="text-sm font-semibold text-red-300">{t('profile.deleteWarning')}</p>
              <p className="text-xs text-red-400 mt-1">
                {t('profile.deleteExplain')}{' '}
                {t('profile.typeDelete')}
              </p>
            </div>
            <input
              autoFocus
              type="text"
              value={deleteInput}
              onChange={e => setDeleteInput(e.target.value)}
              placeholder={t('profile.deletePlaceholder')}
              className="w-full bg-gray-800 border border-red-700 text-white placeholder-gray-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
            />
            <div className="flex gap-2">
              <button
                onClick={() => deleteMutation.mutate()}
                disabled={deleteInput !== 'DELETE' || deleteMutation.isPending}
                className="px-3 py-1.5 bg-red-600 text-white text-xs font-medium rounded-lg hover:bg-red-700 disabled:opacity-40"
              >
                {deleteMutation.isPending ? t('profile.deleting') : t('profile.permanentlyDelete')}
              </button>
              <button
                onClick={() => { setDeleteConfirm(false); setDeleteInput(''); }}
                className="px-3 py-1.5 text-gray-400 text-xs font-medium rounded-lg hover:bg-gray-800"
              >
                {t('common.cancel')}
              </button>
            </div>
          </div>
        )}
      </Section>
    </div>
  );
}
