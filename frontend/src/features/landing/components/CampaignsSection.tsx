import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Reveal } from './Reveal';

/**
 * Campaigns — the section that answers the showcase.
 *
 * ## Why it exists, and why it is placed here
 *
 * The deck above it walks four jobs: a practice call, its report, research, and a
 * generated email. Every one of them is a VERB, and every one of them is stateless
 * — it produces one artefact and forgets. Read in a row they are four good tools
 * and no product, which is the exact objection the page had no answer to.
 *
 * A campaign is the noun. It is a project with a goal, a brief and an ICP; the
 * four verbs run INSIDE it, read their context from it, and hand what they made
 * back to it. So this section can only stand after the showcase — it is the thing
 * that makes the four cards one thing, and before them there is nothing yet to
 * gather.
 *
 * ## The ground goes back to light, deliberately
 *
 * `FeaturesSection` paints `--color-mkt-night` and ends where the deck does. This
 * section takes the canvas back, which gives the dark slab a defined bottom edge
 * and restores the page's rhythm — light hero, one dark chapter, light close. The
 * alternative, extending night through a second full section, buys a three-screen
 * dark run whose only argument is that the section before it was dark.
 *
 * NO CONTOUR FIELD HERE, and that is a decision rather than an omission. The field
 * is a WebGL canvas; the hero and the closing CTA already mount one each, and this
 * page's critical path is its own biggest problem. What the field would have bought
 * is presence, and presence is available for free from the rule this whole surface
 * is built on: separate by lightness and a hairline, never by a shadow. The dossier
 * gets three tones and two hairlines — canvas section, card plinth, canvas panel —
 * which is the same object standing up without a renderer behind it.
 *
 * ## One authored moment: the campaign assembles
 *
 * Everything in the panel is at its final state in the markup and the CSS animates
 * it in on first sight — the readiness bar travels, its percentage counts with the
 * bar rather than beside it, and the four attached rows arrive in sequence. It
 * fires ONCE, from an `IntersectionObserver` that disconnects, because this is an
 * entrance and not a state: a panel that re-assembles every time it is scrolled
 * past is a loop, and a loop asks to be watched.
 *
 * The percentage counts in CSS, through a registered `<integer>` custom property
 * read back by `counter()` — see `.mkt-camp-pct` in `landing.css`. That is one
 * clock rather than two: a `requestAnimationFrame` counter beside a CSS bar is the
 * same drift the showcase's rail exists to avoid, one section up.
 */

/**
 * The glyphs are the app's, path for path, from `components/layout/tree.tsx` —
 * the same sidebar rows a visitor meets after signing in, and the same argument
 * `StepLabel` makes for the deck's four cards: a landing page that teaches an
 * iconography the product then contradicts has taught the wrong thing.
 *
 * `leads` is the one exception and has no app row to copy, because Apollo leads
 * live inside a campaign rather than in the tree. It is Heroicons outline's
 * `users`, which is the library the other four come from, at the same 24-viewBox
 * and stroke, so it belongs to the set rather than sitting beside it.
 */
const GLYPHS = {
  campaigns:
    'M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
  research: 'M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z',
  calls:
    'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  emails:
    'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
  leads:
    'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z',
} as const;

function Glyph({ name, size = 15 }: { name: keyof typeof GLYPHS; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={GLYPHS[name]} />
    </svg>
  );
}

/**
 * The panel's interior is English in every locale, and the rule is the deck's:
 * this is a picture of a product whose interface is English, not page copy. The
 * translated argument is the column beside it.
 *
 * IT IS ALSO INTERNALLY CONSISTENT, which matters more here than on a mock that
 * shows one screen. Seven of the nine checks below are satisfied, and 7/9 is the
 * 78 the bar travels to — the product computes that percentage from exactly this
 * list, so a round marketing number over a list that does not add up to it would
 * be the one detail a reader can check and catch.
 */
const CHECKS: { name: string; done: boolean }[] = [
  { name: 'Goal', done: true },
  { name: 'Capabilities', done: true },
  { name: 'Workflows', done: true },
  { name: 'Buyer titles', done: true },
  { name: 'Customer proof', done: true },
  { name: 'Pain points', done: true },
  { name: 'What it does', done: true },
  { name: 'Objections', done: false },
  { name: 'Tone', done: false },
];

const READY_PCT = Math.round((CHECKS.filter((c) => c.done).length / CHECKS.length) * 100);

/** What the four verbs handed back. These are the rows that fly in. */
const ATTACHED: { glyph: keyof typeof GLYPHS; name: string; detail: string; tag?: string }[] = [
  { glyph: 'research', name: 'Research', detail: 'Nubank · 6 signals', tag: 'Primary' },
  { glyph: 'leads', name: 'Leads', detail: '38 imported from Apollo' },
  { glyph: 'calls', name: 'Calls', detail: '7 practice runs · last grade B+' },
  { glyph: 'emails', name: 'Emails', detail: '24 saved · PAS, SPIN' },
];

/**
 * Fires once, then disconnects.
 *
 * `Reveal` already owns the section's arrival and could not own this one too: it
 * writes inline `opacity`/`transform` on a wrapper, and what the panel needs is a
 * flag its own descendants can key several different animations off. Same
 * observer contract as `Reveal` — one threshold, one shot — so the two agree about
 * when the section is on screen.
 */
