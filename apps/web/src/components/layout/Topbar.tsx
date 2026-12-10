import { Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import styles from './Topbar.module.css';

interface TopbarProps {
  title: string;
  subtitle: string;
}

const SEARCH_MAX_LENGTH = 100;

export function Topbar({ title, subtitle }: TopbarProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = query.trim();
    void navigate(q ? `/employees?${new URLSearchParams({ q }).toString()}` : '/employees');
  }

  return (
    <header className={styles.topbar}>
      <div className={styles.heading}>
        <h1 className={styles.title}>{title}</h1>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>
      <div className={styles.actions}>
        <form role="search" className={styles.search} onSubmit={handleSubmit}>
          <Search aria-hidden="true" focusable="false" />
          <label htmlFor="employee-search" className="visually-hidden">
            Search employees by name or employee number
          </label>
          <input
            id="employee-search"
            type="search"
            placeholder="Search employee by name or number..."
            autoComplete="off"
            maxLength={SEARCH_MAX_LENGTH}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </form>
      </div>
    </header>
  );
}
