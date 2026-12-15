import cors, { type CorsOptions } from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';

export function buildHelmetMiddleware() {
  return helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
  });
}

export function buildCorsMiddleware() {
  const corsOptions: CorsOptions = {
    origin: (origin, callback) => {
      // Allow native mobile / curl / server-to-server requests without an Origin header
      if (!origin) {
        callback(null, true);
        return;
      }

      const configuredOrigins = process.env.CORS_ORIGIN
        ?.split(',')
        .map((item) => item.trim())
        .filter(Boolean);

      if (configuredOrigins && configuredOrigins.length > 0) {
        if (configuredOrigins.includes('*') || configuredOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        const error = new Error('Not allowed by CORS policy') as Error & { status?: number };
        error.status = 403;
        callback(error);
        return;
      }

      if (process.env.NODE_ENV === 'production') {
        const error = new Error('CORS_ORIGIN must allow this browser origin in production') as Error & {
          status?: number;
        };
        error.status = 403;
        callback(error);
        return;
      }

      // Development & test fallback
      callback(null, true);
    },
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  };

  return cors(corsOptions);
}

export function createApiRateLimiter(overrides?: { windowMs?: number; max?: number }) {
  const isTest = process.env.NODE_ENV === 'test' && process.env.ENABLE_RATE_LIMIT_IN_TEST !== 'true';
  return rateLimit({
    windowMs: overrides?.windowMs ?? (Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000),
    max: overrides?.max ?? (Number(process.env.RATE_LIMIT_MAX) || 300),
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => isTest,
    message: { error: 'Too many requests, please try again shortly.' },
  });
}

export function createAuthRateLimiter(overrides?: { windowMs?: number; max?: number }) {
  const isTest = process.env.NODE_ENV === 'test' && process.env.ENABLE_RATE_LIMIT_IN_TEST !== 'true';
  return rateLimit({
    windowMs: overrides?.windowMs ?? 15 * 60 * 1000,
    max: overrides?.max ?? (Number(process.env.AUTH_RATE_LIMIT_MAX) || 30),
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => isTest,
    message: { error: 'Too many authentication attempts, please wait before retrying.' },
  });
}
