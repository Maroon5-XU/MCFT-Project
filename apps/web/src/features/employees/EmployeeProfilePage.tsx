import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router';
import page from '../../components/ui/Page.module.css';
import { NotFoundPage } from '../../pages/NotFoundPage';
import { EmployeeProfileView } from './EmployeeProfileView';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** /employees/:id — an employee's profile, as HR, an admin or their manager sees it. */
export function EmployeeProfilePage() {
  const { id = '' } = useParams();
  if (!UUID.test(id)) return <NotFoundPage />;
  return (
    <div>
      <Link to="/employees" className={page.back}>
        <ArrowLeft aria-hidden="true" focusable="false" />
        All employees
      </Link>
      {/* Keyed so moving between profiles resets dialogs and messages. */}
      <EmployeeProfileView key={id} employeeId={id} />
    </div>
  );
}
