import { createClient } from '@supabase/supabase-js';
import type { EvidenceContentType } from '@mcft/shared';

/**
 * Evidence files live in a private Supabase Storage bucket. The browser never gets storage
 * credentials: the API signs a one-off upload URL, the browser PUTs the file straight to
 * storage, and the API checks the stored file before attaching it to a record.
 */
export interface EvidenceStorage {
  /** A URL the browser can PUT this one object to, once. */
  createUploadUrl(path: string): Promise<string>;
  /** A short-lived URL to download the object. */
  createDownloadUrl(path: string, expiresInSeconds: number): Promise<string>;
  /** The stored bytes, or null when nothing was uploaded to this path. */
  read(path: string): Promise<Uint8Array | null>;
  remove(paths: readonly string[]): Promise<void>;
}

export class StorageError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'StorageError';
  }
}

export interface SupabaseStorageOptions {
  url: string;
  secretKey: string;
  bucket: string;
}

export function createSupabaseStorage({
  url,
  secretKey,
  bucket,
}: SupabaseStorageOptions): EvidenceStorage {
  const client = createClient(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const files = () => client.storage.from(bucket);

  return {
    async createUploadUrl(path) {
      const { data, error } = await files().createSignedUploadUrl(path);
      if (error) throw new StorageError('Could not sign the upload URL', { cause: error });
      return data.signedUrl;
    },
    async createDownloadUrl(path, expiresInSeconds) {
      const { data, error } = await files().createSignedUrl(path, expiresInSeconds);
      if (error) throw new StorageError('Could not sign the download URL', { cause: error });
      return data.signedUrl;
    },
    async read(path) {
      const { data, error } = await files().download(path);
      if (error) {
        // Storage answers a missing object with 404, or with 400 and statusCode "404".
        const { status, statusCode, message } = error as {
          status?: number;
          statusCode?: string | number;
          message?: string;
        };
        if (status === 404 || String(statusCode) === '404' || /not found/i.test(message ?? '')) {
          return null;
        }
        throw new StorageError('Could not read the uploaded file', { cause: error });
      }
      return new Uint8Array(await data.arrayBuffer());
    },
    async remove(paths) {
      if (paths.length === 0) return;
      const { error } = await files().remove([...paths]);
      if (error) throw new StorageError('Could not delete files', { cause: error });
    },
  };
}

const SIGNATURES: Record<EvidenceContentType, readonly number[]> = {
  'application/pdf': [0x25, 0x50, 0x44, 0x46, 0x2d], // %PDF-
  'image/png': [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  'image/jpeg': [0xff, 0xd8, 0xff],
};

export const EVIDENCE_EXTENSIONS: Record<EvidenceContentType, string> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
};

/**
 * The file's real type, judged by its first bytes rather than its name or declared type,
 * or null when it is not an accepted evidence format.
 */
export function sniffEvidenceType(bytes: Uint8Array): EvidenceContentType | null {
  for (const [type, signature] of Object.entries(SIGNATURES) as [
    EvidenceContentType,
    readonly number[],
  ][]) {
    if (signature.every((byte, index) => bytes[index] === byte)) return type;
  }
  return null;
}
