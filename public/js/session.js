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

const userAvatarBlobUrls = new WeakMap();

function renderUserAvatar(avatar, firstName, lastName, email, photoData, photoType, legacyPhotoUrl) {
    if (!avatar) return;

    const nameParts = `${firstName || ''} ${lastName || ''}`.trim().split(/\s+/).filter(Boolean);
    const initials = nameParts.slice(0, 2).map(part => part.charAt(0)).join('').toUpperCase()
        || String(email || '').trim().charAt(0).toUpperCase()
        || 'U';
    const displayName = nameParts.join(' ') || 'User';
    const oldBlobUrl = userAvatarBlobUrls.get(avatar);
    if (oldBlobUrl) URL.revokeObjectURL(oldBlobUrl);
    userAvatarBlobUrls.delete(avatar);
    avatar.replaceChildren();
    const photoWrap = avatar.closest('.profile-editor-photo-wrap');
    photoWrap?.classList.remove('has-photo');

    let photoUrl = legacyPhotoUrl || '';
    if (photoData && typeof photoData.toUint8Array === 'function') {
        photoUrl = URL.createObjectURL(new Blob([photoData.toUint8Array()], {
            type: photoType || 'image/jpeg'
        }));
        userAvatarBlobUrls.set(avatar, photoUrl);
    }

    if (photoUrl) {
        const image = document.createElement('img');
        image.className = 'user-avatar-photo';
        image.alt = '';
        image.onerror = () => {
            if (image.parentElement !== avatar) return;
            const failedBlobUrl = userAvatarBlobUrls.get(avatar);
            if (failedBlobUrl === photoUrl) {
                URL.revokeObjectURL(failedBlobUrl);
                userAvatarBlobUrls.delete(avatar);
            }
            if (photoData && legacyPhotoUrl) {
                renderUserAvatar(avatar, firstName, lastName, email, null, null, legacyPhotoUrl);
                return;
            }
            photoWrap?.classList.remove('has-photo');
            avatar.textContent = initials;
            avatar.setAttribute('aria-label', `${displayName} profile initials`);
        };
        image.src = photoUrl;
        avatar.append(image);
        photoWrap?.classList.add('has-photo');
        avatar.setAttribute('aria-label', `${displayName} profile picture`);
    } else {
        avatar.textContent = initials;
        avatar.setAttribute('aria-label', `${displayName} profile initials`);
    }
}

function updateUserAvatar(firstName, lastName, email, photoData, photoType, legacyPhotoUrl) {
    renderUserAvatar(
        document.getElementById('user-avatar'),
        firstName,
        lastName,
        email,
        photoData,
        photoType,
        legacyPhotoUrl
    );
    renderUserAvatar(
        document.getElementById('profile-photo-preview'),
        firstName,
        lastName,
        email,
        photoData,
        photoType,
        legacyPhotoUrl
    );
}


let currentAccessInfo = null;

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
    const currentPage = location.pathname.split('/').pop().toLowerCase();
    if (info?.role === 'employee' && currentPage !== 'my-certifications.html') {
        location.replace('my-certifications.html');
        return null;
    }

    if (info && !['administrator', 'manager', 'employee'].includes(info.role)) {
        await auth.signOut().catch(() => {});
        location.replace('login.html?denied=1');
        return null;
    }

    currentAccessInfo = info || {};
    const firstName = currentAccessInfo.firstName || currentAccessInfo.first_name || '';
    const lastName = currentAccessInfo.lastName || currentAccessInfo.last_name || '';
    showText('user-name', `${firstName} ${lastName}`.trim() || 'User');
    updateUserAvatar(
        firstName,
        lastName,
        user.email,
        currentAccessInfo.profile_photo_data,
        currentAccessInfo.profile_photo_type,
        currentAccessInfo.photo_url
    );
    if (info?.role) showText('user-role', info.role[0].toUpperCase() + info.role.slice(1));
    setupMobileSidebar();
    setupProfileEditor();
    return user;
}

function setupLogoutButton() {
    const button = document.getElementById('logout-button');
    if (!button || button.dataset.logoutConfigured) return;
    button.dataset.logoutConfigured = 'true';
    button.addEventListener('click', async () => {
        button.disabled = true;
        const overlay = document.createElement('div');
        overlay.className = 'logout-goodbye-overlay';
        overlay.setAttribute('role', 'status');
        overlay.setAttribute('aria-live', 'assertive');

        const card = document.createElement('div');
        card.className = 'logout-goodbye-card';
        const message = document.createElement('p');
        message.textContent = 'Goodbye!';
        const character = document.createElement('img');
        character.src = 'img/MCFT%20CHARACTER%20GIF.gif';
        character.alt = 'MCFT character waving goodbye';
        card.append(message, character);
        overlay.append(card);
        document.body.append(overlay);

        try {
            await Promise.all([
                auth.signOut(),
                new Promise(resolve => window.setTimeout(resolve, 1500))
            ]);
            location.replace('login.html');
        } catch (error) {
            overlay.remove();
            button.disabled = false;
            alert(authMessage(error));
        }
    });
}

