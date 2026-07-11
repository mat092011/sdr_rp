import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useTenant } from '../../contexts/TenantContext';
import { useAssistantStore } from './store';

function isEditableTarget(target: EventTarget | null) {
  const element = target as HTMLElement | null;
  return !!element && (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA' || element.isContentEditable);
}

export function AssistantLauncher() {
  const { t } = useTranslation('assistant');
  const { tenant } = useTenant();
  const open = useAssistantStore((state) => state.open);
  const close = useAssistantStore((state) => state.close);
  const enabled = tenant?.settings.features?.assistant === true;

  const toggle = useCallback(() => {
    const currentStatus = useAssistantStore.getState().status;
    if (currentStatus === 'closed') {
      open();
    } else {
      close();
    }
  }, [close, open]);

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.ctrlKey || event.code !== 'Space' || isEditableTarget(event.target)) return;
      event.preventDefault();
      toggle();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [enabled, toggle]);

  if (!enabled) return null;
  return (
    <button type="button" onClick={toggle} title={t('launcher.tooltip')} aria-label={t('launcher.label')} className="inline-flex items-center justify-center rounded-lg border border-brand/20 bg-brand/10 p-2 text-brand-text transition-colors hover:bg-brand/20">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3v4M12 17v4M4.2 6.2 7 9M17 15l2.8 2.8M3 12h4M17 12h4M4.2 17.8 7 15M17 9l2.8-2.8" /><circle cx="12" cy="12" r="3" />
      </svg>
    </button>
  );
}
