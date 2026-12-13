import { Suspense } from 'react';
import { Outlet, useMatches } from 'react-router';
import table from '../ui/Table.module.css';
import { isPageHandle, type PageHandle } from '../../lib/pageHandle';
import styles from './AppShell.module.css';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

const APP_NAME = 'MCFT Skills & Competency';
const FALLBACK_HANDLE: PageHandle = { title: APP_NAME, subtitle: '' };

function useCurrentPageHandle(): PageHandle {
  const matches = useMatches();
  for (let i = matches.length - 1; i >= 0; i -= 1) {
    const handle = matches[i]?.handle;
    if (isPageHandle(handle)) return handle;
  }
  return FALLBACK_HANDLE;
}

export function AppShell() {
  const page = useCurrentPageHandle();

  return (
    <>
      <title>{page.title === APP_NAME ? APP_NAME : `${page.title} · ${APP_NAME}`}</title>
      <a href="#main" className={styles.skipLink}>
        Skip to content
      </a>
      <Sidebar />
      <div className={styles.main}>
        <Topbar title={page.title} subtitle={page.subtitle} />
        <main id="main" tabIndex={-1} className={styles.content}>
          {/* Pages load on first visit; the header and navigation stay put meanwhile. */}
          <Suspense fallback={<PageLoading />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </>
  );
}

function PageLoading() {
  return (
    <div className={table.skeleton} role="status" aria-label="Loading page">
      {Array.from({ length: 6 }, (_, index) => (
        <span key={index} className={table.skeletonRow} />
      ))}
    </div>
  );
}
