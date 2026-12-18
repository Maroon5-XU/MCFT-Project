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

function createMyCertificationCard(certification) {
    const card = document.createElement('article');
    card.className = 'employee-self-cert-card';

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
        actionNote.append(heading, note);
        card.append(actionNote);
    }

    const evidenceUrl = certification.evidence_url
        ? safeEmployeeEvidenceUrl(certification.evidence_url)
        : '';
    if (certification.evidence_file_id || evidenceUrl) {
        const evidence = document.createElement('a');
        evidence.className = 'evidence-link';
        evidence.href = evidenceUrl || '#';
        evidence.textContent = 'View evidence';
        if (evidenceUrl) {
            evidence.target = '_blank';
            evidence.rel = 'noopener';
        } else {
            evidence.addEventListener('click', event => {
                event.preventDefault();
                viewEvidence(certification.evidence_file_id);
            });
        }
        card.append(evidence);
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

        showText('my-certifications-employee', [
            employee.full_name,
            employee.employee_no
        ].filter(Boolean).join(' · '));
        showText('my-certifications-count', `${certifications.length} certification${certifications.length === 1 ? '' : 's'}`);
        showText('my-certifications-action-count', `${actionCount} need${actionCount === 1 ? 's' : ''} action`);

        list.replaceChildren();
        if (certifications.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'muted-text';
            empty.textContent = 'No certifications have been recorded for you yet.';
            list.append(empty);
            return;
        }

        certifications.forEach(certification => {
            list.append(createMyCertificationCard(certification));
        });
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
    await loadMyCertifications();
    if (window.lucide) lucide.createIcons();
});
