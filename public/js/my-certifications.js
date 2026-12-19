function getMyCertificationValidity(certification) {
    if (!certification.expires_on) return 'Active';

    const today = localDateString();
    const in30Days = localDateString(30);
    if (certification.expires_on < today) return 'Expired';
    if (certification.expires_on <= in30Days) return 'Expiring';
    return 'Active';
}

function createCertificationBadge(text, className) {
    const badge = document.createElement('span');
    badge.className = `status ${className}`;
    badge.textContent = text;
    return badge;
}

function safeEmployeeEvidenceUrl(value) {
    try {
        const url = new URL(value, location.href);
        return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
    } catch (error) {
        return '';
    }
}

let employeeCertificationRows = [];
let employeeCatalogPrograms = [];
let editingEmployeeCertificationId = null;
let employeeEvidencePreviewUrl = null;
let employeeEvidencePreviewRequest = 0;

function showEmployeeEvidencePreviewMessage(message) {
    const preview = document.getElementById('employee-certification-evidence-preview');
    const text = document.createElement('p');
    text.textContent = message;
    preview.replaceChildren(text);
}

function clearEmployeeEvidencePreview() {
    employeeEvidencePreviewRequest += 1;
    if (employeeEvidencePreviewUrl) {
        URL.revokeObjectURL(employeeEvidencePreviewUrl);
        employeeEvidencePreviewUrl = null;
    }
    showEmployeeEvidencePreviewMessage('No evidence attached.');
}

async function loadEmployeeEvidencePreview(certification) {
    const evidenceUrl = certification.evidence_url
        ? safeEmployeeEvidenceUrl(certification.evidence_url)
        : '';
    if (!certification.evidence_file_id && !evidenceUrl) {
        showEmployeeEvidencePreviewMessage('No evidence attached.');
        return;
    }

    const requestId = ++employeeEvidencePreviewRequest;
    showEmployeeEvidencePreviewMessage('Loading evidence...');

    let objectUrl = null;
    try {
        let sourceUrl = evidenceUrl;
        let contentType = '';
        let fileName = '';
        if (certification.evidence_file_id) {
            const file = await api.getEvidenceFile(certification.evidence_file_id);
            contentType = file.contentType;
            fileName = file.fileName;
            objectUrl = URL.createObjectURL(new Blob([file.bytes], { type: contentType }));
            sourceUrl = objectUrl;
        }

        if (requestId !== employeeEvidencePreviewRequest) {
            if (objectUrl) URL.revokeObjectURL(objectUrl);
            return;
        }
        employeeEvidencePreviewUrl = objectUrl;

        const path = fileName || new URL(sourceUrl, location.href).pathname;
        const isImage = contentType.startsWith('image/')
            || /\.(png|jpe?g|webp)$/i.test(path);
        let previewContent;
        if (isImage) {
            previewContent = document.createElement('img');
            previewContent.alt = 'Certification evidence';
            previewContent.src = sourceUrl;
            previewContent.onerror = () => {
                if (requestId === employeeEvidencePreviewRequest) {
                    showEmployeeEvidencePreviewMessage('Could not display this evidence image.');
                }
            };
        } else {
            previewContent = document.createElement('iframe');
            previewContent.title = 'Certification evidence preview';
            previewContent.loading = 'lazy';
            previewContent.referrerPolicy = 'no-referrer';
            previewContent.src = sourceUrl;
        }
        document.getElementById('employee-certification-evidence-preview')
            .replaceChildren(previewContent);
    } catch (error) {
        if (objectUrl) {
            URL.revokeObjectURL(objectUrl);
            if (employeeEvidencePreviewUrl === objectUrl) employeeEvidencePreviewUrl = null;
        }
        if (requestId === employeeEvidencePreviewRequest) {
            showEmployeeEvidencePreviewMessage(error.message || 'Could not load evidence preview.');
        }
    }
}

