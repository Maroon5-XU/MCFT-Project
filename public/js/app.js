let latestSummary = null;

// Donut chart of certification status (plain SVG, no library needed)
function drawCertChart(s) {
    const slices = [
        { id: 'legend-active',   value: s.healthyCerts, color: 'var(--green)',  name: 'Active' },
        { id: 'legend-expiring', value: s.expiringCerts, color: 'var(--yellow)', name: 'Expiring' },
        { id: 'legend-expired',  value: s.expiredCerts,  color: 'var(--red)',    name: 'Expired' }
    ];
    for (const slice of slices) showText(slice.id, slice.value);

    const total = slices.reduce((sum, slice) => sum + slice.value, 0);
    const radius = 60;
    const circumference = 2 * Math.PI * radius;
    let circles = '<circle cx="80" cy="80" r="' + radius + '" fill="none" stroke="#eee" stroke-width="22"></circle>';
    let offset = 0;
    if (total > 0) {
        for (const slice of slices) {
            if (slice.value === 0) continue;
            const length = slice.value / total * circumference;
            circles += '<circle cx="80" cy="80" r="' + radius + '" fill="none" stroke="' + slice.color + '" stroke-width="22"' +
                ' stroke-dasharray="' + length + ' ' + (circumference - length) + '"' +
                ' stroke-dashoffset="' + (-offset) + '" transform="rotate(-90 80 80)">' +
                '<title>' + slice.name + ': ' + slice.value + '</title></circle>';
            offset += length;
        }
    }
    document.getElementById('cert-chart').innerHTML =
        '<svg viewBox="0 0 160 160">' + circles +
        '<text class="donut-total" x="80" y="82" text-anchor="middle">' + total + '</text>' +
        '<text class="donut-label" x="80" y="98" text-anchor="middle">CERTIFICATIONS</text></svg>';
}

async function loadSummaryCards() {
    try {
        const s = await api.getSummary();
        latestSummary = s;
        showText('total-employees', s.totalEmployees);
        showText('employees-note', s.activeEmployees + ' Active · ' + s.inactiveEmployees + ' Inactive');
        showText('active-certifications', s.activeCerts);
        showText('active-certs-note', s.percentWithActiveCert + '% of total employees');
        showText('expiring-certifications', s.expiringCerts);
        showText('expired-certifications', s.expiredCerts);
        showText('pending-verification', s.pendingCerts);
        showText('verified-certifications', s.verifiedCerts);
        showText('verified-certs-note', s.verificationRate + '% of all certifications');
        drawCertChart(s);
    } catch (error) {
        console.error('Summary failed:', error.message);
        showText('employees-note', 'Error: ' + error.message);
    }
}

const dashboardEmployeePhotoUrls = [];

function clearDashboardEmployeePhotoUrls() {
    dashboardEmployeePhotoUrls.forEach(photoUrl => URL.revokeObjectURL(photoUrl));
    dashboardEmployeePhotoUrls.length = 0;
}

