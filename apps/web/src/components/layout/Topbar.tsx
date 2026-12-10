import { Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { hasRole, useMe } from '../../auth/authContext';
import { SECTION_NAV } from '../../navigation';
import styles from './Topbar.module.css';
import { UserMenu } from './UserMenu';

interface TopbarProps {
  title: string;
  subtitle: string;
}

const SEARCH_MAX_LENGTH = 100;
const EMPLOYEES_NAV = SECTION_NAV.find((item) => item.path === '/employees');

export function Topbar({ title, subtitle }: TopbarProps) {
  const navigate = useNavigate();
  const me = useMe();
  const [query, setQuery] = useState('');
  const canSearch = EMPLOYEES_NAV ? hasRole(me, EMPLOYEES_NAV.roles) : false;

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
        {canSearch && (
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
        )}
        <UserMenu />
      </div>
    </header>
  );
}