function openEmployeeCertificationModal(certification = null) {
    const form = document.getElementById('employee-certification-form');
    form.reset();
    editingEmployeeCertificationId = certification ? certification.id : null;
    clearEmployeeEvidencePreview();

    const modal = document.getElementById('employee-certification-modal');
    modal.style.display = 'flex';
    document.getElementById('employee-certification-error').textContent = '';
    document.getElementById('employee-certification-modal-title').textContent =
        certification ? 'Edit Certification' : 'Add Certification';
    document.getElementById('employee-certification-submit').textContent =
        certification ? 'Save Changes' : 'Save Certification';

    if (certification) {
        const skillSelect = document.getElementById('employee-certification-skill');
        skillSelect.value = certification.skill_id || '';
        filterEmployeeCertificationPrograms();
        document.getElementById('employee-certification-program').value =
            certification.training_program_id || '';
        document.getElementById('employee-certification-name').value = certification.name || '';
        document.getElementById('employee-certification-issuer').value = certification.issuer || '';
        document.getElementById('employee-certification-issued').value = certification.issued_on || '';
        document.getElementById('employee-certification-expires').value = certification.expires_on || '';
        loadEmployeeEvidencePreview(certification);
    }
}

function closeEmployeeCertificationModal() {
    document.getElementById('employee-certification-modal').style.display = 'none';
    clearEmployeeEvidencePreview();
}

async function loadEmployeeCertificationCatalog() {
    const skillSelect = document.getElementById('employee-certification-skill');
    const programSelect = document.getElementById('employee-certification-program');

    try {
        const [skills, programs] = await Promise.all([
            api.getSkills(),
            api.getTrainingPrograms()
        ]);
        employeeCatalogPrograms = programs;
        skillSelect.replaceChildren(new Option('Choose a skill...', ''));
        skills.forEach(skill => skillSelect.add(new Option(skill.name, skill.id)));
        programSelect.replaceChildren(new Option('Choose a training program...', ''));
    } catch (error) {
        document.getElementById('employee-certification-error').textContent =
            error.message || 'Could not load certification options.';
    }
}

function filterEmployeeCertificationPrograms() {
    const skillId = document.getElementById('employee-certification-skill').value;
    const programSelect = document.getElementById('employee-certification-program');
    programSelect.replaceChildren(new Option('Choose a training program...', ''));

    employeeCatalogPrograms
        .filter(program => program.skill_id === skillId)
        .forEach(program => programSelect.add(new Option(program.name, program.id)));
}

function matchesEmployeeCertificationFilter(certification, filter, searchText) {
    const validity = getMyCertificationValidity(certification).toLowerCase();
    const searchable = [
        certification.name,
        certification.issuer,
        certification.skill,
        certification.training_program
    ].filter(Boolean).join(' ').toLowerCase();

    const matchesSearch = !searchText || searchable.includes(searchText);
    let matchesFilter = true;
    if (filter === 'active') matchesFilter = validity === 'active';
    if (filter === 'expiring') matchesFilter = validity === 'expiring';
    if (filter === 'expired') matchesFilter = validity === 'expired';
    if (filter === 'verified') matchesFilter = certification.verified === true;
    if (filter === 'pending') matchesFilter = certification.verified !== true;
    if (filter === 'action') matchesFilter = certification.needs_action === true;

    return matchesSearch && matchesFilter;
}

function renderFilteredEmployeeCertifications() {
    const list = document.getElementById('my-certifications-list');
    const filter = document.getElementById('employee-certification-filter').value;
    const searchText = document.getElementById('employee-certification-search').value.trim().toLowerCase();
    const visible = employeeCertificationRows.filter(certification =>
        matchesEmployeeCertificationFilter(certification, filter, searchText)
    );

    list.replaceChildren();
    if (visible.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'muted-text';
        empty.textContent = employeeCertificationRows.length === 0
            ? 'No certifications have been recorded for you yet.'
            : 'No certifications match the selected filter.';
        list.append(empty);
        return;
    }

    visible.forEach(certification => list.append(createMyCertificationCard(certification)));
}

