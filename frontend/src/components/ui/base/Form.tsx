import { Form as BaseForm } from '@base-ui/react/form';

/**
 * Base UI's form, unstyled — a `<form>` has no appearance.
 *
 * It is here rather than as a second export from `Field.tsx` because a file that exports both a
 * component and a parts object stops hot-reloading (`react-refresh/only-export-components`), and
 * they are two components in Base UI anyway.
 *
 * What it adds over a bare `<form>` is the reason the auth screens use it: it validates every
 * registered `Field` on submit and *blocks the submit* if any fails, focusing the first invalid
 * control. The hand-rolled forms it replaces validated inside their own submit handler, after the
 * request had already been prepared, and reported into a div with no relationship to any input.
 *
 * `errors` is the other half — a record keyed by `Field.Root`'s `name`, which is how a server's
 * verdict about one field reaches that field instead of a banner floating above the form.
 */
export function Form(props: BaseForm.Props) {
  return <BaseForm {...props} />;
}
