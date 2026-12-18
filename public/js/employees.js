// =====================================================
// employees.js - Employees Page
// =====================================================


// =====================================================
// 1. HELPER FUNCTIONS
// =====================================================

function getCertStatusBadge(cert) {
    const today = localDateString();
    const in30Days = localDateString(30);

    if (cert.expires_on && cert.expires_on < today) {
        return '<span class="status expired-status">Expired</span>';
    }

    if (cert.expires_on && cert.expires_on <= in30Days) {
        return '<span class="status expiring-status">Expiring</span>';
    }

    return '<span class="status active-status">Active</span>';
}


// =====================================================
// 2. EMPLOYEE DIRECTORY
// =====================================================

let allEmployees = [];
let selectedEmployeeId = null;
let selectedEmployeePhotoUrl = null;
const employeeListPhotoUrls = [];

function clearEmployeeListPhotoUrls() {
    employeeListPhotoUrls.forEach(photoUrl => URL.revokeObjectURL(photoUrl));
    employeeListPhotoUrls.length = 0;
}

function revokeSelectedEmployeePhoto() {
    if (selectedEmployeePhotoUrl) {
        URL.revokeObjectURL(selectedEmployeePhotoUrl);
        selectedEmployeePhotoUrl = null;
    }
}

function setEmployeePhotoInitials(employee, avatar) {
    const nameParts = `${employee.first_name || ''} ${employee.last_name || ''}`
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    if (nameParts.length === 0 && employee.full_name) {
        nameParts.push(...employee.full_name.trim().split(/\s+/).filter(Boolean));
    }
    avatar.replaceChildren(document.createTextNode(
        nameParts.slice(0, 2).map(part => part.charAt(0)).join('').toUpperCase() || 'E'
    ));
    avatar.setAttribute('aria-label', `${employee.full_name || 'Employee'} profile initials`);
}

function renderEmployeeListPhotos(employees, tbody) {
    employees.forEach((employee, index) => {
        const avatar = tbody.rows[index]?.querySelector('.employee-list-avatar');
        if (!avatar) return;

        setEmployeePhotoInitials(employee, avatar);
        const photoData = employee.profile_photo_data;
        if (!photoData || typeof photoData.toUint8Array !== 'function') return;

        const photoUrl = URL.createObjectURL(new Blob([photoData.toUint8Array()], {
            type: employee.profile_photo_type || 'image/jpeg'
        }));
        employeeListPhotoUrls.push(photoUrl);

        const image = document.createElement('img');
        image.alt = '';
        image.onerror = () => {
            if (image.parentElement !== avatar) return;
            URL.revokeObjectURL(photoUrl);
            setEmployeePhotoInitials(employee, avatar);
        };
        image.src = photoUrl;
        avatar.replaceChildren(image);
        avatar.setAttribute('aria-label', `${employee.full_name || 'Employee'} profile picture`);
    });
}

function renderEmployeePhoto(employee) {
    const avatar = document.getElementById('prof-employee-photo');
    revokeSelectedEmployeePhoto();
    avatar.replaceChildren();

    const photoData = employee.profile_photo_data;
    if (!photoData || typeof photoData.toUint8Array !== 'function') {
        setEmployeePhotoInitials(employee, avatar);
        return;
    }

    const blob = new Blob([photoData.toUint8Array()], {
        type: employee.profile_photo_type || 'image/jpeg'
    });
    selectedEmployeePhotoUrl = URL.createObjectURL(blob);
    const photoUrl = selectedEmployeePhotoUrl;
    const image = document.createElement('img');
    image.alt = '';
    image.onerror = () => {
        if (selectedEmployeePhotoUrl === photoUrl) {
            revokeSelectedEmployeePhoto();
            setEmployeePhotoInitials(employee, avatar);
        }
    };
    image.src = photoUrl;
    avatar.append(image);
    avatar.setAttribute('aria-label', `${employee.full_name || 'Employee'} profile picture`);
}


// Fills a <select> with { id, name } rows (the option value is the id).
function fillIdSelect(select, placeholder, items) {
    const chosen = select.value;

    select.replaceChildren(new Option(placeholder, ''));
    for (const item of items) select.add(new Option(item.name, item.id));

    select.value = items.some(item => item.id === chosen) ? chosen : '';
}

// Department / Position dropdowns come from their own collections.
async function loadOrgOptions() {
    const [departments, positions] = await Promise.all([
        api.getDepartments(),
        api.getPositions()
    ]);

    fillIdSelect(document.getElementById('filter-dept'), 'All Departments', departments);
    fillIdSelect(document.getElementById('filter-position'), 'All Positions', positions);
    fillIdSelect(document.getElementById('add-emp-department'), 'Select department...', departments);
    fillIdSelect(document.getElementById('edit-emp-department'), 'Select department...', departments);
    fillIdSelect(document.getElementById('add-emp-position'), 'Select position...', positions);
    fillIdSelect(document.getElementById('edit-emp-position'), 'Select position...', positions);
}


