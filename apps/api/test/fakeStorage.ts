import type { EvidenceStorage } from '../src/storage';

/** In-memory stand-in for Supabase Storage. `put` plays the browser's direct upload. */
export function createFakeStorage() {
  const objects = new Map<string, Uint8Array>();
  const storage: EvidenceStorage & {
    objects: Map<string, Uint8Array>;
    put(path: string, bytes: Uint8Array): void;
  } = {
    objects,
    put(path, bytes) {
      objects.set(path, bytes);
    },
    createUploadUrl(path) {
      return Promise.resolve(`https://storage.test/upload/${path}?token=t`);
    },
    createDownloadUrl(path, expiresIn) {
      return Promise.resolve(`https://storage.test/download/${path}?expires=${expiresIn}`);
    },
    read(path) {
      return Promise.resolve(objects.get(path) ?? null);
    },
    remove(paths) {
      for (const path of paths) objects.delete(path);
      return Promise.resolve();
    },
  };
  return storage;
}

export const PDF_BYTES = new TextEncoder().encode('%PDF-1.7\n%test certificate\n');
export const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
export const NOT_A_PDF = new TextEncoder().encode('MZ this is an executable, not a PDF');
