import { useEffect, useRef } from 'react';
import { ToggleGroup, ToggleGroupItem } from '../../components/ui/base';
import { useTranslation } from 'react-i18next';
import { TranscriptFeed } from './TranscriptFeed';
import { useAssistantSession } from './useAssistantSession';
import { useAssistantStore } from './store';
import { ActionCard } from './ActionCard';
import { Orb } from './Orb';
import { AssistantInput } from './AssistantInput';

export function AssistantOverlay() {
  const { t } = useTranslation('assistant');
  const audioRef = useRef<HTMLAudioElement>(null);
  const { close, micStream, remoteStream, sendText, switchMode } = useAssistantSession(audioRef);
  const status = useAssistantStore((state) => state.status);
  const mode = useAssistantStore((state) => state.mode);
  const transcript = useAssistantStore((state) => state.transcript);
  const actions = useAssistantStore((state) => state.actions);
  const undock = useAssistantStore((state) => state.undock);
  const errorMessage = useAssistantStore((state) => state.errorMessage);
  const fallbackNotice = useAssistantStore((state) => state.fallbackNotice);
  const textBusy = useAssistantStore((state) => state.textBusy);

  useEffect(() => {
    if (status === 'closed') return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [close, status]);

  if (status === 'closed') return null;
  const label = status === 'error' ? errorMessage ?? t('status.error') : t(`status.${status}`);
  return (
    <>
      <audio ref={audioRef} autoPlay className="hidden" />
      {status === 'docked' ? (
        <div className="fixed bottom-6 right-6 z-55 flex animate-[riseIn_var(--dur-base)_var(--ease-out-expo)_both] items-center gap-2 rounded-full p-2 pl-3 backdrop-blur-sm" style={{ background: 'rgb(var(--surface-card) / 0.85)', border: '1px solid rgb(var(--brand-rgb) / 0.2)', boxShadow: '0 8px 32px rgb(var(--surface-page) / 0.4)' }}>
          <button type="button" onClick={undock} className="flex items-center gap-2" aria-label={t('dock.expand')} title={t('dock.expand')}>
            <Orb micStream={micStream} remoteStream={remoteStream} status={status} size={40} />
            <span className="pr-1 text-xs font-medium text-content-secondary">{t('dock.expand')}</span>
          </button>
          <button type="button" onClick={close} className="rounded-full p-1 text-content-muted hover:bg-brand/10 hover:text-content-primary" aria-label={t('overlay.close')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path strokeLinecap="round" d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
        </div>
      ) : (
        <div className="fixed inset-0 z-110 overflow-y-auto px-4 py-8" style={{ background: 'radial-gradient(circle at 50% 27%, rgb(var(--brand-rgb) / 0.16), transparent 31%), rgb(var(--surface-page) / 0.8)', backdropFilter: 'blur(18px)', animation: 'fadeIn var(--dur-base) ease both' }} role="dialog" aria-modal="true" aria-label={t('launcher.label')}>
          <button type="button" onClick={close} className="absolute right-5 top-5 rounded-lg p-2 text-content-muted transition-colors hover:bg-brand/10 hover:text-content-primary" aria-label={t('overlay.close')}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path strokeLinecap="round" d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
          <div className="mx-auto flex w-full max-w-6xl animate-[overlayContentIn_var(--dur-base)_ease-out_both] flex-col items-center pt-[8vh]">
            {/* The shared group selector, not a hand-drawn one (2026-09-07). This was
                two buttons painted `bg-brand-600 text-white` when pressed — the same
                control the dashboard's period filter and the history page's vote
                filter already get from `.toggle-pill`, drawn a fourth way, with no
                roving tabindex and no arrow keys. Base UI hands back an array even
                with `multiple: false`, and pressing the pressed half empties it, so
                the guard is the same one `ModeToggle` documents. */}
            <div className="mb-4">
              <ToggleGroup
                value={[mode]}
                onValueChange={(next) => {
                  const picked = next[0];
                  if (picked === 'text' || picked === 'voice') switchMode(picked);
                }}
                aria-label={t('mode.toggleLabel')}
              >
                <ToggleGroupItem value="text">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" /></svg>
                  <span className="sr-only">{t('mode.text')}</span>
                </ToggleGroupItem>
                <ToggleGroupItem value="voice">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3" /><path strokeLinecap="round" d="M5 10a7 7 0 0 0 14 0M12 17v4M8 21h8" /></svg>
                  <span className="sr-only">{t('mode.voice')}</span>
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
            <Orb micStream={micStream} remoteStream={remoteStream} status={status} size={220} />
            <p className="mt-3 min-h-6 text-sm font-medium text-content-secondary">{label}</p>
            {fallbackNotice && <p className="mt-1 text-xs text-content-muted">{fallbackNotice}</p>}
            <div className="mt-8 flex w-full flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
              <div className="flex justify-center"><TranscriptFeed entries={transcript} /></div>
              {actions.length > 0 && <div className="flex w-full flex-col gap-3 px-2 lg:max-h-[40vh] lg:overflow-y-auto">{actions.map((action) => <ActionCard key={action.id} action={action} />)}</div>}
            </div>
            <div className="mt-5 flex w-full justify-center"><AssistantInput onSend={sendText} disabled={textBusy} autoFocus={mode === 'text'} /></div>
          </div>
        </div>
      )}
    </>
  );
}
