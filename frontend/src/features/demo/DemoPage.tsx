import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Seo } from '../../seo/Seo';
import { BRAND } from '../../i18n';
import { useLocale } from '../../contexts/LocaleContext';
import type { DemoActivateResponse } from '../../api/gateway';
import { DemoHeader } from './components/DemoHeader';
import { DemoFooter } from './components/DemoFooter';
import { DemoSignupForm } from './components/DemoSignupForm';
import { DemoOtpForm } from './components/DemoOtpForm';
import { capture, resolveAttribution, attributionProps } from './demo.analytics';
import { MarketingGround } from '../landing/components/MarketingGround';
import './demo.css';

/**
 * The scenario a demo user lands in.
 *
 * Discovery rather than a cold call: a first-time evaluator learns more from a
 * conversation than from being hung up on, and difficulty 2 is the "realistic"
 * setting rather than the brutal one. Passed as query parameters so the link
 * survives a refresh and can be shared into a follow-up email.
 */
const DEMO_SCENARIO = '/train?callType=discovery&difficulty=2&demo=1';

type Step = 'form' | 'code' | 'done';

/**
 * The self-serve demo funnel, start to finish, on one page.
 *
 * Three states and no navigation between them, because nothing must be lost: the
 * signup form stays mounted behind the code step, so going back keeps every field
 * as it was, and a failed code does not cost the registration.
 *
 * Deliberately not built from `features/landing`'s components: those carry
 * `Reveal` and `landing.css` (a WebGL contour field and a pinned scroll deck),
 * and this page is meant to be plain, fast and legible on a phone.
 */
