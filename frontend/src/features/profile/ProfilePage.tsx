import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../contexts/AuthContext';
import { useTenant } from '../../contexts/TenantContext';
import { userApi, tenantApi } from '../../api/gateway';
import { supabase } from '../../lib/supabase';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-gray-900 border border-gray-700 rounded-xl p-6">
      <h2 className="text-sm font-semibold text-white mb-4">{title}</h2>
      {children}
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-gray-400">{label}</span>
      <span className="text-sm text-white font-medium">{value || '—'}</span>
    </div>
  );
}

export function ProfilePage() {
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

  const [pwMode, setPwMode] = useState(false);
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState(false);

  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [deleteInput, setDeleteInput] = useState('');

  const { data: profile, isLoading } = useQuery({
    queryKey: ['profile'],
    queryFn: userApi.getMe,
  });

  const updateMutation = useMutation({
    mutationFn: userApi.updateMe,
    onSuccess: (data) => {
      queryClient.setQueryData(['profile'], data);
      setNameEdit(false);
      setNameError('');
      setAboutMeEdit(false);
      setAboutMeError('');
    },
    onError: (_, vars) => {
      if ('aboutMe' in vars) setAboutMeError('Failed to save.');
      else setNameError('Failed to update name.');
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
    if (!nameValue.trim()) return setNameError('Name cannot be empty.');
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
      setAboutOrgError('Failed to save.');
    } finally {
      setAboutOrgSaving(false);
    }
  };

  const handlePasswordChange = async () => {
    setPwError('');
    setPwSuccess(false);
    if (!pw.next || pw.next.length < 8) return setPwError('Password must be at least 8 characters.');
    if (pw.next !== pw.confirm) return setPwError('Passwords do not match.');
    const { error } = await supabase.auth.updateUser({ password: pw.next });
    if (error) return setPwError(error.message);
    setPwSuccess(true);
    setPw({ current: '', next: '', confirm: '' });
    setTimeout(() => { setPwMode(false); setPwSuccess(false); }, 2000);
  };

  const joinedDate = profile?.createdAt
    ? new Date(profile.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
    : '—';

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64 text-sm text-gray-400">
        Loading...
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-4">
      <div className="flex items-center justify-between mb-2">
        <h1 className="text-lg font-bold text-white">Account</h1>
        <button
          onClick={() => navigate(-1)}
          className="text-xs text-gray-400 hover:text-white flex items-center gap-1"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back
        </button>
      </div>

      {/* Info */}
      <Section title="Profile">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Email" value={user?.email ?? ''} />
            <Field label="Role" value={role ?? '—'} />
            <Field label="Workspace" value={tenant?.name ?? '—'} />
            <Field label="Joined" value={joinedDate} />
          </div>

          {/* Full name */}
          <div className="pt-2 border-t border-gray-700">
            {nameEdit ? (
              <div className="space-y-2">
                <label className="text-xs text-gray-400">Full name</label>
                <input
                  autoFocus
                  type="text"
                  value={nameValue}
                  onChange={e => setNameValue(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleNameSave()}
                  placeholder="Your name"
                  className="w-full bg-gray-800 border border-gray-600 text-white placeholder-gray-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
                {nameError && <p className="text-xs text-red-400">{nameError}</p>}
                <div className="flex gap-2">
                  <button
                    onClick={handleNameSave}
                    disabled={updateMutation.isPending}
                    className="px-3 py-1.5 bg-brand-600 text-white text-xs font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50"
                  >
                    {updateMutation.isPending ? 'Saving…' : 'Save'}
                  </button>
                  <button
                    onClick={() => { setNameEdit(false); setNameError(''); }}
                    className="px-3 py-1.5 text-gray-400 text-xs font-medium rounded-lg hover:bg-gray-800"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs text-gray-400">Full name</span>
                  <p className="text-sm font-medium text-white mt-0.5">{profile?.fullName || '—'}</p>
                </div>
                <button
                  onClick={() => { setNameEdit(true); setNameValue(profile?.fullName ?? ''); }}
                  className="text-xs text-brand-600 hover:text-brand-700 font-medium"
                >
                  Edit
                </button>
              </div>
            )}
          </div>
        </div>
      </Section>

      {/* About me */}
      <Section title="About me">
        {aboutMeEdit ? (
          <div className="space-y-2">
            <textarea
              autoFocus
              rows={4}
              value={aboutMeValue}
              onChange={e => setAboutMeValue(e.target.value)}
              placeholder="Tell your team a bit about yourself, your role, what you sell..."
              className="w-full bg-gray-800 border border-gray-600 text-white placeholder-gray-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
            />
            {aboutMeError && <p className="text-xs text-red-400">{aboutMeError}</p>}
            <div className="flex gap-2">
              <button
                onClick={handleAboutMeSave}
                disabled={updateMutation.isPending}
                className="px-3 py-1.5 bg-brand-600 text-white text-xs font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50"
              >
                {updateMutation.isPending ? 'Saving…' : 'Save'}
              </button>
              <button
                onClick={() => { setAboutMeEdit(false); setAboutMeError(''); }}
                className="px-3 py-1.5 text-gray-400 text-xs font-medium rounded-lg hover:bg-gray-800"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-start justify-between gap-4">
            <p className="text-sm text-gray-300 whitespace-pre-wrap flex-1">
              {profile?.aboutMe || <span className="text-gray-400 italic">No bio yet.</span>}
            </p>
            <button
              onClick={() => { setAboutMeEdit(true); setAboutMeValue(profile?.aboutMe ?? ''); }}
              className="text-xs text-brand-600 hover:text-brand-700 font-medium flex-shrink-0"
            >
              Edit
            </button>
          </div>
        )}
      </Section>

      {/* About organisation */}
      <Section title="About organisation">
        {aboutOrgEdit && (role === 'owner' || role === 'admin' || role === 'superadmin') ? (
          <div className="space-y-2">
            <textarea
              autoFocus
              rows={4}
              value={aboutOrgValue}
              onChange={e => setAboutOrgValue(e.target.value)}
              placeholder="Describe your company, product, ICP, value proposition..."
              className="w-full bg-gray-800 border border-gray-600 text-white placeholder-gray-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
            />
            {aboutOrgError && <p className="text-xs text-red-400">{aboutOrgError}</p>}
            <div className="flex gap-2">
              <button
                onClick={handleAboutOrgSave}
                disabled={aboutOrgSaving}
                className="px-3 py-1.5 bg-brand-600 text-white text-xs font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50"
              >
                {aboutOrgSaving ? 'Saving…' : 'Save'}
              </button>
              <button
                onClick={() => { setAboutOrgEdit(false); setAboutOrgError(''); }}
                className="px-3 py-1.5 text-gray-400 text-xs font-medium rounded-lg hover:bg-gray-800"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-start justify-between gap-4">
            <p className="text-sm text-gray-300 whitespace-pre-wrap flex-1">
              {tenant?.about || <span className="text-gray-400 italic">No organisation description yet.</span>}
            </p>
            {(role === 'owner' || role === 'admin' || role === 'superadmin') && (
              <button
                onClick={() => { setAboutOrgEdit(true); setAboutOrgValue(tenant?.about ?? ''); }}
                className="text-xs text-brand-600 hover:text-brand-700 font-medium flex-shrink-0"
              >
                Edit
              </button>
            )}
          </div>
        )}
      </Section>

      {/* Password */}
      <Section title="Password">
        {pwMode ? (
          <div className="space-y-3">
            <div className="space-y-2">
              {(['next', 'confirm'] as const).map(k => (
                <input
                  key={k}
                  type="password"
                  value={pw[k]}
                  onChange={e => setPw(p => ({ ...p, [k]: e.target.value }))}
                  placeholder={k === 'next' ? 'New password' : 'Confirm new password'}
                  className="w-full bg-gray-800 border border-gray-600 text-white placeholder-gray-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              ))}
            </div>
            {pwError && <p className="text-xs text-red-400">{pwError}</p>}
            {pwSuccess && <p className="text-xs text-green-400">Password updated.</p>}
            <div className="flex gap-2">
              <button
                onClick={handlePasswordChange}
                className="px-3 py-1.5 bg-brand-600 text-white text-xs font-medium rounded-lg hover:bg-brand-700"
              >
                Update password
              </button>
              <button
                onClick={() => { setPwMode(false); setPwError(''); setPw({ current: '', next: '', confirm: '' }); }}
                className="px-3 py-1.5 text-gray-400 text-xs font-medium rounded-lg hover:bg-gray-800"
              >
                Cancel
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
              Change
            </button>
          </div>
        )}
      </Section>

      {/* Danger zone */}
      <Section title="Danger zone">
        {!deleteConfirm ? (
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-white font-medium">Delete account</p>
              <p className="text-xs text-gray-400 mt-0.5">Permanently remove your account and all data.</p>
            </div>
            <button
              onClick={() => setDeleteConfirm(true)}
              className="px-3 py-1.5 bg-red-900/20 text-red-400 text-xs font-medium rounded-lg hover:bg-red-900/40 border border-red-400"
            >
              Delete
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="p-3 bg-red-900/20 border border-red-800 rounded-lg">
              <p className="text-sm font-semibold text-red-300">This cannot be undone.</p>
              <p className="text-xs text-red-400 mt-1">
                Your account, usage history, and access will be permanently deleted.
                Type <strong>DELETE</strong> to confirm.
              </p>
            </div>
            <input
              autoFocus
              type="text"
              value={deleteInput}
              onChange={e => setDeleteInput(e.target.value)}
              placeholder="Type DELETE to confirm"
              className="w-full bg-gray-800 border border-red-700 text-white placeholder-gray-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
            />
            <div className="flex gap-2">
              <button
                onClick={() => deleteMutation.mutate()}
                disabled={deleteInput !== 'DELETE' || deleteMutation.isPending}
                className="px-3 py-1.5 bg-red-600 text-white text-xs font-medium rounded-lg hover:bg-red-700 disabled:opacity-40"
              >
                {deleteMutation.isPending ? 'Deleting…' : 'Permanently delete'}
              </button>
              <button
                onClick={() => { setDeleteConfirm(false); setDeleteInput(''); }}
                className="px-3 py-1.5 text-gray-400 text-xs font-medium rounded-lg hover:bg-gray-800"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </Section>
    </div>
  );
}
