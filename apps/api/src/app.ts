import cors from 'cors';
import express, { type Express } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import type { Config } from './config';
import { AppError } from './errors';
import { errorHandler, notFound } from './middleware/errorHandler';
import { REQUEST_ID_HEADER, getRequestId, requestId } from './middleware/requestId';
import { healthRouter } from './routes/health';

export const API_PREFIX = '/api/v1';
const JSON_BODY_LIMIT = '100kb';

export function createApp(config: Config, logger: Logger): Express {
  const app = express();

  app.disable('x-powered-by');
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
  app.use(
    rateLimit({
      windowMs: 60_000,
      limit: 300,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      handler: (_req, _res, next) => {
        next(new AppError('RATE_LIMITED', 'Too many requests. Wait a minute and try again.'));
      },
    }),
  );
  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  app.use(API_PREFIX, healthRouter());

  app.use(notFound);
  app.use(errorHandler(logger));

  return app;
}
