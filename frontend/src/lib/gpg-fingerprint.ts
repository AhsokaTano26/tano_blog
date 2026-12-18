// Empty disables the section. Invalid input must not silently clear a saved fingerprint.
export function normalizeGpgFingerprint(value = ''): string | null {
  const compact = value.replace(/\s/g, '');
  if (!compact) return '';
  return /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(compact) ? compact.toUpperCase() : null;
}
