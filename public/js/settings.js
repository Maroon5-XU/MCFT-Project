document.addEventListener('DOMContentLoaded', async () => {
    const user = await checkLogin();
    if (!user) return;
    setupLogoutButton();
});
