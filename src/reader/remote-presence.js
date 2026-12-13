/** Notices when the first phone joins or the last one leaves, so the page can react (close the dialog, say so). */

/** @returns {"connected" | "disconnected" | null} */
export function describeRemoteChange(previousCount, currentCount) {
  if (previousCount === 0 && currentCount > 0) return "connected";
  if (previousCount > 0 && currentCount === 0) return "disconnected";
  return null;
}