function setupMobileSidebar() {
    const sidebar = document.querySelector('.sidebar');
    const topbar = document.querySelector('.topbar');
    const heading = topbar?.querySelector('.page-heading');
    if (!sidebar || !heading || document.getElementById('mobile-nav-toggle')) return;

    if (!sidebar.id) sidebar.id = 'primary-sidebar';
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.id = 'mobile-nav-toggle';
    toggle.className = 'mobile-nav-toggle';
    toggle.setAttribute('aria-label', 'Open navigation');
    toggle.setAttribute('aria-controls', sidebar.id);
    toggle.setAttribute('aria-expanded', 'false');
    toggle.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"></path></svg>';
    heading.classList.add('has-mobile-nav-toggle');
    heading.insertBefore(toggle, heading.firstChild);

    const backdrop = document.createElement('button');
    backdrop.type = 'button';
    backdrop.className = 'mobile-nav-backdrop';
    backdrop.setAttribute('aria-label', 'Close navigation');
    backdrop.hidden = true;
    document.body.appendChild(backdrop);

    const setOpen = (open, restoreFocus) => {
        sidebar.classList.toggle('mobile-open', open);
        document.body.classList.toggle('mobile-nav-open', open);
        backdrop.hidden = !open;
        toggle.setAttribute('aria-expanded', String(open));
        toggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
        toggle.innerHTML = open
            ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"></path></svg>'
            : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"></path></svg>';
        if (open) sidebar.querySelector('a')?.focus();
        else if (restoreFocus) toggle.focus();
    };

    toggle.addEventListener('click', () => setOpen(!sidebar.classList.contains('mobile-open'), true));
    backdrop.addEventListener('click', () => setOpen(false, true));
    sidebar.querySelectorAll('a').forEach(link => {
        if (!link.hasAttribute('aria-label') && link.title) link.setAttribute('aria-label', link.title);
        link.addEventListener('click', () => setOpen(false, false));
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && sidebar.classList.contains('mobile-open')) {
            setOpen(false, true);
        }
    });
    window.addEventListener('resize', () => {
        if (window.innerWidth > 1000 && sidebar.classList.contains('mobile-open')) {
            setOpen(false, false);
        }
    });
}

