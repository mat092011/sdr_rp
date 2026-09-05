import { afterEach, describe, expect, it } from 'vitest';
import { registerFocusModality } from '../lib/focusModality';

/**
 * The rule this file exists to hold: a key that cannot move focus and cannot
 * type anything is not an interaction with the page. Chrome disagrees, which is
 * why clicking a control and then touching Shift used to ring it.
 *
 * These assert the attribute, not the ring — the ring is one CSS rule keyed off
 * the attribute (`html[data-focus-src='pointer'] :focus-visible`), and jsdom has
 * no `:focus-visible` to measure anyway.
 */
describe('focus modality', () => {
  let stop: (() => void) | undefined;
  afterEach(() => {
    stop?.();
    stop = undefined;
  });

  const start = () => {
    stop = registerFocusModality(document);
  };
  const src = () => document.documentElement.dataset.focusSrc;
  const key = (init: KeyboardEventInit) =>
    document.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, ...init }));
  const point = () => document.dispatchEvent(new Event('pointerdown', { bubbles: true }));

  it('says nothing until something happens, and absent means "show the ring"', () => {
    start();
    expect(src()).toBeUndefined();
  });

  it('a pointer press claims focus for the pointer', () => {
    start();
    point();
    expect(src()).toBe('pointer');
  });

  it('a held key alone does not take it back', () => {
    start();
    point();
    for (const k of ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock']) {
      key({ key: k });
      expect(src(), `${k} should not count as navigation`).toBe('pointer');
    }
  });

  it('a browser or OS shortcut does not take it back either', () => {
    start();
    point();
    key({ key: 'c', metaKey: true });
    key({ key: 'l', ctrlKey: true });
    key({ key: 'Tab', altKey: true });
    expect(src()).toBe('pointer');
  });

  it('Tab does, and so does Shift+Tab — the one modifier that moves focus', () => {
    start();
    point();
    key({ key: 'Tab' });
    expect(src()).toBeUndefined();

    point();
    expect(src()).toBe('pointer');
    key({ key: 'Tab', shiftKey: true });
    expect(src()).toBeUndefined();
  });

  it('typing counts too — arrows, Enter, a letter', () => {
    for (const k of ['ArrowRight', 'Enter', ' ', 'a']) {
      start();
      point();
      key({ key: k });
      expect(src(), `${k} should count`).toBeUndefined();
      stop?.();
    }
  });

  it('unregisters cleanly', () => {
    start();
    point();
    stop?.();
    stop = undefined;
    point();
    expect(src()).toBeUndefined();
  });
});