async function loadDirectory() {
    const tbody = document.getElementById('emp-directory-rows');

    const search = document.getElementById('emp-page-search').value.trim();
    const department_id = document.getElementById('filter-dept').value;
    const status = document.getElementById('filter-status').value;
    const position_id = document.getElementById('filter-position')?.value || '';
    const certification = document.getElementById('filter-certification')?.value || '';

    try {
        const list = await api.getAllEmployees({
            search,
            department_id,
            status
        });

        allEmployees = list;

        if (!search && !department_id && !position_id && !status && !certification) {
            const activeCount = list.filter(
                emp => emp.status === 'Active'
            ).length;

            showText('emp-total-count', list.length);
            showText('emp-active-count', activeCount);
            showText('emp-inactive-count', list.length - activeCount);
        }

        if (list.length === 0) {
            clearEmployeeListPhotoUrls();
            tbody.innerHTML =
                '<tr><td colspan="5">No matching employees found.</td></tr>';
            return;
        }

        let rowsHtml = '';

        for (const emp of list) {
            const badgeClass = emp.status === 'Active'
                ? 'status active-status'
                : 'status inactive-status';

            rowsHtml += `
                <tr class="employee-directory-row" data-employee-id="${makeSafe(emp.id)}"
                    tabindex="0" aria-label="Open profile for ${makeSafe(emp.full_name)}">
                    <td><strong>${makeSafe(emp.employee_no)}</strong></td>
                    <td>
                        <span class="employee-list-identity">
                            <span class="employee-list-avatar" role="img"></span>
                            <span>${makeSafe(emp.full_name)}</span>
                        </span>
                    </td>
                    <td>${makeSafe(emp.department || '-')}</td>
                    <td>${makeSafe(emp.position || '-')}</td>
                    <td>
                        <span class="${badgeClass}">
                            ${makeSafe(emp.status)}
                        </span>
                    </td>
                </tr>
            `;
        }

        clearEmployeeListPhotoUrls();
        tbody.innerHTML = rowsHtml;
        renderEmployeeListPhotos(list, tbody);
        tbody.querySelectorAll('.employee-directory-row').forEach(row => {
            row.addEventListener('click', () => {
                selectEmployeeProfile(row.dataset.employeeId);
            });
            row.addEventListener('keydown', event => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                selectEmployeeProfile(row.dataset.employeeId);
            });
        });

    } catch (error) {
        clearEmployeeListPhotoUrls();
        tbody.innerHTML =
            '<tr><td colspan="5">Error: ' +
            makeSafe(error.message) +
            '</td></tr>';
    }
}


function deleteEmployee(employeeId, employeeOverride) {
    const employee = employeeOverride || allEmployees.find(
        emp => emp.id === employeeId
    );

    if (!employee) {
        alert('Employee not found.');
        return;
    }

    if (!confirm(
        `Are you sure you want to delete employee "${employee.full_name}"?`
    )) {
        return;
    }

    api.deleteEmployee(employeeId)
        .then(async () => {
            await loadDirectory();

            if (selectedEmployeeId === employeeId) {
                selectedEmployeeId = null;
                revokeSelectedEmployeePhoto();

                document.getElementById('profile-empty-state').style.display = 'block';
                document.getElementById('profile-loaded-state').style.display = 'none';
            }
        })
        .catch(error => {
            alert('Failed to delete employee: ' + error.message);
        });
}

// =====================================================
// 3. EMPLOYEE PROFILE
// =====================================================

