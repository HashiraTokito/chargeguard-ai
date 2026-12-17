interface BucketEntry {
  timestamps: number[];
}

const ipBuckets = new Map<string, BucketEntry>();
const bankRunCounts = new Map<string, number>();

export const MAX_RUNS_PER_BANK = 30;
export const MAX_TEACH_LETTER_CHARS = 2000;

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "local";
}

export function checkIpRateLimit(
  request: Request,
  routeKey: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const ip = getClientIp(request);
  const key = `${routeKey}:${ip}`;
  const now = Date.now();
  const cutoff = now - windowMs;

  const entry = ipBuckets.get(key) || { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);

  if (entry.timestamps.length >= maxRequests) {
    const oldest = entry.timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    ipBuckets.set(key, entry);
    return { allowed: false, retryAfterSec };
  }

  entry.timestamps.push(now);
  ipBuckets.set(key, entry);
  return { allowed: true, retryAfterSec: 0 };
}

export function checkAndIncrementBankRuns(
  bankId: string,
  incrementBy = 1
): { allowed: boolean; count: number } {
  const current = bankRunCounts.get(bankId) || 0;
  if (current + incrementBy > MAX_RUNS_PER_BANK) {
    return { allowed: false, count: current };
  }
  const next = current + incrementBy;
  bankRunCounts.set(bankId, next);
  return { allowed: true, count: next };
}
