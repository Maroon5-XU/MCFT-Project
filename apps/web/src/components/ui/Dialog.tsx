import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cx } from '../../lib/cx';
import styles from './Dialog.module.css';

interface DialogProps {
  title: string;
  onClose: () => void;
  /** `wide` fits two form fields side by side; `drawer` is a full-height panel on the right. */
  size?: 'default' | 'wide' | 'drawer';
  children: ReactNode;
}

/**
 * A modal built on the native <dialog> element, which traps focus, closes on Escape and
 * hides the rest of the page from assistive technology. Mount it to open, unmount to close.
 */
export function Dialog({ title, onClose, size = 'default', children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
      // Return focus to the button that opened the dialog.
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={cx(styles.dialog, size !== 'default' && styles[size])}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className={styles.header}>
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
          <X aria-hidden="true" focusable="false" />
        </button>
      </div>
      {children}
    </dialog>
  );
}
