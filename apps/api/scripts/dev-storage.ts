/**
 * LOCAL DEVELOPMENT ONLY. A small stand-in for the parts of Supabase Storage the app uses:
 * signed upload URLs, direct uploads, signed download URLs, downloads and deletes. Files are
 * kept on disk under the system temp folder. It enforces the same 5 MB limit and file types
 * as the hosted bucket (see supabase/migrations/20261212000100_records_support.sql).
 */
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import express, { Router, type Request, type Response } from 'express';

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png']);
const UPLOAD_TTL_MS = 2 * 60 * 60 * 1000;

interface Grant {
  bucket: string;
  path: string;
  expiresAt: number;
}

export interface DevStorageOptions {
  /** Accepted as `apikey` or `Authorization: Bearer`, like the project's secret key. */
  secretKey: string;
  root?: string;
}

/** Supabase's error body. A missing object is HTTP 400 with statusCode "404". */
function storageError(
  res: Response,
  status: number,
  error: string,
  message: string,
  statusCode = String(status),
) {
  res.status(status).json({ statusCode, error, message });
}

export function devStorageRouter({
  secretKey,
  root = join(tmpdir(), 'mcft-dev-storage'),
}: DevStorageOptions): Router {
  const router = Router();
  const uploads = new Map<string, Grant>();
  const downloads = new Map<string, Grant>();

  function fileFor(bucket: string, segments: string[]): string {
    const target = resolve(root, bucket, ...segments);
    if (!target.startsWith(resolve(root, bucket) + sep)) throw new Error('Path escapes the bucket');
    return target;
  }

  function objectPath(req: Request): string[] {
    const raw = (req.params as { path?: string | string[] }).path ?? [];
    return (Array.isArray(raw) ? raw : raw.split('/')).filter(Boolean);
  }

  function isService(req: Request): boolean {
    const bearer = req.get('authorization')?.replace(/^Bearer /, '');
    return req.get('apikey') === secretKey || bearer === secretKey;
  }

  function token(): string {
    return randomBytes(24).toString('base64url');
  }

  function useGrant(grants: Map<string, Grant>, req: Request): Grant | undefined {
    const key = typeof req.query.token === 'string' ? req.query.token : '';
    const grant = grants.get(key);
    const path = objectPath(req).join('/');
    if (!grant || grant.expiresAt < Date.now()) return undefined;
    if (grant.bucket !== req.params.bucket || grant.path !== path) return undefined;
    return grant;
  }

  router.post('/storage/v1/object/upload/sign/:bucket/*path', (req, res) => {
    if (!isService(req)) return storageError(res, 403, 'Unauthorized', 'Invalid key');
    const path = objectPath(req).join('/');
    const grant = token();
    uploads.set(grant, { bucket: req.params.bucket, path, expiresAt: Date.now() + UPLOAD_TTL_MS });
    res.json({ url: `/object/upload/sign/${req.params.bucket}/${path}?token=${grant}` });
  });

  router.put(
    '/storage/v1/object/upload/sign/:bucket/*path',
    express.raw({ type: () => true, limit: MAX_BYTES }),
    async (req, res) => {
      const grant = useGrant(uploads, req);
      if (!grant) return storageError(res, 400, 'InvalidSignature', 'Invalid or expired token');
      const contentType = (req.get('content-type') ?? '').split(';')[0]?.trim() ?? '';
      if (!ALLOWED_TYPES.has(contentType)) {
        return storageError(
          res,
          415,
          'invalid_mime_type',
          `mime type ${contentType} is not supported`,
        );
      }
      const file = fileFor(grant.bucket, objectPath(req));
      if (await stat(file).catch(() => null)) {
        return storageError(res, 409, 'Duplicate', 'The resource already exists');
      }
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, req.body as Buffer);
      await writeFile(`${file}.type`, contentType);
      uploads.delete(typeof req.query.token === 'string' ? req.query.token : '');
      res.json({ Key: `${grant.bucket}/${grant.path}` });
    },
  );

  router.post('/storage/v1/object/sign/:bucket/*path', express.json(), (req, res) => {
    if (!isService(req)) return storageError(res, 403, 'Unauthorized', 'Invalid key');
    const path = objectPath(req).join('/');
    const expiresIn = Number((req.body as { expiresIn?: unknown }).expiresIn ?? 60);
    const grant = token();
    downloads.set(grant, {
      bucket: req.params.bucket,
      path,
      expiresAt: Date.now() + expiresIn * 1000,
    });
    res.json({ signedURL: `/object/sign/${req.params.bucket}/${path}?token=${grant}` });
  });

  async function sendFile(res: Response, bucket: string, segments: string[]) {
    const file = fileFor(bucket, segments);
    const bytes = await readFile(file).catch(() => null);
    if (!bytes) return storageError(res, 400, 'not_found', 'Object not found', '404');
    const type = await readFile(`${file}.type`, 'utf8').catch(() => 'application/octet-stream');
    res.set({ 'Content-Type': type, 'Cache-Control': 'no-store' }).send(bytes);
  }

  router.get('/storage/v1/object/sign/:bucket/*path', async (req, res) => {
    const grant = useGrant(downloads, req);
    if (!grant) return storageError(res, 400, 'InvalidSignature', 'Invalid or expired token');
    await sendFile(res, grant.bucket, objectPath(req));
  });

  router.get('/storage/v1/object/:bucket/*path', async (req, res) => {
    if (!isService(req)) return storageError(res, 403, 'Unauthorized', 'Invalid key');
    await sendFile(res, req.params.bucket, objectPath(req));
  });

  router.delete('/storage/v1/object/:bucket', express.json(), async (req, res) => {
    if (!isService(req)) return storageError(res, 403, 'Unauthorized', 'Invalid key');
    const prefixes = (req.body as { prefixes?: unknown }).prefixes;
    const paths = Array.isArray(prefixes) ? prefixes.filter((p) => typeof p === 'string') : [];
    for (const path of paths) {
      const file = fileFor(req.params.bucket, path.split('/'));
      await rm(file, { force: true });
      await rm(`${file}.type`, { force: true });
    }
    res.json(paths.map((name) => ({ name })));
  });

  return router;
}
