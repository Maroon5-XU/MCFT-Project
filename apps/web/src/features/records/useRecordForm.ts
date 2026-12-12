import { useRef, useState, type FormEvent } from 'react';
import type { ZodType } from 'zod';
import {
  EVIDENCE_CONTENT_TYPES,
  EVIDENCE_MAX_BYTES,
  RECORD_KIND_LABELS,
  type RecordKind,
  type VerificationStatus,
} from '@mcft/shared';
import { useApi } from '../../auth/authContext';
import { ApiError } from '../../lib/apiClient';
import {
  apiFieldErrors,
  focusFirstInvalid,
  formErrorMessage,
  zodFieldErrors,
  type FieldErrors,
} from '../../lib/forms';
import { uploadEvidence, useSaveRecord } from '../employees/api';
import { isOpen } from './recordRules';

export interface EditedRecord {
  id: string;
  version: number;
  verification_status: VerificationStatus;
}

export interface RecordFormOptions<V> {
  kind: RecordKind;
  employeeId: string;
  mode: 'self' | 'reviewer';
  record?: EditedRecord | undefined;
  initial: V;
  /** Every field as the API expects it. */
  toPayload: (values: V) => Record<string, unknown>;
  /** The saved record as a payload, to send only what changed. */
  original?: Record<string, unknown> | undefined;
  createSchema: ZodType;
  updateSchema: ZodType;
  /** Extra checks that need more than the schema (e.g. expiry required by the type). */
  validate?: (values: V) => FieldErrors;
  onDone: (message: string, warning?: string) => void;
}

/** A file is checked here for a quick answer; the API checks its real bytes again. */
export function evidenceFileError(file: File | null): string | undefined {
  if (!file) return undefined;
  if (!(EVIDENCE_CONTENT_TYPES as readonly string[]).includes(file.type)) {
    return 'Choose a PDF, JPEG or PNG file.';
  }
  if (file.size > EVIDENCE_MAX_BYTES) return 'The file is larger than 5 MB.';
  if (file.size === 0) return 'The file is empty.';
  return undefined;
}

const same = (a: unknown, b: unknown) => (a ?? null) === (b ?? null);

export function useRecordForm<V extends object>(options: RecordFormOptions<V>) {
  const api = useApi();
  const save = useSaveRecord();
  const formRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<V>(options.initial);
  const [reason, setReason] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const { record, mode, kind } = options;
  const editingVerified = record?.verification_status === 'verified';
  /** Reviewers correcting a verified record must say why; it goes in the audit log. */
  const needsReason = mode === 'reviewer' && editingVerified;
  const label = RECORD_KIND_LABELS[kind].singular;

  function setField<K extends keyof V>(name: K, value: V[K]) {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name as string]: undefined }));
  }

  function chooseFile(next: File | null) {
    setFile(next);
    setErrors((current) => ({ ...current, file: evidenceFileError(next) }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const full = options.toPayload(values);
    const payload = record
      ? Object.fromEntries(
          Object.entries(full).filter(([key, value]) => !same(value, options.original?.[key])),
        )
      : full;
    if (needsReason && reason.trim()) payload.reason = reason.trim();

    const found: FieldErrors = {
      ...zodFieldErrors(record ? options.updateSchema : options.createSchema, payload),
      ...options.validate?.(values),
      ...(needsReason && reason.trim().length < 3
        ? { reason: 'Say why this verified record is changing.' }
        : {}),
      ...(evidenceFileError(file) ? { file: evidenceFileError(file) } : {}),
    };
    setErrors(found);
    if (Object.values(found).some(Boolean)) {
      setFormError('Check the highlighted fields.');
      focusFirstInvalid(formRef.current);
      return;
    }

    const changed = Object.keys(payload).filter((key) => key !== 'reason').length > 0;
    if (record && !changed && !file) {
      options.onDone('Nothing to save: no changes.');
      return;
    }

    let saved: { id: string } | undefined;
    if (!record || changed) {
      try {
        saved = await save.mutateAsync({
          kind,
          employeeId: options.employeeId,
          ...(record ? { record } : {}),
          payload,
        });
      } catch (err) {
        if (err instanceof ApiError && err.details.length > 0) {
          setErrors(apiFieldErrors(err.details));
          focusFirstInvalid(formRef.current);
        }
        setFormError(formErrorMessage(err));
        return;
      }
    }

    const target = saved ?? record;
    const pendingReview =
      mode === 'self' && (!record || editingVerified || isOpen(record.verification_status));
    const message = !record
      ? pendingReview
        ? `${capitalise(label)} sent for review.`
        : `${capitalise(label)} added.`
      : editingVerified && mode === 'self'
        ? 'Change sent for review. The verified details stay in place until it is approved.'
        : mode === 'self' && record.verification_status === 'changes_requested'
          ? `${capitalise(label)} resubmitted for review.`
          : mode === 'self' && record.verification_status === 'pending'
            ? `${capitalise(label)} updated. It is still waiting for review.`
            : `${capitalise(label)} saved.`;

    if (file && target && kind !== 'skills') {
      setUploading(true);
      try {
        await uploadEvidence(
          api,
          { kind, employeeId: options.employeeId, recordId: target.id },
          file,
        );
      } catch (err) {
        setUploading(false);
        options.onDone(
          message,
          `The ${label} was saved, but the file did not upload: ${formErrorMessage(err)} Attach it again from the list.`,
        );
        return;
      }
      setUploading(false);
    }
    options.onDone(message);
  }

  return {
    formRef,
    values,
    setField,
    reason,
    setReason,
    file,
    chooseFile,
    errors,
    formError,
    needsReason,
    busy: save.isPending || uploading,
    handleSubmit,
  };
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
