import { Request, Response, NextFunction } from 'express';

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 300;

/**
 * Lightweight per-process fallback limiter. For multiple Render instances,
 * also configure a shared edge/WAF or Redis-backed limiter.
 */
export const apiRateLimit = (req: Request, res: Response, next: NextFunction): void => {
  const now = Date.now();
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  let bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + WINDOW_MS };
    buckets.set(key, bucket);
  }
  bucket.count += 1;

  if (buckets.size > 10_000) {
    for (const [ip, entry] of buckets) {
      if (entry.resetAt <= now) buckets.delete(ip);
    }
  }

  if (bucket.count > MAX_REQUESTS) {
    res.setHeader('Retry-After', String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))));
    res.status(429).json({ message: 'Too many requests. Please try again shortly.' });
    return;
  }
  next();
};
