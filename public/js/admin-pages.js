
(async function () {
  const page = location.pathname.split('/').filter(Boolean).pop()?.toLowerCase() || '';
  const isReportsPage = Boolean(document.getElementById('report-current-date'));
  const reportLoadStatus = document.getElementById('reports-load-status');
  if (reportLoadStatus) {
    reportLoadStatus.textContent = 'Checking account access...';
    reportLoadStatus.hidden = false;
  }
  const user = await checkLogin();
  if (!user) return;
  setupLogoutButton();

  const $ = id => document.getElementById(id);
  const safe = value => makeSafe(value ?? '');
  const show = (id, value) => { if ($(id)) $(id).textContent = value; };

  if (page === 'skills.html') {
    let [skills, programs] = await Promise.all([api.getSkills(), api.getTrainingPrograms()]);
    const skillsSearch = $('skills-search');
    const programsSearch = $('programs-search');
    const skillProgramFilter = $('skills-program-filter');
    const trainingSkillFilter = $('training-skill-filter');
    const programSkillSelect = $('program-skill');

    const populateSkillOptions = () => {
      const selectedFilterSkill = trainingSkillFilter.value;
      const selectedProgramSkill = programSkillSelect.value;
      trainingSkillFilter.replaceChildren(new Option('All Skills', ''));
      programSkillSelect.replaceChildren(new Option('Select a skill...', ''));
      skills.forEach(skill => {
        trainingSkillFilter.add(new Option(skill.name, skill.id));
        programSkillSelect.add(new Option(skill.name, skill.id));
      });
      trainingSkillFilter.value = skills.some(skill => skill.id === selectedFilterSkill) ? selectedFilterSkill : '';
      programSkillSelect.value = skills.some(skill => skill.id === selectedProgramSkill) ? selectedProgramSkill : '';
    };

    const renderSkills = () => {
      const term = skillsSearch.value.trim().toLowerCase();
      const programFilter = skillProgramFilter.value;
      const rows = skills.filter(skill => {
        const skillPrograms = programs.filter(program => program.skill_id === skill.id);
        const matchesProgramFilter =
          programFilter === 'all' ||
          (programFilter === 'has-programs' && skillPrograms.length > 0) ||
          (programFilter === 'no-programs' && skillPrograms.length === 0);
        const matchesSearch = skill.name.toLowerCase().includes(term) ||
          skillPrograms.some(program => program.name.toLowerCase().includes(term));
        return matchesProgramFilter && matchesSearch;
      });
      $('skills-rows').innerHTML = rows.map(skill => {
        const names = programs.filter(program => program.skill_id === skill.id).map(program => program.name);
        const programList = names.length
          ? `<ul class="skill-program-list">${names.map(name => `<li>${safe(name)}</li>`).join('')}</ul>`
          : '<span class="muted-text">No programs yet</span>';
        return `<tr><td><strong>${safe(skill.name)}</strong></td><td>${programList}</td><td>${names.length}</td></tr>`;
      }).join('') || '<tr><td colspan="3">No matching skills found.</td></tr>';
    };

    const renderPrograms = () => {
      const term = programsSearch.value.trim().toLowerCase();
      const skillId = trainingSkillFilter.value;
      const rows = programs.filter(program =>
        (!skillId || program.skill_id === skillId) &&
        (`${program.name} ${program.skill || ''}`.toLowerCase().includes(term))
      );
      $('training-rows').innerHTML = rows.map(program =>
        `<tr><td>${safe(program.name)}</td><td>${safe(program.skill || 'Unassigned')}</td></tr>`
      ).join('') || '<tr><td colspan="2">No matching programs found.</td></tr>';
    };

    populateSkillOptions();
    show('skill-count', skills.length);
    show('program-count', programs.length);
    skillProgramFilter.onchange = renderSkills;
    skillsSearch.oninput = renderSkills;
    trainingSkillFilter.onchange = renderPrograms;
    programsSearch.oninput = renderPrograms;
    $('add-skill-open').onclick = () => $('skill-modal').style.display = 'flex';
    $('skill-form').onsubmit = async e => {
      e.preventDefault();
      const button = e.currentTarget.querySelector('button[type="submit"]'); button.disabled = true;
      try {
        await api.addSkill($('skill-name').value.trim());
        skills = await api.getSkills();
        populateSkillOptions();
        show('skill-count', skills.length);
        $('skill-form').reset(); $('skill-modal').style.display = 'none'; renderSkills();
      } catch (err) { show('skill-error', err.message); } finally { button.disabled = false; }
    };
    $('add-program-open').onclick = () => $('program-modal').style.display = 'flex';
    $('program-form').onsubmit = async e => {
      e.preventDefault();
      const button = e.currentTarget.querySelector('button[type="submit"]'); button.disabled = true;
      try {
        await api.addTrainingProgram(programSkillSelect.value, $('program-name').value.trim());
        programs = await api.getTrainingPrograms();
        show('program-count', programs.length);
        $('program-form').reset(); $('program-modal').style.display = 'none';
        renderPrograms(); renderSkills();
      } catch (err) { show('program-error', err.message); } finally { button.disabled = false; }
    };
    document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => $(b.dataset.close).style.display = 'none');
    renderSkills(); renderPrograms();
  }

  if (page === 'reports.html' || isReportsPage) {
    if (reportLoadStatus) reportLoadStatus.textContent = 'Loading report data...';
    const data = await api.getManagerReportData();
    const reportDate = $('report-current-date');
    const reportTime = $('report-current-time');
    const clockStatus = $('report-clock-status');
    const timeZone = 'Asia/Manila';
    let clockOffsetMs = null;
    const updateReportClock = () => {
      const now = new Date(Date.now() + (clockOffsetMs || 0));
      reportDate.dateTime = now.toISOString();
      reportDate.textContent = new Intl.DateTimeFormat('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
        timeZone
      }).format(now).toUpperCase();
      reportTime.dateTime = now.toISOString();
      reportTime.textContent = new Intl.DateTimeFormat('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
        timeZone
      }).format(now);
    };
    const syncReportClock = async () => {
      const requestStartedAt = Date.now();
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch('https://worldtimeapi.org/api/timezone/Asia/Manila', {
          cache: 'no-store',
          signal: controller.signal
        });
        if (!response.ok) throw new Error(`WorldTimeAPI returned HTTP ${response.status}.`);
        const payload = await response.json();
        const apiTime = new Date(payload.datetime);
        if (payload.timezone !== timeZone || Number.isNaN(apiTime.getTime())) {
          throw new Error('WorldTimeAPI returned an invalid timezone or timestamp.');
        }
        const responseReceivedAt = Date.now();
        clockOffsetMs = apiTime.getTime() + (responseReceivedAt - requestStartedAt) / 2 - responseReceivedAt;
        clockStatus.textContent = 'Synced with WorldTimeAPI';
        clockStatus.className = 'report-clock-status is-synced';
      } catch (error) {
        clockOffsetMs = null;
        clockStatus.textContent = 'WorldTimeAPI unavailable; using device time';
        clockStatus.className = 'report-clock-status is-fallback';
        console.error('Could not sync manager report clock with WorldTimeAPI:', error.message);
      } finally {
        window.clearTimeout(timeoutId);
        updateReportClock();
      }
    };
    updateReportClock();
    syncReportClock();
    window.setInterval(updateReportClock, 1000);
    window.setInterval(syncReportClock, 5 * 60 * 1000);
    show('r-active', data.active.length); show('r-no-cert', data.withoutCerts.length);
    show('r-expiring', data.expiring.length); show('r-expired', data.expired.length);
    show('r-pending', data.pending.length); show('r-skills', data.skills.length);
    $('department-report-rows').innerHTML = data.departmentRows.map(d => `<tr><td>${safe(d.name)}</td><td>${d.employees}</td><td>${d.certified}</td><td><strong>${d.coverage}%</strong></td></tr>`).join('') || '<tr><td colspan="4">No active workforce data.</td></tr>';
    const employeeById = new Map(data.employees.map(employee => [employee.id, employee]));
    const departmentNames = [...new Set(data.employees.map(employee => employee.department || 'Unassigned'))]
      .sort((a, b) => a.localeCompare(b));
    ['report-department-filter', 'exception-department-filter'].forEach(id => {
      const select = $(id);
      departmentNames.forEach(name => select.add(new Option(name, name)));
    });
    const renderNoCert = () => {
      const q = $('report-search').value.trim().toLowerCase();
      const department = $('report-department-filter').value;
      const rows = data.withoutCerts.filter(e => {
        const employeeDepartment = e.department || 'Unassigned';
        const matchesDepartment = !department || employeeDepartment === department;
        const searchable = `${e.employee_no || ''} ${e.full_name || ''} ${employeeDepartment} ${e.position || ''} ${e.status || ''}`.toLowerCase();
        return matchesDepartment && searchable.includes(q);
      });
      $('no-cert-rows').innerHTML = rows.map(e => `<tr><td>${safe(e.employee_no)}</td><td>${safe(e.full_name)}</td><td>${safe(e.department || 'Unassigned')}</td><td>${safe(e.position)}</td><td>${safe(e.status)}</td></tr>`).join('') || '<tr><td colspan="5">No employees match this report.</td></tr>';
    };
    $('report-search').oninput = renderNoCert;
    $('report-department-filter').onchange = renderNoCert;
    const exceptionRows = [
      ...data.expiring.map(c => ({ c, state: 'Expiring' })),
      ...data.expired.map(c => ({ c, state: 'Expired' })),
      ...data.pending.filter(c => !data.expiring.includes(c) && !data.expired.includes(c)).map(c => ({ c, state: 'Pending verification' }))
    ];
    const expirationDateInput = $('expiration-date-filter');
    const now = new Date();
    expirationDateInput.value = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0')
    ].join('-');
    const formatSelectedDate = value => {
      if (!value) return 'the selected date';
      const [year, month, day] = value.split('-').map(Number);
      return new Date(year, month - 1, day).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
    };
    const getDateExpiringCertifications = () =>
      data.certs.filter(certification => certification.expires_on === expirationDateInput.value);
    const renderDateExpirations = () => {
      const date = expirationDateInput.value;
      const matches = getDateExpiringCertifications().sort((a, b) => {
        const employeeA = employeeById.get(a.employee_id) || {};
        const employeeB = employeeById.get(b.employee_id) || {};
        return String(employeeA.full_name || '').localeCompare(String(employeeB.full_name || '')) ||
          String(a.name || a.training_program || '').localeCompare(String(b.name || b.training_program || ''));
      });
      const dateLabel = formatSelectedDate(date);
      $('expiration-date-summary').textContent = matches.length
        ? `${matches.length} certification(s) expire on ${dateLabel}.`
        : `No certifications are set to expire on ${dateLabel}.`;
      $('expiration-date-rows').innerHTML = matches.map(certification => {
        const employee = employeeById.get(certification.employee_id) || {};
        return `<tr><td>${safe(employee.full_name || 'Unknown employee')}</td><td>${safe(employee.department || 'Unassigned')}</td><td>${safe(certification.name || certification.training_program || 'Certification')}</td><td>${safe(certification.issuer || '—')}</td><td>${safe(certification.expires_on)}</td><td>${certification.verified === true ? 'Verified' : 'Pending'}</td></tr>`;
      }).join('') || '<tr><td colspan="6">No certifications expire on this date.</td></tr>';
    };
    expirationDateInput.onchange = renderDateExpirations;
    renderDateExpirations();
    const renderExceptions = () => {
      const filter = $('exception-filter').value;
      const department = $('exception-department-filter').value;
      const q = $('exception-search').value.trim().toLowerCase();
      const rows = exceptionRows.filter(({c,state}) => {
        const employee = employeeById.get(c.employee_id) || {};
        const matchesType = filter === 'all' ||
          (filter === 'expiring' && state === 'Expiring') ||
          (filter === 'expired' && state === 'Expired') ||
          (filter === 'pending' && c.verified !== true);
        const employeeDepartment = employee.department || 'Unassigned';
        const matchesDepartment = !department || employeeDepartment === department;
        const searchable = `${employee.employee_no || ''} ${employee.full_name || ''} ${employeeDepartment} ${c.name || ''} ${c.training_program || ''} ${c.issuer || ''} ${c.expires_on || ''} ${state}`.toLowerCase();
        return matchesType && matchesDepartment && searchable.includes(q);
      });
      $('exception-rows').innerHTML = rows.map(({c,state}) => {
        const emp = employeeById.get(c.employee_id) || {};
        const status = c.verified === true ? 'Verified' : 'Pending';
        return `<tr><td>${safe(emp.full_name || 'Unknown employee')}</td><td>${safe(c.name || c.training_program || 'Certification')}</td><td>${safe(c.issuer || '—')}</td><td>${safe(c.expires_on || 'No expiry')}</td><td>${safe(state)}</td><td>${status}</td></tr>`;
      }).join('') || '<tr><td colspan="6">No exceptions in this category.</td></tr>';
    };
    $('exception-filter').onchange = renderExceptions;
    $('exception-department-filter').onchange = renderExceptions;
    $('exception-search').oninput = renderExceptions;
    renderNoCert();
    renderExceptions();

    const managerAlerts = [
      `${data.expiring.length} certification(s) expire within 30 days.`,
      `${data.expired.length} expired certification(s) need renewal or status review.`,
      `${data.pending.length} certification(s) are awaiting verification.`,
      `${data.withoutCerts.length} active employee(s) have no verified, unexpired certification.`,
      `${data.programs.length} training program(s) are available across ${data.skills.length} skill(s).`
    ];
    $('report-alerts').innerHTML = managerAlerts.map(t => `<p class="report-alert-item"><i data-lucide="alert-circle"></i>${safe(t)}</p>`).join('');
    $('reports-export').onclick = () => {
      const JsPDF = window.jspdf?.jsPDF;
      if (typeof JsPDF !== 'function') {
        alert('PDF export is unavailable. Check your connection and reload the report.');
        return;
      }

      const doc = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      if (typeof doc.autoTable !== 'function') {
        alert('The PDF table formatter did not load. Check your connection and reload the report.');
        return;
      }

      const generatedAt = new Date();
      const reportDate = [
        generatedAt.getFullYear(),
        String(generatedAt.getMonth() + 1).padStart(2, '0'),
        String(generatedAt.getDate()).padStart(2, '0')
      ].join('-');
      const generatedAtText = generatedAt.toLocaleString();
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 14;
      const drawPageChrome = () => {
        doc.setFillColor(31, 41, 55);
        doc.rect(0, 0, pageWidth, 29, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(13);
        doc.setTextColor(255, 255, 255);
        doc.text('MCFT  |  DAILY WORKFORCE REPORT', margin, 12);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.text(`Reporting date: ${reportDate}`, margin, 20);
        doc.text(`Generated: ${generatedAtText}`, pageWidth - margin, 20, { align: 'right' });

        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.25);
        doc.line(margin, pageHeight - 14, pageWidth - margin, pageHeight - 14);
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text('Internal workforce report', margin, pageHeight - 8);
        doc.text(`Page ${doc.internal.getNumberOfPages()}`, pageWidth - margin, pageHeight - 8, { align: 'right' });
      };
      doc.setProperties({
        title: `MCFT Daily Workforce Report - ${reportDate}`,
        subject: 'Workforce readiness and certification compliance',
        author: 'MCFT Workforce System'
      });
      drawPageChrome();

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(31, 41, 55);
      doc.text('Executive Summary', margin, 39);
      const summaryMetrics = [
        ['Active employees', data.active.length],
        ['Follow-up needed', data.withoutCerts.length],
        ['Expiring within 30 days', data.expiring.length],
        ['Expired certifications', data.expired.length],
        ['Pending verification', data.pending.length],
        ['Skills / programs', `${data.skills.length} / ${data.programs.length}`]
      ];
      const cardGap = 4;
      const cardWidth = (pageWidth - margin * 2 - cardGap * 2) / 3;
      const cardHeight = 24;
      summaryMetrics.forEach(([label, value], index) => {
        const x = margin + (index % 3) * (cardWidth + cardGap);
        const y = 44 + Math.floor(index / 3) * (cardHeight + cardGap);
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(x, y, cardWidth, cardHeight, 2, 2, 'FD');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.text(doc.splitTextToSize(label, cardWidth - 8), x + 4, y + 7);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(14);
        doc.setTextColor(31, 41, 55);
        doc.text(String(value), x + 4, y + 20);
      });

      let cursorY = 103;
      const addSection = (title, headers, rows, columnStyles) => {
        if (cursorY > pageHeight - 58) {
          doc.addPage();
          drawPageChrome();
          cursorY = 38;
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(31, 41, 55);
        doc.text(title, margin, cursorY);
        doc.autoTable({
          head: [headers],
          body: rows.length
            ? rows
            : [[{ content: 'No records for this section.', colSpan: headers.length, styles: { halign: 'center', textColor: [100, 116, 139] } }]],
          startY: cursorY + 3,
          margin: { left: margin, right: margin, top: 34, bottom: 20 },
          styles: {
            font: 'helvetica',
            fontSize: 8,
            cellPadding: 2.5,
            textColor: [51, 65, 85],
            lineColor: [226, 232, 240],
            lineWidth: 0.15,
            overflow: 'linebreak'
          },
          headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontStyle: 'bold' },
          alternateRowStyles: { fillColor: [248, 250, 252] },
          columnStyles: columnStyles || {},
          rowPageBreak: 'avoid',
          didDrawPage: drawPageChrome
        });
        cursorY = doc.lastAutoTable.finalY + 9;
      };

      const sortedDepartments = [...data.departmentRows].sort((a, b) => a.name.localeCompare(b.name));
      const sortedFollowUps = [...data.withoutCerts].sort((a, b) =>
        String(a.department || '').localeCompare(String(b.department || '')) ||
        String(a.full_name || '').localeCompare(String(b.full_name || ''))
      );
      const statePriority = { Expired: 0, Expiring: 1, 'Pending verification': 2 };
      const sortedExceptions = [...exceptionRows].sort((a, b) =>
        statePriority[a.state] - statePriority[b.state] ||
        String(a.c.expires_on || '').localeCompare(String(b.c.expires_on || ''))
      );
      addSection(
        'Certification Coverage by Department',
        ['Department', 'Active Employees', 'Certified', 'Coverage'],
        sortedDepartments.map(d => [d.name, d.employees, d.certified, `${d.coverage}%`]),
        { 0: { cellWidth: 75 }, 3: { cellWidth: 30 } }
      );
      const selectedDateCertifications = getDateExpiringCertifications().sort((a, b) => {
        const employeeA = employeeById.get(a.employee_id) || {};
        const employeeB = employeeById.get(b.employee_id) || {};
        return String(employeeA.full_name || '').localeCompare(String(employeeB.full_name || '')) ||
          String(a.name || a.training_program || '').localeCompare(String(b.name || b.training_program || ''));
      });
      addSection(
        `Certifications Expiring on ${formatSelectedDate(expirationDateInput.value)}`,
        ['Employee No.', 'Employee', 'Department', 'Certificate', 'Issuer', 'Expiration', 'Verification'],
        selectedDateCertifications.map(certification => {
          const employee = employeeById.get(certification.employee_id) || {};
          return [
            employee.employee_no || '-',
            employee.full_name || 'Unknown employee',
            employee.department || 'Unassigned',
            certification.name || certification.training_program || 'Certification',
            certification.issuer || '-',
            certification.expires_on || '-',
            certification.verified === true ? 'Verified' : 'Pending'
          ];
        }),
        { 0: { cellWidth: 22 }, 5: { cellWidth: 22 }, 6: { cellWidth: 23 } }
      );
      addSection(
        'Employees Requiring Certification Follow-up',
        ['Employee No.', 'Employee', 'Department', 'Position', 'Status'],
        sortedFollowUps.map(e => [e.employee_no || '-', e.full_name || '-', e.department || '-', e.position || '-', e.status || '-']),
        { 0: { cellWidth: 27 }, 4: { cellWidth: 22 } }
      );
      addSection(
        'Certification Exceptions',
        ['Employee No.', 'Employee', 'Department', 'Certificate', 'Issuer', 'Expiration', 'Validity', 'Verification'],
        sortedExceptions.map(({ c, state }) => {
          const employee = employeeById.get(c.employee_id) || {};
          return [
            employee.employee_no || '-',
            employee.full_name || 'Unknown employee',
            employee.department || '-',
            c.name || c.training_program || 'Certification',
            c.issuer || '-',
            c.expires_on || 'No expiry',
            state,
            c.verified === true ? 'Verified' : 'Pending'
          ];
        }),
        { 0: { cellWidth: 20 }, 5: { cellWidth: 22 }, 6: { cellWidth: 20 }, 7: { cellWidth: 23 } }
      );
      addSection('Manager Alerts', ['Alert'], managerAlerts.map(alert => [alert]));
      doc.save(`mcft-daily-report-${reportDate}.pdf`);
    };
    if (window.lucide) lucide.createIcons();
    if (reportLoadStatus) reportLoadStatus.hidden = true;
  }
})().catch(error => {
  console.error('Page initialization failed:', error);
  const reportLoadStatus = document.getElementById('reports-load-status');
  if (reportLoadStatus) reportLoadStatus.hidden = true;
  const reportError = document.getElementById('reports-load-error');
  if (reportError) {
    reportError.textContent = `Manager reports could not load: ${error.message || 'Unexpected error.'}`;
    reportError.hidden = false;
  }
});
