interface Entry<V> {
  value: V;
  expiresAt: number;
}

export interface TtlCache<K, V> {
  get(key: K): V | undefined;
  set(key: K, value: V): void;
  delete(key: K): void;
  clear(): void;
}

export function createTtlCache<K, V>(ttlMs: number): TtlCache<K, V> {
  const store = new Map<K, Entry<V>>();

  return {
    get(key: K): V | undefined {
      const entry = store.get(key);
      if (!entry) return undefined;
      if (Date.now() > entry.expiresAt) {
        store.delete(key);
        return undefined;
      }
      return entry.value;
    },
    set(key: K, value: V): void {
      store.set(key, { value, expiresAt: Date.now() + ttlMs });
    },
    delete(key: K): void {
      store.delete(key);
    },
    clear(): void {
      store.clear();
    },
  };
}
