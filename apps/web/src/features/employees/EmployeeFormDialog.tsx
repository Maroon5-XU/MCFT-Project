import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import {
  employeeCreateSchema,
  employeeUpdateSchema,
  fullName,
  manilaToday,
  type EmployeeProfile,
} from '@mcft/shared';
import { buttonClass, secondaryButtonClass } from '../../components/ui/buttonStyles';
import { Dialog } from '../../components/ui/Dialog';
import { Field } from '../../components/ui/Field';
import form from '../../components/ui/Form.module.css';
import { ApiError } from '../../lib/apiClient';
import {
  apiFieldErrors,
  blankToNull,
  focusFirstInvalid,
  formErrorMessage,
  zodFieldErrors,
  type FieldErrors,
} from '../../lib/forms';
import { useReference } from '../../lib/useReference';
import { useEmployeeList, useSaveEmployee } from './api';

interface Values {
  employee_no: string;
  first_name: string;
  middle_name: string;
  last_name: string;
  email: string;
  department_id: string;
  position_id: string;
  location_id: string;
  supervisor_id: string;
  hired_on: string;
}

function initialValues(employee?: EmployeeProfile): Values {
  return {
    employee_no: employee?.employee_no ?? '',
    first_name: employee?.first_name ?? '',
    middle_name: employee?.middle_name ?? '',
    last_name: employee?.last_name ?? '',
    email: employee?.email ?? '',
    department_id: employee?.department.id ?? '',
    position_id: employee?.position.id ?? '',
    location_id: employee?.location?.id ?? '',
    supervisor_id: employee?.supervisor?.id ?? '',
    hired_on: employee?.hired_on ?? '',
  };
}

function toPayload(values: Values) {
  return {
    employee_no: values.employee_no.trim(),
    first_name: values.first_name.trim(),
    middle_name: blankToNull(values.middle_name),
    last_name: values.last_name.trim(),
    email: blankToNull(values.email),
    department_id: values.department_id,
    position_id: values.position_id,
    location_id: values.location_id || null,
    supervisor_id: values.supervisor_id || null,
    hired_on: values.hired_on || null,
  };
}

interface EmployeeFormDialogProps {
  /** The employee being edited, or undefined to add one. */
  employee?: EmployeeProfile;
  onClose: () => void;
}

