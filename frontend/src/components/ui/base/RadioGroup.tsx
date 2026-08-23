import { RadioGroup as BaseRadioGroup } from '@base-ui/react/radio-group';
import { Radio as BaseRadio } from '@base-ui/react/radio';

/**
 * Skinned Base UI radio group — the call-setup pickers (T1, §4.1's "Radio or Toggle Group" row).
 *
 * `ToggleGroup` would have been the smaller change, and it is the wrong one here. Difficulty is
 * three mutually exclusive options with a description under each, which is a radio group in every
 * sense: `role="radiogroup"`, one tab stop for the set, arrow keys moving the selection, and a
 * selected option that cannot be un-selected. A toggle group can end up with nothing pressed —
 * that is the `[]` case both mode toggles have to guard against — and "no difficulty" is not a
 * state the call can start in.
 *
 * Deliberately unstyled beyond focus and disabled state. The difficulty tiles carry their own
 * green/amber/red surfaces from `DIFFICULTY_STYLES`, and a skin with opinions about the selected
 * background would fight them. `Item` gives the caller a bare, correct radio to render whatever
 * they like inside.
 */

export const RadioGroup = Object.assign(
  (props: BaseRadioGroup.Props) => (
    <BaseRadioGroup {...props} className={props.className ?? ''} />
  ),
  {
    /**
     * One option. The caller owns everything visual; this contributes the focus ring and the
     * disabled treatment so those stay identical across every radio in the app.
     */
    Item: (props: BaseRadio.Root.Props) => (
      <BaseRadio.Root
        {...props}
        className={[
          'cursor-pointer text-left outline-offset-2',
          'data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50',
          props.className ?? '',
        ].join(' ')}
      />
    ),
  },
);