function createMyCertificationCard(certification) {
    const card = document.createElement('article');
    card.className = 'employee-self-cert-card';
    card.tabIndex = 0;
    card.setAttribute('aria-label', `Edit certification ${certification.name || 'Certification'}`);
    card.setAttribute('aria-keyshortcuts', 'Enter Space');
    card.addEventListener('click', event => {
        if (event.target.closest('a, button')) return;
        openEmployeeCertificationModal(certification);
    });
    card.addEventListener('keydown', event => {
        if (event.target !== card || !['Enter', ' '].includes(event.key)) return;
        event.preventDefault();
        openEmployeeCertificationModal(certification);
    });

    const header = document.createElement('div');
    header.className = 'employee-self-cert-header';
    const title = document.createElement('h4');
    title.textContent = certification.name || 'Certification';
    const badges = document.createElement('div');
    badges.className = 'employee-self-cert-badges';

    const validity = getMyCertificationValidity(certification);
    const validityClass = validity === 'Expired'
        ? 'expired-status'
        : validity === 'Expiring'
            ? 'expiring-status'
            : 'active-status';
    badges.append(createCertificationBadge(validity, validityClass));
    badges.append(createCertificationBadge(
        certification.verified ? 'Verified' : 'Pending verification',
        certification.verified ? 'active-status' : 'pending-status'
    ));

    header.append(title, badges);
    card.append(header);

    const program = document.createElement('p');
    program.className = 'employee-self-cert-program';
    program.textContent = [certification.skill, certification.training_program]
        .filter(Boolean)
        .join(' · ') || 'No skill or training program listed';
    card.append(program);

    const metadata = document.createElement('dl');
    metadata.className = 'employee-self-cert-meta';
    for (const [label, value] of [
        ['Issuer', certification.issuer || 'Not provided'],
        ['Issued', certification.issued_on || 'Not provided'],
        ['Expires', certification.expires_on || 'No expiration']
    ]) {
        const field = document.createElement('div');
        const term = document.createElement('dt');
        term.textContent = label;
        const description = document.createElement('dd');
        description.textContent = value;
        field.append(term, description);
        metadata.append(field);
    }
    card.append(metadata);

    if (certification.needs_action) {
        const actionNote = document.createElement('section');
        actionNote.className = 'employee-action-note';
        actionNote.setAttribute('role', 'note');
        const heading = document.createElement('strong');
        heading.textContent = 'Action needed';
        const note = document.createElement('p');
        note.textContent = certification.action_note
            || 'Please contact your manager for more information.';
        const completeButton = document.createElement('button');
        completeButton.type = 'button';
        completeButton.className = 'table-btn employee-action-done';
        completeButton.textContent = 'Action complete';
        const completionError = document.createElement('p');
        completionError.className = 'employee-action-completion-error';
        completionError.setAttribute('role', 'alert');
        completionError.hidden = true;
        completeButton.addEventListener('click', async event => {
            event.stopPropagation();
            completeButton.disabled = true;
            completionError.hidden = true;
            document.getElementById('employee-action-feedback').hidden = true;
            try {
                await api.completeMyCertificationAction(certification.id);
                const feedback = document.getElementById('employee-action-feedback');
                feedback.textContent = 'Your manager has been notified that this action is complete.';
                feedback.hidden = false;
                await loadMyCertifications();
            } catch (error) {
                completionError.textContent = error.message || 'Could not notify your manager.';
                completionError.hidden = false;
            } finally {
                completeButton.disabled = false;
            }
        });
        actionNote.append(heading, note, completeButton, completionError);
        card.append(actionNote);
    }

    return card;
}

