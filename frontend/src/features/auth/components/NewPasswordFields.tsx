import { useTranslation } from 'react-i18next';
import { Field } from '../../../components/ui/base';
import { MIN_PASSWORD_LENGTH, confirmProblem, passwordProblem } from '../password';

/**
 * "New password" + "Confirm password", shared by the reset and invite screens.
 *
 * They were two independent copies with the same two rules implemented twice in two submit
 * handlers, reporting into two detached error divs. One copy, and the rules move onto the fields
 * themselves — so the message about the confirmation appears under the confirmation, and a screen
 * reader hears it as part of that input rather than as unattached text somewhere above.
 *
 * Both validate on submit rather than while typing. A confirmation field that turns red on the
 * first keystroke is telling you the two do not match when what it means is that you have not
 * finished typing — the fields disagree for as long as the second one is being filled in, which
 * is most of the time it exists.
 */
export function NewPasswordFields({
  password,
  confirm,
  onPasswordChange,
  onConfirmChange,
  passwordLabel,
}: {
  password: string;
  confirm: string;
  onPasswordChange: (value: string) => void;
  onConfirmChange: (value: string) => void;
  /** "New password" when resetting, "Password" when activating an invite. */
  passwordLabel: string;
}) {
  const { t } = useTranslation('auth');

  return (
    <>
      <Field.Root
        name="password"
        validate={(value) => {
          const problem = passwordProblem(String(value));
          return problem ? t(`errors.${problem}`, { min: MIN_PASSWORD_LENGTH }) : null;
        }}
      >
        <Field.Label>{passwordLabel}</Field.Label>
        <Field.Control
          type="password"
          autoComplete="new-password"
          aria-required="true"
          placeholder={t('password.minChars', { min: MIN_PASSWORD_LENGTH })}
          value={password}
          onChange={(e) => onPasswordChange(e.target.value)}
        />
        <Field.Error />
      </Field.Root>

      <Field.Root
        name="confirm"
        validate={(value) => {
          const problem = confirmProblem(password, String(value));
          return problem ? t(`errors.${problem}`, { min: MIN_PASSWORD_LENGTH }) : null;
        }}
      >
        <Field.Label>{t('password.confirm')}</Field.Label>
        <Field.Control
          type="password"
          autoComplete="new-password"
          aria-required="true"
          placeholder={t('password.confirmPlaceholder')}
          value={confirm}
          onChange={(e) => onConfirmChange(e.target.value)}
        />
        <Field.Error />
      </Field.Root>
    </>
  );
}
