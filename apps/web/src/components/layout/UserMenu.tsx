import { LogOut } from 'lucide-react';
import { useState } from 'react';
import { ROLE_LABELS, type Me } from '@mcft/shared';
import { useAuth, useMe } from '../../auth/authContext';
import styles from './UserMenu.module.css';

function displayName(me: Me): string {
  if (me.employee) return `${me.employee.first_name} ${me.employee.last_name}`;
  return me.email ?? 'Signed-in user';
}

function initials(name: string): string {
  const letters = name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '');
  return letters.join('') || '?';
}

/** Who is signed in, their role, and the sign-out button. */
export function UserMenu() {
  const me = useMe();
  const { signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const name = displayName(me);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className={styles.menu}>
      <span className={styles.avatar} aria-hidden="true">
        {initials(name)}
      </span>
      <div className={styles.identity}>
        <p className={styles.name}>{name}</p>
        <p className={styles.role}>{ROLE_LABELS[me.role]}</p>
      </div>
      <button
        type="button"
        className={styles.signOut}
        onClick={() => void handleSignOut()}
        disabled={signingOut}
      >
        <LogOut aria-hidden="true" focusable="false" />
        <span>{signingOut ? 'Signing out…' : 'Sign out'}</span>
      </button>
    </div>
  );
}
