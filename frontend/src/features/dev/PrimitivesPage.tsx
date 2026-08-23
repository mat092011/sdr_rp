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
import { PhoneFrame } from '../train/components/PhoneFrame';
import type { ConnectionState } from '../train/connectionState';

const CONNECTION_STATES: ConnectionState[] = ['connecting', 'live', 'degraded', 'lost'];

const DEMO_PERSONA = { name: 'Sofia Klein', title: 'VP of Operations', company: 'Northwind Freight' };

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
          title="Toggle group"
          hint="One tab stop, arrow keys move between items — the Train ⇄ Agent mode switch."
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
          title="Call phone — the four connection states"
          hint="§2.4 item 5. The glow is the state, not decoration: it is the difference between a live line and a dead one, readable from across a desk. All four here at once, because that comparison is the only way to tell whether they are actually distinguishable."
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
                />
              </div>
            ))}
          </div>
        </Section>
      </div>
    </div>
  );
}
