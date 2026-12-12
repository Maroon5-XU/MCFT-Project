import { UserX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { RECORD_KINDS, type RecordKind } from '@mcft/shared';
import { useMe } from '../../auth/authContext';
import { EmptyState } from '../../components/ui/EmptyState';
import { EmployeeProfileView } from './EmployeeProfileView';

function readKind(value: string | null): RecordKind | undefined {
  return (RECORD_KINDS as readonly string[]).includes(value ?? '')
    ? (value as RecordKind)
    : undefined;
}

/** /profile — the signed-in employee's own skills, certifications and training. */
export function MyProfilePage() {
  const me = useMe();
  const [params, setParams] = useSearchParams();
  // Dashboard shortcuts link here with ?add=skills (or certifications, training) to open the form.
  const [initialAdd] = useState(() => readKind(params.get('add')));

  useEffect(() => {
    if (params.has('add')) {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.delete('add');
          return next;
        },
        { replace: true },
      );
    }
  }, [params, setParams]);

  if (!me.employee) {
    return (
      <EmptyState
        icon={UserX}
        size="page"
        title="No employee record is linked to your account"
        description="Ask HR to link your sign-in to your employee record."
      />
    );
  }
  return <EmployeeProfileView employeeId={me.employee.id} initialAdd={initialAdd} />;
}
