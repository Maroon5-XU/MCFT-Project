// Two ways in:
// 1. "Forgot password": the form below emails a reset link.
// 2. If you set a custom action URL in Firebase (Authentication > Templates),
//    the link opens this page with ?mode=resetPassword&oobCode=..., and the new
//    password is set here. Otherwise Firebase's own hosted page handles it.
const recoveryForm = document.getElementById('recovery-form');
const passwordForm = document.getElementById('password-form');
const message = document.getElementById('password-status');
const resetCode = callbackParameters.get('mode') === 'resetPassword' ? callbackParameters.get('oobCode') : null;

if (resetCode) {
    auth.verifyPasswordResetCode(resetCode).then(email => {
        recoveryForm.hidden = true;
        passwordForm.hidden = false;
        message.textContent = 'Set a new password for ' + email + '.';
    }).catch(() => {
        history.replaceState(null, '', location.pathname);
        message.textContent = 'This link is invalid or expired. Request a new password link.';
    });
}

recoveryForm.addEventListener('submit', async event => {
    event.preventDefault();
    const button = recoveryForm.querySelector('button');
    button.disabled = true;
    try {
        await auth.sendPasswordResetEmail(
            document.getElementById('recovery-email').value.trim(),
            { url: passwordPageUrl() }
        );
        message.textContent = 'If this email can receive a reset link, check its inbox.';
    } catch (error) {
        // Don't reveal whether an account exists for this email.
        message.textContent = error?.code === 'auth/user-not-found'
            ? 'If this email can receive a reset link, check its inbox.'
            : 'Could not request a reset link. Try again later.';
    } finally {
        button.disabled = false;
    }
});

passwordForm.addEventListener('submit', async event => {
    event.preventDefault();
    const password = document.getElementById('new-password').value;
    if (password !== document.getElementById('confirm-password').value) {
        message.textContent = 'Passwords must match.';
        return;
    }

    const button = passwordForm.querySelector('button');
    button.disabled = true;
    try {
        await auth.confirmPasswordReset(resetCode, password);
        await auth.signOut().catch(() => {});
        location.replace('login.html?password=updated');
    } catch (error) {
        message.textContent = authMessage(error);
        button.disabled = false;
    }
});
