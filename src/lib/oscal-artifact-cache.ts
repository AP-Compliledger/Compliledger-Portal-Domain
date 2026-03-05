type CacheEnvelope<T> = {
  savedAt: number;
  data: T;
};

const KEY_PREFIX = 'oscal_artifact_cache:';
const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function getCachedOscalJson(artifactId: string, ttlMs: number = DEFAULT_TTL_MS): Record<string, unknown> | null {
  try {
    const raw = localStorage.getItem(`${KEY_PREFIX}${artifactId}`);
    if (!raw) return null;
    const env = JSON.parse(raw) as CacheEnvelope<Record<string, unknown>>;
    if (!env?.savedAt || !env?.data) return null;
    if (Date.now() - env.savedAt > ttlMs) return null;
    return env.data;
  } catch {
    return null;
  }
}

export function setCachedOscalJson(artifactId: string, oscalJson: Record<string, unknown>): void {
  try {
    const env: CacheEnvelope<Record<string, unknown>> = {
      savedAt: Date.now(),
      data: oscalJson,
    };
    localStorage.setItem(`${KEY_PREFIX}${artifactId}`, JSON.stringify(env));
  } catch {
    // ignore
  }
}