function useAssembled<T extends HTMLElement>(ref: React.RefObject<T | null>) {
  const [on, setOn] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setOn(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setOn(true);
        io.disconnect();
      },
      { threshold: 0.25 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);

  return on;
}

function CampaignDossier() {
  const panel = useRef<HTMLDivElement>(null);
  const assembled = useAssembled(panel);

  return (
    <div className="mkt-camp-plinth">
      <div
        className="mkt-camp-dossier mkt-mock"
        ref={panel}
        {...(assembled ? { 'data-assembled': '' } : {})}
      >
        <div className="mkt-mock-bar mkt-camp-bar">
          <span className="mkt-mock-name">
            <Glyph name="campaigns" />
            Campaigns
          </span>
          <span className="mkt-camp-name">Stripe · Q3 LatAm expansion</span>
          <span className="mkt-mock-tag" data-tone="ok">
            Active
          </span>
        </div>

        <div className="mkt-mock-body mkt-camp-body">
          <section className="mkt-camp-block">
            <h4 className="mkt-mock-head">Goal</h4>
            <p className="mkt-camp-goal">
              Land three pilots with fintech platform teams in LatAm before the end of Q3.
            </p>
          </section>

          <section className="mkt-camp-block">
            <div className="mkt-camp-ready-head">
              <h4 className="mkt-mock-head">Ready to generate</h4>
              {/* Empty and hidden from the tree on purpose. The digits are drawn
                  by `counter()` off a registered integer that the bar's own
                  animation drives, so a text child here would be a SECOND copy of
                  the number — read twice by a screen reader, and stale for the
                  850ms the counter is still climbing. The accessible reading is on
                  the track below, where the bar's label belongs anyway. Where
                  `@property` is missing the counter still resolves against the
                  declared value and prints 78 without moving. */}
              <span
                className="mkt-camp-pct"
                aria-hidden="true"
                style={{ '--mkt-camp-n': String(READY_PCT) } as React.CSSProperties}
              />
            </div>
            <div
              className="mkt-camp-track"
              role="img"
              aria-label={`Campaign context ${READY_PCT}% complete`}
            >
              <span
                className="mkt-camp-fill"
                style={{ '--mkt-camp-pct': `${READY_PCT}%` } as React.CSSProperties}
              />
            </div>

            <ul className="mkt-camp-checks">
              {CHECKS.map((c, i) => (
                <li
                  key={c.name}
                  className="mkt-camp-check"
                  style={{ '--i': i } as React.CSSProperties}
                  {...(c.done ? { 'data-done': '' } : {})}
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
                    {c.done ? (
                      <path
                        d="M5 13l4 4L19 7"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ) : (
                      <circle
                        cx="12"
                        cy="12"
                        r="7"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeDasharray="3 3.5"
                      />
                    )}
                  </svg>
                  {c.name}
                </li>
              ))}
            </ul>

            {/* The product's own sentence, not a marketing paraphrase of it —
                `readiness.impact.without_objections` in `campaigns.json`. It is
                the single most persuasive thing the feature does, which is to
                cost out an empty field instead of merely flagging it. */}
            <p className="mkt-camp-impact">
              <b>Objections</b> — lets emails pre-empt the usual pushback.
            </p>
          </section>

          <section className="mkt-camp-block">
            <h4 className="mkt-mock-head">Attached</h4>
            <ul className="mkt-camp-attached">
              {ATTACHED.map((a, i) => (
                <li
                  key={a.name}
                  className="mkt-camp-item"
                  style={{ '--i': i } as React.CSSProperties}
                >
                  <span className="mkt-camp-item-glyph">
                    <Glyph name={a.glyph} size={14} />
                  </span>
                  <span className="mkt-camp-item-name">{a.name}</span>
                  <span className="mkt-camp-item-detail">{a.detail}</span>
                  {a.tag ? <span className="mkt-mock-tag">{a.tag}</span> : null}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

export function CampaignsSection() {
  const { t } = useTranslation('landing');
  const points = t('campaigns.points', { returnObjects: true }) as {
    title: string;
    body: string;
  }[];

  return (
    <section id="campaigns" className="mkt-campaigns">
      <div className="mkt-camp-grid">
        <Reveal className="mkt-camp-head">
          <p className="mkt-eyebrow">{t('campaigns.label')}</p>
          <h2 className="mkt-h2 mkt-camp-headline">
            {t('campaigns.headlineLine1')}{' '}
            <span className="mkt-accent">{t('campaigns.headlineAccent')}</span>
          </h2>
          <p className="mkt-camp-lead">{t('campaigns.lead')}</p>
        </Reveal>

        <Reveal className="mkt-camp-object" delay={80}>
          <CampaignDossier />
        </Reveal>

        {/* A description list and not a card grid: these are four facts about one
            object, and four equal boxes would say they are four objects. The
            separation is a hairline and a step of space, which is the same
            grouping rule the dossier beside them is built from. */}
        <dl className="mkt-camp-points">
          {(Array.isArray(points) ? points : []).map((p, i) => (
            <Reveal key={p.title} className="mkt-camp-point" delay={i * 70}>
              <dt className="mkt-camp-point-title">{p.title}</dt>
              <dd className="mkt-camp-point-body">{p.body}</dd>
            </Reveal>
          ))}
        </dl>
      </div>
    </section>
  );
}
