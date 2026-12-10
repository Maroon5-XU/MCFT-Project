// =====================================================
// certifications.js  (Certifications page)
//
// Sections:
//   1. Variables and helper functions
//   2. Loading data, summary cards, and the table
//   3. Modal: Add Certification
//   4. Modal: Edit Certification
//   5. Modal: Delete Certification
//   6. Verify button and Export CSV
//   7. Starting the page
// =====================================================


// =====================================================
// 1. VARIABLES AND HELPER FUNCTIONS
// =====================================================

let allCerts = [];       // every certification record
let allEmployees = [];   // active employees (for the "Add" dropdown)

const escapeHtml = makeSafe;   // shared helper from session.js

// Only allows normal web links (blocks things like javascript:)
function safeUrl(url) {
    try {
        const parsed = new URL(url, location.href);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.href;
        return '';
    } catch (error) {
        return '';
    }
}

// Returns "Active", "Expiring" (within 30 days) or "Expired"
function getExpiryState(cert) {
    if (!cert.expires_on) return 'Active';

    const today = localDateString();
    const in30Days = localDateString(30);

    if (cert.expires_on < today) return 'Expired';
    if (cert.expires_on <= in30Days) return 'Expiring';
    return 'Active';
}

// Returns text like "In 5d", "3d overdue" or the expiry date
function getDaysRemainingLabel(expiresOn) {
    if (!expiresOn) return 'No expiration';

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const expiry = new Date(expiresOn + 'T00:00:00');
    const days = Math.round((expiry - today) / (1000 * 60 * 60 * 24));

    if (days < 0) return Math.abs(days) + 'd overdue';
    if (days === 0) return 'Expires today';
    if (days <= 30) return 'In ' + days + 'd';
    return expiresOn;
}

// Finds one certification in allCerts by its id
function findCert(certId) {
    return allCerts.find(cert => String(cert.id) === String(certId));
}


// =====================================================
// 2. LOADING DATA, SUMMARY CARDS, AND THE TABLE
// =====================================================

async function loadCertifications() {
    const tbody = document.getElementById('cert-table-rows');

    try {
        const data = await api.getAllCertifications();
        allCerts = data.certifications || [];
        allEmployees = data.employees || [];

        fillDepartmentFilter();
        updateSummaryCards();
        showTable();
    } catch (error) {
        console.error('Failed to load certifications:', error);
        tbody.innerHTML = '<tr><td colspan="7">Error loading certifications: ' + escapeHtml(error.message) + '</td></tr>';
    }
}

// Fills the department filter from the departments that actually exist in the data
function fillDepartmentFilter() {
    const select = document.getElementById('cert-filter-dept');
    const chosen = select.value;
    const departments = new Set();
    for (const cert of allCerts) {
        if (cert.employees && cert.employees.department) departments.add(cert.employees.department);
    }
    select.replaceChildren(new Option('All Departments', ''));
    for (const name of [...departments].sort()) select.add(new Option(name, name));
    select.value = departments.has(chosen) ? chosen : '';
}

// Counts the certifications and fills in the 4 summary cards + alert banner
function updateSummaryCards() {
    let active = 0;
    let expiring = 0;
    let expired = 0;
    let unverified = 0;

    for (const cert of allCerts) {
        const state = getExpiryState(cert);
        if (state === 'Expired') expired++;
        else if (state === 'Expiring') expiring++;
        else active++;

        if (!cert.verified) unverified++;
    }

    document.getElementById('stat-cert-active').textContent = active;
    document.getElementById('stat-cert-expiring').textContent = expiring;
    document.getElementById('stat-cert-expired').textContent = expired;
    document.getElementById('stat-cert-unverified').textContent = unverified;

    const banner = document.getElementById('cert-alert-banner');
    if (expired > 0 || expiring > 0) {
        banner.style.display = 'flex';
        document.getElementById('cert-alert-title').textContent =
            expired + ' Expired · ' + expiring + ' Expiring Within 30 Days';
        document.getElementById('cert-alert-text').textContent =
            'Review upcoming credential renewals to maintain operational compliance.';
    } else {
        banner.style.display = 'none';
    }
}

