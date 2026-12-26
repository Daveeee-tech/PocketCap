/**
 * Formatting helpers for addresses, hashes, and timestamps.
 */

export function truncateMiddle(
  value: string,
  head = 6,
  tail = 4,
): string {
  if (value.length <= head + tail + 3) {
    return value;
  }
  return `${value.slice(0, head)}...${value.slice(-tail)}`;
}

export function isStellarContractAddress(value: string): boolean {
  return /^C[A-Z2-7]{55}$/.test(value.trim());
}

export function isStellarAccountAddress(value: string): boolean {
  return /^G[A-Z2-7]{55}$/.test(value.trim());
}

export function isStellarAddress(value: string): boolean {
  return isStellarContractAddress(value) || isStellarAccountAddress(value);
}

export function formatRelativeTime(isoOrMs: string | number): string {
  const timestamp =
    typeof isoOrMs === "number" ? isoOrMs : Date.parse(isoOrMs);
  if (Number.isNaN(timestamp)) return "";
  const diffSeconds = Math.floor((Date.now() - timestamp) / 1000);
  if (diffSeconds < 10) return "Just now";
  if (diffSeconds < 60) return `${diffSeconds}s ago`;
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}
