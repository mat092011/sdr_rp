import { useState } from 'react';
import { useTheme } from '../../contexts/ThemeContext';
import {
  AlertDialog,
  Collapsible,
  Dialog,
  Field,
  Form,
  Menu,
  RadioGroup,
  ScrollArea,
  ToggleGroup,
  ToggleGroupItem,
  Tooltip,
  TooltipProvider,
} from '../../components/ui/base';
import { ModePill } from '../../components/ui';
import { MarketingModePill } from '../landing/components/MarketingModePill';
import { PhoneFrame } from '../train/components/PhoneFrame';
import { WarmthMeter } from '../train/components/WarmthMeter';
import type { ConnectionState } from '../train/connectionState';

const CONNECTION_STATES: ConnectionState[] = ['connecting', 'live', 'degraded', 'lost'];

const DEMO_PERSONA = { name: 'Sofia Klein', title: 'VP of Operations', company: 'Northwind Freight' };

const PILL_ICONS = {
  train: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
    </svg>
  ),
  agent: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
    </svg>
  ),
};

/**
 * The design-system reference page: every token the app defines and every Base
 * UI primitive that has been skinned, on one screen, switchable between themes.
 *
 * It is the Phase 1 exit criterion made checkable. A token layer is only as good
 * as the ability to look at all of it at once — "success on light theme" is the
 * kind of thing nobody notices until it is next to the other eleven states.
 *
 * DEV ONLY. `App.tsx` mounts this behind `import.meta.env.DEV`, so it is absent
 * from the production bundle. It deliberately does not appear in
 * `seo/config.ts`'s `ROUTE_SLUGS`, so the prerender and sitemap never see it,
 * and it is not translated — it is a workbench, not a product surface.
 */

/*
  Every class below is spelled out in full rather than built as `bg-${s}-surface`.
  Tailwind scans source text and never sees an interpolated class name, so the
  templated form compiles to nothing and the swatch renders unstyled — which on
  *this* page would misrepresent the token layer it exists to demonstrate.
*/
const STATES = [
  { name: 'success', box: 'bg-success-surface border-success-border text-success-on', dot: 'bg-success' },
  { name: 'info', box: 'bg-info-surface border-info-border text-info-on', dot: 'bg-info' },
  { name: 'warning', box: 'bg-warning-surface border-warning-border text-warning-on', dot: 'bg-warning' },
  { name: 'danger', box: 'bg-danger-surface border-danger-border text-danger-on', dot: 'bg-danger' },
  { name: 'brand', box: 'bg-brand-surface border-brand-border text-brand-on', dot: 'bg-brand' },
] as const;

/*
  Each role gets its own specimen rather than one sentence repeated seven times.
  The repeat was the obvious way to compare sizes and it was wrong twice over: at
  `display` the shared string ran 148px past its box and ellipsed, so the largest
  size was the one you could not actually read; and seven identical strings in one
  panel is what a real specimen sheet never does. Copy sized to the role shows how
  the role behaves — which is the question the page is here to answer.
*/
const TYPE_ROLES = [
  { name: 'display', cls: 'text-display', specimen: 'Close every loop' },
  { name: 'title', cls: 'text-title', specimen: "Tuesday's pipeline" },
  { name: 'heading', cls: 'text-heading', specimen: 'Prospects worth a second call' },
  { name: 'lead', cls: 'text-lead', specimen: 'Three deals went quiet this week.' },
  { name: 'body', cls: 'text-body', specimen: 'Follow up before the quarter closes.' },
  { name: 'label', cls: 'text-label', specimen: 'Last contacted 3 days ago' },
  { name: 'caption', cls: 'text-caption', specimen: 'Synced 2 minutes ago' },
] as const;

const RADII = [
  { name: 'control', cls: 'rounded-control' },
  { name: 'card', cls: 'rounded-card' },
  { name: 'panel', cls: 'rounded-panel' },
  { name: 'pill', cls: 'rounded-pill' },
] as const;