// Applies the search box and the three filters, returns the matching certs
function getFilteredCerts() {
    const searchText = document.getElementById('cert-search').value.trim().toLowerCase();
    const expiryFilter = document.getElementById('cert-filter-expiry').value;
    const verifiedFilter = document.getElementById('cert-filter-verified').value;
    const deptFilter = document.getElementById('cert-filter-dept').value;

    return allCerts.filter(function (cert) {
        const emp = cert.employees || {};
        const state = getExpiryState(cert);

        // Expiration filter
        if (expiryFilter === 'urgent') {
            if (state !== 'Expiring' && state !== 'Expired') return false;
        } else if (expiryFilter && state !== expiryFilter) {
            return false;
        }

        // Verification filter
        if (verifiedFilter === 'verified' && !cert.verified) return false;
        if (verifiedFilter === 'pending' && cert.verified) return false;

        // Department filter
        if (deptFilter && emp.department !== deptFilter) return false;

        // Search box
        if (searchText) {
            const words = [emp.full_name, emp.employee_no, emp.department, cert.skill, cert.training_program, cert.name, cert.issuer].join(' ').toLowerCase();
            if (!words.includes(searchText)) return false;
        }

        return true;
    });
}

// Builds the table rows
function showTable() {
    const tbody = document.getElementById('cert-table-rows');
    const certs = getFilteredCerts();

    if (certs.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7">No certification records match the current filters.</td></tr>';
        return;
    }

    let rowsHtml = '';
    for (const cert of certs) {
        const emp = cert.employees || {};
        const state = getExpiryState(cert);
        const id = escapeHtml(cert.id);

        let stateClass = 'active-status';
        if (state === 'Expiring') stateClass = 'expiring-status';
        if (state === 'Expired') stateClass = 'expired-status';

        let verifyBadge = '<span class="status pending-status">Pending</span>';
        if (cert.verified) verifyBadge = '<span class="status active-status">Verified</span>';

        let evidenceCell = '<span class="muted-text">None</span>';
        if (cert.evidence_file_id) {
            evidenceCell = '<a href="#" class="evidence-link" onclick="viewEvidence(\'' + escapeHtml(cert.evidence_file_id) + '\'); return false;">View File</a>';
        } else if (safeUrl(cert.evidence_url)) {
            evidenceCell = '<a href="' + escapeHtml(safeUrl(cert.evidence_url)) + '" target="_blank" rel="noopener" class="evidence-link">View File</a>';
        }

        // The Verify button only shows for certifications that are not verified yet
        let verifyButton = '';
        if (!cert.verified) {
            verifyButton = '<button type="button" class="btn-verify-approve" onclick="verifyCert(\'' + id + '\')">Verify</button>';
        }

        rowsHtml += `
            <tr>
                <td>
                    <div class="matrix-emp-cell">
                        <a href="employees.html?id=${escapeHtml(cert.employee_id)}">${escapeHtml(emp.full_name || 'Unknown Employee')}</a>
                        <span class="matrix-emp-meta">${escapeHtml(emp.employee_no || '')} · ${escapeHtml(emp.department || 'Unassigned')}</span>
                    </div>
                </td>
                <td>
                    <div class="matrix-emp-meta">${escapeHtml(cert.skill || 'No skill')} › ${escapeHtml(cert.training_program || 'No training program')}</div>
                    <strong>${escapeHtml(cert.name)}</strong>
                    <div class="matrix-emp-meta">${escapeHtml(cert.issuer || 'No issuer specified')}</div>
                </td>
                <td>
                    <div>Issued: ${escapeHtml(cert.issued_on || '—')}</div>
                    <div class="matrix-emp-meta">Expires: ${escapeHtml(cert.expires_on || 'No expiry')} (${escapeHtml(getDaysRemainingLabel(cert.expires_on))})</div>
                </td>
                <td><span class="status ${stateClass}">${state}</span></td>
                <td>${verifyBadge}</td>
                <td>${evidenceCell}</td>
                <td>
                    <div class="verify-action-group">
                        ${verifyButton}
                        <button type="button" class="table-btn" onclick="openEditCertModal('${id}')">Edit</button>
                        <button type="button" class="btn-verify-reject" onclick="openDeleteCertModal('${id}')">Delete</button>
                    </div>
                </td>
            </tr>
        `;
    }
    tbody.innerHTML = rowsHtml;
}


// =====================================================
// 3. MODAL: ADD CERTIFICATION
// =====================================================

// Shows the "Add Certification" modal
function openAddCertModal() {
    if (allEmployees.length === 0) {
        alert('Please add at least one active employee first.');
        return;
    }
    if (trainingPrograms.length === 0) {
        alert('No training programs are loaded. Refresh the page and try again.');
        return;
    }

    document.getElementById('add-cert-form').reset();
    document.getElementById('add-cert-error').textContent = '';

    // Fill the employee dropdown
    const select = document.getElementById('add-cert-employee');
    select.innerHTML = '';
    for (const emp of allEmployees) {
        select.add(new Option(emp.full_name + ' (' + (emp.employee_no || '') + ')', emp.id));
    }

    setSkillAndProgram(
        document.getElementById('add-cert-skill'),
        document.getElementById('add-cert-program'),
        ''
    );

    document.getElementById('add-cert-modal').style.display = 'flex';
}

