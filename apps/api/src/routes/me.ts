import { Router } from 'express';
import type { Me } from '@mcft/shared';
import { getAuth } from '../auth/context';
import type { Database } from '../db';

export function meRouter({ db }: { db: Database }): Router {
  const router = Router();

  router.get('/me', async (_req, res) => {
    const auth = getAuth(res);

    const employee = auth.employeeId
      ? await db
          .selectFrom('employees as e')
          .innerJoin('departments as d', 'd.id', 'e.department_id')
          .innerJoin('positions as p', 'p.id', 'e.position_id')
          .select([
            'e.id',
            'e.employee_no',
            'e.first_name',
            'e.last_name',
            'd.id as department_id',
            'd.name as department_name',
            'p.id as position_id',
            'p.title as position_title',
          ])
          .where('e.id', '=', auth.employeeId)
          .executeTakeFirst()
      : undefined;

    const body: { data: Me } = {
      data: {
        id: auth.userId,
        email: auth.email,
        role: auth.role,
        employee: employee
          ? {
              id: employee.id,
              employee_no: employee.employee_no,
              first_name: employee.first_name,
              last_name: employee.last_name,
              department: { id: employee.department_id, name: employee.department_name },
              position: { id: employee.position_id, title: employee.position_title },
            }
          : null,
        managed_department_ids: auth.managedDepartmentIds,
      },
    };
    res.json(body);
  });

  return router;
}