const ELEVATIONS = [
  { name: 'shadow-card', cls: 'shadow-card' },
  { name: 'shadow-popover', cls: 'shadow-popover' },
  { name: 'shadow-modal', cls: 'shadow-modal' },
] as const;

/**
 * The two lenses, one state, one ground — the only variable is the filter.
 *
 * WHY A RULED GROUND IS HALF OF THIS. A displacement lens over a flat fill bends
 * nothing you can see: every sample it fetches is the same colour it would have
 * fetched anyway. The landing's pill stands on `--color-mkt-canvas`, so on the
 * surface it actually ships on, the refraction is real and invisible, and a
 * comparison staged there would be a comparison of two identical pictures. The
 * grid is the instrument: straight rules go in, and what comes out is the shape of
 * the map. The flat row is kept underneath it because that IS the shipping
 * condition, and a lens that only looks good on a test pattern is not finished.
 *
 * Chromium only, and the section says so rather than degrading quietly: Safari and
 * Firefox take `filter: url()` but not `url()` inside `backdrop-filter`, drop the
 * declaration, and leave both rows as the same blurred thumb.
 */
const LENS_GROUNDS = {
  ruled: {
    label: 'On a 12px grid — the instrument, not the product',
    style: {
      backgroundColor: 'var(--color-mkt-canvas)',
      backgroundImage:
        'repeating-linear-gradient(90deg, var(--color-mkt-border-control) 0 1px, transparent 1px 12px), repeating-linear-gradient(0deg, var(--color-mkt-border-control) 0 1px, transparent 1px 12px)',
    },
  },
  flat: {
    label: 'On the marketing canvas — the surface it ships on',
    style: { background: 'var(--color-mkt-canvas)' },
  },
} as const;

type PillMode = 'train' | 'agent';