function setupProfileEditor() {
    const profile = document.getElementById('user-profile');
    if (!profile || document.getElementById('profile-edit-modal')) return;
    profile.style.cursor = 'pointer';
    profile.title = 'Edit profile';
    profile.addEventListener('click', openProfileEditor);

    const modal = document.createElement('div');
    modal.id = 'profile-edit-modal';
    modal.className = 'mcft-modal-backdrop';
    modal.style.display = 'none';
    modal.innerHTML = `
      <section class="mcft-modal" role="dialog" aria-modal="true" aria-labelledby="profile-edit-title">
        <div class="mcft-modal-header"><h3 id="profile-edit-title">Update Profile</h3>
          <button type="button" class="icon-btn" id="profile-edit-close" aria-label="Close">×</button></div>
        <form class="mcft-modal-form" id="profile-edit-form">
          <div class="profile-editor-identity">
            <div class="profile-editor-photo-wrap" id="profile-photo-wrap">
              <div class="user-avatar profile-editor-avatar" id="profile-photo-preview" role="img" aria-label="Profile initials">U</div>
              <button type="button" class="profile-photo-delete" id="profile-photo-delete" aria-label="Delete profile picture" title="Delete profile picture">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"></path><path d="M8 6V4h8v2"></path><path d="m19 6-1 14H6L5 6"></path><path d="M10 11v5M14 11v5"></path></svg>
              </button>
            </div>
            <div class="profile-editor-name-fields">
              <label><span>First name *</span><input id="profile-first-name" maxlength="60" required></label>
              <label><span>Last name *</span><input id="profile-last-name" maxlength="60" required></label>
            </div>
          </div>
          <label class="profile-photo-control"><span>Change profile picture</span><input id="profile-photo" type="file" accept="image/jpeg,image/png,image/webp"></label>
          <small class="profile-photo-hint">JPG, PNG, or WebP; stored as a compressed image (max 200 KB).</small>
          <section class="profile-editor-additional">
            <h4>Additional information</h4>
            <div class="profile-editor-info">
              <label><span>Phone number</span><input id="profile-phone" disabled></label>
              <label><span>Email</span><input id="profile-email" disabled></label>
              <label><span>Department</span><input id="profile-department" disabled></label>
              <label><span>Role</span><input id="profile-role" disabled></label>
            </div>
          </section>
          <p class="modal-error" id="profile-edit-error"></p>
          <div class="mcft-modal-actions"><button type="button" class="table-btn" id="profile-edit-cancel">Cancel</button>
          <button type="submit" class="primary-pill-btn">Save Changes</button></div>
        </form>
      </section>`;
    document.body.appendChild(modal);
    document.getElementById('profile-edit-close').addEventListener('click', closeProfileEditor);
    document.getElementById('profile-edit-cancel').addEventListener('click', closeProfileEditor);
    modal.addEventListener('click', e => { if (e.target === modal) closeProfileEditor(); });
    document.getElementById('profile-photo-delete').addEventListener('click', async () => {
        const error = document.getElementById('profile-edit-error');
        const button = document.getElementById('profile-photo-delete');
        const photoInput = document.getElementById('profile-photo');
        button.disabled = true;
        error.textContent = '';
        try {
            if (photoInput.files[0]) {
                photoInput.value = '';
            } else {
                const updatedProfile = await api.removeMyProfilePhoto({
                    firstName: currentAccessInfo.firstName || currentAccessInfo.first_name || '',
                    lastName: currentAccessInfo.lastName || currentAccessInfo.last_name || ''
                });
                currentAccessInfo = { ...currentAccessInfo, ...updatedProfile };
            }
            updateUserAvatar(
                currentAccessInfo.firstName || currentAccessInfo.first_name || '',
                currentAccessInfo.lastName || currentAccessInfo.last_name || '',
                auth.currentUser?.email,
                currentAccessInfo.profile_photo_data,
                currentAccessInfo.profile_photo_type,
                currentAccessInfo.photo_url
            );
        } catch (err) {
            error.textContent = err.message || 'Could not delete profile picture.';
        } finally {
            button.disabled = false;
        }
    });
    document.getElementById('profile-photo').addEventListener('change', e => {
        const file = e.currentTarget.files[0];
        if (!file || !String(file.type || '').startsWith('image/')) return;

        const previewUrl = URL.createObjectURL(file);
        const preview = document.getElementById('profile-photo-preview');
        const image = document.createElement('img');
        image.className = 'user-avatar-photo';
        image.alt = '';
        image.onload = () => URL.revokeObjectURL(previewUrl);
        image.onerror = () => {
            URL.revokeObjectURL(previewUrl);
            updateUserAvatar(
                currentAccessInfo.firstName || currentAccessInfo.first_name || '',
                currentAccessInfo.lastName || currentAccessInfo.last_name || '',
                auth.currentUser?.email,
                currentAccessInfo.profile_photo_data,
                currentAccessInfo.profile_photo_type,
                currentAccessInfo.photo_url
            );
        };
        image.src = previewUrl;
        preview.replaceChildren(image);
        document.getElementById('profile-photo-wrap').classList.add('has-photo');
        preview.setAttribute('aria-label', 'Selected profile picture preview');
    });
    document.getElementById('profile-edit-form').addEventListener('submit', async e => {
        e.preventDefault();
        const error = document.getElementById('profile-edit-error');
        const button = e.currentTarget.querySelector('[type=submit]');
        button.disabled = true;
        try {
            const values = {
                firstName: document.getElementById('profile-first-name').value,
                lastName: document.getElementById('profile-last-name').value
            };
            const photoFile = document.getElementById('profile-photo').files[0];
            const updatedProfile = await api.updateMyProfile(values, photoFile);
            currentAccessInfo = { ...currentAccessInfo, ...updatedProfile };
            showText('user-name', `${updatedProfile.firstName} ${updatedProfile.lastName}`);
            updateUserAvatar(
                updatedProfile.firstName,
                updatedProfile.lastName,
                auth.currentUser?.email,
                currentAccessInfo.profile_photo_data,
                currentAccessInfo.profile_photo_type,
                currentAccessInfo.photo_url
            );
            closeProfileEditor();
        } catch (err) { error.textContent = err.message || 'Could not update profile.'; }
        finally { button.disabled = false; }
    });
}

async function openProfileEditor() {
    const info = currentAccessInfo || {};
    document.getElementById('profile-first-name').value = info.firstName || info.first_name || '';
    document.getElementById('profile-last-name').value = info.lastName || info.last_name || '';
    document.getElementById('profile-photo').value = '';
    document.getElementById('profile-email').value = auth.currentUser?.email || '';
    document.getElementById('profile-role').value = (info.role || 'User').replace(/^./, c => c.toUpperCase());
    document.getElementById('profile-phone').value = '';
    document.getElementById('profile-department').value = '';

    if (info.role === 'employee') {
        try {
            const result = await api.getMyCertifications();
            document.getElementById('profile-department').value =
                result.employee.department || 'Not assigned';
        } catch (error) {
            document.getElementById('profile-department').value = 'Not assigned';
        }
    }
    document.getElementById('profile-edit-error').textContent = '';
    updateUserAvatar(
        info.firstName || info.first_name || '',
        info.lastName || info.last_name || '',
        auth.currentUser?.email,
        info.profile_photo_data,
        info.profile_photo_type,
        info.photo_url
    );
    document.getElementById('profile-edit-modal').style.display = 'flex';
}
function closeProfileEditor() {
    const modal = document.getElementById('profile-edit-modal');
    if (modal) modal.style.display = 'none';
}
