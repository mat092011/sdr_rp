import { useState } from 'react';
import { useMutation, type UseMutationOptions, type UseMutationResult } from '@tanstack/react-query';

/**
 * `useMutation` wrapper that owns local error-message state and applies the
 * ubiquitous `onError: (err) => setError(err.message)` handler. Replaces the
 * repeated error boilerplate across admin modals + prompt editors.
 *
 * Exposes `errorMessage` / `setErrorMessage` (named to avoid colliding with the
 * mutation's own `error` field). A caller-supplied `onError` still runs after
 * the message is set; `onSuccess` clears any prior message.
 */
export function useFormMutation<TData, TVariables = void, TError extends Error = Error>(
  options: UseMutationOptions<TData, TError, TVariables>,
): UseMutationResult<TData, TError, TVariables> & {
  errorMessage: string | null;
  setErrorMessage: (msg: string | null) => void;
} {
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mutation = useMutation<TData, TError, TVariables>({
    ...options,
    onSuccess: (...args) => {
      setErrorMessage(null);
      return options.onSuccess?.(...args);
    },
    onError: (err, ...rest) => {
      setErrorMessage(err.message);
      return options.onError?.(err, ...rest);
    },
  });

  return { ...mutation, errorMessage, setErrorMessage };
}
