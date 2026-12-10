import { Router } from 'express';
import type { HealthResponse } from '@mcft/shared';

export function healthRouter(): Router {
  const router = Router();
  router.get('/health', (_req, res) => {
    const body: HealthResponse = { data: { status: 'ok', time: new Date().toISOString() } };
    res.set('Cache-Control', 'no-store').json(body);
  });
  return router;
}
