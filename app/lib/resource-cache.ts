type Loader<T> = () => Promise<T>;
type Entry = { value?: unknown; updatedAt: number; pending?: Promise<unknown> };

// Browser memory only. Never share personalized data between server requests.
const entries = new Map<Loader<unknown>, Entry>();
const dependencies = new WeakMap<Loader<unknown>, readonly string[]>();

export function resourceDependsOn<T>(load: Loader<T>, paths: readonly string[]) {
  dependencies.set(load, paths);
}

export function invalidateResources(paths: readonly string[]) {
  for (const load of entries.keys()) {
    const reads = dependencies.get(load);
    if (reads?.some(read => paths.includes(read))) entries.delete(load);
  }
}

export function clearResourceCache() {
  entries.clear();
}

export function cachedResource<T>(load: Loader<T>, maxAge: number): T | undefined {
  if (typeof window === "undefined" || maxAge <= 0) return undefined;
  const entry = entries.get(load);
  return entry && Date.now() - entry.updatedAt < maxAge ? entry.value as T | undefined : undefined;
}

export function resourceFreshFor<T>(load: Loader<T>, maxAge: number): number {
  if (typeof window === "undefined" || maxAge <= 0) return 0;
  const entry = entries.get(load);
  return entry ? Math.max(0, maxAge - (Date.now() - entry.updatedAt)) : 0;
}

export function seedResource<T>(load: Loader<T>, value: T, updatedAt: number) {
  if (typeof window === "undefined" || entries.has(load)) return;
  entries.set(load, { value, updatedAt });
}

export function updateResource<T>(load: Loader<T>, value: T) {
  if (typeof window === "undefined") return;
  entries.set(load, { value, updatedAt: Date.now() });
}

export function readResource<T>(load: Loader<T>, maxAge: number, force = false): Promise<T> {
  if (typeof window === "undefined" || maxAge <= 0) return load();
  const entry = entries.get(load);
  if (entry?.pending) return entry.pending as Promise<T>;
  if (!force && entry && Date.now() - entry.updatedAt < maxAge && entry.value !== undefined) {
    return Promise.resolve(entry.value as T);
  }
  const next: Entry = { value: entry?.value, updatedAt: entry?.updatedAt ?? 0 };
  const pending = load().then(value => {
    if (entries.get(load) === next) {
      next.value = value;
      next.updatedAt = Date.now();
    }
    return value;
  }).finally(() => {
    if (entries.get(load) === next) {
      delete next.pending;
      if (next.value === undefined) entries.delete(load);
    }
  });
  next.pending = pending;
  entries.set(load, next);
  return pending;
}

export function prepareResource<T>(load: Loader<T>, maxAge: number) {
  void readResource(load, maxAge).catch(() => {});
}
