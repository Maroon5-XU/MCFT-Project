import { FileText, Paperclip } from 'lucide-react';
import { useRef } from 'react';
import { EVIDENCE_CONTENT_TYPES } from '@mcft/shared';
import table from '../../components/ui/Table.module.css';
import { formErrorMessage } from '../../lib/forms';
import { useOpenEvidence, useUploadEvidence, type EvidenceKind } from '../employees/api';
import { evidenceFileError } from './useRecordForm';

interface EvidenceControlsProps {
  kind: EvidenceKind;
  employeeId: string;
  recordId: string;
  /** Spoken after "View file" / "Attach file" so repeated buttons stay distinguishable. */
  label: string;
  hasEvidence: boolean;
  canAttach: boolean;
  onMessage: (message: string, isError?: boolean) => void;
}

/** View the attached file, or attach one. Links are signed per click and expire in a minute. */
export function EvidenceControls({
  kind,
  employeeId,
  recordId,
  label,
  hasEvidence,
  canAttach,
  onMessage,
}: EvidenceControlsProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const open = useOpenEvidence();
  const upload = useUploadEvidence();
  const target = { kind, employeeId, recordId };

  async function view() {
    // Open the tab during the click so pop-up blockers allow it, then point it at the file.
    const tab = window.open('', '_blank');
    try {
      const url = await open.mutateAsync(target);
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else {
        window.location.assign(url);
      }
    } catch (err) {
      tab?.close();
      onMessage(`Could not open the file. ${formErrorMessage(err)}`, true);
    }
  }

  async function attach(file: File | undefined) {
    if (!file) return;
    const problem = evidenceFileError(file);
    if (problem) {
      onMessage(problem, true);
      return;
    }
    try {
      await upload.mutateAsync({ ...target, file });
      onMessage(`File attached to ${label}.`);
    } catch (err) {
      onMessage(`The file was not attached. ${formErrorMessage(err)}`, true);
    } finally {
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  if (!hasEvidence && !canAttach) return <span aria-hidden="true">—</span>;

  return (
    <div className={table.rowActions}>
      {hasEvidence && (
        <button
          type="button"
          className={table.rowAction}
          disabled={open.isPending}
          onClick={() => void view()}
        >
          <FileText aria-hidden="true" focusable="false" />
          View file <span className="visually-hidden">for {label}</span>
        </button>
      )}
      {canAttach && (
        <>
          <input
            ref={inputRef}
            type="file"
            hidden
            accept={EVIDENCE_CONTENT_TYPES.join(',')}
            onChange={(event) => void attach(event.target.files?.[0])}
          />
          <button
            type="button"
            className={table.rowAction}
            disabled={upload.isPending}
            onClick={() => inputRef.current?.click()}
          >
            <Paperclip aria-hidden="true" focusable="false" />
            {upload.isPending ? 'Uploading…' : hasEvidence ? 'Replace' : 'Attach file'}{' '}
            <span className="visually-hidden">for {label}</span>
          </button>
        </>
      )}
    </div>
  );
}
