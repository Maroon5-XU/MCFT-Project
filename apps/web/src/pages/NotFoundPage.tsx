import { SearchX } from 'lucide-react';
import { Link } from 'react-router';
import { buttonClass } from '../components/ui/buttonStyles';
import { EmptyState } from '../components/ui/EmptyState';

export function NotFoundPage() {
  return (
    <EmptyState
      size="page"
      icon={SearchX}
      title="We couldn't find that page"
      description="The link may be out of date, or the page may have moved."
      action={
        <Link to="/" className={buttonClass}>
          Back to dashboard
        </Link>
      }
    />
  );
}
