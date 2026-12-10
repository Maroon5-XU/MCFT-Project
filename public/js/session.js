// Firebase restores the saved login asynchronously, so wait for the first auth event.
function currentUser() {
    return new Promise(resolve => {
        const stop = auth.onAuthStateChanged(user => {
            stop();
            resolve(user);
        });
    });
}

// Shared by every page: stops user-typed text from being treated as HTML.
function makeSafe(text) {
    if (text === null || text === undefined) return '';
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Puts text inside the element with the given id.
function showText(elementId, value) {
    const element = document.getElementById(elementId);
    if (element) element.textContent = value;
}


async function checkLogin() {
    const user = await currentUser();
    if (!user) {
        location.replace('login.html');
        return null;
    }

    let info = null;
    try {
        info = await access.mine();
    } catch (error) {
        console.error('Could not read account access:', error.message);
    }
    if (info && !['administrator', 'manager'].includes(info.role)) {
        await auth.signOut().catch(() => {});
        location.replace('login.html?denied=1');
        return null;
    }

    showText(
    'user-name',
    `${info.firstName || ''} ${info.lastName || ''}`.trim() || 'User'
);
    if (info?.role) showText('user-role', info.role[0].toUpperCase() + info.role.slice(1));
    return user;
}

function setupLogoutButton() {
    document.getElementById('logout-button')?.addEventListener('click', async () => {
        try {
            await auth.signOut();
        } catch (error) {
            alert(authMessage(error));
            return;
        }
        location.replace('login.html');
    });
}