function LensCompare({ value, onChange }: { value: PillMode; onChange: (next: PillMode) => void }) {
  return (
    <div className="flex flex-col gap-10">
      {(['ruled', 'flat'] as const).map((ground) => (
        <div key={ground}>
          <p className="text-caption text-content-muted mb-3">{LENS_GROUNDS[ground].label}</p>
          <div
            className="flex flex-wrap items-center gap-x-20 gap-y-10 rounded-panel p-16"
            style={LENS_GROUNDS[ground].style}
          >
            {(['snell', 'chroma'] as const).map((lens) => (
              <div key={lens} className="flex flex-col items-center gap-3">
                <MarketingModePill
                  lens={lens}
                  value={value}
                  onChange={onChange}
                  label={`Mode (${lens} lens)`}
                  options={[
                    { value: 'train', label: 'Train', icon: PILL_ICONS.train },
                    { value: 'agent', label: 'Agent', icon: PILL_ICONS.agent },
                  ]}
                />
                <code
                  className="font-mono text-caption"
                  style={{ color: 'var(--color-mkt-pencil)' }}
                >
                  {lens === 'snell'
                    ? 'snell — one pass, achromatic'
                    : 'chroma — three passes, one per channel'}
                </code>
              </div>
            ))}
          </div>
        </div>
      ))}
      <p className="text-caption text-content-muted">
        The fringe on the lower rim is the whole of it: three displacement passes at 11.4 / 13 /
        14.6 pixels, red green and blue taken one from each, screened back together. The chroma
        thumb is also thinner — 0.42 → 0.19 white where the shipped one is 0.97 → 0.72 — because a
        fringe is the backdrop&rsquo;s own colour split three ways and disappears entirely behind
        an opaque fill. Both rows carry the region fix; before it, neither refracted anything.
      </p>
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="mb-12">
      <h2 className="text-heading font-semibold text-content-primary mb-1">{title}</h2>
      {/* max-w in `ch`, not `rem`: the cap is a character count, and a ch box tracks
          the font so it stays right when the type scale changes. 60 and not 68 because
          `ch` is the width of "0", and Inter's zero is 0.63em against an average
          lowercase advance nearer 0.5em — so 68ch measured ~86 real characters, over
          the 65–75 target. 60ch lands at ~76. */}
      {hint && <p className="text-label text-content-muted mb-4 max-w-[60ch]">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function PrimitivesPage() {
  const { theme, toggle } = useTheme();
  const [mode, setMode] = useState<string[]>(['train']);
  const [pill, setPill] = useState<'train' | 'agent'>('train');

  return (
    <div className="min-h-screen bg-surface-page text-content-primary px-6 py-10">
      <div className="mx-auto max-w-4xl">
        <header className="mb-10 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-title font-bold">Design system</h1>
            <p className="text-body text-content-secondary mt-2 max-w-[60ch]">
              Tokens and skinned primitives. Flip the theme — everything here must stay legible in
              both.
            </p>
          </div>
          <button
            onClick={toggle}
            className="shrink-0 rounded-control border border-brand-border bg-surface-card px-3 py-2 text-label hover:bg-brand-surface transition-colors"
          >
            {theme === 'dark' ? 'Light theme' : 'Dark theme'}
          </button>
        </header>

        <Section
          title="Semantic state"
          hint="Each state is a surface, a border and an on-surface text colour. Reach for the triple; the solid is for dots and bars."
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {STATES.map((s) => (
              <div key={s.name} className={`rounded-card border p-4 ${s.box}`}>
                <div className="flex items-center gap-2">
                  <span className={`inline-block size-2.5 rounded-pill ${s.dot}`} />
                  <span className="text-label font-semibold">{s.name}</span>
                </div>
                {/* No `opacity-90` here. It looked like a tasteful de-emphasis and it
                    dropped this caption's measured contrast to ~2.4:1 — on the one page
                    whose job is to prove the tokens are legible. Use a token, not alpha. */}
                <p className="text-caption mt-2">
                  bg-{s.name}-surface · border-{s.name}-border · text-{s.name}-on
                </p>
              </div>
            ))}
          </div>
        </Section>

        <Section
          title="Type scale"
          hint="Named for the role, each carrying its own line-height and tracking. Tailwind's text-xs…7xl are untouched and still used by screens awaiting redesign."
        >
          <div className="space-y-3 rounded-card border border-brand-border bg-surface-card p-5">
            {TYPE_ROLES.map((role) => (
              <div
                key={role.name}
                className="flex flex-col gap-1 border-b border-brand-border/50 pb-3 last:border-0 sm:flex-row sm:items-baseline sm:gap-4"
              >
                {/* `-muted`, not `-faint`. `--text-faint` is the input-placeholder
                    colour and measures 2.5:1 in both themes; these role names are
                    functional labels, not placeholders. */}
                <code className="shrink-0 text-caption text-content-muted sm:w-20">{role.name}</code>
                {/*
                  `min-w-0` is what lets this shrink at all: a flex item's default
                  min-width is auto, so it refuses to go below its content width.

                  `sm:truncate` and not `truncate` — clipping is a desktop-only
                  safety net. At 390px the label column left ~250px and every one of
                  the seven roles ellipsed, so the specimen sheet showed no specimens.
                  Stacked and wrapping is the honest rendering on a phone.
                */}
                <span className={`${role.cls} min-w-0 text-content-primary sm:truncate`}>
                  {role.specimen}
                </span>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Radii and elevation" hint="Named for what they wrap, not for a size.">
          <div className="flex flex-wrap gap-4">
            {RADII.map((r) => (
              <div
                key={r.name}
                className={`${r.cls} border border-brand-border bg-surface-card px-5 py-4 text-label`}
              >
                {r.name}
              </div>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap gap-5">
            {ELEVATIONS.map((e) => (
              <div key={e.name} className={`rounded-card bg-surface-card px-5 py-4 text-label ${e.cls}`}>
                {e.name}
              </div>
            ))}
          </div>
        </Section>

        <Section
          title="Mode pill"
          hint="Two components since 2026-09-02, not one with a size prop. They share the empty-array guard and the lens map; everything visual is each one's own, and they are meant to drift."
        >
          <div className="flex flex-col items-start gap-8">
            <div>
              <ModePill
                value={pill}
                onChange={setPill}
                label="Mode"
                options={[
                  { value: 'train', label: 'Train', icon: PILL_ICONS.train },
                  { value: 'agent', label: 'Agent', icon: PILL_ICONS.agent },
                ]}
              />
              <p className="text-caption text-content-muted mt-3">
                <code className="font-mono">ModePill</code> — in-app, sized for the 64px header.
                Frozen as the working version. Toggle the theme: the lens is re-cut for light, not
                re-tinted
              </p>
            </div>

            <div>
              {/* Staged on the marketing canvas rather than on the workbench's own
                  background. This pill's tokens are fixed light, so on the app's
                  dark page its labels would sit at a contrast it never actually
                  ships at — the inventory would be lying about the component. The
                  stage is the surface it lives on. */}
              {/* p-24, not p-8: the lamp's outermost shadow stop reaches ~154px
                  (120px blur + 34px spread) and the reflection hangs below the
                  pill's own box. The stage has to be wider than the effect or the
                  inventory shows it cut off against a different ground — which
                  reads as the glow having an edge, a defect this pill has already
                  been fixed for once. */}
              <div
                className="inline-flex rounded-panel p-24"
                style={{ background: 'var(--color-mkt-canvas)' }}
              >
                <MarketingModePill
                  value={pill}
                  onChange={setPill}
                  label="Mode"
                  options={[
                    { value: 'train', label: 'Train', icon: PILL_ICONS.train },
                    { value: 'agent', label: 'Agent', icon: PILL_ICONS.agent },
                  ]}
                />
              </div>
              <p className="text-caption text-content-muted mt-3">
                <code className="font-mono">MarketingModePill</code> — the landing's, at the hero
                proportion, shown on the marketing canvas it is pinned to. Its tokens are fixed
                rather than theme-swapped, so it does not follow the toggle above: a dark recipe
                here would be dead code that read as live
              </p>
            </div>
          </div>
          <p className="text-caption text-content-muted mt-6">
            selected: {pill} · both are driven from the same state · the thumb stretches along its
            travel and settles square
          </p>
        </Section>

        <Section
          title="Lens comparison — snell vs chroma"
          hint="The shipped lens against the GlassSurface adaptation, on one state and one ground so the only variable is the filter. Refraction is Chromium-only: in Safari and Firefox both rows fall back to the same blurred thumb and this section shows nothing."
        >
          <LensCompare value={pill} onChange={setPill} />
        </Section>

        <Section
          title="Toggle group"
          hint="One tab stop, arrow keys move between items. Same material as the mode pill through the --pill-* tokens, minus its lens, grain and sheen — and the thumb is measured off the pressed item rather than assuming equal halves, because these labels are translated."
        >
          <ToggleGroup value={mode} onValueChange={setMode}>
            <ToggleGroupItem value="train">Train</ToggleGroupItem>
            <ToggleGroupItem value="agent">Agent</ToggleGroupItem>
          </ToggleGroup>
          <p className="text-caption text-content-muted mt-2">selected: {mode.join(', ') || 'none'}</p>
        </Section>

        <Section title="Menu" hint="Positioner flips and shifts against the viewport, so it never clips.">
          <Menu.Root>
            <Menu.Trigger className="rounded-control border border-brand-border bg-surface-card px-3 py-2 text-label hover:bg-brand-surface transition-colors">
              Account
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner sideOffset={6}>
                <Menu.Popup>
                  {/* GroupLabel reads MenuGroupContext, so it throws outside a Group —
                      it is the label *of* a group, not a standalone heading. */}
                  <Menu.Group>
                    <Menu.GroupLabel>Signed in</Menu.GroupLabel>
                    <Menu.Item>Profile</Menu.Item>
                    <Menu.Item>Team admin</Menu.Item>
                  </Menu.Group>
                  <Menu.Separator />
                  <Menu.Item>Sign out</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </Section>

        <Section title="Collapsible" hint="Animates to measured height — no max-height guess.">
          <div className="max-w-xs rounded-card border border-brand-border bg-surface-card p-2">
            <Collapsible.Root>
              <Collapsible.Trigger>Campaigns</Collapsible.Trigger>
              <Collapsible.Panel>
                <div className="px-3 pb-2 pt-1 text-label text-content-muted space-y-1">
                  <p>Active</p>
                  <p>History</p>
                  <p>Templates</p>
                </div>
              </Collapsible.Panel>
            </Collapsible.Root>
          </div>
        </Section>

        <Section title="Scroll area" hint="Same scrollbar on every platform, including Firefox.">
          <ScrollArea className="h-32 max-w-xs rounded-card border border-brand-border bg-surface-card">
            <div className="p-3 text-label text-content-secondary space-y-2">
              {Array.from({ length: 12 }, (_, i) => (
                <p key={i}>Prospect {i + 1}</p>
              ))}
            </div>
          </ScrollArea>
        </Section>

        <Section
          title="Dialog and alert dialog"
          /* The previous wording claimed the alert dialog ignores Esc. It does not, and
             AlertDialog.tsx says so — only pointer dismissal is hard-wired off. A
             reference page that misstates a primitive's behaviour is worse than none. */
          hint="Focus is trapped while open and restored to the trigger on close; scroll is locked. The alert dialog cannot be dismissed by clicking outside it — Esc still cancels."
        >
          <div className="flex flex-wrap gap-3">
            <Dialog.Root>
              <Dialog.Trigger className="rounded-control bg-brand-surface border border-brand-border text-brand-on px-4 py-2 text-label font-medium">
                Open dialog
              </Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Backdrop />
                <Dialog.Popup>
                  <Dialog.Title>Rename campaign</Dialog.Title>
                  <Dialog.Description>
                    Tab around — focus cannot leave this dialog, and returns to the button when it
                    closes.
                  </Dialog.Description>
                  <input
                    className="mt-4 w-full rounded-control border border-brand-border bg-surface-input px-3 py-2 text-body"
                    defaultValue="Q3 outbound"
                  />
                  <div className="mt-6 flex justify-end gap-2">
                    <Dialog.Close className="rounded-control px-4 py-2 text-label text-content-muted hover:text-content-primary">
                      Cancel
                    </Dialog.Close>
                    <Dialog.Close className="rounded-control bg-brand-surface border border-brand-border text-brand-on px-4 py-2 text-label font-medium">
                      Save
                    </Dialog.Close>
                  </div>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>

            <AlertDialog.Root>
              <AlertDialog.Trigger className="rounded-control bg-danger-solid px-4 py-2 text-label font-semibold text-danger-on-solid">
                Delete tenant
              </AlertDialog.Trigger>
              <AlertDialog.Portal>
                <AlertDialog.Backdrop />
                <AlertDialog.Popup>
                  <AlertDialog.Title>Delete this tenant?</AlertDialog.Title>
                  <AlertDialog.Description>
                    This removes the workspace and every user in it. It cannot be undone.
                  </AlertDialog.Description>
                  <div className="mt-6 flex justify-end gap-2">
                    <AlertDialog.Close className="rounded-control px-4 py-2 text-label text-content-muted hover:text-content-primary">
                      Cancel
                    </AlertDialog.Close>
                    <AlertDialog.Close className="rounded-control bg-danger-solid px-4 py-2 text-label font-semibold text-danger-on-solid">
                      Delete
                    </AlertDialog.Close>
                  </div>
                </AlertDialog.Popup>
              </AlertDialog.Portal>
            </AlertDialog.Root>
          </div>
        </Section>

        <Section
          title="Tooltip"
          hint="80–120ms via a shared Provider timer, so a grid of them can be swept rather than hovered one at a time."
        >
          <TooltipProvider>
            <div className="flex gap-2">
              {[1, 2, 3].map((n) => (
                <Tooltip key={n} content={`Day ${n}: ${n} calls · ${n * 2} emails`}>
                  <button
                    type="button"
                    aria-label={`Day ${n}`}
                    className="size-6 rounded-[3px] bg-brand/50"
                  />
                </Tooltip>
              ))}
            </div>
          </TooltipProvider>
        </Section>

        <Section
          title="Radio group"
          hint="One tab stop, arrow keys move the selection, and it can never end up with nothing chosen."
        >
          <RadioGroup defaultValue={2} aria-label="Difficulty" className="flex gap-2">
            {[1, 2, 3].map((value) => (
              <RadioGroup.Item
                key={value}
                value={value}
                className="rounded-control border border-brand-border bg-surface-page/40 px-3 py-2 text-label text-content-secondary data-[checked]:border-brand data-[checked]:text-content-primary"
              >
                Option {value}
              </RadioGroup.Item>
            ))}
          </RadioGroup>
        </Section>

        <Section
          title="Field"
          hint="Label, description and error are wired to the control by generated id, so the message is part of the input rather than text near it. Submit the form empty to see it — and note the message is the app's, not the browser's, which is why these carry no `required`."
        >
          <Form
            className="max-w-sm space-y-4"
            onSubmit={(e) => e.preventDefault()}
          >
            <Field.Root
              name="demo-email"
              validate={(value) => (String(value).trim() ? null : 'Enter your email address.')}
            >
              <Field.Label>Work email</Field.Label>
              <Field.Control type="email" aria-required="true" placeholder="you@company.com" />
              <Field.Description>Use the address you sign in with.</Field.Description>
              <Field.Error />
            </Field.Root>
            <button
              type="submit"
              className="rounded-control border border-brand-border px-3 py-2 text-label text-content-secondary"
            >
              Validate
            </button>
          </Form>
        </Section>

        <Section
          title="Warmth meter — the three bands"
          hint="The only live reading a rep gets during a call, so it is sized as an object rather than as a caption. Three carriers, none of them colour alone: the number, the word, and the fill. Shown at the boundaries — 3.9 and 4.0 are different bands, and so are 6.9 and 7.0."
        >
          <div className="flex flex-wrap gap-8">
            {[2.4, 3.9, 4.0, 6.9, 7.0, 9.2].map((score) => (
              <div key={score} className="w-[17.5rem]">
                <WarmthMeter score={score} />
              </div>
            ))}
          </div>
        </Section>

        <Section
          title="Call phone — the four connection states"
          hint="§2.4 item 5. The glow is the state, not decoration: it is the difference between a live line and a dead one, readable from across a desk. All four here at once, because that comparison is the only way to tell whether they are actually distinguishable. The frame is daisyUI's mockup-phone; the skin and everything on the screen is .tp-* in index.css. Degraded also stands in for the muted mic, so the pressed key is on screen somewhere."
        >
          <div className="flex flex-wrap items-start gap-6">
            {CONNECTION_STATES.map((state) => (
              <div key={state} className="space-y-2">
                <p className="text-caption font-medium text-content-muted">{state}</p>
                <PhoneFrame
                  persona={DEMO_PERSONA}
                  callTypeLabel="Cold call"
                  connection={state}
                  startedAt={Date.now() - 154_000}
                  compact
                  // Inert, so the swatch is a picture of the whole screen rather than four fifths of
                  // one. The controls are half of what the phone now is; leaving them out here would
                  // mean the states are compared on a layout the product never renders.
                  muted={state === 'degraded'}
                  onToggleMute={() => {}}
                  onEndCall={() => {}}
                />
              </div>
            ))}
          </div>
        </Section>
      </div>
    </div>
  );
}
