import cors from 'cors';
import express, { Router, type Express, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import { getAuth } from './auth/context';
import { authenticate } from './auth/middleware';
import type { TokenVerifier } from './auth/tokens';
import type { Config } from './config';
import type { Database } from './db';
import { AppError } from './errors';
import { errorHandler, notFound } from './middleware/errorHandler';
import { REQUEST_ID_HEADER, getRequestId, requestId } from './middleware/requestId';
import { employeesRouter } from './routes/employees';
import { healthRouter } from './routes/health';
import { insightsRouter } from './routes/insights';
import { meRouter } from './routes/me';
import { recordsRouter } from './routes/records';
import { referenceRouter } from './routes/reference';
import { reportsRouter } from './routes/reports';
import { verificationsRouter } from './routes/verifications';
import type { EvidenceStorage } from './storage';

export const API_PREFIX = '/api/v1';
const JSON_BODY_LIMIT = '100kb';

export interface AppDeps {
  config: Config;
  logger: Logger;
  db: Database;
  /** Injected so tests and local development can use their own signing keys. */
  verifyToken: TokenVerifier;
  /** Evidence file storage, or null when the server has no storage key (uploads answer 503). */
  storage: EvidenceStorage | null;
}

/** Fixed one-minute window; refusals use the standard error shape. */
function limiter(options: {
  limit: number;
  identifier: string;
  keyGenerator?: (req: Request, res: Response) => string;
}) {
  return rateLimit({
    windowMs: 60_000,
    limit: options.limit,
    identifier: options.identifier,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    ...(options.keyGenerator ? { keyGenerator: options.keyGenerator } : {}),
    handler: (_req, _res, next) => {
      next(new AppError('RATE_LIMITED', 'Too many requests. Wait a minute and try again.'));
    },
  });
}

export function createApp({ config, logger, db, verifyToken, storage }: AppDeps): Express {
  const app = express();

  app.disable('x-powered-by');
  // ETags here carry record versions for If-Match; Express's automatic body hashes would clash.
  app.set('etag', false);
  // Vercel and most hosts sit behind exactly one proxy; trusting it gives rate limiting the real IP.
  app.set('trust proxy', config.NODE_ENV === 'production' ? 1 : false);

  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      genReqId: (_req, res) => getRequestId(res.locals),
    }),
  );
  app.use(helmet());
  app.use(
    cors({
      origin: config.CORS_ORIGINS,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Authorization', 'Content-Type', 'If-Match'],
      exposedHeaders: [REQUEST_ID_HEADER, 'ETag'],
      maxAge: 600,
    }),
  );
  // Per address first (flood protection), then per user once the token is verified below.
  app.use(limiter({ limit: config.RATE_LIMIT_PER_IP, identifier: 'ip' }));
  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  app.use(API_PREFIX, healthRouter());

  // Everything below requires a signed-in user with an active account.
  const protectedApi = Router();
  protectedApi.use(authenticate({ db, verifyToken, logger }));
  protectedApi.use(
    limiter({
      limit: config.RATE_LIMIT_PER_USER,
      identifier: 'user',
      keyGenerator: (_req, res) => getAuth(res).userId,
    }),
  );
  protectedApi.use((_req, res, next) => {
    // Responses hold personal data: never let a shared cache keep them.
    res.set('Cache-Control', 'no-store');
    next();
  });
  protectedApi.use(meRouter({ db }));
  protectedApi.use(referenceRouter({ db }));
  protectedApi.use(employeesRouter({ db }));
  protectedApi.use(recordsRouter({ db, storage, logger }));
  protectedApi.use(reportsRouter({ db }));
  protectedApi.use(insightsRouter({ db }));
  protectedApi.use(verificationsRouter({ db }));
  app.use(API_PREFIX, protectedApi);

  app.use(notFound);
  app.use(errorHandler(logger));

  return app;
}
