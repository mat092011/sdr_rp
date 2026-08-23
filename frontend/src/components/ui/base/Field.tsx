import { Field as BaseField } from '@base-ui/react/field';

/**
 * Skinned Base UI field — §4.1's `Field` / `Form` / `Input` row, adopted in Phase 6
 * because auth is the first phase whose screens are *entirely* forms.
 *
 * What this replaces is not styling. The auth screens hand-rolled every part of a field: a `<label
 * htmlFor>` that had to be kept in step with an `id` by hand, an error message that was a
 * `<div>` above the form with no association to the input it described, and validation that ran in
 * the submit handler and reported into that same detached div. A screen reader announced "Password"
 * and, elsewhere on the page, "Passwords do not match", with nothing linking them.
 *
 * `Field.Root` wires label, description and error to the control by generated id, sets
 * `aria-invalid` and `aria-describedby`, and exposes `data-invalid` / `data-touched` / `data-dirty`
 * so the styling can follow the state instead of a parallel boolean.
 *
 * **Where the error text comes from matters, and this is the part that is easy to get wrong.** In
 * the default `validationMode="onSubmit"`, `useFieldValidation` checks native constraint validity
 * *first* and **skips the custom `validate` entirely** when the control has a `validationMessage`.
 * So a field marked `required` answers an empty submit with the browser's own string — localised
 * by the browser, not by i18next, which on a German UI in an English browser is an English error
 * on a German form.
 *
 * The consequence, and the house rule for every field built on this: **do not set `required`.**
 * Put emptiness in `validate` alongside every other rule, so one code path produces every message
 * and all of them come from the locale files. `aria-required` is passed explicitly where the
 * semantics are wanted, which is the half of `required` that was worth having.
 */

export const Field = {
  Root: (props: BaseField.Root.Props) => (
    <BaseField.Root {...props} className={`flex flex-col gap-1.5 ${props.className ?? ''}`} />
  ),

  Label: (props: BaseField.Label.Props) => (
    <BaseField.Label
      {...props}
      className={[
        'text-label font-medium text-content-secondary',
        'data-[disabled]:opacity-50',
        props.className ?? '',
      ].join(' ')}
    />
  ),

  /**
   * The input. One definition, so every auth field is the same height, radius and focus ring —
   * the three pages previously carried three near-identical `inputClass` strings that had drifted
   * apart (`focus:ring-brand-500`, `focus:ring-brand-600`, and a fourth in `lib/styles.ts`).
   */
  Control: (props: BaseField.Control.Props) => (
    <BaseField.Control
      {...props}
      className={[
        'w-full rounded-control border border-brand-border bg-surface-input/70 px-3 py-2.5',
        'text-body text-content-primary placeholder:text-content-faint',
        'transition-colors',
        'focus:border-transparent focus:outline-hidden focus:ring-2 focus:ring-brand',
        'data-[invalid]:border-danger-border data-[invalid]:focus:ring-danger',
        'data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50',
        props.className ?? '',
      ].join(' ')}
    />
  ),

  Description: (props: BaseField.Description.Props) => (
    <BaseField.Description
      {...props}
      className={`text-caption text-content-muted ${props.className ?? ''}`}
    />
  ),

  Error: (props: BaseField.Error.Props) => (
    <BaseField.Error
      {...props}
      className={`text-caption text-danger-on ${props.className ?? ''}`}
    />
  ),
};
