import { useEffect, useState } from 'react';

/**
 * A value that only updates once it has stopped changing for `delay` ms.
 *
 * For inputs that are typed into and then used as a query key. React Query
 * keying straight off the raw field means every settled keystroke is a new key
 * and a new request: the preflight panel fired one call per word against a
 * 60/minute limit, so a seller could rate-limit themselves filling in their own
 * form. Debouncing the value rather than the fetch keeps the cache honest — one
 * key per thing actually asked about.
 */
export function useDebouncedValue<T>(value: T, delay = 400): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