// Hides the "Add Certification" modal
function closeAddCertModal() {
    document.getElementById('add-cert-modal').style.display = 'none';
}

// Runs when the "Save Certification" button is clicked
async function saveAddCert(event) {
    event.preventDefault();

    const errorBox = document.getElementById('add-cert-error');
    const saveButton = document.getElementById('add-cert-save-btn');
    errorBox.textContent = '';

    const employeeId = document.getElementById('add-cert-employee').value;
    const issuedOn = document.getElementById('add-cert-issued').value;
    const expiresOn = document.getElementById('add-cert-expires').value;
    const file = document.getElementById('add-cert-file').files[0];

    // The expiration date cannot come before the issue date
    if (issuedOn && expiresOn && expiresOn < issuedOn) {
        errorBox.textContent = 'Expiration date cannot be earlier than the issue date.';
        return;
    }

    saveButton.disabled = true;
    try {
        // The photo/evidence file (if any) is saved by api.addCertification
        await api.addCertification({
            employee_id: employeeId,
            training_program_id: document.getElementById('add-cert-program').value,
            name: document.getElementById('add-cert-name').value.trim(),
            issuer: document.getElementById('add-cert-issuer').value.trim() || null,
            issued_on: issuedOn || null,
            expires_on: expiresOn || null,
            verified: document.getElementById('add-cert-status').value === 'Verified'
        }, file);

        closeAddCertModal();
        await loadCertifications();
    } catch (error) {
        errorBox.textContent = error.message;
    }
    saveButton.disabled = false;
}


// =====================================================
// 4. MODAL: EDIT CERTIFICATION
// =====================================================

// Shows the "Edit Certification" modal, filled in with the certification's details
function openEditCertModal(certId) {
    const cert = findCert(certId);
    if (!cert) return;

    const emp = cert.employees || {};

    document.getElementById('edit-cert-error').textContent = '';
    document.getElementById('edit-cert-file').value = '';

    document.getElementById('edit-cert-id').value = cert.id;
    document.getElementById('edit-cert-employee-name').value =
        (emp.full_name || 'Unknown Employee') + ' (' + (emp.employee_no || '') + ')';
    setSkillAndProgram(
        document.getElementById('edit-cert-skill'),
        document.getElementById('edit-cert-program'),
        cert.training_program_id || ''
    );
    document.getElementById('edit-cert-name').value = cert.name || '';
    document.getElementById('edit-cert-issuer').value = cert.issuer || '';
    document.getElementById('edit-cert-issued').value = cert.issued_on || '';
    document.getElementById('edit-cert-expires').value = cert.expires_on || '';
    document.getElementById('edit-cert-status').value = cert.verified ? 'Verified' : 'Pending';

    let note = '';
    if (cert.evidence_file_id || cert.evidence_url) note = 'A file is already attached. Choose a new file to replace it.';
    document.getElementById('edit-cert-evidence-note').textContent = note;

    document.getElementById('edit-cert-modal').style.display = 'flex';
}

// Hides the "Edit Certification" modal
function closeEditCertModal() {
    document.getElementById('edit-cert-modal').style.display = 'none';
}

// Runs when the "Save Changes" button is clicked
async function saveEditCert(event) {
    event.preventDefault();

    const errorBox = document.getElementById('edit-cert-error');
    const saveButton = document.getElementById('edit-cert-save-btn');
    errorBox.textContent = '';

    const certId = document.getElementById('edit-cert-id').value;
    const cert = findCert(certId);
    const issuedOn = document.getElementById('edit-cert-issued').value;
    const expiresOn = document.getElementById('edit-cert-expires').value;
    const file = document.getElementById('edit-cert-file').files[0];

    if (issuedOn && expiresOn && expiresOn < issuedOn) {
        errorBox.textContent = 'Expiration date cannot be earlier than the issue date.';
        return;
    }

    saveButton.disabled = true;
    try {
        // The old evidence file is kept unless a new one was chosen
        await api.updateCertification(certId, {
            training_program_id: document.getElementById('edit-cert-program').value,
            name: document.getElementById('edit-cert-name').value.trim(),
            issuer: document.getElementById('edit-cert-issuer').value.trim() || null,
            issued_on: issuedOn || null,
            expires_on: expiresOn || null,
            verified: document.getElementById('edit-cert-status').value === 'Verified'
        }, file);

        closeEditCertModal();
        await loadCertifications();
    } catch (error) {
        errorBox.textContent = error.message;
    }
    saveButton.disabled = false;
}