export function DemoPage() {
  const { t } = useTranslation(['demo', 'common']);
  const { language } = useLocale();
  const navigate = useNavigate();

  const [step, setStep] = useState<Step>('form');
  const [email, setEmail] = useState('');
  const [result, setResult] = useState<DemoActivateResponse | null>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const viewedRef = useRef(false);
  const resendRef = useRef<(() => Promise<unknown>) | null>(null);
  const attentionTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [formAttention, setFormAttention] = useState(false);

  useEffect(() => {
    // Step 0 of the funnel. Kept separate from PostHog's autocaptured `$pageview`
    // so it is not coupled to the SDK's history-change semantics, and latched so a
    // re-render or a language switch does not double-count the visit.
    if (viewedRef.current) return;
    viewedRef.current = true;
    capture('demo_page_viewed', { locale: language, ...attributionProps(resolveAttribution()) });
  }, [language]);

  useEffect(
    () => () => {
      if (attentionTimeoutRef.current) clearTimeout(attentionTimeoutRef.current);
    },
    [],
  );

  const scrollToForm = (placement: 'hero' | 'mid') => {
    capture('demo_cta_clicked', { locale: language, placement });
    if (attentionTimeoutRef.current) clearTimeout(attentionTimeoutRef.current);
    setFormAttention(false);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    formRef.current?.querySelector<HTMLElement>('#demo-fullName')?.focus({ preventScroll: true });
    // The button has moved the visitor's attention to the form. A single, brief
    // ring confirms the destination without turning this utility page into a
    // scroll-animation sequence.
    requestAnimationFrame(() => {
      setFormAttention(true);
      attentionTimeoutRef.current = setTimeout(() => setFormAttention(false), 850);
    });
  };

  const startScenario = () => {
    const target = result?.demo ? DEMO_SCENARIO : (result?.redirect ?? '/dashboard');
    if (result?.demo) {
      capture('demo_scenario_opened', {
        locale: language,
        call_type: 'discovery',
        difficulty: 2,
      });
    }
    navigate(target);
  };

  const points = ['one', 'two', 'three'] as const;

  return (
    <div
      className="mkt-page mkt-demo-page"
      style={{
        background: 'var(--color-mkt-canvas)',
        minHeight: '100svh',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <Seo route="/demo" />
      <DemoHeader />

      {/* The decorative contour field is the same shared, lazy-loaded surface as
          the landing hero. It starts below the page header, so the logo and
          language control retain their own stable navigation surface. The form
          keeps its opaque card, so its controls stay calm and readable while the
          surrounding page gains the same motion. */}
      <MarketingGround className="mkt-demo-ground" opacity={0.28} scale={1.35}>
        {/* First screen. `svh` rather than `vh`: on a phone the browser chrome makes
            `vh` taller than the visible area, which is exactly how a "visible without
            scrolling" button ends up below the fold. */}
        <section
          className="mkt-demo-hero"
          style={{
            minHeight: 'calc(100svh - 5rem)',
          }}
        >
          <div className="mkt-demo-intro">
            <h1 className="mkt-h1 mkt-demo-title">
              {t('hero.title')}
            </h1>
            <p className="mkt-lead mkt-demo-lead">
              {t('hero.subtitle', { brand: BRAND })}
            </p>

            {/* The page's one call to action, repeated but never varied. On a phone
                the form sits below this, so the button scrolls to it; on a desktop
                the form is already beside it and this is a focus shortcut. */}
            <button
              type="button"
              onClick={() => scrollToForm('hero')}
              className="mkt-btn mkt-btn-primary mkt-demo-cta"
              style={{ cursor: 'pointer' }}
            >
              {t('common:actions.tryFree')}
            </button>
          </div>

          <div ref={formRef} className="mkt-demo-form-shell" data-attention={formAttention || undefined}>
            {/* Kept mounted behind the code step — unmounting it is how "entered data
                must never be cleared" gets broken by accident. */}
            <div hidden={step !== 'form'}>
              <DemoSignupForm
                onSent={(sentTo, resend) => {
                  setEmail(sentTo);
                  resendRef.current = resend;
                  setStep('code');
                }}
              />
            </div>

            {step === 'code' && (
              <DemoOtpForm
                email={email}
                // Re-sending goes back through /demo/signup rather than Better Auth
                // directly, so the same rate limit and the same record apply, and the
                // row is refreshed rather than duplicated.
                onResend={() => resendRef.current?.() ?? Promise.resolve()}
                onVerified={(activation) => {
                  setResult(activation);
                  setStep('done');
                }}
                onBack={() => setStep('form')}
              />
            )}

            {step === 'done' && (
              <div
                role="status"
                className="mkt-card mkt-demo-result"
              >
                <div className="mkt-h2" style={{ fontSize: '1.35rem', margin: 0 }}>
                  {result?.demo ? t('done.title') : t('done.existingTitle')}
                </div>
                <p style={{ fontSize: '0.95rem', lineHeight: 1.7, color: 'var(--color-mkt-pencil)', margin: 0 }}>
                  {result?.demo ? t('done.subtitle') : t('done.existingSubtitle', { brand: BRAND })}
                </p>
                <button
                  type="button"
                  onClick={startScenario}
                  className="mkt-btn mkt-btn-primary w-full"
                  style={{ cursor: 'pointer' }}
                >
                  {result?.demo ? t('done.cta') : t('done.existingCta')}
                </button>
              </div>
            )}
          </div>
        </section>
      </MarketingGround>

      <section
        className="mkt-demo-points"
      >
        {points.map((key) => (
          <div className="mkt-demo-point" key={key}>
            <h2
              className="mkt-demo-point-title"
            >
              {t(`points.${key}.title`)}
            </h2>
            <p className="mkt-demo-point-body">
              {t(`points.${key}.body`)}
            </p>
          </div>
        ))}
      </section>

      {step === 'form' && (
        <section className="mkt-demo-bottom-cta">
          <button
            type="button"
            onClick={() => scrollToForm('mid')}
            className="mkt-btn mkt-btn-primary mkt-demo-cta"
            style={{ cursor: 'pointer' }}
          >
            {t('common:actions.tryFree')}
          </button>
        </section>
      )}

      <div style={{ marginTop: 'auto' }}>
        <DemoFooter />
      </div>
    </div>
  );
}
