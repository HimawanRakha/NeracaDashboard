/** Menyimpan hasil hitungan sebentar di memori supaya halaman publik yang ramai tidak membebani basis data. */
export function memo<A extends unknown[], T>(ttlMs: number, fn: (...args: A) => Promise<T>): (...args: A) => Promise<T> {
  const store = new Map<string, { at: number; value: Promise<T> }>();
  return (...args) => {
    const key = JSON.stringify(args);
    const hit = store.get(key);
    if (hit && Date.now() - hit.at < ttlMs) return hit.value;
    const value = fn(...args);
    store.set(key, { at: Date.now(), value });
    value.catch(() => store.delete(key));
    if (store.size > 300) for (const [k, v] of store) if (Date.now() - v.at > ttlMs) store.delete(k);
    return value;
  };
}