async function loadMyCertifications() {
    const list = document.getElementById('my-certifications-list');
    const error = document.getElementById('my-certifications-error');
    error.hidden = true;
    error.textContent = '';

    try {
        const result = await api.getMyCertifications();
        const employee = result.employee;
        const certifications = result.certifications || [];
        const actionCount = certifications.filter(cert => cert.needs_action).length;
        const verifiedCount = certifications.filter(cert => cert.verified).length;
        const expiringCount = certifications.filter(cert =>
            getMyCertificationValidity(cert) === 'Expiring'
        ).length;

        employeeCertificationRows = certifications;

        showText('employee-welcome-name', employee.full_name || 'Employee');
        showText('employee-welcome-number', employee.employee_no || '--');
        showText('employee-welcome-department', employee.department || 'Not assigned');
        showText('employee-welcome-position', employee.position || 'Not assigned');
        showText('employee-welcome-status', employee.status || 'Unknown');

        showText('employee-total-certifications', certifications.length);
        showText('employee-verified-certifications', verifiedCount);
        showText('employee-expiring-certifications', expiringCount);
        showText('employee-action-certifications', actionCount);

        renderFilteredEmployeeCertifications();
    } catch (loadError) {
        list.replaceChildren();
        error.textContent = loadError.message || 'Could not load your certifications.';
        error.hidden = false;
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    const user = await checkLogin();
    if (!user) return;
    if (currentAccessInfo?.role !== 'employee') {
        location.replace('index.html');
        return;
    }

    setupLogoutButton();
    document.getElementById('employee-certification-search')
        .addEventListener('input', renderFilteredEmployeeCertifications);
    document.getElementById('employee-certification-filter')
        .addEventListener('change', renderFilteredEmployeeCertifications);
    document.getElementById('employee-add-certification')
        .addEventListener('click', openEmployeeCertificationModal);
    document.getElementById('employee-certification-close')
        .addEventListener('click', closeEmployeeCertificationModal);
    document.getElementById('employee-certification-cancel')
        .addEventListener('click', closeEmployeeCertificationModal);
    document.getElementById('employee-certification-modal')
        .addEventListener('click', event => {
            if (event.target.id === 'employee-certification-modal') closeEmployeeCertificationModal();
        });
    document.getElementById('employee-certification-skill')
        .addEventListener('change', filterEmployeeCertificationPrograms);
    document.getElementById('employee-certification-form')
        .addEventListener('submit', async event => {
            event.preventDefault();
            const form = event.currentTarget;
            const error = document.getElementById('employee-certification-error');
            const submit = document.getElementById('employee-certification-submit');
            const issuedOn = document.getElementById('employee-certification-issued').value;
            const expiresOn = document.getElementById('employee-certification-expires').value;
            const certificationId = editingEmployeeCertificationId;
            const file = document.getElementById('employee-certification-file').files[0];
            error.textContent = '';

            if (expiresOn && issuedOn && expiresOn < issuedOn) {
                error.textContent = 'Expiration date cannot be earlier than the issue date.';
                return;
            }

            submit.disabled = true;
            submit.textContent = 'Saving...';
            try {
                const values = {
                    training_program_id: document.getElementById('employee-certification-program').value,
                    name: document.getElementById('employee-certification-name').value,
                    issuer: document.getElementById('employee-certification-issuer').value,
                    issued_on: issuedOn,
                    expires_on: expiresOn
                };
                if (certificationId) {
                    await api.updateMyCertification(certificationId, values, file);
                } else {
                    await api.addMyCertification(values, file);
                }
                form.reset();
                editingEmployeeCertificationId = null;
                closeEmployeeCertificationModal();
                await loadMyCertifications();
            } catch (saveError) {
                error.textContent = saveError.message || (
                    certificationId
                        ? 'Could not update certification.'
                        : 'Could not add certification.'
                );
            } finally {
                submit.disabled = false;
                submit.textContent = editingEmployeeCertificationId
                    ? 'Save Changes'
                    : 'Save Certification';
            }
        });
    await loadEmployeeCertificationCatalog();
    await loadMyCertifications();
    if (window.lucide) lucide.createIcons();
});
