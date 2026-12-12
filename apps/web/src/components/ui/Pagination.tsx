import { ChevronLeft, ChevronRight } from 'lucide-react';
import { secondaryButtonClass } from './buttonStyles';
import styles from './Pagination.module.css';

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  /** Plural noun for the count, e.g. "employees". */
  noun: string;
  onPageChange: (page: number) => void;
}

const count = new Intl.NumberFormat('en-PH');

export function Pagination({ page, pageSize, total, noun, onPageChange }: PaginationProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);

  return (
    <nav className={styles.pagination} aria-label="Pages">
      <p className={styles.summary} aria-live="polite">
        {total === 0
          ? `No ${noun}`
          : `${count.format(first)}–${count.format(last)} of ${count.format(total)} ${noun}`}
      </p>
      {pages > 1 && (
        <div className={styles.buttons}>
          <button
            type="button"
            className={secondaryButtonClass}
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
          >
            <ChevronLeft aria-hidden="true" focusable="false" />
            Previous
          </button>
          <span className={styles.position}>
            Page {page} of {pages}
          </span>
          <button
            type="button"
            className={secondaryButtonClass}
            disabled={page >= pages}
            onClick={() => onPageChange(page + 1)}
          >
            Next
            <ChevronRight aria-hidden="true" focusable="false" />
          </button>
        </div>
      )}
    </nav>
  );
}