// =====================================================
// 5. MODAL: DELETE CERTIFICATION
// =====================================================

// Shows the "Delete Certification" modal
function openDeleteCertModal(certId) {
    const cert = findCert(certId);
    if (!cert) return;

    const emp = cert.employees || {};

    document.getElementById('delete-cert-error').textContent = '';
    document.getElementById('delete-cert-id').value = cert.id;
    document.getElementById('delete-cert-message').textContent =
        'Are you sure you want to delete "' + cert.name + '" for ' + (emp.full_name || 'this employee') + '? This cannot be undone.';

    document.getElementById('delete-cert-modal').style.display = 'flex';
}

// Hides the "Delete Certification" modal
function closeDeleteCertModal() {
    document.getElementById('delete-cert-modal').style.display = 'none';
}

// Runs when the "Yes, Delete" button is clicked
async function confirmDeleteCert() {
    const certId = document.getElementById('delete-cert-id').value;
    const errorBox = document.getElementById('delete-cert-error');
    const deleteButton = document.getElementById('delete-cert-confirm-btn');
    errorBox.textContent = '';

    deleteButton.disabled = true;
    try {
        await api.deleteCertification(certId);
        closeDeleteCertModal();
        await loadCertifications();
    } catch (error) {
        errorBox.textContent = error.message;
    }
    deleteButton.disabled = false;
}


// =====================================================
// 6. VERIFY BUTTON AND EXPORT CSV
// =====================================================

// Marks a certification as verified (the green "Verify" button)
async function verifyCert(certId) {
    try {
        await api.updateCertification(certId, { verified: true });
        await loadCertifications();
    } catch (error) {
        alert('Could not verify: ' + error.message);
    }
}

// Wraps a value in quotes for CSV. A leading = + - @ is blocked so Excel won't run it as a formula.
function csvCell(value) {
    let text = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
}

// Downloads the certifications that are currently shown as a .csv file
function exportCsv() {
    const headers = ['Employee No', 'Employee Name', 'Department', 'Skill', 'Training Program', 'Certificate Name', 'Issuer', 'Issued On', 'Expires On', 'Validity Status', 'Verified'];
    const lines = [headers.map(csvCell).join(',')];

    for (const cert of getFilteredCerts()) {
        const emp = cert.employees || {};
        const row = [
            emp.employee_no || '',
            emp.full_name || '',
            emp.department || '',
            cert.skill || '',
            cert.training_program || '',
            cert.name || '',
            cert.issuer || '',
            cert.issued_on || '',
            cert.expires_on || '',
            getExpiryState(cert),
            cert.verified ? 'Yes' : 'No'
        ];
        lines.push(row.map(csvCell).join(','));
    }

    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'mcft-certifications-' + localDateString() + '.csv';
    link.click();
    URL.revokeObjectURL(link.href);
}


// =====================================================
// 7. STARTING THE PAGE
// =====================================================

// Pressing the Escape key closes any open modal
document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
        closeAddCertModal();
        closeEditCertModal();
        closeDeleteCertModal();
    }
});

document.addEventListener('DOMContentLoaded', async function () {
    const user = await checkLogin();
    if (!user) return;

    setupLogoutButton();

    // Buttons and forms
    document.getElementById('btn-new-cert').addEventListener('click', openAddCertModal);
    document.getElementById('add-cert-form').addEventListener('submit', saveAddCert);
    document.getElementById('edit-cert-form').addEventListener('submit', saveEditCert);
    document.getElementById('btn-export-certs').addEventListener('click', exportCsv);

    // Training Program list follows the chosen Skill
    linkSkillAndProgram(document.getElementById('add-cert-skill'), document.getElementById('add-cert-program'));
    linkSkillAndProgram(document.getElementById('edit-cert-skill'), document.getElementById('edit-cert-program'));

    // Search box and filters redraw the table
    document.getElementById('cert-search').addEventListener('input', showTable);
    document.getElementById('cert-filter-expiry').addEventListener('change', showTable);
    document.getElementById('cert-filter-verified').addEventListener('change', showTable);
    document.getElementById('cert-filter-dept').addEventListener('change', showTable);

    document.getElementById('btn-filter-urgent').addEventListener('click', function () {
        document.getElementById('cert-filter-expiry').value = 'urgent';
        showTable();
    });

    try {
        await loadTrainingPrograms();
    } catch (error) {
        console.error('Failed to load training programs:', error);
    }

    await loadCertifications();
    if (window.lucide) lucide.createIcons();
});