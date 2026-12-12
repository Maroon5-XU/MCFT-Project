import { NavLink } from 'react-router';
import logoUrl from '../../assets/mcft-logo.webp';
import { hasRole, useMe } from '../../auth/authContext';
import { cx } from '../../lib/cx';
import { canSeeNav, MAIN_NAV, SETTINGS_NAV, type NavItem } from '../../navigation';
import styles from './Sidebar.module.css';

function SidebarLink({ item }: { item: NavItem }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.path}
      end={item.path === '/'}
      aria-label={item.label}
      className={({ isActive }) => cx(styles.link, isActive && styles.active)}
    >
      <Icon aria-hidden="true" focusable="false" />
      <span className={styles.tooltip} aria-hidden="true">
        {item.label}
      </span>
    </NavLink>
  );
}

export function Sidebar() {
  const me = useMe();
  const items = MAIN_NAV.filter((item) => canSeeNav(me, item));

  return (
    <aside className={styles.sidebar}>
      <nav className={styles.nav} aria-label="Main">
        <NavLink to="/" className={styles.brand} aria-label="MCFT home">
          <img className={styles.brandMark} src={logoUrl} alt="" width={45} height={45} />
        </NavLink>
        <ul className={styles.list}>
          {items.map((item) => (
            <li key={item.path}>
              <SidebarLink item={item} />
            </li>
          ))}
        </ul>
        {hasRole(me, SETTINGS_NAV.roles) && (
          <div className={styles.bottom}>
            <SidebarLink item={SETTINGS_NAV} />
          </div>
        )}
      </nav>
    </aside>
  );
}
