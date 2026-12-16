export function createRateLimiter(opts) {
    const buckets = new Map();
    // 周期性清理过期桶，防内存无限增长
    const sweepTimer = setInterval(() => {
        const now = Date.now();
        for (const [ip, b] of buckets)
            if (b.resetAt <= now)
                buckets.delete(ip);
    }, opts.windowMs);
    sweepTimer.unref?.();
    return async function rateLimiter(req, reply) {
        const url = (req.raw.url ?? '').split('?')[0];
        if (!url.startsWith('/api/'))
            return; // 只限 API
        const ip = req.ip || 'unknown';
        const now = Date.now();
        let b = buckets.get(ip);
        if (!b || b.resetAt <= now) {
            b = { count: 0, resetAt: now + opts.windowMs };
            buckets.set(ip, b);
        }
        b.count++;
        const remaining = Math.max(0, opts.max - b.count);
        reply.header('X-RateLimit-Limit', String(opts.max));
        reply.header('X-RateLimit-Remaining', String(remaining));
        reply.header('X-RateLimit-Reset', String(Math.ceil(b.resetAt / 1000)));
        if (b.count > opts.max) {
            const retryAfter = Math.ceil((b.resetAt - now) / 1000);
            reply.header('Retry-After', String(retryAfter));
            return reply.code(429).send({ error: `请求过于频繁，请 ${retryAfter}s 后再试` });
        }
    };
}
//# sourceMappingURL=rate-limit.js.map