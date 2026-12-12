import { useOpenEvidence, type EvidenceKind } from '../employees/api';

/**
 * Opens an attached file in a new tab. The tab opens during the click so pop-up blockers
 * allow it, then follows the signed link, which expires a minute later.
 */
export function useViewEvidence() {
  const open = useOpenEvidence();
  const view = async (target: { kind: EvidenceKind; employeeId: string; recordId: string }) => {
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
      throw err;
    }
  };
  return { view, isPending: open.isPending };
}