function setDashboardEmployeeInitials(employee, avatar) {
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

function renderDashboardEmployeePhotos(employees, tbody) {
    employees.forEach((employee, index) => {
        const avatar = tbody.rows[index]?.querySelector('.dashboard-employee-avatar');
        if (!avatar) return;

        setDashboardEmployeeInitials(employee, avatar);
        const photoData = employee.profile_photo_data;
        if (!photoData || typeof photoData.toUint8Array !== 'function') return;

        const photoUrl = URL.createObjectURL(new Blob([photoData.toUint8Array()], {
            type: employee.profile_photo_type || 'image/jpeg'
        }));
        dashboardEmployeePhotoUrls.push(photoUrl);

        const image = document.createElement('img');
        image.alt = '';
        image.onerror = () => {
            if (image.parentElement !== avatar) return;
            URL.revokeObjectURL(photoUrl);
            setDashboardEmployeeInitials(employee, avatar);
        };
        image.src = photoUrl;
        avatar.replaceChildren(image);
        avatar.setAttribute('aria-label', `${employee.full_name || 'Employee'} profile picture`);
    });
}

async function loadEmployees(searchText) {
    const tbody = document.getElementById('employee-rows');
    if (!tbody) {
        return;
    }

    try {
        const employees = (await api.getAllEmployees({
            search: searchText,
            department_id: document.getElementById('dashboard-department').value,
            position_id: document.getElementById('dashboard-position').value,
            status: document.getElementById('dashboard-status').value
        })).slice(0, 10);

        if (employees.length === 0) {
            clearDashboardEmployeePhotoUrls();
            tbody.innerHTML = '<tr><td colspan="4">No employees found</td></tr>';
            return;
        }

        let rowsHtml = '';
        for (const emp of employees) {
            const badgeClass = emp.status === 'Active' ? 'status active-status' : 'status inactive-status';
            rowsHtml +=
                '<tr>' +
                    '<td><span class="dashboard-employee-identity">' +
                        '<span class="dashboard-employee-avatar" role="img"></span>' +
                        '<span>' + makeSafe(emp.full_name) + '</span>' +
                    '</span></td>' +
                    '<td>' + makeSafe(emp.department) + '</td>' +
                    '<td><span class="' + badgeClass + '">' + makeSafe(emp.status) + '</span></td>' +
                    '<td><a href="employees.html?id=' + encodeURIComponent(emp.id) + '">View</a></td>' +
                '</tr>';
        }

        clearDashboardEmployeePhotoUrls();
        tbody.innerHTML = rowsHtml;
        renderDashboardEmployeePhotos(employees, tbody);
    } catch (error) {
        clearDashboardEmployeePhotoUrls();
        tbody.innerHTML = '<tr><td colspan="4">Error: ' + makeSafe(error.message) + '</td></tr>';
    }
}

function setupSearchBox() {
    const searchInput = document.getElementById('employee-search-input');
    if (!searchInput) {
        return;
    }
    let waitTimer;
    searchInput.addEventListener('input', function () {
        clearTimeout(waitTimer);
        waitTimer = setTimeout(function () {
            loadEmployees(searchInput.value.trim());
        }, 300);
    });
}

const QUICK_ACTIONS = {
    'add-employee': {
        title: 'Add Employee',
        fields: [
            { name: 'first_name',   label: 'First name',     type: 'text', required: true },
            { name: 'last_name',    label: 'Last name',      type: 'text', required: true },
            { name: 'email',       label: 'Email',           type: 'email' },
            { name: 'department_id', label: 'Department',   type: 'department', required: true },
            { name: 'position_id',   label: 'Position',     type: 'position', required: true },
            { name: 'status',      label: 'Status',          type: 'select', options: ['Active', 'Inactive', 'Terminated'], required: true },
            { name: 'profile_photo', label: 'Profile photo (JPG, PNG, or WebP; max 200 KB)', type: 'file', accept: '.jpg,.jpeg,.png,.webp,' }
        ],
        save: function (values) {
            const { profile_photo, ...employeeValues } = values;
            return api.addEmployee(employeeValues, profile_photo);
        }
    },

    'add-certification': {
        title: 'Add Certification',
        fields: [
            { name: 'employee_id', label: 'Employee',           type: 'employee', required: true },
            { name: 'skill',            label: 'Skill',             type: 'skill',   required: true },
            { name: 'training_program_id', label: 'Training program', type: 'program', required: true },
            { name: 'name',        label: 'Certificate name',   type: 'text', required: true },
            { name: 'issuer',      label: 'Issuing organization', type: 'text' },
            { name: 'issued_on',   label: 'Issued on',          type: 'date' },
            { name: 'expires_on',  label: 'Expires on',         type: 'date' },
            { name: 'status',      label: 'Verification status', type: 'select', options: ['Pending', 'Verified'], required: true },
            { name: 'evidence',    label: 'Photo / evidence (PDF, JPG, PNG; max 900 KB, photos are compressed)', type: 'file' }
        ],
        save: async function (values) {
            if (values.issued_on && values.expires_on && values.expires_on < values.issued_on) {
                throw new Error('Expiration date cannot be earlier than the issue date.');
            }
            return api.addCertification({
                employee_id: values.employee_id,
                training_program_id: values.training_program_id,
                name: values.name,
                issuer: values.issuer,
                issued_on: values.issued_on,
                expires_on: values.expires_on,
                verified: values.status === 'Verified'
            }, values.evidence);
        }
    }
};
function buildFieldHtml(field, employees, lookups) {
    const id = 'field-' + field.name;
    let input = '';

    if (field.type === 'employee') {
        input = '<select id="' + id + '"><option value="">Choose employee...</option>';
        for (const e of employees) {
            input += '<option value="' + makeSafe(e.id) + '">' +
                     makeSafe(e.full_name) + ' (' + makeSafe(e.employee_no) + ')</option>';
        }
        input += '</select>';
    } else if (field.type === 'department' || field.type === 'position') {
        const items = field.type === 'department' ? lookups.departments : lookups.positions;
        input = '<select id="' + id + '"><option value="">Choose ' + field.type + '...</option>';
        for (const item of items) {
            input += '<option value="' + makeSafe(item.id) + '">' + makeSafe(item.name) + '</option>';
        }
        input += '</select>';
    } else if (field.type === 'select') {
        input = '<select id="' + id + '">';
        for (const option of field.options) {
            input += '<option>' + makeSafe(option) + '</option>';
        }
        input += '</select>';
    } else if (field.type === 'skill' || field.type === 'program') {
        input = '<select id="' + id + '"></select>';
    } else if (field.type === 'file') {
        input = '<input id="' + id + '" type="file" accept="' +
            makeSafe(field.accept || '.pdf,.png,.jpg,.jpeg,.webp') + '">';
    } else {
        input = '<input id="' + id + '" type="' + field.type + '">';
    }

    return '<label>' + makeSafe(field.label) + (field.required ? ' *' : '') + input + '</label>';
}

function closeModal() {
    const overlay = document.getElementById('modal-overlay');
    if (overlay) {
        overlay.remove();
    }
}
async function openQuickAction(actionKey) {
    const action = QUICK_ACTIONS[actionKey];
    if (!action) {
        return;
    }
    let employees = [];
    let needsEmployees = false;
    for (const f of action.fields) {
        if (f.type === 'employee') { needsEmployees = true; }
    }
    if (needsEmployees) {
        try {
            employees = await api.getAllEmployees({ status: 'Active' });
        } catch (error) {
            alert('Could not load employees: ' + error.message);
            return;
        }
    }
    if (action.fields.some(f => f.type === 'program')) {
        try {
            await loadTrainingPrograms();
        } catch (error) {
            alert('Could not load training programs: ' + error.message);
            return;
        }
    }
    const lookups = { departments: [], positions: [] };
    if (action.fields.some(f => f.type === 'department' || f.type === 'position')) {
        try {
            lookups.departments = await api.getDepartments();
            lookups.positions = await api.getPositions();
        } catch (error) {
            alert('Could not load departments and positions: ' + error.message);
            return;
        }
    }
    let fieldsHtml = '';
    for (const f of action.fields) {
        fieldsHtml += buildFieldHtml(f, employees, lookups);
    }

    const overlay = document.createElement('div');
    overlay.id = 'modal-overlay';
    overlay.className = 'modal-overlay';
    overlay.innerHTML =
        '<form class="modal" id="modal-form">' +
            '<h3>' + makeSafe(action.title) + '</h3>' +
            fieldsHtml +
            '<p class="modal-error" id="modal-error"></p>' +
            '<div class="modal-buttons">' +
                '<button type="button" id="modal-cancel">Cancel</button>' +
                '<button type="submit" class="save-btn" id="modal-save">Save</button>' +
            '</div>' +
        '</form>';
    document.body.appendChild(overlay);

    // Skill -> Training Program dropdowns (only on forms that have them)
    const skillSelect = document.getElementById('field-skill');
    const programSelect = document.getElementById('field-training_program_id');
    if (skillSelect && programSelect) {
        setSkillAndProgram(skillSelect, programSelect, '');
        linkSkillAndProgram(skillSelect, programSelect);
    }
    document.getElementById('modal-cancel').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (event) {
        if (event.target === overlay) { closeModal(); }
    });
    document.getElementById('modal-form').addEventListener('submit', async function (event) {
        event.preventDefault();
        const errorBox = document.getElementById('modal-error');
        errorBox.textContent = '';
        const values = {};
        for (const f of action.fields) {
            const input = document.getElementById('field-' + f.name);
            if (f.type === 'file') {
                values[f.name] = input.files[0] || null;
                continue;
            }
            const text = input.value.trim();
            if (f.required && text === '') {
                errorBox.textContent = f.label + ' is required.';
                return;
            }
            values[f.name] = text === '' ? null : text;
        }
        const saveButton = document.getElementById('modal-save');
        saveButton.disabled = true;
        errorBox.textContent = '';
        try {
            await action.save(values);
            closeModal();
            refreshDashboard();
        } catch (error) {
            errorBox.textContent = error.message;
            saveButton.disabled = false;
        }
    });
}
document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') { closeModal(); }
});
function setupQuickActions() {
    const buttons = document.querySelectorAll('[data-action]');
    for (const button of buttons) {
        button.addEventListener('click', function (event) {
            event.preventDefault();
            const key = button.getAttribute('data-action');
            if (key === 'generate-report') {
                downloadReport();
            } else {
                openQuickAction(key);
            }
        });
    }
}
async function downloadReport() {
    if (!latestSummary) {
        await loadSummaryCards();
    }
    if (!latestSummary) {
        alert('No data to report yet.');
        return;
    }

    const s = latestSummary;
    const rows = [
        ['Metric', 'Value'],
        ['Total employees', s.totalEmployees],
        ['Active employees', s.activeEmployees],
        ['Inactive employees', s.inactiveEmployees],
        ['Active certifications', s.activeCerts],
        ['Expiring within 30 days', s.expiringCerts],
        ['Expired certifications', s.expiredCerts],
        ['Pending verification', s.pendingCerts],
        ['Verified certifications', s.verifiedCerts],
        ['Employees with an active certification (%)', s.percentWithActiveCert]
    ];

    let csv = '';
    for (const row of rows) {
        csv += '"' + String(row[0]).replace(/"/g, '""') + '",' +
               '"' + String(row[1]).replace(/"/g, '""') + '"\n';
    }
    const blob = new Blob([csv], { type: 'text/csv' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'mcft-report-' + localDateString() + '.csv';
    link.click();
    URL.revokeObjectURL(link.href);
}
function currentSearch() {
    return document.getElementById('employee-search-input').value.trim();
}

// Fills the Department / Position filters from their own collections.
async function loadFilterOptions() {
    const [departments, positions] = await Promise.all([
        api.getDepartments(),
        api.getPositions()
    ]);

    for (const [id, items, title] of [
        ['dashboard-department', departments, 'Department'],
        ['dashboard-position', positions, 'Position']
    ]) {
        const select = document.getElementById(id);
        const chosen = select.value;
        select.replaceChildren(new Option(title, ''));
        for (const item of items) select.add(new Option(item.name, item.id));
        select.value = items.some(item => item.id === chosen) ? chosen : '';
    }
}

function refreshDashboard() {
    loadSummaryCards();
    loadFilterOptions().catch(error => showText('employees-note', error.message));
    loadEmployees(currentSearch());
}

document.addEventListener('DOMContentLoaded', async function () {
    const session = await checkLogin();
    if (!session) {
        return;
    }
    setupLogoutButton();
    setupSearchBox();
    for (const id of ['dashboard-department', 'dashboard-position', 'dashboard-status']) {
        document.getElementById(id).addEventListener('change', () => loadEmployees(currentSearch()));
    }
    setupQuickActions();
    refreshDashboard();
});