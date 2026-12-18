/**
 * Creates an in-memory fixed-window rate limiter middleware.
 *
 * @param {object} [options={}]
 * @param {number} [options.windowMs=900000] - Window duration in milliseconds.
 * @param {number} [options.max=100] - Maximum requests allowed per window per client IP.
 * @param {object} [options.message] - JSON error body sent when limit is exceeded.
 * @returns {import("express").RequestHandler}
 */
export function createRateLimiter(options = {}) {
  const windowMs = options.windowMs || 15 * 60 * 1000;
  const max = options.max || 100;
  const message = options.message || {
    error: "Too many requests, please try again later.",
  };

  const requests = new Map();

  const cleanupInterval = setInterval(() => {
    const now = Date.now();
    for (const [key, record] of requests.entries()) {
      if (now > record.resetTime) {
        requests.delete(key);
      }
    }
  }, 60 * 1000);

  if (cleanupInterval.unref) {
    cleanupInterval.unref();
  }

  return (req, res, next) => {
    const key =
      req.ip ||
      req.headers["x-forwarded-for"] ||
      req.socket.remoteAddress ||
      "unknown";

    const now = Date.now();
    let record = requests.get(key);

    if (!record || now > record.resetTime) {
      record = {
        hits: 1,
        resetTime: now + windowMs,
      };
    } else {
      record.hits += 1;
    }

    requests.set(key, record);

    const remaining = Math.max(0, max - record.hits);
    const resetTimeSec = Math.ceil(record.resetTime / 1000);

    res.setHeader("X-RateLimit-Limit", max);
    res.setHeader("X-RateLimit-Remaining", remaining);
    res.setHeader("X-RateLimit-Reset", resetTimeSec);
    res.setHeader("RateLimit-Limit", max);
    res.setHeader("RateLimit-Remaining", remaining);
    res.setHeader("RateLimit-Reset", resetTimeSec);

    if (record.hits > max) {
      const retryAfterSec = Math.ceil((record.resetTime - now) / 1000);
      res.setHeader("Retry-After", retryAfterSec);
      return res.status(429).json(message);
    }

    next();
  };
}

export const globalRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 80,
  message: { error: "Too many requests from this IP, please try again later." },
});

export const authRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  message: {
    error: "Too many login/registration attempts, please try again later.",
  },
});
