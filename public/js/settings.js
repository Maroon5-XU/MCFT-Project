document.addEventListener('DOMContentLoaded', async () => {
    const user = await checkLogin();
    if (!user) return;
    setupLogoutButton();

    if (currentAccessInfo?.role !== 'administrator') return;

    const panel = document.getElementById('developer-tools');
    const form = document.getElementById('add-user-access-form');
    const roleInput = document.getElementById('new-user-role');
    const employeeField = document.getElementById('employee-access-field');
    const employeeNumberInput = document.getElementById('new-user-employee-no');
    const submitButton = document.getElementById('add-user-access-submit');
    const message = document.getElementById('add-user-access-message');

    panel.hidden = false;

    const updateEmployeeField = () => {
        const needsEmployee = roleInput.value === 'employee';
        employeeField.hidden = !needsEmployee;
        employeeNumberInput.required = needsEmployee;
    };

    const showMessage = (text, isSuccess) => {
        message.textContent = text;
        message.classList.toggle('is-success', isSuccess);
        message.hidden = false;
        message.setAttribute('role', isSuccess ? 'status' : 'alert');
    };

    roleInput.addEventListener('change', updateEmployeeField);
    updateEmployeeField();

    form.addEventListener('submit', async event => {
        event.preventDefault();
        message.hidden = true;
        submitButton.disabled = true;
        submitButton.textContent = 'Creating account...';

        try {
            const result = await access.invite(
                document.getElementById('new-user-email').value.trim(),
                document.getElementById('new-user-password').value,
                roleInput.value,
                employeeNumberInput.value.trim()
            );
            form.reset();
            updateEmployeeField();
            showMessage(result.message, true);
        } catch (error) {
            showMessage(error.message || 'Could not create the account.', false);
        } finally {
            submitButton.disabled = false;
            submitButton.textContent = 'Create account';
        }
    });
});