async function selectEmployeeProfile(employeeId) {
    selectedEmployeeId = employeeId;

    try {
        const profile = await api.getEmployeeProfile(employeeId);
        const emp = profile.employee;

        document.getElementById('profile-empty-state').style.display = 'none';
        document.getElementById('profile-loaded-state').style.display = 'block';

        showText('prof-emp-no', emp.employee_no);
        showText('prof-full-name', emp.full_name);
        renderEmployeePhoto(emp);

        showText(
            'prof-role-dept',
            (emp.position || 'No Position') +
            ' · ' +
            (emp.department || 'No Department')
        );

        const badge = document.getElementById('prof-status-badge');

        badge.textContent = emp.status;

        badge.className = emp.status === 'Active'
            ? 'status active-status'
            : 'status inactive-status';

        document.getElementById('btn-edit-employee').onclick = function () {
            openEditEmployeeModal(emp);
        };

        document.getElementById('btn-delete-employee').onclick = function () {
            deleteEmployee(emp.id, emp);
        };

        document.getElementById('prof-add-cert').onclick = function () {
            openAddCertModal(emp);
        };

        const certsBox = document.getElementById('prof-certs-list');

        if (profile.certifications.length === 0) {
            certsBox.innerHTML =
                '<span class="muted-text">No certifications recorded yet.</span>';

        } else {
            let certsHtml = '';

            for (const cert of profile.certifications) {
                const verifyText = cert.verified
                    ? 'Verified'
                    : 'Pending Verification';

                certsHtml += `
                    <div class="record-item">
                        <div>
                            <strong>${makeSafe(cert.name)}</strong>

                            <div class="record-item-meta">
                                ${makeSafe(cert.skill || 'No skill')} › ${makeSafe(cert.training_program || 'No training program')}
                            </div>

                            ${cert.evidence_file_id ? `<div class="record-item-meta"><a href="#" onclick="viewEvidence('${makeSafe(cert.evidence_file_id)}'); return false;">View evidence</a></div>` : ''}

                            <div class="record-item-meta">
                                Expires: ${makeSafe(cert.expires_on || 'No expiry')}
                                · ${verifyText}
                            </div>
                            ${cert.needs_action ? `
                                <div class="employee-action-note">
                                    <strong>Action needed</strong>
                                    <p>${makeSafe(cert.action_note || 'Please review this certification.')}</p>
                                </div>
                            ` : ''}
                        </div>

                        ${getCertStatusBadge(cert)}
                    </div>
                `;
            }

            certsBox.innerHTML = certsHtml;
        }

    } catch (error) {
        alert('Failed to load employee profile: ' + error.message);
    }
}


// =====================================================
// 4. ADD EMPLOYEE MODAL
// =====================================================

function openAddEmployeeModal() {
    document.getElementById('add-employee-form').reset();

    document.getElementById('add-emp-error').textContent = '';

    document.getElementById('add-employee-modal').style.display = 'flex';
}


function closeAddEmployeeModal() {
    document.getElementById('add-employee-modal').style.display = 'none';
}


async function saveAddEmployee(event) {
    event.preventDefault();

    const errorBox = document.getElementById('add-emp-error');
    const saveButton = document.getElementById('add-emp-save-btn');

    errorBox.textContent = '';

    // Match the Firestore employee fields.
    const newEmployee = {
        employee_no: document.getElementById('add-emp-number').value.trim(),

        first_name: document.getElementById('add-emp-name').value.trim(),

        last_name: document.getElementById('add-emp-last-name').value.trim(),

        email: document.getElementById('add-emp-email').value.trim() || null,

        department_id: document.getElementById('add-emp-department').value,

        position_id: document.getElementById('add-emp-position').value,

        status: document.getElementById('add-emp-status').value
    };
    const photoFile = document.getElementById('add-emp-photo').files[0];

    saveButton.disabled = true;

    try {
        await api.addEmployee(newEmployee, photoFile);

        closeAddEmployeeModal();

        await loadDirectory();

    } catch (error) {
        errorBox.textContent = error.message;
    }

    saveButton.disabled = false;
}


// =====================================================
// 5. EDIT EMPLOYEE MODAL
// =====================================================

function openEditEmployeeModal(emp) {
    document.getElementById('edit-emp-error').textContent = '';
    document.getElementById('edit-emp-photo').value = '';

    document.getElementById('edit-emp-id').value = emp.id;

    document.getElementById('edit-emp-number').value =
        emp.employee_no || '';

    document.getElementById('edit-emp-name').value =
        emp.first_name || '';

    document.getElementById('edit-emp-last-name').value =
        emp.last_name || '';

    document.getElementById('edit-emp-email').value =
        emp.email || '';

    document.getElementById('edit-emp-position').value =
        emp.position_id || '';

    document.getElementById('edit-emp-status').value =
        emp.status || 'Active';

    document.getElementById('edit-emp-department').value =
        emp.department_id || '';

    document.getElementById('edit-employee-modal').style.display = 'flex';
}


function closeEditEmployeeModal() {
    document.getElementById('edit-employee-modal').style.display = 'none';
}


