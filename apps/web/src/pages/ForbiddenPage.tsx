import { ShieldX } from 'lucide-react';
import { Link } from 'react-router';
import { buttonClass } from '../components/ui/buttonStyles';
import { EmptyState } from '../components/ui/EmptyState';

export function ForbiddenPage() {
  return (
    <EmptyState
      size="page"
      icon={ShieldX}
      title="You don't have access to this page"
      description="Your role does not include this section. If you need it, ask the system administrator."
      action={
        <Link to="/" className={buttonClass}>
          Back to dashboard
        </Link>
      }
    />
  );
}
