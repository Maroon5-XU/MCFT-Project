import { act, render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { useUpdateSearchParams } from './useUpdateSearchParams';

function setup(path: string) {
  const hook: { current: ReturnType<typeof useUpdateSearchParams> | null } = { current: null };
  function Probe() {
    hook.current = useUpdateSearchParams();
    return null;
  }
  const router = createMemoryRouter([{ path: '/', element: <Probe /> }], {
    initialEntries: [path],
  });
  render(<RouterProvider router={router} />);
  const updater = () => {
    if (!hook.current) throw new Error('hook did not render');
    return hook.current;
  };
  return { router, updater };
}

describe('useUpdateSearchParams', () => {
  it('keeps every change made before the next render', () => {
    const { router, updater } = setup('/?q=tol&page=3');
    const { update } = updater();

    act(() => {
      // Same render, same closure: the second change must not drop the first.
      update({ skill_id: 'a' });
      update({ location_id: 'b' });
    });

    expect(router.state.location.search).toBe('?q=tol&skill_id=a&location_id=b');
  });

  it('does not roll back when an earlier navigation renders late', () => {
    const { router, updater } = setup('/?q=tol');
    act(() => {
      updater().update({ skill_id: 'a' });
      updater().update({ location_id: 'b' });
    });
    // The first navigation renders after the second was made.
    act(() => void router.navigate('/?q=tol&skill_id=a', { replace: true }));
    act(() => updater().update({ min_level: '3' }));

    expect(router.state.location.search).toBe('?q=tol&skill_id=a&location_id=b&min_level=3');
  });

  it('builds on a navigation made elsewhere once it has rendered', () => {
    const { router, updater } = setup('/?q=tol');
    act(() => updater().update({ skill_id: 'a' }));
    act(() => void router.navigate('/?q=maria'));
    act(() => updater().update({ page: '2' }, false));

    expect(router.state.location.search).toBe('?q=maria&page=2');
  });

  it('clears everything', () => {
    const { router, updater } = setup('/?q=tol&skill_id=a');
    act(() => updater().clear());
    expect(router.state.location.search).toBe('');
  });
});