async function saveEditEmployee(event) {
    event.preventDefault();

    const errorBox = document.getElementById('edit-emp-error');
    const saveButton = document.getElementById('edit-emp-save-btn');

    errorBox.textContent = '';

    const employeeId = document.getElementById('edit-emp-id').value;

    const changes = {
        employee_no: document.getElementById('edit-emp-number').value.trim(),

        first_name: document.getElementById('edit-emp-name').value.trim(),

        last_name: document.getElementById('edit-emp-last-name').value.trim(),

        email: document.getElementById('edit-emp-email').value.trim() || null,

        department_id: document.getElementById('edit-emp-department').value,

        position_id: document.getElementById('edit-emp-position').value,

        status: document.getElementById('edit-emp-status').value
    };
    const photoFile = document.getElementById('edit-emp-photo').files[0];

    saveButton.disabled = true;

    try {
        await api.updateEmployee(employeeId, changes, photoFile);

        closeEditEmployeeModal();

        await loadDirectory();

        if (selectedEmployeeId === employeeId) {
            await selectEmployeeProfile(employeeId);
        }

    } catch (error) {
        errorBox.textContent = error.message;
    }

    saveButton.disabled = false;
}


// =====================================================
// 6. ADD CERTIFICATION MODAL
// =====================================================

function openAddCertModal(emp) {
    if (trainingPrograms.length === 0) {
        alert('No training programs are loaded. Refresh the page and try again.');
        return;
    }

    document.getElementById('add-cert-form').reset();

    document.getElementById('add-cert-error').textContent = '';

    document.getElementById('add-cert-employee-id').value = emp.id;

    document.getElementById('add-cert-employee-name').value =
        emp.full_name + ' (' + emp.employee_no + ')';

    setSkillAndProgram(
        document.getElementById('add-cert-skill'),
        document.getElementById('add-cert-program'),
        ''
    );

    document.getElementById('add-cert-modal').style.display = 'flex';
}


function closeAddCertModal() {
    document.getElementById('add-cert-modal').style.display = 'none';
}


async function saveAddCert(event) {
    event.preventDefault();

    const errorBox = document.getElementById('add-cert-error');
    const saveButton = document.getElementById('add-cert-save-btn');

    errorBox.textContent = '';

    const employeeId =
        document.getElementById('add-cert-employee-id').value;

    const issuedOn =
        document.getElementById('add-cert-issued').value;

    const expiresOn =
        document.getElementById('add-cert-expires').value;

    const statusText =
        document.getElementById('add-cert-status').value;

    const file =
        document.getElementById('add-cert-file').files[0];

    if (issuedOn && expiresOn && expiresOn < issuedOn) {
        errorBox.textContent =
            'Expiration date cannot be earlier than the issue date.';

        return;
    }

    saveButton.disabled = true;

    try {
        await api.addCertification({
            employee_id: employeeId,

            training_program_id: document.getElementById('add-cert-program').value,

            name: document.getElementById('add-cert-name').value.trim(),

            issuer: document.getElementById('add-cert-issuer').value.trim() || null,

            issued_on: issuedOn || null,

            expires_on: expiresOn || null,

            verified: statusText === 'Verified'
        }, file);

        closeAddCertModal();

        await selectEmployeeProfile(employeeId);

    } catch (error) {
        errorBox.textContent = error.message;
    }

    saveButton.disabled = false;
}


// =====================================================
// 7. STARTING THE PAGE
// =====================================================

document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
        closeAddEmployeeModal();
        closeEditEmployeeModal();
        closeAddCertModal();
    }
});


document.addEventListener('DOMContentLoaded', async function () {

    const user = await checkLogin();

    if (!user) return;

    setupLogoutButton();

    document.getElementById('btn-new-employee')
        .addEventListener('click', openAddEmployeeModal);

    document.getElementById('add-employee-form')
        .addEventListener('submit', saveAddEmployee);

    document.getElementById('edit-employee-form')
        .addEventListener('submit', saveEditEmployee);

    document.getElementById('add-cert-form')
        .addEventListener('submit', saveAddCert);

    linkSkillAndProgram(
        document.getElementById('add-cert-skill'),
        document.getElementById('add-cert-program')
    );


    // Search
    let searchTimer;

    document.getElementById('emp-page-search')
        .addEventListener('input', function () {

            clearTimeout(searchTimer);

            searchTimer = setTimeout(loadDirectory, 250);
        });


    // Filters
    document.getElementById('filter-dept')
        .addEventListener('change', loadDirectory);

    document.getElementById('filter-status')
        .addEventListener('change', loadDirectory);
    document.getElementById('filter-position')?.addEventListener('change', loadDirectory);
    document.getElementById('filter-certification')?.addEventListener('change', loadDirectory);


    try {
        await loadTrainingPrograms();
    } catch (error) {
        console.error('Failed to load training programs:', error);
    }

    try {
        await loadOrgOptions();
    } catch (error) {
        console.error('Failed to load departments and positions:', error);
    }

    await loadDirectory();


    // Open profile when URL contains employees.html?id=ABC
    const params = new URLSearchParams(window.location.search);

    const idFromUrl = params.get('id');

    if (idFromUrl) {
        await selectEmployeeProfile(idFromUrl);
    }

});