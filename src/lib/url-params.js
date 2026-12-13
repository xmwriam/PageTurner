/**
 * Reads a value from the address, looking after the "#" first and then after the "?".
 * We prefer "#" because it survives redirects (e.g. reader.html -> /reader).
 */
export function readUrlParam(name, location = window.location) {
  const fromHash = new URLSearchParams(location.hash.replace(/^#/, "")).get(name);
  return fromHash ?? new URLSearchParams(location.search).get(name);
}
