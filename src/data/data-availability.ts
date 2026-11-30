const dataAvailabilityCache = new Map<string, Promise<boolean>>();

/**
 * Checks (via HEAD request) whether a data file is available to this browser.
 * Servers that don't support HEAD (405 Method Not Allowed / 501 Not Implemented,
 * e.g. the GeoSphere TAWES API) skip the preflight and are assumed available.
 * Results are cached per URL for the lifetime of the page.
 */
export function isDataAvailable(url: string | undefined): Promise<boolean> {
  if (!url) {
    return Promise.resolve(false);
  }
  let available = dataAvailabilityCache.get(url);
  if (!available) {
    available = fetch(url, { method: "HEAD" }).then(
      (r) => r.ok || r.status === 405 || r.status === 501,
      () => false,
    );
    dataAvailabilityCache.set(url, available);
  }
  return available;
}

/**
 * Marks a data file as unavailable, e.g. after its GET request failed although the
 * HEAD preflight was skipped or succeeded, so that it is not offered or fetched again.
 */
export function markDataUnavailable(url: string | undefined): void {
  if (url) {
    dataAvailabilityCache.set(url, Promise.resolve(false));
  }
}
