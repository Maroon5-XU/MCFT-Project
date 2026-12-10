import { Construction } from 'lucide-react';
import { Link } from 'react-router';
import { buttonClass } from '../components/ui/buttonStyles';
import { EmptyState } from '../components/ui/EmptyState';

interface ComingSoonPageProps {
  label: string;
}

export function ComingSoonPage({ label }: ComingSoonPageProps) {
  return (
    <EmptyState
      size="page"
      icon={Construction}
      title={`${label} is not available yet`}
      description="This section is being built and will appear here as soon as it is ready."
      action={
        <Link to="/" className={buttonClass}>
          Back to dashboard
        </Link>
      }
    />
  );
}