/** Add an employee, or edit their work details. HR and admins only. */
export function EmployeeFormDialog({ employee, onClose }: EmployeeFormDialogProps) {
  const navigate = useNavigate();
  const [values, setValues] = useState(() => initialValues(employee));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const save = useSaveEmployee();
  const departments = useReference('departments');
  const positions = useReference('positions');
  const locations = useReference('locations');
  const supervisors = useEmployeeList({
    department_id: values.department_id || undefined,
    page_size: 100,
    sort: 'name',
  });

  useEffect(() => {
    formRef.current?.querySelector<HTMLElement>('input, select')?.focus();
  }, []);

  function change(name: keyof Values, value: string) {
    setValues((current) => ({
      ...current,
      [name]: value,
      // A supervisor from another department rarely makes sense after a move.
      ...(name === 'department_id' ? { supervisor_id: '' } : {}),
    }));
    setErrors((current) => ({ ...current, [name]: undefined }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const payload = toPayload(values);
    const schema = employee ? employeeUpdateSchema : employeeCreateSchema;
    const found = zodFieldErrors(schema, payload);
    setErrors(found);
    if (Object.values(found).some(Boolean)) {
      setFormError('Check the highlighted fields.');
      focusFirstInvalid(formRef.current);
      return;
    }
    try {
      const saved = await save.mutateAsync(
        employee ? { id: employee.id, version: employee.version, payload } : { payload },
      );
      onClose();
      if (!employee) void navigate(`/employees/${saved.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.details.length > 0) {
        setErrors(apiFieldErrors(err.details));
        focusFirstInvalid(formRef.current);
      }
      setFormError(formErrorMessage(err));
    }
  }

  const supervisorOptions = (supervisors.data?.data ?? []).filter(
    (candidate) => candidate.id !== employee?.id,
  );

  return (
    <Dialog
      title={employee ? `Edit ${fullName(employee)}` : 'Add employee'}
      onClose={onClose}
      size="wide"
    >
      <form
        ref={formRef}
        className={form.form}
        onSubmit={(event) => void handleSubmit(event)}
        noValidate
      >
        {formError && (
          <div className={form.formError} role="alert">
            <p>{formError}</p>
          </div>
        )}
        <div className={form.row}>
          <Field
            label="Employee number"
            required
            error={errors.employee_no}
            hint="As on the payroll ID, e.g. T-1042."
          >
            {(control) => (
              <input
                {...control}
                autoComplete="off"
                maxLength={20}
                value={values.employee_no}
                onChange={(event) => change('employee_no', event.target.value)}
              />
            )}
          </Field>
          <Field label="Hire date" error={errors.hired_on}>
            {(control) => (
              <input
                {...control}
                type="date"
                max={manilaToday()}
                value={values.hired_on}
                onChange={(event) => change('hired_on', event.target.value)}
              />
            )}
          </Field>
        </div>
        <div className={form.row}>
          <Field label="First name" required error={errors.first_name}>
            {(control) => (
              <input
                {...control}
                autoComplete="off"
                maxLength={80}
                value={values.first_name}
                onChange={(event) => change('first_name', event.target.value)}
              />
            )}
          </Field>
          <Field label="Middle name" error={errors.middle_name}>
            {(control) => (
              <input
                {...control}
                autoComplete="off"
                maxLength={80}
                value={values.middle_name}
                onChange={(event) => change('middle_name', event.target.value)}
              />
            )}
          </Field>
        </div>
        <Field label="Last name" required error={errors.last_name}>
          {(control) => (
            <input
              {...control}
              autoComplete="off"
              maxLength={80}
              value={values.last_name}
              onChange={(event) => change('last_name', event.target.value)}
            />
          )}
        </Field>
        <Field
          label="Work email"
          error={errors.email}
          hint="Needed before the employee can be invited to sign in."
        >
          {(control) => (
            <input
              {...control}
              type="email"
              autoComplete="off"
              maxLength={254}
              value={values.email}
              onChange={(event) => change('email', event.target.value)}
            />
          )}
        </Field>
        <div className={form.row}>
          <Field label="Department" required error={errors.department_id}>
            {(control) => (
              <select
                {...control}
                value={values.department_id}
                onChange={(event) => change('department_id', event.target.value)}
              >
                <option value="">Choose a department</option>
                {departments.data?.map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Position" required error={errors.position_id}>
            {(control) => (
              <select
                {...control}
                value={values.position_id}
                onChange={(event) => change('position_id', event.target.value)}
              >
                <option value="">Choose a position</option>
                {positions.data?.map((position) => (
                  <option key={position.id} value={position.id}>
                    {position.title}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
        <div className={form.row}>
          <Field label="Location" error={errors.location_id}>
            {(control) => (
              <select
                {...control}
                value={values.location_id}
                onChange={(event) => change('location_id', event.target.value)}
              >
                <option value="">Not set</option>
                {locations.data?.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Supervisor" error={errors.supervisor_id}>
            {(control) => (
              <select
                {...control}
                value={values.supervisor_id}
                disabled={!values.department_id}
                onChange={(event) => change('supervisor_id', event.target.value)}
              >
                <option value="">
                  {values.department_id ? 'None' : 'Choose a department first'}
                </option>
                {values.supervisor_id &&
                  !supervisorOptions.some((option) => option.id === values.supervisor_id) &&
                  employee?.supervisor && (
                    <option value={employee.supervisor.id}>{employee.supervisor.name}</option>
                  )}
                {supervisorOptions.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {fullName(candidate)} ({candidate.position.title})
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
        <div className={form.dialogActions}>
          <button type="button" className={secondaryButtonClass} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={buttonClass} disabled={save.isPending}>
            {save.isPending ? 'Saving…' : employee ? 'Save changes' : 'Add employee'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
