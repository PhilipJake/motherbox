(() => {
  const LIVE_DATA_REFRESH_INTERVAL_MS = 15000;
  const SERVICES_REFRESH_INTERVAL_MS = 15000;
  const SYS_READY_SCAN_DURATION_MS = 1800;
  const config = window.MOTHERBOX_CONFIG || {};
  const sysReadyLabel = document.querySelector('.rail-bottom span');
  const navigationRail = document.querySelector('.rail');
  const navigationToggle = document.getElementById('rail-toggle');
  const authForm = document.getElementById('auth-form');
  const bridgeFrame = document.getElementById('sheets-bridge');
  const pendingRequests = new Map();
  let requestNumber = 0;
  let bridgeWindow;
  let bridgeReady;
  let markBridgeReady;

  function syncSysReadyScan() {
    if (!sysReadyLabel) return;
    const phase = Date.now() % SYS_READY_SCAN_DURATION_MS;
    sysReadyLabel.style.setProperty('--sys-ready-animation-delay', '-' + phase + 'ms');
  }

  syncSysReadyScan();
  if (navigationRail) navigationRail.addEventListener('pointerenter', syncSysReadyScan);
  if (navigationRail && navigationToggle) {
    const expanded = sessionStorage.getItem('motherbox-navigation-expanded') === 'true';
    navigationRail.classList.toggle('is-expanded', expanded);
    navigationToggle.setAttribute('aria-expanded', String(expanded));
    navigationToggle.setAttribute('aria-label', expanded ? 'Collapse navigation' : 'Expand navigation');
    navigationToggle.addEventListener('click', () => {
      syncSysReadyScan();
      const nextExpanded = !navigationRail.classList.contains('is-expanded');
      navigationRail.classList.toggle('is-expanded', nextExpanded);
      navigationToggle.setAttribute('aria-expanded', String(nextExpanded));
      navigationToggle.setAttribute('aria-label', nextExpanded ? 'Collapse navigation' : 'Expand navigation');
      sessionStorage.setItem('motherbox-navigation-expanded', String(nextExpanded));
    });
  }

  function isBridgeFrame(source) {
    const frames = [bridgeFrame.contentWindow];
    for (let index = 0; index < frames.length; index += 1) {
      const frame = frames[index];
      if (frame === source) return true;
      for (let child = 0; child < frame.frames.length; child += 1) {
        frames.push(frame.frames[child]);
      }
    }
    return false;
  }

  function callBackend(action, payload) {
    if (!bridgeReady) return Promise.reject(new Error('Google Sheets connection is not configured.'));

    return bridgeReady.then(() => new Promise((resolve, reject) => {
      requestNumber += 1;
      const id = String(requestNumber);
      const timeout = window.setTimeout(() => {
        pendingRequests.delete(id);
        reject(new Error('Google Sheets took too long to respond. Please try again.'));
      }, 30000);

      pendingRequests.set(id, { resolve, reject, timeout });
      bridgeWindow.postMessage({ id, action, payload }, '*');
    }));
  }

  function showLoginMessage(message, isError) {
    const feedback = document.getElementById('auth-feedback');
    if (!feedback) return;
    feedback.textContent = message;
    feedback.classList.toggle('is-error', Boolean(isError));
  }

  async function createLoginProof(password, salt, nonce, iterations) {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error('Secure sign-in requires a browser with Web Crypto support.');
    }

    const encoder = new TextEncoder();
    const passwordKey = await window.crypto.subtle.importKey(
      'raw',
      encoder.encode(password),
      'PBKDF2',
      false,
      ['deriveKey']
    );
    const proofKey = await window.crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: encoder.encode(salt),
        iterations: iterations,
        hash: 'SHA-256',
      },
      passwordKey,
      { name: 'HMAC', hash: 'SHA-256', length: 256 },
      false,
      ['sign']
    );
    const signature = await window.crypto.subtle.sign(
      'HMAC',
      proofKey,
      encoder.encode(nonce)
    );
    let binary = '';
    new Uint8Array(signature).forEach(byte => { binary += String.fromCharCode(byte); });
    return window.btoa(binary);
  }

  let currentMonthlyReport = null;
  let currentMonthlyReportPdf = null;

  function getReportMonthLabel(month) {
    const [year, monthNumber] = month.split('-').map(Number);
    return new Date(year, monthNumber - 1, 1).toLocaleDateString([], {
      month: 'long',
      year: 'numeric',
    });
  }

  let reportPdfJsLoadPromise = null;
  let reportLogoPromise = null;

  function loadReportPdfLibrary() {
    if (window.jspdf && window.jspdf.jsPDF &&
        window.jspdf.jsPDF.API.autoTable) {
      return Promise.resolve(window.jspdf.jsPDF);
    }
    if (!reportPdfJsLoadPromise) {
      reportPdfJsLoadPromise = [
        '../js/jspdf.umd.min.js',
        '../js/jspdf.plugin.autotable.min.js',
      ].reduce((promise, path) => promise.then(() => new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = new URL(path, document.baseURI).href;
        script.onload = resolve;
        script.onerror = () => reject(new Error('Could not load ' + path + '.'));
        document.head.append(script);
      })), Promise.resolve()).then(() => {
        const jsPDF = window.jspdf && window.jspdf.jsPDF;
        if (!jsPDF || !jsPDF.API.autoTable) {
          throw new Error('The PDF report library did not initialize.');
        }
        return jsPDF;
      }).catch(error => {
        reportPdfJsLoadPromise = null;
        throw error;
      });
    }
    return reportPdfJsLoadPromise;
  }

  function loadReportLogo() {
    if (!reportLogoPromise) {
      reportLogoPromise = new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = 256;
            canvas.height = 256;
            const context = canvas.getContext('2d');
            if (!context) throw new Error('Could not prepare the MotherBox logo for PDF export.');
            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/png'));
          } catch (error) {
            reject(error);
          }
        };
        image.onerror = () => reject(new Error('Could not load the MotherBox logo for PDF export.'));
        image.src = new URL('../assets/motherbox-icon.png', document.baseURI).href;
      }).catch(error => {
        reportLogoPromise = null;
        throw error;
      });
    }
    return reportLogoPromise;
  }

  function addReportPageFurniture(pdf, title, motherBoxLogo, margin, pageWidth, pageHeight) {
    const pageCount = pdf.getNumberOfPages();
    for (let page = 1; page <= pageCount; page += 1) {
      pdf.setPage(page);
      if (page > 1) {
        pdf.setFillColor(20, 37, 54);
        pdf.rect(0, 0, pageWidth, 20, 'F');
        pdf.addImage(motherBoxLogo, 'PNG', margin, 4, 11, 11);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(8);
        pdf.setTextColor(255, 255, 255);
        pdf.text('MOTHERBOX', margin + 14, 9);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(7);
        pdf.text(title, margin + 14, 15);
      }
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(6.5);
      pdf.setTextColor(105, 117, 128);
      pdf.text('MotherBox  |  ' + title, margin, pageHeight - 4);
      pdf.text('Page ' + page + ' of ' + pageCount, pageWidth - margin, pageHeight - 4, {
        align: 'right',
      });
    }
  }

  function buildMonthlyUnitReportPdf(jsPDF, report, motherBoxLogo) {
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 9;
    const monthLabel = getReportMonthLabel(report.month);
    const monthlyActivity = report.monthlyActivity || {};
    const currentSnapshot = report.currentSnapshot || {};
    const statusCounts = report.statusCounts || {};
    const technicianCounts = report.technicianCounts || {};

    pdf.setFillColor(20, 37, 54);
    pdf.rect(0, 0, pageWidth, 23, 'F');
    pdf.addImage(motherBoxLogo, 'PNG', margin, 4, 15, 15);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(15);
    pdf.setTextColor(255, 255, 255);
    pdf.text('MOTHERBOX', margin + 19, 10);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.text('Monthly Operations Report', margin + 19, 17);
    pdf.setFontSize(7);
    pdf.text('Generated ' + new Date(report.generatedAt).toLocaleString(),
      pageWidth - margin, 10, { align: 'right' });

    pdf.setTextColor(45, 59, 71);
    pdf.setFontSize(7);
    pdf.text('REPORTING PERIOD  ' + monthLabel, margin, 30);
    pdf.text('PREPARED BY  ' + (report.generatedBy || 'MotherBox Administrator'),
      pageWidth / 2, 30);

    const metrics = [
      ['UNITS REGISTERED', String(monthlyActivity.unitsRegistered || 0)],
      ['TECHNICAL TRANSFERS', String(monthlyActivity.technicalTransfers || report.totalUnits || 0)],
      ['TECHNICAL COMPLETIONS', String(monthlyActivity.technicalCompletions || 0)],
      ['BRANCH HANDOFFS', String(monthlyActivity.branchTransfers || 0)],
      ['CUSTOMER RELEASES', String(monthlyActivity.customerReleases || 0)],
      ['UNITS REPLACED', String(monthlyActivity.replacements || 0)],
      ['REPAIR UPDATES', String(monthlyActivity.repairUpdates || 0)],
      ['FOLLOW-UPS COMPLETED', String(monthlyActivity.followUpsCompleted || 0)],
      ['OPEN / >30 DAYS', (currentSnapshot.openUnits || 0) + ' / ' +
        (currentSnapshot.agedOpenUnits || 0)],
      ['OVERDUE FOLLOW-UPS', String(currentSnapshot.overdueFollowUps || 0)],
    ];
    const gap = 3;
    const columns = 5;
    const cardWidth = (pageWidth - margin * 2 - gap * (columns - 1)) / columns;
    metrics.forEach((metric, index) => {
      const row = Math.floor(index / columns);
      const column = index % columns;
      const x = margin + column * (cardWidth + gap);
      const y = 36 + row * 19;
      pdf.setFillColor(238, 244, 246);
      pdf.roundedRect(x, y, cardWidth, 16, 1.5, 1.5, 'F');
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(6);
      pdf.setTextColor(28, 120, 128);
      pdf.text(metric[0], x + 3, y + 6);
      pdf.setFontSize(9);
      pdf.setTextColor(20, 37, 54);
      pdf.text(metric[1], x + 3, y + 12);
    });

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(5.5);
    pdf.setTextColor(90, 104, 115);
    pdf.text(
      'Activity figures use recorded events; backlog and overdue counts are live at generation, not historical month-end. Aging is based on date received.',
      margin,
      75
    );
    const addNarrativeSection = (heading, text, y) => {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8);
      pdf.setTextColor(20, 37, 54);
      pdf.text(heading, margin, y);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7);
      pdf.setTextColor(45, 59, 71);
      const lines = pdf.splitTextToSize(text, pageWidth - margin * 2);
      pdf.text(lines, margin, y + 4, { lineHeightFactor: 1.15 });
      return y + 4 + lines.length * 3.2 + 3;
    };
    const activityEvents = (report.unitActivities || []).length;
    let sectionY = addNarrativeSection(
      'EXECUTIVE SUMMARY',
      'During ' + monthLabel + ', MotherBox recorded ' +
        (monthlyActivity.unitsRegistered || 0) + ' unit(s) registered, ' +
        (monthlyActivity.technicalTransfers || report.totalUnits || 0) +
        ' technical transfer(s), and ' + (monthlyActivity.unitsWithActivity || 0) +
        ' unit(s) with logged activity. The period also included ' +
        (monthlyActivity.technicalCompletions || 0) + ' technical completion(s), ' +
        (monthlyActivity.branchTransfers || 0) + ' branch handoff(s), ' +
        (monthlyActivity.customerReleases || 0) + ' customer release(s), ' +
        (monthlyActivity.replacements || 0) + ' replacement(s), ' +
        (monthlyActivity.repairUpdates || 0) + ' repair update(s), and ' +
        (monthlyActivity.followUpsCompleted || 0) + ' completed follow-up(s).',
      82
    );
    sectionY = addNarrativeSection(
      'KEY HIGHLIGHTS',
      activityEvents
        ? activityEvents + ' unit event(s) were logged across the reporting period. ' +
          'The activity timeline can include units first registered or transferred in an earlier month; ' +
          'the technical-intake table is limited to transfers recorded during ' + monthLabel + '.'
        : 'No unit activity events were recorded during ' + monthLabel + '. ' +
          'The technical-intake table below separately shows any units transferred to technical service during the period.',
      sectionY
    );
    sectionY = addNarrativeSection(
      'CURRENT WORKLOAD INTERPRETATION',
      'At report generation, ' + (currentSnapshot.openUnits || 0) +
        ' unit(s) remain open, including ' + (currentSnapshot.agedOpenUnits || 0) +
        ' open more than 30 days; ' + (currentSnapshot.overdueFollowUps || 0) +
        ' follow-up(s) are overdue. These are current workload measures, not a historical month-end snapshot.',
      sectionY
    );
    const managementActions = [];
    if (Number(currentSnapshot.overdueFollowUps || 0) > 0) {
      managementActions.push('resolve ' + currentSnapshot.overdueFollowUps + ' overdue follow-up(s)');
    }
    if (Number(currentSnapshot.agedOpenUnits || 0) > 0) {
      managementActions.push('review ' + currentSnapshot.agedOpenUnits + ' aged open unit(s)');
    }
    const managementConclusion = managementActions.length
      ? 'Management should ' + managementActions.join(' and ') +
        ', then reconcile the Activity Log against current unit statuses before finalizing period results.'
      : 'No aged open units or overdue follow-ups are present in the current snapshot. ' +
        'Management should reconcile the Activity Log against current unit statuses before finalizing period results.';
    sectionY = addNarrativeSection(
      'MANAGEMENT CONCLUSION',
      (monthlyActivity.technicalCompletions || 0) + ' technical completion(s) and ' +
        (monthlyActivity.customerReleases || 0) + ' customer release(s) were recorded for ' +
        monthLabel + '. ' + managementConclusion,
      sectionY
    );
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(20, 37, 54);
    pdf.text('CURRENT STATUS & ASSIGNMENTS / MONTHLY TECHNICAL INTAKE', margin, sectionY);
    const statusRows = Object.keys(statusCounts).sort().map(status => [
      status,
      String(statusCounts[status]),
    ]);
    if (!statusRows.length) statusRows.push(['No units recorded', '0']);
    statusRows.push(['Total units', String(report.totalUnits || 0)]);
    const technicianRows = Object.keys(technicianCounts).sort().map(technician => [
      technician,
      String(technicianCounts[technician]),
    ]);
    if (!technicianRows.length) technicianRows.push(['No assignments recorded', '0']);
    technicianRows.push(['Total units', String(report.totalUnits || 0)]);
    const summaryRows = Array.from({
      length: Math.max(statusRows.length, technicianRows.length),
    }, (_, index) => [
      ...(statusRows[index] || ['', '']),
      ...(technicianRows[index] || ['', '']),
    ]);
    pdf.autoTable({
      startY: sectionY + 2,
      head: [['Current status', 'Units', 'Technician', 'Units assigned']],
      body: summaryRows,
      margin: { left: margin, right: margin, top: 25, bottom: 14 },
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7,
        cellPadding: 1.5,
        textColor: [35, 49, 61],
      },
      headStyles: { fillColor: [28, 120, 128], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [244, 247, 248] },
      columnStyles: {
        0: { cellWidth: 78 },
        1: { halign: 'right', cellWidth: 20 },
        2: { cellWidth: 'auto' },
        3: { halign: 'right', cellWidth: 32 },
      },
    });

    sectionY = pdf.lastAutoTable.finalY + 7;
    if (sectionY + 25 > pageHeight - 14) {
      pdf.addPage();
      sectionY = 28;
    }
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(20, 37, 54);
    pdf.text('TECHNICAL INTAKE DETAILS', margin, sectionY);
    const detailRows = (report.records || []).map(record => [
      record.code || '',
      record.transferredDate || '',
      record.clientName || '',
      record.unit || '',
      record.branch || '',
      record.concern || '',
      record.technician || 'Unassigned',
      [record.lastFollowUpCompletedAt, record.lastFollowUpCompletedBy]
        .filter(Boolean).join(' / '),
      record.status || '',
    ]);
    pdf.autoTable({
      startY: sectionY + 2,
      head: [[
        'Code', 'Transferred to Technical', 'Client', 'Unit', 'Branch',
        'Reported issue', 'Technician', 'Last follow-up', 'Current status',
      ]],
      body: detailRows.length
        ? detailRows
        : [['', '', 'No units recorded', '', '', '', '', '', '']],
      margin: { left: margin, right: margin, top: 25, bottom: 14 },
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 6.5,
        cellPadding: 1.2,
        overflow: 'linebreak',
        textColor: [35, 49, 61],
        valign: 'top',
      },
      headStyles: { fillColor: [20, 37, 54], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [244, 247, 248] },
      columnStyles: {
        0: { cellWidth: 25, overflow: 'ellipsize' },
        1: { cellWidth: 25 },
        2: { cellWidth: 32 },
        3: { cellWidth: 30 },
        4: { cellWidth: 22 },
        5: { cellWidth: 48 },
        6: { cellWidth: 31 },
        7: { cellWidth: 35 },
        8: { cellWidth: 'auto' },
      },
    });

    let activityY = pdf.lastAutoTable.finalY + 7;
    if (activityY + 25 > pageHeight - 14) {
      pdf.addPage();
      activityY = 28;
    }
    const unitActivities = report.unitActivities || [];
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(20, 37, 54);
    pdf.text('UNIT ACTIVITY DURING PERIOD  /  ' + unitActivities.length + ' EVENTS', margin, activityY);
    pdf.autoTable({
      startY: activityY + 2,
      head: [['Date', 'Code', 'Unit', 'Client', 'Activity', 'User', 'Details']],
      body: unitActivities.length
        ? unitActivities.map(activity => [
          activity.timestamp || '',
          activity.code || '',
          activity.unit || '',
          activity.clientName || '',
          activity.action || '',
          activity.user || '',
          String(activity.details || '').replace(/\s*→\s*/g, ' to '),
        ])
        : [['', '', '', '', 'No unit activity logged', '', '']],
      margin: { left: margin, right: margin, top: 25, bottom: 14 },
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 6.5,
        cellPadding: 1.2,
        overflow: 'linebreak',
        textColor: [35, 49, 61],
        valign: 'top',
      },
      headStyles: { fillColor: [20, 37, 54], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [244, 247, 248] },
      columnStyles: {
        0: { cellWidth: 29 },
        1: { cellWidth: 23, overflow: 'ellipsize' },
        2: { cellWidth: 28 },
        3: { cellWidth: 34 },
        4: { cellWidth: 42 },
        5: { cellWidth: 28 },
        6: { cellWidth: 'auto' },
      },
    });

    addReportPageFurniture(
      pdf,
      'Monthly Operations Report  |  ' + monthLabel,
      motherBoxLogo,
      margin,
      pageWidth,
      pageHeight
    );
    return pdf;
  }

  function setReportStatus(message, isError) {
    const status = document.getElementById('report-status');
    if (!status) return;
    status.textContent = message;
    status.classList.toggle('is-error', Boolean(isError));
  }

  function renderMonthlyReport(report) {
    currentMonthlyReport = report;
    const title = document.getElementById('monthly-report-title');
    if (title) title.textContent =
      'Monthly operations report — ' + getReportMonthLabel(report.month);
    const summary = document.getElementById('report-summary');
    const tableBody = document.getElementById('report-table-body');
    const activityTableBody = document.getElementById('report-activity-table-body');
    if (!summary || !tableBody || !activityTableBody) return;

    summary.replaceChildren();
    tableBody.replaceChildren();
    activityTableBody.replaceChildren();
    const monthlyActivity = report.monthlyActivity || {};
    const currentSnapshot = report.currentSnapshot || {};
    const cards = [
      ['Units registered', monthlyActivity.unitsRegistered || 0],
      ['Technical transfers', monthlyActivity.technicalTransfers || report.totalUnits],
      ['Technical completions', monthlyActivity.technicalCompletions || 0],
      ['Branch handoffs', monthlyActivity.branchTransfers || 0],
      ['Customer releases', monthlyActivity.customerReleases || 0],
      ['Replacements', monthlyActivity.replacements || 0],
      ['Repair updates', monthlyActivity.repairUpdates || 0],
      ['Follow-ups completed', monthlyActivity.followUpsCompleted || 0],
      ['Open units / over 30 days',
        (currentSnapshot.openUnits || 0) + ' / ' + (currentSnapshot.agedOpenUnits || 0)],
      ['Overdue follow-ups', currentSnapshot.overdueFollowUps || 0],
    ];
    cards.forEach(([label, value]) => {
      const item = document.createElement('div');
      item.className = 'report-summary-item';
      const valueElement = document.createElement('div');
      valueElement.className = 'report-summary-value';
      valueElement.textContent = String(value);
      const labelElement = document.createElement('div');
      labelElement.className = 'report-summary-label';
      labelElement.textContent = label.toUpperCase();
      item.append(valueElement, labelElement);
      summary.append(item);
    });

    (report.records || []).forEach(record => {
      const row = document.createElement('tr');
      [record.code, record.clientName, record.unit, record.concern, record.branch,
        record.transferredDate, record.technician || 'Unassigned',
        [record.lastFollowUpCompletedAt, record.lastFollowUpCompletedBy]
          .filter(Boolean).join(' / '),
        record.status].forEach(value => {
        const cell = document.createElement('td');
        cell.textContent = value || '—';
        row.append(cell);
      });
      tableBody.append(row);
    });
    (report.unitActivities || []).forEach(activity => {
      const row = document.createElement('tr');
      [
        activity.timestamp,
        activity.code,
        activity.unit,
        activity.clientName,
        activity.action,
        activity.user,
        activity.details,
      ].forEach(value => {
        const cell = document.createElement('td');
        cell.textContent = value || '—';
        row.append(cell);
      });
      activityTableBody.append(row);
    });
    document.getElementById('report-results').hidden = false;
    setReportStatus(
      getReportMonthLabel(report.month) + ' report generated. ' +
      report.totalUnits + ' technical transfer(s); ' +
      (monthlyActivity.unitsWithActivity || 0) + ' unit(s) with recorded activity.',
      false
    );
  }

  async function generateMonthlyReport() {
    const monthInput = document.getElementById('report-month');
    if (!monthInput || !monthInput.value) {
      setReportStatus('Choose a report month first.', true);
      return;
    }
    const button = document.getElementById('generate-report');
    const downloadButton = document.getElementById('print-report');
    button.disabled = true;
    downloadButton.disabled = true;
    currentMonthlyReportPdf = null;
    setReportStatus('Generating report…', false);
    try {
      const report = await callBackend('monthlyReport', { token, month: monthInput.value });
      renderMonthlyReport(report);
      setReportStatus('Preparing monthly unit PDF…', false);
      const [jsPDF, logo] = await Promise.all([
        loadReportPdfLibrary(),
        loadReportLogo(),
      ]);
      currentMonthlyReportPdf = buildMonthlyUnitReportPdf(jsPDF, report, logo);
      downloadButton.disabled = false;
      setReportStatus(
        getReportMonthLabel(report.month) + ' monthly unit report is ready to download.',
        false
      );
    } catch (error) {
      currentMonthlyReportPdf = null;
      downloadButton.disabled = true;
      setReportStatus(error.message, true);
    } finally {
      button.disabled = false;
    }
  }

  function exportMonthlyUnitReportPdf() {
    if (!currentMonthlyReport || !currentMonthlyReportPdf) return;
    const button = document.getElementById('print-report');
    if (button.disabled) return;
    button.disabled = true;
    try {
      currentMonthlyReportPdf.save(
        'motherbox-monthly-operations-report-' + currentMonthlyReport.month + '.pdf'
      );
      setReportStatus(
        getReportMonthLabel(currentMonthlyReport.month) + ' PDF exported.',
        false
      );
    } catch (error) {
      setReportStatus('PDF EXPORT FAILED / ' + error.message, true);
    } finally {
      button.disabled = false;
    }
  }

  let progressReportFiles = null;
  let accomplishmentReportFile = null;
  let progressPdfJsPromise = null;
  let progressPdfDocument = null;
  let progressPdfLoadingTask = null;
  let progressPdfLoadPromise = null;
  let progressPdfRenderTask = null;
  let progressPdfLoadVersion = 0;
  let progressPdfRenderVersion = 0;
  let progressPdfPageNumber = 1;
  let progressPdfZoom = 1;
  let progressPdfFitScale = 1;

  function base64ToBytes(base64) {
    const binary = window.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  }

  function base64ToBlob(base64, mimeType) {
    return new Blob([base64ToBytes(base64)], { type: mimeType });
  }

  function downloadBase64File(base64, filename, mimeType) {
    const url = URL.createObjectURL(base64ToBlob(base64, mimeType));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function loadProgressPdfLibrary() {
    if (!progressPdfJsPromise) {
      const libraryUrl = new URL('../js/pdfjs/pdf.min.mjs', document.baseURI).href;
      const workerUrl = new URL('../js/pdfjs/pdf.worker.min.mjs', document.baseURI).href;
      progressPdfJsPromise = import(libraryUrl).then(pdfjsLib => {
        pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
        return pdfjsLib;
      }).catch(error => {
        progressPdfJsPromise = null;
        throw error;
      });
    }
    return progressPdfJsPromise;
  }

  function destroyProgressPdfLoadingTask(loadingTask) {
    loadingTask.destroy().catch(error => {
      console.error('Could not release the PDF preview worker.', error);
    });
  }

  async function loadProgressPdfDocument(reportFiles) {
    if (progressPdfDocument) return progressPdfDocument;
    if (progressPdfLoadPromise) return progressPdfLoadPromise;
    const loadVersion = progressPdfLoadVersion;
    const loadPromise = (async () => {
      const pdfjsLib = await loadProgressPdfLibrary();
      const loadingTask = pdfjsLib.getDocument({
        data: base64ToBytes(reportFiles.pdfBase64),
      });
      progressPdfLoadingTask = loadingTask;
      let documentProxy;
      try {
        documentProxy = await loadingTask.promise;
      } catch (error) {
        if (loadVersion === progressPdfLoadVersion &&
            progressPdfLoadingTask === loadingTask) {
          progressPdfLoadingTask = null;
          destroyProgressPdfLoadingTask(loadingTask);
        }
        throw error;
      }
      if (loadVersion !== progressPdfLoadVersion) {
        if (progressPdfLoadingTask === loadingTask) {
          progressPdfLoadingTask = null;
          destroyProgressPdfLoadingTask(loadingTask);
        }
        return null;
      }
      progressPdfDocument = documentProxy;
      return documentProxy;
    })();
    progressPdfLoadPromise = loadPromise;
    try {
      return await loadPromise;
    } finally {
      if (loadVersion === progressPdfLoadVersion && progressPdfLoadPromise === loadPromise) {
        progressPdfLoadPromise = null;
      }
      if (loadVersion === progressPdfLoadVersion && !progressPdfDocument) {
        progressPdfLoadingTask = null;
      }
    }
  }

  function stopProgressPdfRender() {
    progressPdfRenderVersion += 1;
    if (progressPdfRenderTask) {
      progressPdfRenderTask.cancel();
      progressPdfRenderTask = null;
    }
  }

  function resetProgressPdfViewer() {
    stopProgressPdfRender();
    progressPdfLoadVersion += 1;
    progressPdfLoadPromise = null;
    progressPdfDocument = null;
    if (progressPdfLoadingTask) {
      const oldLoadingTask = progressPdfLoadingTask;
      progressPdfLoadingTask = null;
      destroyProgressPdfLoadingTask(oldLoadingTask);
    }
    progressPdfPageNumber = 1;
    progressPdfZoom = 1;
    progressPdfFitScale = 1;
  }

  function clearProgressReportPreview() {
    const dialog = document.getElementById('progress-report-preview-dialog');
    if (dialog && dialog.open) dialog.close();
    resetProgressPdfViewer();
  }

  function updateProgressPdfControls() {
    const pageInput = document.getElementById('progress-pdf-page-number');
    const pageCount = document.getElementById('progress-pdf-page-count');
    const zoomLabel = document.getElementById('progress-pdf-zoom-label');
    const previousButton = document.getElementById('progress-pdf-previous');
    const nextButton = document.getElementById('progress-pdf-next');
    if (!progressPdfDocument) return;
    pageInput.value = String(progressPdfPageNumber);
    pageInput.max = String(progressPdfDocument.numPages);
    pageCount.textContent = String(progressPdfDocument.numPages);
    zoomLabel.textContent = progressPdfZoom === 1
      ? 'FIT'
      : Math.round(progressPdfZoom * 100) + '%';
    previousButton.disabled = progressPdfPageNumber <= 1;
    nextButton.disabled = progressPdfPageNumber >= progressPdfDocument.numPages;
  }

  async function renderProgressPdfPage() {
    if (!progressPdfDocument) return;
    const renderVersion = ++progressPdfRenderVersion;
    if (progressPdfRenderTask) {
      progressPdfRenderTask.cancel();
      progressPdfRenderTask = null;
    }
    const documentProxy = progressPdfDocument;
    const canvas = document.getElementById('progress-pdf-canvas');
    const stage = document.getElementById('progress-pdf-stage');
    const message = document.getElementById('progress-pdf-message');
    const page = await documentProxy.getPage(progressPdfPageNumber);
    if (renderVersion !== progressPdfRenderVersion) return;
    const unscaledViewport = page.getViewport({ scale: 1 });
    const availableWidth = Math.max(1, stage.clientWidth - 40);
    const availableHeight = Math.max(1, stage.clientHeight - 40);
    progressPdfFitScale = Math.min(
      1,
      availableWidth / unscaledViewport.width,
      availableHeight / unscaledViewport.height
    );
    const viewport = page.getViewport({
      scale: progressPdfFitScale * progressPdfZoom,
    });
    const outputScale = Math.min(window.devicePixelRatio || 1, 2);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Your browser could not create the PDF preview canvas.');
    canvas.width = Math.floor(viewport.width * outputScale);
    canvas.height = Math.floor(viewport.height * outputScale);
    canvas.style.width = viewport.width + 'px';
    canvas.style.height = viewport.height + 'px';
    context.setTransform(outputScale, 0, 0, outputScale, 0, 0);
    canvas.hidden = false;
    message.hidden = true;
    updateProgressPdfControls();
    const renderTask = page.render({ canvasContext: context, viewport: viewport });
    progressPdfRenderTask = renderTask;
    try {
      await renderTask.promise;
    } catch (error) {
      if (error.name !== 'RenderingCancelledException') throw error;
      return;
    } finally {
      if (progressPdfRenderTask === renderTask) progressPdfRenderTask = null;
    }
    if (renderVersion === progressPdfRenderVersion) {
      document.getElementById('progress-pdf-current-page').textContent =
        'Page ' + progressPdfPageNumber + ' of ' + progressPdfDocument.numPages;
    }
  }

  function showProgressPdfError(error) {
    const canvas = document.getElementById('progress-pdf-canvas');
    const message = document.getElementById('progress-pdf-message');
    canvas.hidden = true;
    message.textContent = 'PDF PREVIEW FAILED / ' + error.message;
    message.hidden = false;
  }

  function renderProgressPdfPageSafely() {
    renderProgressPdfPage().catch(showProgressPdfError);
  }

  function setProgressPdfPage(pageNumber) {
    if (!progressPdfDocument) return;
    const pageInput = document.getElementById('progress-pdf-page-number');
    const requestedPage = Number(pageNumber);
    if (!Number.isInteger(requestedPage)) {
      updateProgressPdfControls();
      return;
    }
    progressPdfPageNumber = Math.max(
      1,
      Math.min(progressPdfDocument.numPages, requestedPage)
    );
    updateProgressPdfControls();
    renderProgressPdfPageSafely();
    pageInput.value = String(progressPdfPageNumber);
  }

  function setProgressPdfZoom(zoom) {
    progressPdfZoom = Math.max(0.5, Math.min(2, zoom));
    updateProgressPdfControls();
    renderProgressPdfPageSafely();
  }

  async function openProgressReportPreview() {
    if (!progressReportFiles) return;
    const dialog = document.getElementById('progress-report-preview-dialog');
    const canvas = document.getElementById('progress-pdf-canvas');
    const message = document.getElementById('progress-pdf-message');
    const currentReport = progressReportFiles;
    canvas.hidden = true;
    message.hidden = false;
    message.textContent = 'Preparing your PDF preview…';
    if (!dialog.open) dialog.showModal();
    try {
      const documentProxy = await loadProgressPdfDocument(currentReport);
      if (!dialog.open || !documentProxy || currentReport !== progressReportFiles) return;
      updateProgressPdfControls();
      await renderProgressPdfPage();
    } catch (error) {
      if (currentReport !== progressReportFiles) return;
      releaseProgressReportPreview();
      showProgressPdfError(error);
    }
  }

  function releaseProgressReportPreview() {
    stopProgressPdfRender();
  }

  async function generateProgressReport() {
    const monthInput = document.getElementById('progress-report-month');
    const status = document.getElementById('progress-report-status');
    const actions = document.getElementById('progress-report-actions');
    const button = document.getElementById('generate-progress-report');
    if (!monthInput || !monthInput.value) {
      status.textContent = 'Choose a report month first.';
      status.classList.add('is-error');
      return;
    }
    button.disabled = true;
    progressReportFiles = null;
    clearProgressReportPreview();
    document.getElementById('progress-pdf-filename').textContent = 'Preparing PDF…';
    status.classList.remove('is-error');
    status.textContent = 'Generating PDF and DOCX files…';
    actions.hidden = true;
    try {
      const reportFiles = await callBackend('progressReport', {
        token,
        month: monthInput.value,
      });
      progressReportFiles = reportFiles;
      document.getElementById('progress-report-preview-title').textContent =
        progressReportFiles.monthLabel + ' progress report.';
      document.getElementById('progress-pdf-filename').textContent =
        progressReportFiles.pdfName;
      status.textContent =
        progressReportFiles.monthLabel + ' progress report is ready for ' +
        progressReportFiles.totalUnits + ' unit(s).';
      actions.hidden = false;
    } catch (error) {
      const errorMessage = error.message || 'The progress report could not be generated.';
      if (/Hindi maaaring gamitin ang serbisyo|Mga Dokumento|service (?:is )?unavailable.*documents/i.test(errorMessage)) {
        status.textContent = 'Google Docs is unavailable to the Apps Script account running this report. Confirm that the account can create Google Docs and, if it is a Workspace account, ask its administrator to enable Google Docs. You can also check Apps Script > Executions for the failing service call.';
      } else if (/Google Drive API is not enabled/i.test(errorMessage)) {
        status.textContent = errorMessage;
      } else if (/DocumentApp|DriveApp|UrlFetchApp|auth\/documents|authoriz|permission|pahintulot/i.test(errorMessage)) {
        status.textContent = 'Google Docs/Drive access is not authorized for the Apps Script account. In Apps Script, run authorizeProgressReportServices, approve the requested permissions, then redeploy the web app.';
      } else {
        status.textContent = errorMessage;
      }
      status.classList.add('is-error');
    } finally {
      button.disabled = false;
    }
  }

  async function generateAccomplishmentReport() {
    const monthInput = document.getElementById('accomplishment-report-month');
    const status = document.getElementById('accomplishment-report-status');
    const actions = document.getElementById('accomplishment-report-actions');
    const button = document.getElementById('generate-accomplishment-report');
    if (!monthInput || !monthInput.value) {
      status.textContent = 'Choose a report month first.';
      status.classList.add('is-error');
      return;
    }
    button.disabled = true;
    accomplishmentReportFile = null;
    status.classList.remove('is-error');
    status.textContent = 'Generating accomplishment PDF…';
    actions.hidden = true;
    try {
      const reportFile = await callBackend('accomplishmentReport', {
        token,
        month: monthInput.value,
      });
      accomplishmentReportFile = reportFile;
      status.textContent =
        reportFile.monthLabel + ' accomplishment report is ready for ' +
        reportFile.accomplishmentCount + ' achievement(s).';
      actions.hidden = false;
    } catch (error) {
      status.textContent = error.message || 'The accomplishment report could not be generated.';
      status.classList.add('is-error');
    } finally {
      button.disabled = false;
    }
  }

  function initializeMonthlyReport() {
    const monthInput = document.getElementById('report-month');
    if (!monthInput) return;
    const now = new Date();
    const previousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    monthInput.value =
      previousMonth.getFullYear() + '-' +
      String(previousMonth.getMonth() + 1).padStart(2, '0');
    document.getElementById('generate-report').addEventListener('click', generateMonthlyReport);
    document.getElementById('print-report').addEventListener('click', exportMonthlyUnitReportPdf);

    const progressMonthInput = document.getElementById('progress-report-month');
    if (progressMonthInput) progressMonthInput.value = monthInput.value;
    const accomplishmentMonthInput = document.getElementById('accomplishment-report-month');
    if (accomplishmentMonthInput) accomplishmentMonthInput.value = monthInput.value;
    document.getElementById('generate-accomplishment-report').addEventListener('click', generateAccomplishmentReport);
    document.getElementById('download-accomplishment-pdf').addEventListener('click', () => {
      if (!accomplishmentReportFile) return;
      downloadBase64File(
        accomplishmentReportFile.pdfBase64,
        accomplishmentReportFile.pdfName,
        'application/pdf'
      );
    });
    document.getElementById('generate-progress-report').addEventListener('click', generateProgressReport);
    document.getElementById('download-progress-pdf').addEventListener('click', () => {
      if (!progressReportFiles) return;
      downloadBase64File(
        progressReportFiles.pdfBase64,
        progressReportFiles.pdfName,
        'application/pdf'
      );
    });
    document.getElementById('download-progress-docx').addEventListener('click', () => {
      if (!progressReportFiles) return;
      downloadBase64File(
        progressReportFiles.docxBase64,
        progressReportFiles.docxName,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
    });
    document.getElementById('preview-progress-pdf').addEventListener('click', openProgressReportPreview);
    document.getElementById('close-progress-pdf-preview').addEventListener('click', () => {
      document.getElementById('progress-report-preview-dialog').close();
    });
    document.getElementById('close-progress-pdf-preview-secondary').addEventListener('click', () => {
      document.getElementById('progress-report-preview-dialog').close();
    });
    const progressReportPreviewDialog = document.getElementById('progress-report-preview-dialog');
    progressReportPreviewDialog.addEventListener('click', event => {
      if (event.target === progressReportPreviewDialog) progressReportPreviewDialog.close();
    });
    progressReportPreviewDialog.addEventListener('close', releaseProgressReportPreview);
    document.getElementById('progress-pdf-previous').addEventListener('click', () => {
      setProgressPdfPage(progressPdfPageNumber - 1);
    });
    document.getElementById('progress-pdf-next').addEventListener('click', () => {
      setProgressPdfPage(progressPdfPageNumber + 1);
    });
    document.getElementById('progress-pdf-page-number').addEventListener('change', event => {
      setProgressPdfPage(event.currentTarget.value);
    });
    document.getElementById('progress-pdf-zoom-out').addEventListener('click', () => {
      setProgressPdfZoom(progressPdfZoom - 0.1);
    });
    document.getElementById('progress-pdf-zoom-in').addEventListener('click', () => {
      setProgressPdfZoom(progressPdfZoom + 0.1);
    });
    document.getElementById('progress-pdf-fit-page').addEventListener('click', () => {
      setProgressPdfZoom(1);
    });
    document.getElementById('download-progress-preview-pdf').addEventListener('click', () => {
      if (!progressReportFiles) return;
      downloadBase64File(
        progressReportFiles.pdfBase64,
        progressReportFiles.pdfName,
        'application/pdf'
      );
    });
  }

  function renderDashboardActivities(activities) {
    const list = document.getElementById('activity-list');
    list.replaceChildren();
    if (!activities.length) {
      const empty = document.createElement('li');
      empty.className = 'activity-empty';
      empty.textContent = 'NO ACTIVITY RECORDED YET';
      list.append(empty);
      return;
    }

    const payoutEntries = new Map();
    const displayedActivities = [];
    activities.forEach(activity => {
      const isPayoutActivity = activity.action === 'Commission payout requested' ||
        activity.action === 'Commission payout released';
      if (!isPayoutActivity) {
        displayedActivities.push(activity);
        return;
      }
      const requestInDetails = String(activity.details || '').match(/Request ID:\s*([^;]+)/i);
      const requestId = requestInDetails
        ? requestInDetails[1].trim()
        : String(activity.code || '').trim();
      if (!requestId) {
        displayedActivities.push(activity);
        return;
      }
      const key = activity.action + '\u0000' + requestId;
      let group = payoutEntries.get(key);
      if (!group) {
        group = {
          activity: { ...activity, code: requestId, clientName: '', isCommissionPayout: true },
          count: 0,
          requestId: requestId,
        };
        payoutEntries.set(key, group);
        displayedActivities.push(group.activity);
      }
      group.count += 1;
    });
    payoutEntries.forEach(group => {
      if (group.count > 1) {
        group.activity.details =
          'Legacy per-client entries grouped / see Payout requests for technician breakdown';
      }
    });

    displayedActivities.forEach(activity => {
      const entry = document.createElement('li');
      entry.className = 'activity-entry';

      const content = document.createElement('div');
      const title = document.createElement('div');
      title.className = 'activity-entry-title';
      const action = document.createElement('span');
      action.textContent = activity.action;
      title.append(action);
      if (activity.code) {
        const code = document.createElement('span');
        code.className = 'activity-entry-code';
        code.textContent = (activity.isCommissionPayout ? 'REQUEST / ' : 'CODE / ') +
          activity.code;
        title.append(code);
      }

      const detail = document.createElement('div');
      detail.className = 'activity-entry-detail';
      detail.textContent = [activity.clientName, activity.details].filter(Boolean).join(' / ');
      const user = document.createElement('div');
      user.className = 'activity-entry-user';
      user.textContent = 'BY / ' + (activity.displayName || activity.username || 'UNKNOWN');
      content.append(title, detail, user);

      const time = document.createElement('time');
      time.className = 'activity-entry-time';
      const timestamp = new Date(activity.timestamp);
      time.textContent = Number.isNaN(timestamp.getTime())
        ? activity.timestamp
        : timestamp.toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
      if (!Number.isNaN(timestamp.getTime())) time.dateTime = timestamp.toISOString();

      entry.append(content, time);
      list.append(entry);
    });
  }

  function updateDashboard(data) {
    if (!document.querySelector('.connection-state')) return;
    const metrics = document.querySelectorAll('.metric-number');
    const feet = document.querySelectorAll('.metric-foot');
    document.getElementById('active-repairs-count').textContent = String(data.activeRepairs);
    document.getElementById('ready-for-release-count').textContent = String(data.readyForRelease);
    metrics.forEach(metric => metric.classList.remove('pending'));
    feet[0].textContent = 'OPEN REPAIR RECORDS';
    feet[1].textContent = 'AWAITING BRANCH TRANSFER';

    document.getElementById('pull-outs-count').textContent = String(data.pullOuts);
    document.getElementById('at-branch-count').textContent = String(data.atBranch);
    document.getElementById('released-count').textContent = String(data.released);
    document.getElementById('warehouse-count').textContent = String(data.warehouse);
    document.getElementById('warehouse-foot').textContent = 'CURRENTLY MARKED WAREHOUSE';
    document.getElementById('pull-outs-foot').textContent =
      'PULL-OUT / PULLED-OUT RECORDS';
    document.getElementById('at-branch-foot').textContent =
      'AWAITING CUSTOMER RELEASE';
    document.getElementById('released-foot').textContent =
      'HANDED TO CUSTOMER';
    document.getElementById('overdue-follow-ups-count').textContent =
      String(data.overdueFollowUps || 0);
    document.getElementById('overdue-follow-ups-foot').textContent =
      (data.overdueFollowUps || 0) === 1
        ? '1 ACTION NEEDS ATTENTION'
        : (data.overdueFollowUps || 0) + ' ACTIONS NEED ATTENTION';
    document.getElementById('pull-outs-count').classList.remove('pending');
    document.getElementById('at-branch-count').classList.remove('pending');
    document.getElementById('released-count').classList.remove('pending');
    document.getElementById('warehouse-count').classList.remove('pending');
    document.getElementById('overdue-follow-ups-count').classList.remove('pending');
    renderDashboardActivities(data.activities || []);

    document.querySelector('.connection-state').lastChild.textContent =
      ' CONNECTED / ' + data.username;
    document.querySelector('.connection-copy').textContent =
      'Dashboard counts are synced from the private Google Sheets database.';
    document.querySelector('.endpoint').textContent =
      'DATABASE  / /  ' + data.totalRepairs + ' REPAIR RECORDS';
    document.getElementById('account-name').textContent = data.username;
    document.querySelector('.shell').hidden = false;
  }

  function updateLastDataSync(value) {
    const element = document.getElementById('last-data-sync');
    const timestamp = new Date(value);
    if (Number.isNaN(timestamp.getTime())) {
      element.textContent = '—';
      element.removeAttribute('datetime');
      element.classList.add('pending');
      return;
    }
    element.textContent = timestamp.toLocaleString([], {
      dateStyle: 'short',
      timeStyle: 'short',
    });
    element.dateTime = timestamp.toISOString();
    element.classList.remove('pending');
  }

  function showDashboardError(message) {
    const connectionState = document.querySelector('.connection-state');
    const connectionCopy = document.querySelector('.connection-copy');
    if (!connectionState || !connectionCopy) return;
    connectionState.lastChild.textContent = ' CONNECTION ISSUE';
    connectionCopy.textContent = message;
    document.querySelector('.shell').hidden = false;
  }

  function redirectToLogin(sessionExpired) {
    sessionStorage.removeItem('motherbox-session');
    window.location.replace(sessionExpired ? 'login.html?session=expired' : 'login.html');
  }

  window.addEventListener('message', event => {
    if (event.data && event.data.type === 'motherbox-bridge-ready') {
      if (!isBridgeFrame(event.source)) return;
      bridgeWindow = event.source;
      if (markBridgeReady) markBridgeReady();
      return;
    }

    if (event.source !== bridgeWindow) return;
    const response = event.data;
    if (!response || typeof response.id !== 'string') return;

    const request = pendingRequests.get(response.id);
    if (!request) return;
    window.clearTimeout(request.timeout);
    pendingRequests.delete(response.id);

    if (response.ok) request.resolve(response.result);
    else request.reject(new Error(response.error || 'The Google Sheets request failed.'));
  });

  if (bridgeFrame && config.appsScriptUrl) {
    bridgeReady = new Promise((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        reject(new Error('Google Sheets connection could not be loaded. Check the Apps Script web app URL and deployment access.'));
      }, 30000);
      markBridgeReady = () => {
        window.clearTimeout(timeout);
        resolve();
      };
      bridgeFrame.addEventListener('error', () => {
        window.clearTimeout(timeout);
        reject(new Error('Could not load the Google Sheets connection.'));
      }, { once: true });
      bridgeFrame.src = config.appsScriptUrl;
    });
  }

  if (authForm) {
    const loginButton = document.getElementById('login-button');
    if (sessionStorage.getItem('motherbox-password-was-in-url')) {
      sessionStorage.removeItem('motherbox-password-was-in-url');
      showLoginMessage(
        'The address bar was cleared. If you shared or saved that URL, change your password in the spreadsheet account setup.',
        true
      );
    }

    if (!config.appsScriptUrl) {
      showLoginMessage('Setup required: add the deployed Apps Script URL in the site configuration.', true);
      loginButton.disabled = true;
      return;
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get('session') === 'expired') {
      showLoginMessage('Your session expired. Sign in again.', true);
    }

    authForm.addEventListener('submit', async event => {
      event.preventDefault();
      loginButton.disabled = true;
      showLoginMessage('Signing in…', false);
      try {
        const username = authForm.elements.username.value;
        const password = authForm.elements.password.value;
        let result;
        try {
          const challenge = await callBackend('loginChallenge', { username });
          showLoginMessage('Verifying your password…', false);
          const proof = await createLoginProof(
            password,
            challenge.salt,
            challenge.nonce,
            challenge.iterations
          );
          result = await callBackend('loginVerify', {
            username,
            challengeId: challenge.challengeId,
            proof,
          });
        } catch (error) {
          if (!/^(?:Error:\s*)?Unsupported request\.?$/.test(error.message)) throw error;
          result = await callBackend('login', { username, password });
        }
        authForm.elements.password.value = '';
        sessionStorage.setItem('motherbox-session', result.token);
        window.location.assign('dashboard.html');
      } catch (error) {
        showLoginMessage(error.message, true);
      } finally {
        loginButton.disabled = false;
      }
    });
    return;
  }

  const token = sessionStorage.getItem('motherbox-session');
  if (!token) {
    redirectToLogin(false);
    return;
  }

  let pageRefreshTimer = 0;
  let pageVisibilityHandler = null;
  let renderedPath = window.location.pathname;
  let navigationRequestId = 0;
  const shellCache = new Map();

  function initializeAuthenticatedPage() {
  if (pageRefreshTimer) window.clearInterval(pageRefreshTimer);
  if (pageVisibilityHandler) {
    document.removeEventListener('visibilitychange', pageVisibilityHandler);
  }
  pageRefreshTimer = 0;
  pageVisibilityHandler = null;

  const shell = document.querySelector('.shell');
  shell.hidden = false;
  const unitsGrid = document.getElementById('units-grid');
  const signOutButton = document.getElementById('sign-out');
  if (signOutButton) {
    signOutButton.addEventListener('click', async () => {
      if (token) {
        try {
          await callBackend('logout', { token });
        } catch (error) {
          console.error('Could not end the server session:', error);
        }
      }
      sessionStorage.removeItem('motherbox-session');
      window.location.replace('../index.html');
    });
  }

  const serviceCardGrid = document.getElementById('service-card-grid');
  if (serviceCardGrid) {
    const servicesStatus = document.getElementById('services-status');
    const openServiceButton = document.getElementById('open-service-form');
    const serviceFormDialog = document.getElementById('service-form-dialog');
    const serviceConfirmDialog = document.getElementById('service-confirm-dialog');
    const serviceForm = document.getElementById('service-form');
    const serviceTechnicianField = document.getElementById('service-technician-field');
    const serviceTechnicianSelect = document.getElementById('service-technician');
    const serviceFormFeedback = document.getElementById('service-form-feedback');
    const serviceConfirmFeedback = document.getElementById('service-confirm-feedback');
    const serviceReviewDetails = document.getElementById('service-review-details');
    const confirmServiceButton = document.getElementById('confirm-service-save');
    const readyServiceDialog = document.getElementById('ready-service-dialog');
    const readyServiceForm = document.getElementById('ready-service-form');
    const readyServiceFeedback = document.getElementById('ready-service-feedback');
    const confirmReadyServiceButton = document.getElementById('confirm-ready-service');
    const releaseConfirmDialog = document.getElementById('release-confirm-dialog');
    const releaseConfirmFeedback = document.getElementById('release-confirm-feedback');
    const confirmReleaseButton = document.getElementById('confirm-release');
    const serviceSearch = document.getElementById('service-search');
    const serviceStatusFilter = document.getElementById('service-status-filter');
    const serviceTechnicianFilter = document.getElementById('service-technician-filter');
    const serviceDateFrom = document.getElementById('service-date-from');
    const serviceDateTo = document.getElementById('service-date-to');
    const exportServicesPdfButton = document.getElementById('export-services-pdf');
    const serviceExportStatus = document.getElementById('service-export-status');
    const requestCommissionPayoutButton = document.getElementById('request-commission-payout');
    const commissionRequestStatus = document.getElementById('commission-request-status');
    const commissionRequestDialog = document.getElementById('commission-request-dialog');
    const commissionRequestDialogFeedback = document.getElementById('commission-request-dialog-feedback');
    const confirmCommissionRequestButton = document.getElementById('confirm-commission-request');
    const commissionPayoutRequestsSection = document.getElementById('commission-payout-requests');
    const commissionPayoutRequestList = document.getElementById('commission-payout-request-list');
    const commissionPayoutReleaseDialog = document.getElementById('commission-payout-release-dialog');
    const commissionPdfDialog = document.getElementById('commission-pdf-dialog');
    const commissionPdfPreview = document.getElementById('commission-pdf-preview');
    const downloadCommissionPdfButton = document.getElementById('download-commission-pdf');
    let serviceContext = null;
    let serviceRefreshInProgress = false;
    let serviceRefreshTimer = 0;
    let lastServiceSnapshot = '';
    let pendingRelease = null;
    let pendingReady = null;
    let editingService = null;
    let visibleServices = [];
    let serviceExportInProgress = false;
    let commissionRequestInProgress = false;
    let commissionRequestFeedback = '';
    let pendingCommissionRequest = null;
    let pendingCommissionPayoutRelease = null;
    let commissionPayoutReleaseInProgress = false;
    let currentCommissionPayoutPdf = null;
    let currentCommissionPayoutPdfUrl = '';
    let currentCommissionPayoutPdfFilename = '';
    let commissionPayoutRequests = new Map();
    const selectedCommissionRows = new Set();
    openServiceButton.disabled = true;
    exportServicesPdfButton.disabled = true;

    document.getElementById('close-service-form').addEventListener('click', () => {
      serviceFormDialog.close();
    });
    document.getElementById('close-service-confirm').addEventListener('click', () => {
      serviceConfirmDialog.close();
    });
    serviceFormDialog.addEventListener('click', event => {
      if (event.target === serviceFormDialog) serviceFormDialog.close();
    });
    serviceConfirmDialog.addEventListener('click', event => {
      if (event.target === serviceConfirmDialog) serviceConfirmDialog.close();
    });
    const closeReadyServiceDialog = () => {
      if (confirmReadyServiceButton.disabled) return;
      readyServiceDialog.close();
    };
    document.getElementById('close-ready-service').addEventListener('click', closeReadyServiceDialog);
    document.getElementById('cancel-ready-service').addEventListener('click', closeReadyServiceDialog);
    readyServiceDialog.addEventListener('click', event => {
      if (event.target === readyServiceDialog) closeReadyServiceDialog();
    });
    readyServiceDialog.addEventListener('cancel', event => {
      if (confirmReadyServiceButton.disabled) event.preventDefault();
    });
    readyServiceDialog.addEventListener('close', () => {
      if (pendingReady) pendingReady.button.disabled = false;
      pendingReady = null;
      readyServiceFeedback.textContent = '';
    });
    const closeReleaseConfirmation = () => {
      pendingRelease = null;
      releaseConfirmFeedback.textContent = '';
      releaseConfirmDialog.close();
    };
    document.getElementById('close-release-confirm').addEventListener('click', closeReleaseConfirmation);
    document.getElementById('cancel-release-confirm').addEventListener('click', closeReleaseConfirmation);
    releaseConfirmDialog.addEventListener('click', event => {
      if (event.target === releaseConfirmDialog) closeReleaseConfirmation();
    });
    const closeCommissionRequestDialog = () => {
      if (commissionRequestInProgress) return;
      pendingCommissionRequest = null;
      commissionRequestDialog.close();
    };
    document.getElementById('close-commission-request')
      .addEventListener('click', closeCommissionRequestDialog);
    document.getElementById('cancel-commission-request')
      .addEventListener('click', closeCommissionRequestDialog);
    commissionRequestDialog.addEventListener('click', event => {
      if (event.target === commissionRequestDialog) closeCommissionRequestDialog();
    });
    commissionRequestDialog.addEventListener('cancel', event => {
      if (commissionRequestInProgress) event.preventDefault();
      else pendingCommissionRequest = null;
    });
    commissionRequestDialog.addEventListener('close', () => {
      if (!commissionRequestInProgress) pendingCommissionRequest = null;
      commissionRequestDialogFeedback.textContent = '';
    });
    openServiceButton.addEventListener('click', () => {
      if (!serviceContext || openServiceButton.disabled) return;
      serviceForm.reset();
      setServiceFormMode(null);
      serviceFormFeedback.textContent = '';
      serviceConfirmFeedback.textContent = '';
      if (serviceContext.role === 'admin') {
        serviceTechnicianSelect.value = serviceContext.username;
      }
      serviceFormDialog.showModal();
      serviceForm.elements.Code.focus();
    });
    function setServiceFormMode(service) {
      editingService = service;
      const editing = Boolean(service);
      const codeInput = serviceForm.elements.Code;
      const statusSelect = serviceForm.elements.Status;
      codeInput.readOnly = editing;
      statusSelect.disabled = true;
      statusSelect.value = editing ? service.status : 'In Repair';
      const editOnlyTechnicianOption = Array.from(serviceTechnicianSelect.options).find(option =>
        option.dataset.editOnlyTechnician
      );
      if (!editing && editOnlyTechnicianOption) editOnlyTechnicianOption.remove();
      const dynamicStatus = Array.from(statusSelect.options).find(option =>
        option.dataset.dynamicStatus
      );
      if (dynamicStatus && (!editing || dynamicStatus.value !== service.status)) {
        dynamicStatus.remove();
      }
      if (editing && !Array.from(statusSelect.options).some(option => option.value === service.status)) {
        const option = new Option(service.status, service.status);
        option.dataset.dynamicStatus = 'true';
        statusSelect.add(option);
      }
      statusSelect.value = editing ? service.status : 'In Repair';
      if (editing && serviceContext.role === 'admin') {
        const technicianUsername = service.technicianUsername || '';
        let technicianOption = Array.from(serviceTechnicianSelect.options).find(option =>
          option.value === technicianUsername
        );
        if (!technicianOption) {
          technicianOption = new Option(
            service.technician || technicianUsername || 'Unknown technician',
            technicianUsername
          );
          technicianOption.dataset.editOnlyTechnician = 'true';
          serviceTechnicianSelect.add(technicianOption);
        }
        serviceTechnicianSelect.value = technicianUsername;
      }
      const isAdmin = serviceContext.role === 'admin';
      serviceTechnicianField.hidden = !isAdmin;
      serviceTechnicianSelect.disabled = !isAdmin;
      serviceTechnicianSelect.required = isAdmin;
      const showCompletionFields = editing && service.status !== 'In Repair';
      serviceForm.querySelectorAll('[data-service-completion]').forEach(field => {
        field.hidden = !showCompletionFields;
      });
      serviceForm.elements.namedItem('Service Done').required = showCompletionFields;
      serviceForm.elements.Payment.required = showCompletionFields;
      const technicianLabel = serviceTechnicianField.querySelector('span');
      technicianLabel.firstChild.nodeValue =
        editing && !isAdmin ? 'Assigned technician' : 'Technician ';
      technicianLabel.querySelector('b').hidden = editing && !isAdmin;
      document.getElementById('service-form-overline').textContent =
        editing ? 'CORRECT SERVICE RECORD' : 'NEW TECH-A SERVICE RECORD';
      document.getElementById('service-form-title').firstChild.nodeValue =
        editing ? 'Edit service' : 'Log a service';
      document.getElementById('service-form-subtitle').textContent = editing
        ? showCompletionFields
          ? serviceContext.role === 'admin'
            ? 'Correct the service details, payment, or assigned technician. Code and status stay unchanged.'
            : 'Correct service details or payment. Code, status, and technician stay unchanged.'
          : 'Correct intake details. Service Done and Payment are collected when the technician marks the service ready for release.'
        : 'Enter the intake details. Service Done and Payment are collected when the technician marks the service ready for release.';
      serviceForm.querySelector('.unit-form-submit').textContent =
        editing ? 'REVIEW CHANGES' : 'REVIEW DETAILS';
      document.getElementById('service-confirm-title').firstChild.nodeValue =
        editing ? 'Review changes' : 'Confirm details';
    }
    document.getElementById('service-card-grid').addEventListener('click', event => {
      const button = event.target.closest('[data-edit-service]');
      if (!button || !serviceContext) return;
      const service = serviceContext.services.find(item =>
        item.rowNumber === Number(button.dataset.editService)
      );
      if (!service) return;
      serviceForm.reset();
      setServiceFormMode(service);
      ['Code', 'Branch', 'Client Name', 'Unit', 'Issue', 'Service Done', 'Status', 'Payment']
        .forEach(name => {
          serviceForm.elements.namedItem(name).value = name === 'Payment'
            ? service.hasPayment ? String(service.payment) : ''
            : service[name === 'Client Name' ? 'clientName' :
              name === 'Service Done' ? 'serviceDone' : name.toLowerCase()] || '';
        });
      serviceFormFeedback.textContent = '';
      serviceConfirmFeedback.textContent = '';
      serviceFormDialog.showModal();
      serviceForm.elements.Branch.focus();
    });
    document.getElementById('edit-service-details').addEventListener('click', () => {
      serviceConfirmDialog.close();
      serviceFormDialog.showModal();
    });
    serviceForm.addEventListener('submit', event => {
      event.preventDefault();
      if (!serviceContext) return;
      const fields = {};
      ['Code', 'Branch', 'Client Name', 'Unit', 'Issue', 'Service Done', 'Status', 'Payment']
        .forEach(name => { fields[name] = serviceForm.elements.namedItem(name).value.trim(); });
      const payment = Number(fields.Payment);
      const technician = serviceContext.role === 'admin'
        ? serviceTechnicianSelect.selectedOptions[0]
        : null;
      const showCompletionFields = Boolean(
        editingService && editingService.status !== 'In Repair'
      );
      const reviewRows = [
        ['Code', fields.Code],
        ['Branch', fields.Branch],
        ['Client Name', fields['Client Name']],
        ['Unit', fields.Unit],
        ['Issue', fields.Issue],
        ...(showCompletionFields ? [['Service Done', fields['Service Done']]] : []),
        ['Status', fields.Status],
        ...(showCompletionFields ? [['Payment', formatServiceCurrency(payment)]] : []),
        ['Technician', editingService
          ? serviceContext.role === 'admin' && technician
            ? technician.textContent
            : editingService.technician
          : technician ? technician.textContent : serviceContext.name],
      ];
      document.querySelector('.service-review-commission').hidden = !showCompletionFields;
      serviceReviewDetails.replaceChildren(...reviewRows.map(([label, value]) => {
        const row = document.createElement('div');
        row.className = 'unit-card-detail';
        const term = document.createElement('dt');
        term.textContent = label;
        const detail = document.createElement('dd');
        detail.textContent = value || '—';
        row.append(term, detail);
        return row;
      }));
      document.getElementById('service-review-commission').textContent =
        formatServiceCurrency(calculateServiceCommission(payment));
      document.getElementById('service-review-commission-note').textContent =
        editingService && editingService.released
          ? 'EARNED COMMISSION WILL BE RECALCULATED'
          : 'ESTIMATED UNTIL STATUS IS RELEASED';
      document.getElementById('service-confirm-subtitle').textContent = editingService
        ? 'Review the corrected service details before saving them.'
        : 'Check that every detail is correct before saving to the Services sheet.';
      document.getElementById('confirm-service-save').textContent =
        editingService ? 'CONFIRM CHANGES' : 'CONFIRM & SAVE';
      serviceFormDialog.close();
      serviceConfirmFeedback.textContent = '';
      serviceConfirmDialog.showModal();
    });
    confirmServiceButton.addEventListener('click', async () => {
      if (!serviceContext || confirmServiceButton.disabled) return;
      confirmServiceButton.disabled = true;
      serviceConfirmFeedback.textContent = 'SAVING SERVICE RECORD…';
      const fields = {};
      ['Code', 'Branch', 'Client Name', 'Unit', 'Issue', 'Service Done', 'Status', 'Payment']
        .forEach(name => { fields[name] = serviceForm.elements.namedItem(name).value.trim(); });
      const request = { token, fields };
      if (serviceContext.role === 'admin') {
        request.technicianUsername = serviceTechnicianSelect.value;
      }
      try {
        if (editingService) {
          request.rowNumber = editingService.rowNumber;
          request.code = editingService.code;
          request.previousTechnicianUsername = editingService.technicianUsername;
          request.technicianUsername = serviceContext.role === 'admin'
            ? serviceTechnicianSelect.value
            : editingService.technicianUsername;
          await callBackend('updateService', request);
          servicesStatus.textContent = 'SERVICE UPDATED / ' + editingService.code;
        } else {
          await callBackend('createService', request);
        }
        serviceConfirmDialog.close();
        serviceFormDialog.close();
        serviceForm.reset();
        setServiceFormMode(null);
        serviceFormFeedback.textContent = '';
        await refreshServices();
      } catch (error) {
        if (error.message.includes('session expired')) {
          redirectToLogin(true);
          return;
        }
        serviceConfirmFeedback.textContent = error.message;
      } finally {
        confirmServiceButton.disabled = false;
      }
    });
    readyServiceForm.addEventListener('submit', async event => {
      event.preventDefault();
      if (!pendingReady || confirmReadyServiceButton.disabled) return;
      const current = pendingReady;
      const fields = {
        'Service Done': readyServiceForm.elements.namedItem('Service Done').value.trim(),
        Payment: readyServiceForm.elements.Payment.value.trim(),
      };
      confirmReadyServiceButton.disabled = true;
      current.button.disabled = true;
      readyServiceDialog.querySelectorAll('.unit-dialog-close, #cancel-ready-service')
        .forEach(button => { button.disabled = true; });
      readyServiceFeedback.textContent = 'SAVING COMPLETION DETAILS…';
      try {
        await callBackend('readyService', {
          token,
          rowNumber: current.service.rowNumber,
          code: current.service.code,
          technicianUsername: current.service.technicianUsername,
          fields,
        });
        current.button.disabled = false;
        pendingReady = null;
        readyServiceDialog.close();
        servicesStatus.textContent = 'READY FOR RELEASE / ' + current.service.code;
        await refreshServices();
      } catch (error) {
        if (error.message.includes('session expired')) {
          redirectToLogin(true);
          return;
        }
        readyServiceFeedback.textContent = error.message;
        servicesStatus.textContent = 'STATUS ISSUE / ' + error.message;
      } finally {
        confirmReadyServiceButton.disabled = false;
        readyServiceDialog.querySelectorAll('.unit-dialog-close, #cancel-ready-service')
          .forEach(button => { button.disabled = false; });
        if (pendingReady) pendingReady.button.disabled = false;
      }
    });
    confirmReleaseButton.addEventListener('click', async () => {
      if (!pendingRelease || confirmReleaseButton.disabled) return;
      const { service, button } = pendingRelease;
      confirmReleaseButton.disabled = true;
      button.disabled = true;
      releaseConfirmFeedback.textContent = 'RECORDING RELEASE / ' + service.code;
      try {
        await callBackend('releaseService', {
          token,
          rowNumber: service.rowNumber,
          code: service.code,
          technicianUsername: service.technicianUsername,
        });
        releaseConfirmDialog.close();
        pendingRelease = null;
        servicesStatus.textContent = 'RELEASE RECORDED / ' + service.code;
        await refreshServices();
      } catch (error) {
        if (error.message.includes('session expired')) {
          redirectToLogin(true);
          return;
        }
        releaseConfirmFeedback.textContent = 'RELEASE ISSUE / ' + error.message;
        servicesStatus.textContent = 'RELEASE ISSUE / ' + error.message;
        button.disabled = false;
      } finally {
        confirmReleaseButton.disabled = false;
      }
    });

    function formatServiceCurrency(value) {
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: 'PHP',
        minimumFractionDigits: 2,
      }).format(Number(value) || 0);
    }

    function calculateServiceCommission(payment) {
      return Math.round(Number(payment) * 30) / 100;
    }

    function makeServiceEmpty(message) {
      const empty = document.createElement('p');
      empty.className = 'services-empty';
      empty.textContent = message;
      return empty;
    }

    function makeTechnicianTag(name, color) {
      const tag = document.createElement('span');
      tag.className = 'service-technician-tag';
      tag.style.setProperty('--tech-color', color);
      const swatch = document.createElement('i');
      swatch.className = 'service-technician-swatch';
      swatch.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span');
      label.textContent = name || 'UNKNOWN TECHNICIAN';
      tag.append(swatch, label);
      return tag;
    }

    function appendServiceDetail(list, label, value, wide) {
      const item = document.createElement('div');
      if (wide) item.className = 'service-entry-wide';
      const term = document.createElement('dt');
      term.textContent = label;
      const detail = document.createElement('dd');
      detail.textContent = value || '—';
      item.append(term, detail);
      list.append(item);
    }

    function renderServices(services) {
      const cards = services.map(service => {
        const card = document.createElement('article');
        card.className = 'service-entry-card';
        card.style.setProperty('--tech-color', service.technicianColor);

        const header = document.createElement('div');
        header.className = 'service-entry-head';
        const identity = document.createElement('div');
        const client = document.createElement('h3');
        client.className = 'service-entry-client';
        client.textContent = service.clientName || 'Unnamed client';
        const code = document.createElement('div');
        code.className = 'service-entry-code';
        code.textContent = 'CODE / ' + (service.code || 'NOT RECORDED');
        identity.append(client, code);
        const status = document.createElement('span');
        status.className = 'service-entry-status';
        status.textContent = service.status || 'Unknown';
        header.append(identity, status);

        const details = document.createElement('dl');
        details.className = 'service-entry-data';
        appendServiceDetail(details, 'Branch', service.branch);
        appendServiceDetail(details, 'Unit', service.unit);
        appendServiceDetail(details, 'Issue', service.issue);
        appendServiceDetail(details, 'Service Done', service.serviceDone);
        if (service.addedAt) appendServiceDetail(details, 'Recorded', service.addedAt);
        if (service.releasedAt) appendServiceDetail(details, 'Released', service.releasedAt);

        const footer = document.createElement('div');
        footer.className = 'service-entry-footer';
        footer.append(makeTechnicianTag(service.technician, service.technicianColor));
        const footerActions = document.createElement('div');
        footerActions.className = 'service-entry-footer-actions';
        const payment = document.createElement('span');
        payment.className = 'service-entry-payment';
        payment.textContent = service.hasPayment ? formatServiceCurrency(service.payment) : '—';
        footerActions.append(payment);
        if (service.commissionRequested) {
          const payoutStatus = document.createElement('span');
          payoutStatus.className = 'service-entry-payout-status';
          payoutStatus.textContent = 'PAYOUT REQUESTED / ' +
            formatServiceCurrency(service.commissionRequestedAmount);
          footerActions.append(payoutStatus);
        } else if (serviceContext.role === 'admin' ||
            service.technicianUsername === serviceContext.username) {
          const editButton = document.createElement('button');
          editButton.type = 'button';
          editButton.className = 'service-edit-button';
          editButton.textContent = 'EDIT';
          editButton.dataset.editService = String(service.rowNumber);
          editButton.setAttribute('aria-label', 'Edit service ' + service.code);
          footerActions.append(editButton);
        }
        const needsReleaseDetails = service.status === 'In Repair' ||
          service.status === 'Ready for Release' &&
          (!service.serviceDone || !service.hasPayment);
        if (needsReleaseDetails &&
            service.technicianUsername !== 'warehouse' &&
            (serviceContext.role === 'admin' ||
              service.technicianUsername === serviceContext.username)) {
          const readyButton = document.createElement('button');
          readyButton.type = 'button';
          readyButton.className = 'service-ready-button';
          readyButton.textContent = service.status === 'In Repair'
            ? 'READY FOR RELEASE'
            : 'COMPLETE RELEASE DETAILS';
          readyButton.setAttribute(
            'aria-label',
            (service.status === 'In Repair' ? 'Mark ' : 'Complete details for ') +
              service.code + ' ready for release'
          );
          readyButton.addEventListener('click', () => {
            if (readyButton.disabled || confirmReadyServiceButton.disabled) return;
            pendingReady = { service, button: readyButton };
            readyButton.disabled = true;
            readyServiceForm.reset();
            readyServiceForm.elements.namedItem('Service Done').value = service.serviceDone || '';
            readyServiceForm.elements.Payment.value = service.hasPayment
              ? String(service.payment)
              : '';
            readyServiceFeedback.textContent = '';
            readyServiceDialog.showModal();
            readyServiceForm.elements.namedItem('Service Done').focus();
          });
          footerActions.append(readyButton);
        }
        if (service.status === 'Ready for Release' &&
            !service.released &&
            service.serviceDone &&
            service.hasPayment &&
            service.technicianUsername !== 'warehouse' &&
            !['PULL OUT', 'PULLED OUT', 'AMBIGUOUS DATABASE CODE'].includes(
              String(service.status || '').toUpperCase()
            )) {
          const releaseButton = document.createElement('button');
          releaseButton.type = 'button';
          releaseButton.className = 'service-release-button';
          releaseButton.textContent = 'MARK RELEASED';
          releaseButton.setAttribute(
            'aria-label',
            'Mark ' + service.code + ' released and credit technician commission'
          );
          releaseButton.addEventListener('click', () => {
            pendingRelease = { service, button: releaseButton };
            document.getElementById('release-confirm-service-code').textContent =
              service.code || '—';
            document.getElementById('release-confirm-technician').textContent =
              service.technician || 'Unknown technician';
            document.getElementById('release-confirm-commission').textContent =
              formatServiceCurrency(
                service.commission || calculateServiceCommission(service.payment)
              );
            releaseConfirmFeedback.textContent =
              'RELEASE CONFIRMATION REQUIRED / COMMISSION WILL BE CREDITED';
            releaseConfirmDialog.showModal();
          });
          footerActions.append(releaseButton);
        }
        footer.append(footerActions);
        card.append(header, details, footer);
        return card;
      });
      serviceCardGrid.replaceChildren(...(cards.length ? cards : [
        makeServiceEmpty(serviceContext.services.length
          ? 'NO SERVICES MATCH THESE SEARCH AND FILTER OPTIONS'
          : 'NO SERVICES RECORDED YET / ADD A SERVICE TO START THE LEDGER'),
      ]));
    }

    function renderCommissionLog(services) {
      const commissionEntries = services.filter(service =>
        service.released &&
        service.technicianUsername !== 'warehouse' &&
        !service.commissionRequested
      );
      const commissionList = document.getElementById('commission-list');
      const rows = commissionEntries.map(service => {
        const entry = document.createElement('article');
        entry.className = 'commission-entry';
        entry.style.setProperty('--tech-color', service.technicianColor);
        const main = document.createElement('div');
        main.className = 'commission-entry-main';
        const client = document.createElement('span');
        client.className = 'commission-entry-client';
        client.textContent = service.clientName || 'Unnamed client';
        const code = document.createElement('span');
        code.className = 'commission-entry-code';
        code.textContent = 'CODE / ' + service.code;
        main.append(client, code);
        const technician = makeTechnicianTag(service.technician, service.technicianColor);
        technician.classList.add('commission-entry-technician');
        const amount = document.createElement('strong');
        amount.className = 'commission-entry-value';
        amount.textContent = formatServiceCurrency(service.commission);
        const selection = document.createElement('input');
        selection.type = 'checkbox';
        selection.className = 'commission-entry-select';
        const canRequest = service.commission > 0 &&
          (serviceContext.role === 'admin' ||
            service.technicianUsername === serviceContext.username);
        selection.disabled = !canRequest;
        selection.checked = canRequest && selectedCommissionRows.has(service.rowNumber);
        selection.setAttribute('aria-label', 'Select commission for service ' + service.code);
        entry.classList.toggle('is-locked', !canRequest);
        const selectionState = document.createElement('span');
        selectionState.className = 'commission-entry-state';
        const syncSelectionState = () => {
          entry.classList.toggle('is-selected', selection.checked);
          selectionState.textContent = selection.checked
            ? 'SELECTED'
            : canRequest ? 'SELECT TO REQUEST' : 'NOT ELIGIBLE';
        };
        syncSelectionState();
        if (canRequest) {
          selection.addEventListener('change', () => {
            if (commissionRequestInProgress) {
              selection.checked = selectedCommissionRows.has(service.rowNumber);
              syncSelectionState();
              return;
            }
            commissionRequestFeedback = '';
            if (selection.checked && selectedCommissionRows.size >= 50) {
              selection.checked = false;
              commissionRequestFeedback = 'REQUEST UP TO 50 COMMISSIONS AT A TIME.';
            } else if (selection.checked) {
              selectedCommissionRows.add(service.rowNumber);
            } else {
              selectedCommissionRows.delete(service.rowNumber);
            }
            syncSelectionState();
            updateCommissionRequestControls(services);
          });
          entry.addEventListener('click', event => {
            if (event.target === selection) return;
            selection.checked = !selection.checked;
            selection.dispatchEvent(new Event('change', { bubbles: true }));
          });
        }
        entry.append(selection, main, technician, amount, selectionState);
        return entry;
      });
      commissionList.replaceChildren(...(rows.length ? rows : [
        makeServiceEmpty('NO AVAILABLE RELEASED COMMISSIONS / REQUESTED RECORDS REMAIN IN THE LEDGER'),
      ]));
      updateCommissionRequestControls(services);
    }

    function getCommissionPayoutTechnicianGroups(request) {
      const groups = new Map();
      (request.items || []).forEach(item => {
        const name = String(item.technician || item.technicianUsername || 'Unknown technician');
        const key = String(item.technicianUsername || name);
        let group = groups.get(key);
        if (!group) {
          group = { name, items: [], amount: 0 };
          groups.set(key, group);
        }
        group.items.push(item);
        group.amount += Number(item.commission) || 0;
      });
      return Array.from(groups.values())
        .sort((left, right) => left.name.localeCompare(right.name));
    }

    function renderCommissionPayoutRequests(services) {
      commissionPayoutRequests = new Map();
      const isAdmin = serviceContext && serviceContext.role === 'admin';
      commissionPayoutRequestsSection.hidden = !isAdmin;
      if (!isAdmin) {
        commissionPayoutRequestList.replaceChildren();
        return;
      }

      services.forEach(service => {
        const requestId = String(service.commissionRequestId || '').trim();
        if (!requestId) return;
        let request = commissionPayoutRequests.get(requestId);
        if (!request) {
          request = {
            requestId: requestId,
            status: 'released',
            requestedAt: service.commissionRequestedAt || '',
            requestedBy: service.commissionRequestedBy || '',
            releasedAt: service.commissionPayoutReleasedAt || '',
            amount: 0,
            items: [],
            technicians: new Map(),
          };
          commissionPayoutRequests.set(requestId, request);
        }
        if (!service.commissionPayoutReleased) request.status = 'requested';
        if (service.commissionRequestedAt &&
            (!request.requestedAt || service.commissionRequestedAt < request.requestedAt)) {
          request.requestedAt = service.commissionRequestedAt;
        }
        if (service.commissionRequestedBy) request.requestedBy = service.commissionRequestedBy;
        if (service.commissionPayoutReleasedAt) request.releasedAt = service.commissionPayoutReleasedAt;
        request.amount += Number(service.commissionRequestedAmount) ||
          Number(service.commission) || 0;
        request.items.push({
          code: service.code,
          clientName: service.clientName,
          unit: service.unit,
          branch: service.branch,
          serviceDone: service.serviceDone,
          payment: service.payment,
          technicianUsername: service.technicianUsername,
          technician: service.technician || service.technicianUsername,
          releasedAt: service.releasedAt,
          commission: Number(service.commissionRequestedAmount) ||
            Number(service.commission) || 0,
        });
        request.technicians.set(
          service.technicianUsername,
          service.technician || service.technicianUsername
        );
      });

      const requests = Array.from(commissionPayoutRequests.values())
        .sort((left, right) => right.requestedAt.localeCompare(left.requestedAt));
      const cards = requests.map(request => {
        const card = document.createElement('article');
        card.className = 'payout-request-card';

        const heading = document.createElement('div');
        heading.className = 'payout-request-heading';
        const requestId = document.createElement('strong');
        requestId.className = 'payout-request-id';
        requestId.textContent = 'REQUEST / ' + request.requestId;
        const status = document.createElement('span');
        status.className = 'payout-request-status';
        status.dataset.status = request.status;
        status.textContent = request.status === 'released' ? 'PAYOUT RELEASED' : 'REQUESTED';
        heading.append(requestId, status);

        const meta = document.createElement('p');
        meta.className = 'payout-request-meta';
        meta.textContent = 'SUBMITTED ' + (request.requestedAt || 'DATE UNAVAILABLE') +
          ' / BY ' + (request.requestedBy || 'UNKNOWN') +
          ' / ' + request.items.length + ' COMMISSION(S)' +
          (request.releasedAt ? ' / RELEASED ' + request.releasedAt : '');

        const technicians = document.createElement('p');
        technicians.className = 'payout-request-technicians';
        technicians.textContent = 'PAYOUT BY TECHNICIAN / ' +
          getCommissionPayoutTechnicianGroups(request).map(group =>
            group.name + ' ' + formatServiceCurrency(group.amount)
          ).join(' / ');

        const total = document.createElement('div');
        total.className = 'payout-request-total';
        const totalLabel = document.createElement('span');
        totalLabel.textContent = 'REQUEST TOTAL';
        const amount = document.createElement('strong');
        amount.className = 'payout-request-amount';
        amount.textContent = formatServiceCurrency(request.amount);
        total.append(totalLabel, amount);

        const actions = document.createElement('div');
        actions.className = 'payout-request-actions';
        const previewButton = document.createElement('button');
        previewButton.type = 'button';
        previewButton.className = 'payout-request-button';
        previewButton.dataset.payoutAction = 'preview';
        previewButton.dataset.requestId = request.requestId;
        previewButton.textContent = 'PREVIEW PDF';
        actions.append(previewButton);
        if (request.status !== 'released') {
          const releaseButton = document.createElement('button');
          releaseButton.type = 'button';
          releaseButton.className = 'payout-request-button';
          releaseButton.dataset.payoutAction = 'release';
          releaseButton.dataset.requestId = request.requestId;
          releaseButton.textContent = 'MARK PAYOUT RELEASED';
          actions.append(releaseButton);
        }
        card.append(heading, meta, technicians, total, actions);
        return card;
      });
      commissionPayoutRequestList.replaceChildren(...(cards.length ? cards : [
        (() => {
          const empty = document.createElement('p');
          empty.className = 'payout-request-empty';
          empty.textContent = 'NO COMMISSION PAYOUT REQUESTS HAVE BEEN SUBMITTED';
          return empty;
        })(),
      ]));
    }

    commissionPayoutRequestList.addEventListener('click', event => {
      const button = event.target.closest('[data-payout-action]');
      if (!button || !serviceContext || serviceContext.role !== 'admin') return;
      const request = commissionPayoutRequests.get(button.dataset.requestId);
      if (!request) return;
      if (button.dataset.payoutAction === 'preview') {
        openCommissionPayoutPdf(request);
      } else if (button.dataset.payoutAction === 'release') {
        openCommissionPayoutRelease(request);
      }
    });

    function openCommissionPayoutRelease(request) {
      if (!serviceContext || serviceContext.role !== 'admin' ||
          request.status === 'released' || commissionPayoutReleaseInProgress) return;
      pendingCommissionPayoutRelease = request;
      document.getElementById('commission-payout-release-id').textContent = request.requestId;
      document.getElementById('commission-payout-release-count').textContent =
        String(request.items.length);
      document.getElementById('commission-payout-release-amount').textContent =
        formatServiceCurrency(request.amount);
      const technicianBreakdown = document.getElementById('commission-payout-release-technicians');
      technicianBreakdown.replaceChildren(...getCommissionPayoutTechnicianGroups(request).map(group => {
        const row = document.createElement('div');
        row.className = 'release-confirm-technician';
        const name = document.createElement('span');
        name.textContent = group.name;
        const amount = document.createElement('strong');
        amount.textContent = formatServiceCurrency(group.amount);
        row.append(name, amount);
        return row;
      }));
      document.getElementById('commission-payout-release-feedback').textContent = '';
      commissionPayoutReleaseDialog.showModal();
    }

    document.getElementById('close-commission-payout-release').addEventListener('click', () => {
      if (!commissionPayoutReleaseInProgress) commissionPayoutReleaseDialog.close();
    });
    document.getElementById('cancel-commission-payout-release').addEventListener('click', () => {
      if (!commissionPayoutReleaseInProgress) commissionPayoutReleaseDialog.close();
    });
    commissionPayoutReleaseDialog.addEventListener('click', event => {
      if (event.target === commissionPayoutReleaseDialog &&
          !commissionPayoutReleaseInProgress) {
        commissionPayoutReleaseDialog.close();
      }
    });
    document.getElementById('confirm-commission-payout-release').addEventListener('click', async event => {
      const button = event.currentTarget;
      const feedback = document.getElementById('commission-payout-release-feedback');
      if (!serviceContext || serviceContext.role !== 'admin' ||
          !pendingCommissionPayoutRelease || commissionPayoutReleaseInProgress) return;
      commissionPayoutReleaseInProgress = true;
      button.disabled = true;
      feedback.textContent = 'RECORDING PAYOUT RELEASE…';
      commissionPayoutReleaseDialog.querySelectorAll('.unit-dialog-close, #cancel-commission-payout-release')
        .forEach(control => { control.disabled = true; });
      try {
        const result = await callBackend('releaseCommissionPayout', {
          token,
          requestId: pendingCommissionPayoutRelease.requestId,
        });
        if (!result || (!result.released && !result.alreadyReleased)) {
          throw new Error('The server did not confirm the payout release.');
        }
        const releasedId = pendingCommissionPayoutRelease.requestId;
        pendingCommissionPayoutRelease = null;
        commissionPayoutReleaseDialog.close();
        servicesStatus.textContent = 'PAYOUT RELEASED / REQUEST ' + releasedId;
        await refreshServices();
      } catch (error) {
        if (error.message.includes('session expired')) {
          redirectToLogin(true);
          return;
        }
        feedback.textContent = error.message;
      } finally {
        commissionPayoutReleaseInProgress = false;
        button.disabled = false;
        commissionPayoutReleaseDialog.querySelectorAll('.unit-dialog-close, #cancel-commission-payout-release')
          .forEach(control => { control.disabled = false; });
      }
    });

    function updateCommissionRequestControls(services) {
      const available = services.filter(service =>
        service.released &&
        (serviceContext.role === 'admin' ||
          service.technicianUsername === serviceContext.username) &&
        service.technicianUsername !== 'warehouse' &&
        !service.commissionRequested &&
        service.commission > 0
      );
      const availableRows = new Set(available.map(service => service.rowNumber));
      Array.from(selectedCommissionRows).forEach(rowNumber => {
        if (!availableRows.has(rowNumber)) selectedCommissionRows.delete(rowNumber);
      });
      const selectedServices = available.filter(service =>
        selectedCommissionRows.has(service.rowNumber)
      );
      const total = selectedServices.reduce((sum, service) => sum + service.commission, 0);
      const requestFeedbackHasPriority = commissionRequestInProgress ||
        commissionRequestFeedback.startsWith('REQUEST ISSUE /') ||
        commissionRequestFeedback.startsWith('REQUEST UP TO');
      const defaultRequestInstruction = serviceContext.role === 'admin'
        ? 'ADMIN MODE / SELECT RELEASED COMMISSIONS FOR ANY TECHNICIAN. REQUESTED RECORDS STAY IN THE LEDGER.'
        : 'Select your released commissions to request a payout. Requested records stay in the ledger.';
      commissionRequestStatus.textContent = requestFeedbackHasPriority
        ? commissionRequestFeedback
        : selectedServices.length
        ? selectedServices.length + ' COMMISSION(S) SELECTED / ' + formatServiceCurrency(total)
        : commissionRequestFeedback || defaultRequestInstruction;
      requestCommissionPayoutButton.disabled =
        commissionRequestInProgress || selectedServices.length === 0;
    }

    requestCommissionPayoutButton.addEventListener('click', () => {
      if (!serviceContext || commissionRequestInProgress) return;
      const rowNumbers = Array.from(selectedCommissionRows);
      const selectedServices = serviceContext.services.filter(service =>
        rowNumbers.includes(service.rowNumber) &&
        service.released &&
        (serviceContext.role === 'admin' ||
          service.technicianUsername === serviceContext.username) &&
        service.technicianUsername !== 'warehouse' &&
        service.commission > 0 &&
        !service.commissionRequested
      );
      if (!selectedServices.length) return;
      const amount = selectedServices.reduce((sum, service) => sum + service.commission, 0);
      const technicianCount = new Set(selectedServices.map(service =>
        service.technicianUsername
      )).size;
      const technicianNames = Array.from(new Map(selectedServices.map(service => [
        service.technicianUsername,
        service.technician || service.technicianUsername,
      ])).values());
      pendingCommissionRequest = {
        rowNumbers: selectedServices.map(service => service.rowNumber),
        expectedCodes: selectedServices.map(service => service.code),
        expectedClients: selectedServices.map(service => service.clientName),
        amount: amount,
      };
      document.getElementById('commission-request-review-count').textContent =
        String(selectedServices.length);
      document.getElementById('commission-request-review-technician-count').textContent =
        String(technicianCount);
      document.getElementById('commission-request-review-total').textContent =
        formatServiceCurrency(amount);
      document.getElementById('commission-request-review-technicians').textContent =
        technicianNames.join(' / ');
      commissionRequestDialogFeedback.textContent = '';
      commissionRequestDialog.showModal();
      confirmCommissionRequestButton.focus();
    });

    confirmCommissionRequestButton.addEventListener('click', async () => {
      if (!serviceContext || !pendingCommissionRequest || commissionRequestInProgress) return;
      const request = pendingCommissionRequest;
      const rowNumbers = request.rowNumbers;
      commissionRequestInProgress = true;
      commissionRequestFeedback = 'SUBMITTING COMMISSION PAYOUT REQUEST…';
      confirmCommissionRequestButton.disabled = true;
      commissionRequestDialog.querySelectorAll('.unit-dialog-close, #cancel-commission-request')
        .forEach(button => { button.disabled = true; });
      commissionRequestDialogFeedback.textContent = 'SUBMITTING PAYOUT REQUEST…';
      updateCommissionRequestControls(serviceContext.services);
      try {
        const result = await callBackend('requestCommissionPayout', {
          token,
          rowNumbers,
          expectedCodes: request.expectedCodes,
          expectedClients: request.expectedClients,
        });
        if (!result || result.requested !== true ||
            !Number.isInteger(result.count) || !Number.isFinite(result.amount) ||
            typeof result.requestId !== 'string' || !result.requestId) {
          const refreshedContext = await callBackend('services', { token });
          serviceContext = refreshedContext;
          renderCommissionLog(refreshedContext.services);
          renderCommissionPayoutRequests(refreshedContext.services);
          applyServiceFilters();
          const currentServices = refreshedContext.services;
          const requestedCount = rowNumbers.filter((rowNumber, index) => {
            const service = currentServices.find(item =>
              item.rowNumber === rowNumber &&
              String(item.code || '').toLowerCase() ===
                String(request.expectedCodes[index] || '').toLowerCase() &&
              String(item.clientName || '').toLowerCase() ===
                String(request.expectedClients[index] || '').toLowerCase()
            );
            return service && service.commissionRequested;
          }).length;
          if (requestedCount === rowNumbers.length) {
            const requestIds = new Set(rowNumbers.map(rowNumber => {
              const service = currentServices.find(item => item.rowNumber === rowNumber);
              return service && service.commissionRequestId;
            }).filter(Boolean));
            selectedCommissionRows.clear();
            commissionRequestFeedback = 'PAYOUT STATUS VERIFIED / ' + requestedCount +
              ' COMMISSION(S) / ' + formatServiceCurrency(request.amount) +
              ' / MARKED REQUESTED' +
              (requestIds.size === 1 ? ' / REQUEST ' + Array.from(requestIds)[0] : '');
            pendingCommissionRequest = null;
            commissionRequestDialog.close();
            if (requestIds.size === 1) {
              const verifiedRequest = commissionPayoutRequests.get(Array.from(requestIds)[0]);
              if (verifiedRequest) await openCommissionPayoutPdf(verifiedRequest);
            }
            return;
          }
          throw new Error(
            'The server returned no valid payout receipt. The refreshed list shows ' +
            requestedCount + ' of ' + rowNumbers.length +
            ' selected commissions marked Requested. Check Activity Log before retrying; ' +
            'redeploy the latest Apps Script version if no request was recorded.'
          );
        }
        selectedCommissionRows.clear();
        commissionRequestFeedback = 'PAYOUT REQUESTED / ' + result.count +
          ' COMMISSION(S) / ' + formatServiceCurrency(result.amount) +
          ' / REQUEST ' + result.requestId;
        pendingCommissionRequest = null;
        commissionRequestDialog.close();
        await refreshServices();
        const requestForPdf = commissionPayoutRequests.get(result.requestId) || result;
        await openCommissionPayoutPdf(requestForPdf);
      } catch (error) {
        if (error.message.includes('session expired')) {
          redirectToLogin(true);
          return;
        }
        commissionRequestFeedback = 'REQUEST ISSUE / ' + error.message;
        commissionRequestDialogFeedback.textContent = error.message;
      } finally {
        commissionRequestInProgress = false;
        confirmCommissionRequestButton.disabled = false;
        commissionRequestDialog.querySelectorAll('.unit-dialog-close, #cancel-commission-request')
          .forEach(button => { button.disabled = false; });
        if (serviceContext) updateCommissionRequestControls(serviceContext.services);
      }
    });

    function commissionIsPending(service) {
      return !service.released &&
        service.technicianUsername !== 'warehouse' &&
        !['PULL OUT', 'PULLED OUT', 'AMBIGUOUS DATABASE CODE'].includes(
          String(service.status || '').toUpperCase()
        );
    }

    function renderTechnicianCommissions(result) {
      const eligibleTechnicians = result.technicians.filter(technician =>
        technician.username !== 'warehouse'
      );
      const cards = eligibleTechnicians.map(technician => {
        const technicianServices = result.services.filter(service =>
          service.technicianUsername === technician.username
        );
        const availableServices = technicianServices.filter(service =>
          service.released && !service.commissionRequested && service.commission > 0
        );
        const pendingServices = technicianServices.filter(commissionIsPending);
        const pendingCount = pendingServices.length;
        const earnedCommission = technicianServices
          .filter(service => service.released)
          .reduce((total, service) => total + service.commission, 0);
        const availableCommission = availableServices.reduce((total, service) =>
          total + service.commission, 0
        );
        const pendingCommission = pendingServices.reduce((total, service) =>
          total + calculateServiceCommission(service.payment), 0
        );
        const card = document.createElement('article');
        card.className = 'technician-commission-card';
        card.style.setProperty('--tech-color', technician.color);

        const header = document.createElement('div');
        header.className = 'technician-commission-header';
        header.append(makeTechnicianTag(technician.name || technician.username, technician.color));
        const amountLabel = document.createElement('span');
        amountLabel.className = 'technician-commission-label';
        amountLabel.textContent = 'AVAILABLE TO REQUEST';
        const amount = document.createElement('strong');
        amount.className = 'technician-commission-amount';
        amount.textContent = formatServiceCurrency(availableCommission);
        const earned = document.createElement('div');
        earned.className = 'technician-commission-detail';
        const earnedLabel = document.createElement('span');
        earnedLabel.textContent = 'TOTAL EARNED';
        const earnedAmount = document.createElement('strong');
        earnedAmount.textContent = formatServiceCurrency(earnedCommission);
        earned.append(earnedLabel, earnedAmount);
        const pending = document.createElement('div');
        pending.className = 'technician-commission-detail';
        const pendingLabel = document.createElement('span');
        pendingLabel.textContent = 'PENDING / EST.';
        const pendingAmount = document.createElement('strong');
        pendingAmount.textContent = formatServiceCurrency(pendingCommission);
        pending.append(pendingLabel, pendingAmount);
        const activity = document.createElement('span');
        activity.className = 'technician-commission-activity';
        activity.textContent = availableServices.length + ' AVAILABLE / ' + pendingCount + ' PENDING';
        card.append(header, amountLabel, amount, earned, pending, activity);
        return card;
      });
      const grid = document.getElementById('technician-commission-grid');
      grid.replaceChildren(...(cards.length ? cards : [
        makeServiceEmpty('NO ACTIVE TECHNICIANS AVAILABLE'),
      ]));
    }

    function applyServiceFilters() {
      const allServices = serviceContext ? serviceContext.services : [];
      const services = allServices.filter(service => !service.commissionPayoutReleased);
      const query = serviceSearch.value.trim().toLowerCase();
      const status = serviceStatusFilter.value.toLowerCase();
      const technician = serviceTechnicianFilter.value;
      const from = serviceDateFrom.value;
      const to = serviceDateTo.value;
      visibleServices = services.filter(service => {
        const searchable = [
          service.code,
          service.clientName,
          service.unit,
          service.branch,
        ].join(' ').toLowerCase();
        if (query && !searchable.includes(query)) return false;
        if (status && String(service.status || '').toLowerCase() !== status) return false;
        if (technician && service.technicianUsername !== technician) return false;
        const serviceDate = String(service.addedAt || '').slice(0, 10);
        if ((from || to) && !/^\d{4}-\d{2}-\d{2}$/.test(serviceDate)) return false;
        if (from && serviceDate < from) return false;
        if (to && serviceDate > to) return false;
        return true;
      });
      renderServices(visibleServices);
      document.getElementById('service-filter-summary').textContent =
        'SHOWING ' + visibleServices.length + ' OF ' + services.length + ' SERVICES';
      updateServiceExportButtons();
    }

    function updateServiceExportButtons() {
      const disabled = serviceExportInProgress || visibleServices.length === 0;
      exportServicesPdfButton.disabled = disabled;
    }

    [serviceSearch, serviceStatusFilter, serviceTechnicianFilter, serviceDateFrom, serviceDateTo]
      .forEach(control => {
        control.addEventListener(control === serviceSearch ? 'input' : 'change', applyServiceFilters);
      });

    function buildServiceExportReport() {
      applyServiceFilters();
      const selectedTechnician = serviceTechnicianFilter.value;
      const servicesToExport = visibleServices.filter(service =>
        !selectedTechnician || service.technicianUsername === selectedTechnician
      );
      const technicianTotals = new Map();
      servicesToExport.forEach(service => {
        const key = service.technicianUsername || service.technician || 'unknown';
        const current = technicianTotals.get(key) || {
          name: service.technician || 'Unknown technician',
          serviceCount: 0,
          releasedServices: 0,
          serviceValue: 0,
          commission: 0,
          pendingCommission: 0,
        };
        current.serviceCount += 1;
        current.serviceValue += Number(service.payment) || 0;
        if (service.released) {
          current.releasedServices += 1;
          current.commission += Number(service.commission) || 0;
        }
        if (commissionIsPending(service)) {
          current.pendingCommission += calculateServiceCommission(service.payment);
        }
        technicianTotals.set(key, current);
      });
      const technicianSummary = Array.from(technicianTotals.values())
        .sort((left, right) => left.name.localeCompare(right.name));
      const totalCommission = technicianSummary.reduce(
        (total, technician) => total + technician.commission,
        0
      );
      const totalServiceValue = servicesToExport.reduce(
        (total, service) => total + (Number(service.payment) || 0),
        0
      );
      const totalPendingCommission = technicianSummary.reduce(
        (total, technician) => total + technician.pendingCommission,
        0
      );
      const selectedTechnicianOption = serviceTechnicianFilter.selectedOptions[0];
      return {
        generatedAt: new Date(),
        from: serviceDateFrom.value,
        to: serviceDateTo.value,
        technicianUsername: selectedTechnician,
        technicianName: selectedTechnician
          ? selectedTechnicianOption.textContent.trim()
          : '',
        technicianFilter: selectedTechnician
          ? selectedTechnicianOption.textContent
          : 'All technicians',
        statusFilter: serviceStatusFilter.value || 'All statuses',
        searchFilter: serviceSearch.value.trim() || 'None',
        services: servicesToExport,
        technicianSummary: technicianSummary,
        totalServiceValue: totalServiceValue,
        totalCommission: totalCommission,
        totalPendingCommission: totalPendingCommission,
      };
    }

    const serviceExportDetailHeaders = [
        'Code', 'Recorded', 'Client Name', 'Unit', 'Branch', 'Technician', 'Status',
        'Issue', 'Service Done', 'Service Value (PHP)', 'Commission Earned (PHP)',
        'Pending Commission Estimate (PHP)',
    ];

    function getServiceExportDetailRows(report) {
      return report.services.map(service => [
        service.code,
        service.addedAt,
        service.clientName,
        service.unit,
        service.branch,
        service.technician,
        service.status,
        service.issue,
        service.serviceDone,
        service.hasPayment ? Number(service.payment).toFixed(2) : '',
        (service.released ? Number(service.commission) || 0 : 0).toFixed(2),
        (commissionIsPending(service)
          ? calculateServiceCommission(service.payment)
          : 0).toFixed(2),
      ]);
    }

    function getServiceExportFilename(report) {
      const technicianSlug = report.technicianUsername
        ? (report.technicianName || 'technician')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9_-]+/gi, '-')
          .replace(/^-+|-+$/g, '')
          .toLowerCase() || 'technician'
        : 'all-technicians';
      return 'motherbox-service-commission-report-' + technicianSlug +
        '-' + (report.from || 'all') + '-to-' + (report.to || 'all') + '.pdf';
    }

    function formatServiceExportMoney(value) {
      return 'PHP ' + (Number(value) || 0).toLocaleString('en-PH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    }

    function loadPdfLibrary() {
      return loadReportPdfLibrary();
    }

    function loadMotherBoxLogo() {
      return loadReportLogo();
    }

    function buildServicePdf(jsPDF, report, motherBoxLogo) {
      const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 9;
      const dateRange = (report.from || 'Any date') + ' to ' +
        (report.to || 'Any date');
      pdf.setFillColor(20, 37, 54);
      pdf.rect(0, 0, pageWidth, 23, 'F');
      pdf.addImage(motherBoxLogo, 'PNG', margin, 4, 15, 15);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(15);
      pdf.setTextColor(255, 255, 255);
      pdf.text('MOTHERBOX', margin + 19, 10);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.text('Service & Commission Report', margin + 19, 17);
      pdf.setFontSize(7);
      pdf.text('Generated ' + report.generatedAt.toLocaleString(), pageWidth - margin, 10, { align: 'right' });

      pdf.setTextColor(45, 59, 71);
      pdf.setFontSize(7);
      pdf.text('DATE RANGE  ' + dateRange, margin, 29);
      pdf.text('TECHNICIAN  ' + report.technicianFilter, pageWidth / 2, 29);
      pdf.text('STATUS  ' + report.statusFilter, margin, 34);
      pdf.text('SEARCH  ' + report.searchFilter, pageWidth / 2, 34);

      const metrics = [
        ['SERVICES', String(report.services.length)],
        ['SERVICE VALUE', formatServiceExportMoney(report.totalServiceValue)],
        ['COMMISSION EARNED', formatServiceExportMoney(report.totalCommission)],
        ['PENDING ESTIMATE', formatServiceExportMoney(report.totalPendingCommission)],
      ];
      const gap = 3;
      const cardWidth = (pageWidth - margin * 2 - gap * 3) / 4;
      metrics.forEach((metric, index) => {
        const x = margin + index * (cardWidth + gap);
        pdf.setFillColor(238, 244, 246);
        pdf.roundedRect(x, 39, cardWidth, 16, 1.5, 1.5, 'F');
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(6);
        pdf.setTextColor(28, 120, 128);
        pdf.text(metric[0], x + 3, 45);
        pdf.setFontSize(9);
        pdf.setTextColor(20, 37, 54);
        pdf.text(metric[1], x + 3, 51);
      });

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8);
      pdf.setTextColor(20, 37, 54);
      pdf.text('TECHNICIAN COMMISSION SUMMARY', margin, 62);
      const technicianRows = report.technicianSummary.map(technician => [
        technician.name,
        String(technician.serviceCount),
        String(technician.releasedServices),
        formatServiceExportMoney(technician.serviceValue),
        formatServiceExportMoney(technician.commission),
        formatServiceExportMoney(technician.pendingCommission),
      ]);
      technicianRows.push([
        'Total',
        String(report.services.length),
        String(report.technicianSummary.reduce(
          (total, technician) => total + technician.releasedServices,
          0
        )),
        formatServiceExportMoney(report.totalServiceValue),
        formatServiceExportMoney(report.totalCommission),
        formatServiceExportMoney(report.totalPendingCommission),
      ]);
      pdf.autoTable({
        startY: 64,
        head: [[
          'Technician', 'Services', 'Released', 'Service value',
          'Commission earned', 'Pending estimate',
        ]],
        body: technicianRows,
        margin: { left: margin, right: margin, top: 25, bottom: 15 },
        theme: 'grid',
        styles: { font: 'helvetica', fontSize: 7, cellPadding: 1.5, textColor: [35, 49, 61] },
        headStyles: { fillColor: [28, 120, 128], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [244, 247, 248] },
        columnStyles: {
          1: { halign: 'right' },
          2: { halign: 'right' },
          3: { halign: 'right' },
          4: { halign: 'right' },
          5: { halign: 'right' },
        },
      });

      let detailStartY = pdf.lastAutoTable.finalY + 7;
      if (detailStartY + 25 > pageHeight - 15) {
        pdf.addPage();
        detailStartY = 28;
      }
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8);
      pdf.setTextColor(20, 37, 54);
      pdf.text('SERVICE DETAILS', margin, detailStartY);
      const detailRows = getServiceExportDetailRows(report).map(row => [
        ...row.slice(0, 9),
        formatServiceExportMoney(row[9]),
        formatServiceExportMoney(row[10]),
        formatServiceExportMoney(row[11]),
      ]);
      detailRows.push([
        'Totals', '', '', '', '', '', '', '', '',
        formatServiceExportMoney(report.totalServiceValue),
        formatServiceExportMoney(report.totalCommission),
        formatServiceExportMoney(report.totalPendingCommission),
      ]);
      pdf.autoTable({
        startY: detailStartY + 2,
        head: [[
          'Code', 'Date', 'Client', 'Unit', 'Branch', 'Technician', 'Status',
          'Issue', 'Service done', 'Value (PHP)', 'Earned (PHP)', 'Pending (PHP)',
        ]],
        body: detailRows,
        margin: { left: margin, right: margin, top: 25, bottom: 15 },
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 6.2,
          cellPadding: 0.8,
          overflow: 'linebreak',
          textColor: [35, 49, 61],
          valign: 'top',
        },
        headStyles: { fillColor: [20, 37, 54], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [244, 247, 248] },
        columnStyles: {
          9: { halign: 'right' },
          10: { halign: 'right' },
          11: { halign: 'right' },
        },
      });
      addReportPageFurniture(
        pdf,
        'Service & Commission Report',
        motherBoxLogo,
        margin,
        pageWidth,
        pageHeight
      );
      return pdf;
    }

    function buildCommissionPayoutPdf(jsPDF, request, motherBoxLogo) {
      const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 10;
      const items = request.items || [];
      const technicianGroups = getCommissionPayoutTechnicianGroups(request);
      const requestStatus = request.status === 'released' ? 'PAYOUT RELEASED' : 'REQUESTED';

      pdf.setFillColor(20, 37, 54);
      pdf.rect(0, 0, pageWidth, 23, 'F');
      pdf.addImage(motherBoxLogo, 'PNG', margin, 4, 15, 15);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(15);
      pdf.setTextColor(255, 255, 255);
      pdf.text('MOTHERBOX', margin + 19, 10);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.text('Commission Payout Request', margin + 19, 17);
      pdf.setFontSize(7);
      pdf.text('TECHNICIAN SERVICES', pageWidth - margin, 10, { align: 'right' });

      pdf.setTextColor(45, 59, 71);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(7);
      pdf.text('REQUEST ID  ' + request.requestId, margin, 30);
      pdf.text('STATUS  ' + requestStatus, pageWidth / 2, 30);
      pdf.setFont('helvetica', 'normal');
      pdf.text('REQUESTED  ' + (request.requestedAt || 'Date unavailable'), margin, 36);
      pdf.text('PREPARED BY  ' + (request.requestedBy || 'Not recorded'), pageWidth / 2, 36);

      const metrics = [
        ['COMMISSIONS', String(items.length)],
        ['TECHNICIANS', String(technicianGroups.length)],
      ];
      const gap = 4;
      const cardWidth = (pageWidth - margin * 2 - gap * (metrics.length - 1)) /
        metrics.length;
      metrics.forEach((metric, index) => {
        const x = margin + index * (cardWidth + gap);
        pdf.setFillColor(238, 244, 246);
        pdf.roundedRect(x, 42, cardWidth, 17, 1.5, 1.5, 'F');
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(6);
        pdf.setTextColor(28, 120, 128);
        pdf.text(metric[0], x + 3, 48);
        pdf.setFontSize(10);
        pdf.setTextColor(20, 37, 54);
        pdf.text(metric[1], x + 3, 55);
      });

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8);
      pdf.setTextColor(20, 37, 54);
      pdf.text('PAYOUT BY TECHNICIAN', margin, 67);
      let cursorY = 70;
      let lastContentY = cursorY;
      if (!technicianGroups.length) {
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8);
        pdf.setTextColor(45, 59, 71);
        pdf.text('No commissions are included in this payout request.', margin, cursorY + 5);
        lastContentY = cursorY + 8;
      }
      technicianGroups.forEach((group, groupIndex) => {
        if (cursorY + 30 > pageHeight - 15) {
          pdf.addPage();
          cursorY = 28;
        }
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(7);
        pdf.setTextColor(20, 37, 54);
        pdf.text('TECHNICIAN / ' + group.name, margin, cursorY + 4);
        pdf.setTextColor(28, 120, 128);
        pdf.text(
          'SUBTOTAL / ' + formatServiceExportMoney(group.amount),
          pageWidth - margin,
          cursorY + 4,
          { align: 'right' }
        );
        pdf.autoTable({
          startY: cursorY + 6,
          head: [[
            'Client', 'Unit code', 'Unit', 'Branch', 'Service done',
            'Released', 'Commission (PHP)', 'Payment / Labor (PHP)',
          ]],
          body: group.items.map(item => [
            item.clientName || 'Unnamed client',
            item.code || '',
            item.unit || '',
            item.branch || '',
            item.serviceDone || '',
            item.releasedAt || '',
            formatServiceExportMoney(item.commission),
            formatServiceExportMoney(item.payment),
          ]),
          margin: {
            left: margin,
            right: margin,
            top: 25,
            bottom: groupIndex === technicianGroups.length - 1 ? 27 : 15,
          },
          theme: 'grid',
          styles: {
            font: 'helvetica',
            fontSize: 7,
            cellPadding: 1.6,
            overflow: 'linebreak',
            textColor: [35, 49, 61],
            valign: 'top',
          },
          headStyles: { fillColor: [20, 37, 54], textColor: 255, fontStyle: 'bold' },
          alternateRowStyles: { fillColor: [244, 247, 248] },
          columnStyles: {
            0: { cellWidth: 36 },
            1: { cellWidth: 28 },
            2: { cellWidth: 34 },
            3: { cellWidth: 30 },
            4: { cellWidth: 'auto' },
            5: { cellWidth: 34, overflow: 'ellipsize' },
            6: { halign: 'right', cellWidth: 30 },
            7: { halign: 'right', cellWidth: 29 },
          },
        });
        lastContentY = pdf.lastAutoTable.finalY;
        cursorY = lastContentY + 8;
      });

      let signatureY;
      if (lastContentY + 12 > pageHeight - 13) {
        pdf.addPage();
        signatureY = 30;
      } else {
        signatureY = Math.max(lastContentY + 8, pageHeight - 23);
      }
      const signatureGap = 12;
      const signatureWidth = (pageWidth - margin * 2 - signatureGap) / 2;
      [
        ['RECEIVED BY / SIGNATURE', ''],
        ['APPROVED BY / SIGNATURE', ''],
      ].forEach((signature, index) => {
        const x = margin + index * (signatureWidth + signatureGap);
        pdf.setDrawColor(173, 185, 192);
        pdf.line(x, signatureY, x + signatureWidth, signatureY);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(6);
        pdf.setTextColor(45, 59, 71);
        pdf.text(signature[0], x, signatureY + 4);
      });

      addReportPageFurniture(
        pdf,
        'Commission Payout Request  |  ' + request.requestId,
        motherBoxLogo,
        margin,
        pageWidth,
        pageHeight
      );
      return pdf;
    }

    function getCommissionPayoutPdfFilename(request) {
      const requestSlug = String(request.requestId || 'request')
        .replace(/[^a-z0-9_-]+/gi, '-')
        .replace(/^-+|-+$/g, '')
        .toLowerCase() || 'request';
      return 'motherbox-commission-payout-' + requestSlug + '.pdf';
    }

    async function openCommissionPayoutPdf(request) {
      try {
        const [jsPDF, logo] = await Promise.all([
          loadPdfLibrary(),
          loadMotherBoxLogo(),
        ]);
        const pdf = buildCommissionPayoutPdf(jsPDF, request, logo);
        const blob = pdf.output('blob');
        if (currentCommissionPayoutPdfUrl) {
          URL.revokeObjectURL(currentCommissionPayoutPdfUrl);
        }
        currentCommissionPayoutPdf = pdf;
        currentCommissionPayoutPdfFilename = getCommissionPayoutPdfFilename(request);
        currentCommissionPayoutPdfUrl = URL.createObjectURL(blob);
        commissionPdfPreview.src = currentCommissionPayoutPdfUrl;
        downloadCommissionPdfButton.disabled = false;
        document.getElementById('commission-pdf-title').textContent =
          'Payout request / ' + request.requestId + '.';
        document.getElementById('commission-pdf-filename').textContent =
          currentCommissionPayoutPdfFilename;
        commissionPdfDialog.showModal();
      } catch (error) {
        serviceExportStatus.textContent = 'PAYOUT PDF PREVIEW FAILED / ' + error.message;
      }
    }

    document.getElementById('close-commission-pdf').addEventListener('click', () => {
      commissionPdfDialog.close();
    });
    document.getElementById('close-commission-pdf-secondary').addEventListener('click', () => {
      commissionPdfDialog.close();
    });
    commissionPdfDialog.addEventListener('click', event => {
      if (event.target === commissionPdfDialog) commissionPdfDialog.close();
    });
    commissionPdfDialog.addEventListener('close', () => {
      commissionPdfPreview.removeAttribute('src');
      downloadCommissionPdfButton.disabled = true;
      currentCommissionPayoutPdf = null;
      currentCommissionPayoutPdfFilename = '';
      if (currentCommissionPayoutPdfUrl) {
        URL.revokeObjectURL(currentCommissionPayoutPdfUrl);
        currentCommissionPayoutPdfUrl = '';
      }
    });
    downloadCommissionPdfButton.addEventListener('click', () => {
      if (!currentCommissionPayoutPdf) return;
      currentCommissionPayoutPdf.save(currentCommissionPayoutPdfFilename);
    });

    async function exportServiceReport() {
      if (exportServicesPdfButton.disabled || serviceExportInProgress) return;
      serviceExportInProgress = true;
      updateServiceExportButtons();
      serviceExportStatus.textContent = 'PREPARING PDF REPORT…';
      try {
        const report = buildServiceExportReport();
        const [jsPDF, logo] = await Promise.all([
          loadPdfLibrary(),
          loadMotherBoxLogo(),
        ]);
        buildServicePdf(jsPDF, report, logo).save(getServiceExportFilename(report));
        serviceExportStatus.textContent =
          'PDF REPORT EXPORTED / ' + report.services.length + ' SERVICES';
      } catch (error) {
        serviceExportStatus.textContent = 'PDF EXPORT FAILED / ' + error.message;
      } finally {
        serviceExportInProgress = false;
        updateServiceExportButtons();
      }
    }

    exportServicesPdfButton.addEventListener('click', exportServiceReport);

    async function refreshServices() {
      if (serviceRefreshInProgress) return;
      serviceRefreshInProgress = true;
      try {
        const result = await callBackend('services', { token });
        serviceContext = result;
        const snapshot = JSON.stringify({
          role: result.role,
          name: result.name,
          technicians: result.technicians,
          services: result.services,
        });
        if (snapshot !== lastServiceSnapshot) {
          const selectedServiceTechnician = serviceTechnicianSelect.value;
          const technicianOptions = result.technicians.map(technician =>
            new Option(technician.name || technician.username, technician.username)
          );
          serviceTechnicianSelect.replaceChildren(...technicianOptions);
          if (editingService) {
            const refreshedService = result.services.find(service =>
              service.rowNumber === editingService.rowNumber
            );
            if (refreshedService) editingService = refreshedService;
            setServiceFormMode(editingService);
            if (result.role === 'admin' && Array.from(serviceTechnicianSelect.options).some(option =>
              option.value === selectedServiceTechnician
            )) {
              serviceTechnicianSelect.value = selectedServiceTechnician;
            }
          } else {
            serviceTechnicianField.hidden = result.role !== 'admin';
            serviceTechnicianSelect.disabled = result.role !== 'admin';
            serviceTechnicianSelect.required = result.role === 'admin';
            if (result.role === 'admin') serviceTechnicianSelect.value = result.username;
          }
          const selectedTechnician = serviceTechnicianFilter.value;
          const serviceFilterTechnicians = new Map(result.technicians.map(technician => [
            technician.username,
            technician.name || technician.username,
          ]));
          result.services.forEach(service => {
            if (service.technicianUsername &&
                !serviceFilterTechnicians.has(service.technicianUsername)) {
              serviceFilterTechnicians.set(
                service.technicianUsername,
                service.technician || service.technicianUsername
              );
            }
          });
          serviceTechnicianFilter.replaceChildren(
            new Option('All technicians', ''),
            ...Array.from(serviceFilterTechnicians, ([username, name]) => new Option(name, username))
          );
          if (serviceFilterTechnicians.has(selectedTechnician)) {
            serviceTechnicianFilter.value = selectedTechnician;
          }
          document.getElementById('services-technician').textContent =
            (result.role === 'admin' ? 'ADMIN / ' : 'TECHNICIAN / ') + result.name;
          document.getElementById('account-name').textContent = result.username;
          const serviceValue = result.services.reduce((total, service) =>
            total + service.payment, 0
          );
          const earnedCommission = result.services.reduce((total, service) =>
            total + service.commission, 0
          );
          const pendingCommission = result.services.filter(commissionIsPending).reduce(
            (total, service) => total + calculateServiceCommission(service.payment),
            0
          );
          document.getElementById('services-value').textContent =
            formatServiceCurrency(serviceValue);
          document.getElementById('services-pending-commission').textContent =
            formatServiceCurrency(pendingCommission);
          document.getElementById('services-earned-commission').textContent =
            formatServiceCurrency(earnedCommission);
          renderTechnicianCommissions(result);
          renderCommissionLog(result.services);
          renderCommissionPayoutRequests(result.services);
          applyServiceFilters();
          lastServiceSnapshot = snapshot;
        }
        servicesStatus.textContent = 'CONNECTED / ' + result.name + ' / SYNCED ' +
          new Date(result.lastSync).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          });
        openServiceButton.disabled = false;
        document.querySelector('.shell').hidden = false;
      } catch (error) {
        if (error.message.includes('session expired')) {
          redirectToLogin(true);
          return;
        }
        servicesStatus.textContent = 'CONNECTION ISSUE / ' + error.message;
        openServiceButton.disabled = true;
        document.querySelector('.shell').hidden = false;
      } finally {
        serviceRefreshInProgress = false;
      }
    }

    if (!config.appsScriptUrl) {
      servicesStatus.textContent = 'Setup required: add the deployed Apps Script URL.';
      document.querySelector('.shell').hidden = false;
      return;
    }
    refreshServices();
    serviceRefreshTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refreshServices();
    }, SERVICES_REFRESH_INTERVAL_MS);
    pageRefreshTimer = serviceRefreshTimer;
    pageVisibilityHandler = () => {
      if (document.visibilityState === 'visible') refreshServices();
    };
    document.addEventListener('visibilitychange', pageVisibilityHandler);
    return;
  }

  if (unitsGrid) {
    const unitsStatus = document.getElementById('units-status');
    const unitDialog = document.getElementById('unit-dialog');
    const unitSearch = document.getElementById('unit-search');
    const unitStatusFilter = document.getElementById('unit-status-filter');
    const unitTechnicianFilter = document.getElementById('unit-technician-filter');
    const unitBranchFilter = document.getElementById('unit-branch-filter');
    const unitAttentionFilter = document.getElementById('unit-attention-filter');
    const unitSort = document.getElementById('unit-sort');
    const unitFilterSummary = document.getElementById('units-filter-summary');
    const unitFollowUpForm = document.getElementById('unit-follow-up-form');
    const unitFollowUpNote = document.getElementById('unit-follow-up-note');
    const unitFollowUpOwner = document.getElementById('unit-follow-up-owner');
    const unitFollowUpDueDate = document.getElementById('unit-follow-up-due-date');
    const unitFollowUpState = document.getElementById('unit-follow-up-state');
    const saveUnitFollowUpButton = document.getElementById('save-unit-follow-up');
    const completeUnitFollowUpButton = document.getElementById('complete-unit-follow-up');
    const repairRecordsDialog = document.getElementById('repair-records-dialog');
    const repairRecordList = document.getElementById('repair-record-list');
    const repairRecordsSubtitle = document.getElementById('repair-records-subtitle');
    const repairRecordsSync = document.getElementById('repair-record-sync');
    const viewRepairRecordsButton = document.getElementById('view-repair-records');
    const submitRepairButton = document.getElementById('submit-repair');
    const unitFormDialog = document.getElementById('unit-form-dialog');
    const unitForm = document.getElementById('unit-form');
    const unitFormFeedback = document.getElementById('unit-form-feedback');
    const unitFormSubmit = unitForm.querySelector('[type="submit"]');
    const repairOnlyFields = Array.from(unitForm.querySelectorAll('[data-repair-only]'));
    const standardFields = Array.from(unitForm.querySelectorAll(
      ':scope > .unit-form-field:not([data-repair-only]), :scope > .unit-form-inclusions'
    ));
    const standardRequiredFields = standardFields.flatMap(field =>
      Array.from(field.querySelectorAll('[required]'))
    );
    const youtubeUrlContainer = unitForm.querySelector('[data-youtube-only]');
    const youtubeUrlField = unitForm.elements.namedItem('Youtube URL');
    const findingsField = unitForm.elements.namedItem('Technician Findings');
    const videoStatusFields = Array.from(unitForm.querySelectorAll('[name="Video Status"]'));
    const videoStatusFieldset = unitForm.querySelector('.unit-form-video-status');
    const inclusionFields = Array.from(unitForm.querySelectorAll('[name="Inclusions"]'));
    const otherInclusionsField = unitForm.elements.namedItem('Other Inclusions');
    const laptopBagColorField = unitForm.elements.namedItem('Laptop Bag Color');
    const dateTransferredField = unitForm.elements.namedItem('Date Transferred to Technical');
    const warrantySelect = unitForm.elements.namedItem('Warranty');
    const clientPaysSelect = unitForm.elements.namedItem('Client Pays?');
    const warrantyClientPaymentField = unitForm.querySelector('[data-warranty-client-payment]');
    const inclusionConditionalFields = Array.from(unitForm.querySelectorAll('[data-inclusion-conditional]'));
    const technicianSelect = document.getElementById('unit-technician');
    const unitDialogTitle = document.getElementById('unit-dialog-title');
    const unitDialogSubtitle = document.getElementById('unit-dialog-subtitle');
    const unitDialogDetails = document.getElementById('unit-dialog-details');
    const unitActionFeedback = document.getElementById('unit-action-feedback');
    const statusMenuToggle = document.getElementById('set-status-menu-toggle');
    const statusMenu = document.getElementById('set-status-menu');
    const setReadyStatusButton = document.getElementById('set-status-ready');
    const setWarehouseStatusButton = document.getElementById('set-status-warehouse');
    const setTechnicalStatusButton = document.getElementById('set-status-technical');
    const replacementStatusButton = document.getElementById('set-status-replacement');
    const forWarehouseStatusButton = document.getElementById('set-status-for-warehouse');
    const pullOutStatusButton = document.getElementById('set-status-pull-out');
    const transferUnitOutButton = document.getElementById('transfer-unit-out');
    const releaseUnitToCustomerButton = document.getElementById('release-unit-to-customer');
    const assignmentSelect = document.getElementById('unit-assigned-technician');
    const assignTechnicianButton = document.getElementById('assign-technician');
    const unitTakeoverState = document.getElementById('unit-takeover-state');
    const unitTakeoverDialog = document.getElementById('unit-takeover-dialog');
    const unitTakeoverDialogForm = document.getElementById('unit-takeover-dialog-form');
    const unitTakeoverDialogTitle = document.getElementById('unit-takeover-dialog-title');
    const unitTakeoverDialogSubtitle = document.getElementById('unit-takeover-dialog-subtitle');
    const unitTakeoverDialogFeedback = document.getElementById('unit-takeover-dialog-feedback');
    const unitTakeoverReason = document.getElementById('unit-takeover-reason');
    const unitTakeoverSubmitButton = document.getElementById('submit-unit-takeover');
    const requestUnitTakeoverButton = document.getElementById('request-unit-takeover');
    const directUnitTakeoverButton = document.getElementById('direct-unit-takeover');
    const approveUnitTakeoverButton = document.getElementById('approve-unit-takeover');
    const declineUnitTakeoverButton = document.getElementById('decline-unit-takeover');
    const cancelUnitTakeoverButton = document.getElementById('cancel-unit-takeover');
    let unitsRefreshInProgress = false;
    let repairRecordsRefreshInProgress = false;
    let lastUnitsSnapshot = '';
    let lastUnitsRenderSnapshot = '';
    let lastRepairRecordsSnapshot = '';
    let lastTechnicianSnapshot = '';
    let currentUnits = [];
    let unitsMutationVersion = 0;
    let selectedUnit = null;
    let unitAccountUsername = '';
    let unitAccountRole = 'user';
    let unitTakeoverActionInProgress = false;
    let unitTakeoverDialogAction = 'request';
    let editingCode = '';
    let formIntent = 'create';
    let unitFollowUpFormDirty = false;
    const unitFollowUpDays = 7;

    [unitSearch, unitStatusFilter, unitTechnicianFilter, unitBranchFilter, unitAttentionFilter, unitSort]
      .forEach(control => {
        control.addEventListener(control === unitSearch ? 'input' : 'change', applyUnitFilters);
      });
    document.getElementById('unit-filter-reset').addEventListener('click', () => {
      unitSearch.value = '';
      unitStatusFilter.value = '';
      unitTechnicianFilter.value = '';
      unitBranchFilter.value = '';
      unitAttentionFilter.value = '';
      unitSort.value = 'newest';
      applyUnitFilters();
      unitSearch.focus();
    });
    [unitFollowUpNote, unitFollowUpOwner, unitFollowUpDueDate].forEach(field => {
      field.addEventListener('input', () => {
        unitFollowUpFormDirty = true;
      });
      field.addEventListener('change', () => {
        unitFollowUpFormDirty = true;
      });
    });
    unitFollowUpForm.addEventListener('submit', saveUnitFollowUp);
    completeUnitFollowUpButton.addEventListener('click', completeUnitFollowUp);
    requestUnitTakeoverButton.addEventListener('click', openUnitTakeoverDialog);
    directUnitTakeoverButton.addEventListener('click', openUnitTakeoverDialog);
    approveUnitTakeoverButton.addEventListener('click', () => handleUnitTakeover('approve'));
    declineUnitTakeoverButton.addEventListener('click', () => handleUnitTakeover('decline'));
    cancelUnitTakeoverButton.addEventListener('click', () => handleUnitTakeover('cancel'));
    unitTakeoverDialogForm.addEventListener('submit', event => {
      event.preventDefault();
      handleUnitTakeover(unitTakeoverDialogAction);
    });
    unitTakeoverDialog.addEventListener('cancel', event => {
      if (unitTakeoverActionInProgress) event.preventDefault();
    });
    document.getElementById('close-unit-takeover-dialog').addEventListener('click', () => {
      unitTakeoverDialog.close();
    });
    document.getElementById('cancel-unit-takeover-dialog').addEventListener('click', () => {
      unitTakeoverDialog.close();
    });

    unitDialog.querySelector('.unit-dialog-close').addEventListener('click', () => {
      unitDialog.close();
    });
    document.getElementById('close-repair-records').addEventListener('click', () => {
      repairRecordsDialog.close();
    });
    repairRecordsDialog.addEventListener('click', event => {
      if (event.target === repairRecordsDialog) repairRecordsDialog.close();
    });
    viewRepairRecordsButton.addEventListener('click', async () => {
      if (!selectedUnit || viewRepairRecordsButton.disabled) return;
      viewRepairRecordsButton.disabled = true;
      unitActionFeedback.textContent = 'ACCESSING REPAIR ARCHIVE…';
      try {
        const records = await callBackend('repairRecords', { token, code: selectedUnit.code });
        lastRepairRecordsSnapshot = JSON.stringify(records);
        renderRepairRecords(records, selectedUnit);
        repairRecordsSync.textContent = 'ARCHIVE SYNC / LIVE';
        unitActionFeedback.textContent = '';
        repairRecordsDialog.showModal();
      } catch (error) {
        if (error.message.includes('session expired')) {
          redirectToLogin(true);
          return;
        }
        unitActionFeedback.textContent = error.message;
      } finally {
        viewRepairRecordsButton.disabled = false;
      }
    });
    document.getElementById('open-unit-form').addEventListener('click', () => {
      openUnitForm(null, 'create');
    });
    document.getElementById('edit-unit').addEventListener('click', () => {
      if (selectedUnit) openUnitForm(selectedUnit, 'edit');
    });
    submitRepairButton.addEventListener('click', () => {
      if (selectedUnit) openUnitForm(selectedUnit, 'repair');
    });
    statusMenuToggle.addEventListener('click', () => {
      const isOpening = statusMenu.hidden;
      statusMenu.hidden = !isOpening;
      statusMenuToggle.setAttribute('aria-expanded', String(isOpening));
      if (isOpening) {
        const enabledOption = statusMenu.querySelector('button:not(:disabled)');
        if (enabledOption) enabledOption.focus();
      }
    });
    videoStatusFields.forEach(field => {
      field.addEventListener('change', updateYoutubeUrlVisibility);
    });
    warrantySelect.addEventListener('change', updateWarrantyPaymentVisibility);
    inclusionFields.forEach(field => field.addEventListener('change', updateInclusionVisibility));
    assignTechnicianButton.addEventListener('click', async () => {
      if (!selectedUnit || assignTechnicianButton.disabled) return;
      assignTechnicianButton.disabled = true;
      unitActionFeedback.textContent = 'UPDATING TECHNICIAN ASSIGNMENT…';
      try {
        const result = await callBackend('assignTechnician', {
          token,
          code: selectedUnit.code,
          technicianUsername: assignmentSelect.value,
        });
        const updatedUnit = await syncUpdatedUnit(result, selectedUnit.code);
        if (updatedUnit) {
          showUnitDetails(updatedUnit);
        } else {
          const assignedUsername = assignmentSelect.value;
          const assignedName = assignmentSelect.selectedOptions[0].textContent;
          selectedUnit.technicianUsername = assignedUsername;
          selectedUnit.technician = assignedName;
          const technicianDetail = selectedUnit.details.find(detail => detail.label === 'Technician');
          if (technicianDetail) technicianDetail.value = assignedName;
          showUnitDetails(selectedUnit);
        }
        unitActionFeedback.textContent = 'TECHNICIAN ASSIGNED / RECORD REMAINS LOCKED';
      } catch (error) {
        if (error.message.includes('session expired')) {
          redirectToLogin(true);
          return;
        }
        unitActionFeedback.textContent = error.message;
      } finally {
        assignTechnicianButton.disabled = Boolean(selectedUnit && selectedUnit.technicianUsername);
      }
    });
    setReadyStatusButton.addEventListener('click', async () => {
      statusMenu.hidden = true;
      statusMenuToggle.setAttribute('aria-expanded', 'false');
      if (!selectedUnit || setReadyStatusButton.disabled) return;
      setReadyStatusButton.disabled = true;
      unitActionFeedback.textContent = 'UPDATING UNIT STATUS…';
      try {
        const result = await callBackend('markUnitReady', { token, code: selectedUnit.code });
        const updatedUnit = await syncUpdatedUnit(result, selectedUnit.code);
        if (updatedUnit) showUnitDetails(updatedUnit);
        unitActionFeedback.textContent = 'STATUS SET / TRANSFER OUT REQUIRED TO SAVE DEPARTURE DATE';
      } catch (error) {
        if (error.message.includes('session expired')) {
          redirectToLogin(true);
          return;
        }
        unitActionFeedback.textContent = error.message;
      } finally {
        setReadyStatusButton.disabled = Boolean(selectedUnit && selectedUnit.status !== 'In Repair');
      }
    });
    pullOutStatusButton.addEventListener('click', async () => {
      statusMenu.hidden = true;
      statusMenuToggle.setAttribute('aria-expanded', 'false');
      if (!selectedUnit || pullOutStatusButton.disabled) return;
      pullOutStatusButton.disabled = true;
      unitActionFeedback.textContent = 'SETTING PULL OUT STATUS…';
      try {
        const result = await callBackend('markUnitPullOut', { token, code: selectedUnit.code });
        const updatedUnit = await syncUpdatedUnit(result, selectedUnit.code);
        if (updatedUnit) showUnitDetails(updatedUnit);
        unitActionFeedback.textContent = 'PULL OUT STATUS SET / TRANSFER OUT REQUIRED TO SAVE DEPARTURE DATE';
      } catch (error) {
        if (error.message.includes('session expired')) {
          redirectToLogin(true);
          return;
        }
        unitActionFeedback.textContent = error.message;
      } finally {
        pullOutStatusButton.disabled = Boolean(selectedUnit && selectedUnit.status === 'Pull Out');
      }
    });
    forWarehouseStatusButton.addEventListener('click', async () => {
      statusMenu.hidden = true;
      statusMenuToggle.setAttribute('aria-expanded', 'false');
      if (!selectedUnit || forWarehouseStatusButton.disabled) return;
      forWarehouseStatusButton.disabled = true;
      unitActionFeedback.textContent = 'SETTING FOR WAREHOUSE STATUS…';
      try {
        const result = await callBackend('markUnitForWarehouse', { token, code: selectedUnit.code });
        const updatedUnit = await syncUpdatedUnit(result, selectedUnit.code);
        if (updatedUnit) showUnitDetails(updatedUnit);
        unitActionFeedback.textContent = 'FOR WAREHOUSE STATUS SET / SEND TO WAREHOUSE REQUIRED';
      } catch (error) {
        if (error.message.includes('session expired')) {
          redirectToLogin(true);
          return;
        }
        unitActionFeedback.textContent = error.message;
      } finally {
        forWarehouseStatusButton.disabled = Boolean(
          selectedUnit && selectedUnit.status === 'For Warehouse'
        );
      }
    });
    [setWarehouseStatusButton, setTechnicalStatusButton].forEach(button => {
      button.addEventListener('click', async () => {
        statusMenu.hidden = true;
        statusMenuToggle.setAttribute('aria-expanded', 'false');
        if (!selectedUnit || button.disabled) return;
        const nextStatus = button === setWarehouseStatusButton ? 'Warehouse' : 'In Repair';
        button.disabled = true;
        unitActionFeedback.textContent = nextStatus === 'Warehouse'
          ? 'TRANSFERRING UNIT TO WAREHOUSE…'
          : 'RETURNING UNIT TO TECHNICAL…';
        try {
          const result = await callBackend('setWarehouseStatus', {
            token,
            code: selectedUnit.code,
            status: nextStatus,
          });
          const updatedUnit = await syncUpdatedUnit(result, selectedUnit.code);
          if (updatedUnit) showUnitDetails(updatedUnit);
          unitActionFeedback.textContent = 'STATUS UPDATED / TRANSFER DATE SAVED';
        } catch (error) {
          if (error.message.includes('session expired')) {
            redirectToLogin(true);
            return;
          }
          unitActionFeedback.textContent = error.message;
        } finally {
          button.disabled = false;
        }
      });
    });
    replacementStatusButton.addEventListener('click', async () => {
      statusMenu.hidden = true;
      statusMenuToggle.setAttribute('aria-expanded', 'false');
      if (!selectedUnit || replacementStatusButton.disabled) return;
      replacementStatusButton.disabled = true;
      unitActionFeedback.textContent = 'SETTING FOR REPLACEMENT STATUS…';
      try {
        const result = await callBackend('setWarehouseStatus', {
          token,
          code: selectedUnit.code,
          status: 'For Replacement',
        });
        const updatedUnit = await syncUpdatedUnit(result, selectedUnit.code);
        if (updatedUnit) showUnitDetails(updatedUnit);
        unitActionFeedback.textContent = 'STATUS UPDATED / UNIT MARKED FOR REPLACEMENT';
      } catch (error) {
        if (error.message.includes('session expired')) {
          redirectToLogin(true);
          return;
        }
        unitActionFeedback.textContent = error.message;
      } finally {
        replacementStatusButton.disabled = Boolean(
          selectedUnit && !['In Repair', 'Ready for Release'].includes(selectedUnit.status)
        );
      }
    });
    transferUnitOutButton.addEventListener('click', async () => {
      if (!selectedUnit || transferUnitOutButton.disabled) return;
      transferUnitOutButton.disabled = true;
      const isReplacement = selectedUnit.status === 'For Replacement';
      const isForWarehouse = selectedUnit.status === 'For Warehouse';
      const isPullOut = selectedUnit.status === 'Pull Out';
      unitActionFeedback.textContent = isReplacement
        ? 'REPLACING UNIT…'
        : isForWarehouse
          ? 'TRANSFERRING UNIT TO WAREHOUSE…'
          : isPullOut
            ? 'PULLING OUT UNIT TO CUSTOMER…'
            : 'TRANSFERRING UNIT TO BRANCH…';
      try {
        if (isReplacement) {
          const result = await callBackend('setWarehouseStatus', {
            token,
            code: selectedUnit.code,
            status: 'Replaced',
          });
          const updatedUnit = await syncUpdatedUnit(result, selectedUnit.code);
          if (updatedUnit) showUnitDetails(updatedUnit);
          unitActionFeedback.textContent = 'UNIT REPLACED / REPLACEMENT DATE SAVED';
          return;
        }
        if (isForWarehouse) {
          const result = await callBackend('setWarehouseStatus', {
            token,
            code: selectedUnit.code,
            status: 'Warehouse',
          });
          const updatedUnit = await syncUpdatedUnit(result, selectedUnit.code);
          if (updatedUnit) showUnitDetails(updatedUnit);
          unitActionFeedback.textContent = 'UNIT SENT TO WAREHOUSE / TRANSFER DATE SAVED';
          return;
        }
        const result = await callBackend('transferUnitOut', { token, code: selectedUnit.code });
        const updatedUnit = await syncUpdatedUnit(result, selectedUnit.code);
        if (updatedUnit) showUnitDetails(updatedUnit);
        unitActionFeedback.textContent = result.customerReleased
          ? 'UNIT PULLED OUT / RELEASED TO CUSTOMER'
          : 'UNIT TRANSFERRED TO BRANCH';
      } catch (error) {
        if (error.message.includes('session expired')) {
          redirectToLogin(true);
          return;
        }
        unitActionFeedback.textContent = error.message;
      } finally {
        transferUnitOutButton.disabled = false;
      }
    });
    releaseUnitToCustomerButton.addEventListener('click', async () => {
      if (!selectedUnit || releaseUnitToCustomerButton.disabled) return;
      releaseUnitToCustomerButton.disabled = true;
      unitActionFeedback.textContent = 'RELEASING UNIT TO CUSTOMER…';
      try {
        const result = await callBackend('releaseUnitToCustomer', {
          token,
          code: selectedUnit.code,
        });
        const updatedUnit = await syncUpdatedUnit(result, selectedUnit.code);
        if (updatedUnit) showUnitDetails(updatedUnit);
        unitActionFeedback.textContent = result.status === 'Pulled Out'
          ? 'PULLED-OUT UNIT RELEASED TO CUSTOMER'
          : 'UNIT RELEASED TO CUSTOMER';
      } catch (error) {
        if (error.message.includes('session expired')) {
          redirectToLogin(true);
          return;
        }
        unitActionFeedback.textContent = error.message;
      } finally {
        releaseUnitToCustomerButton.disabled = false;
      }
    });
    document.getElementById('close-unit-form').addEventListener('click', () => {
      unitFormDialog.close();
    });
    unitFormDialog.addEventListener('click', event => {
      if (event.target === unitFormDialog) unitFormDialog.close();
    });
    unitDialog.addEventListener('click', event => {
      if (event.target === unitDialog) unitDialog.close();
      else if (!statusMenu.contains(event.target) && !statusMenuToggle.contains(event.target)) {
        statusMenu.hidden = true;
        statusMenuToggle.setAttribute('aria-expanded', 'false');
      }
    });
    window.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      if (unitFormDialog.open) {
        event.preventDefault();
        unitFormDialog.close();
      } else if (repairRecordsDialog.open) {
        event.preventDefault();
        repairRecordsDialog.close();
      } else if (unitDialog.open && !statusMenu.hidden) {
        event.preventDefault();
        statusMenu.hidden = true;
        statusMenuToggle.setAttribute('aria-expanded', 'false');
        statusMenuToggle.focus();
      } else if (unitDialog.open) {
        event.preventDefault();
        unitDialog.close();
      }
    });

    unitForm.addEventListener('submit', async event => {
      event.preventDefault();
      unitFormSubmit.disabled = true;
      const creating = formIntent === 'create';
      unitFormFeedback.textContent = creating ? 'SAVING UNIT…' :
        formIntent === 'repair' ? 'SUBMITTING REPAIR RECORD…' : 'SAVING CHANGES…';
      try {
        const fields = {};
        if (formIntent === 'repair') {
          const selectedVideoStatus = videoStatusFieldset.querySelector(':checked');
          if (!selectedVideoStatus) {
            unitFormFeedback.textContent = 'SELECT ONE VIDEO STATUS.';
            videoStatusFieldset.querySelector('input').focus();
            unitFormSubmit.disabled = false;
            return;
          }
          fields['Technician Findings'] = findingsField.value;
          fields['Video Status'] = selectedVideoStatus.value;
          fields['Youtube URL'] = fields['Video Status'] === 'Youtube' ? youtubeUrlField.value : '';
        } else {
          Array.from(unitForm.elements).forEach(input => {
            if (!input.name || input.type === 'radio' && !input.checked ||
              input.type === 'checkbox' || input.name === 'Other Inclusions' ||
              input.name === 'Date Transferred to Technical') return;
            if (input.closest('[data-repair-only]')) return;
            fields[input.name === 'Date Received' ? 'Date Receveived' : input.name] = input.value;
          });
          fields.Inclusions = inclusionFields.filter(field => field.checked).map(field => field.value);
          fields['Other Inclusions'] = otherInclusionsField.value;
          fields['Laptop Bag Color'] = laptopBagColorField.value;
        }
        const action = creating ? 'createUnit' : formIntent === 'repair' ? 'submitRepairRecord' : 'updateUnit';
        const result = await callBackend(
          action,
          {
            token,
            originalCode: editingCode,
            fields,
          }
        );
        unitForm.reset();
        unitFormDialog.close();
        unitFormFeedback.textContent = '';
        const updatedCode = editingCode || result.code || fields.Code;
        const updatedUnit = action === 'updateUnit'
          ? await syncUpdatedUnit(result, updatedCode)
          : (await refreshUnits() || []).find(unit => unit.code === updatedCode);
        if (updatedUnit) showUnitDetails(updatedUnit);
      } catch (error) {
        if (error.message.includes('session expired')) {
          redirectToLogin(true);
          return;
        }
        unitFormFeedback.textContent = error.message;
      } finally {
        unitFormSubmit.disabled = false;
      }
    });

    function openUnitForm(unit, intent) {
      formIntent = intent;
      editingCode = unit ? unit.code : '';
      unitForm.reset();
      if (!unit) {
        const today = new Date();
        dateTransferredField.value = [
          today.getFullYear(),
          String(today.getMonth() + 1).padStart(2, '0'),
          String(today.getDate()).padStart(2, '0'),
        ].join('-');
      }
      unitForm.elements.Technician.disabled = false;
      unitFormFeedback.textContent = '';
      repairOnlyFields.forEach(field => {
        field.hidden = intent !== 'repair';
      });
      standardFields.forEach(field => {
        field.hidden = intent === 'repair';
      });
      standardRequiredFields.forEach(field => {
        field.required = intent !== 'repair';
      });
      findingsField.required = intent === 'repair';
      videoStatusFields.forEach(field => {
        field.required = intent === 'repair';
      });
      youtubeUrlField.required = false;
      inclusionConditionalFields.forEach(field => {
        field.hidden = true;
      });
      otherInclusionsField.required = false;
      laptopBagColorField.required = false;
      const formTitle = unitFormDialog.querySelector('.unit-dialog-heading h2');
      const titleText = intent === 'create' ? 'Register a unit' :
        intent === 'repair' ? 'Submit repair record' : 'Edit unit record';
      unitFormDialog.querySelector('#unit-form-overline').textContent =
        intent === 'repair' ? 'TECHNICAL SERVICE / REPAIR' : 'NEW CLIENT WORKSTATION';
      unitFormDialog.querySelector('#unit-form-subtitle').textContent =
        intent === 'repair' ? 'Record the technician findings and video handoff.' :
          'Enter the client and repair details. Code, client name, and unit are required.';
      const titleAccent = document.createElement('span');
      titleAccent.textContent = '.';
      formTitle.replaceChildren(document.createTextNode(titleText), titleAccent);
      unitFormSubmit.textContent =
        intent === 'create' ? 'SAVE UNIT' :
          intent === 'repair' ? 'SUBMIT REPAIR RECORD' : 'SAVE CHANGES';

      if (unit) {
        unit.details.forEach(detail => {
          if (detail.label === 'Inclusions') return;
          if (intent === 'repair' && ['Technician Findings', 'Video Status', 'Youtube URL'].includes(detail.label)) {
            return;
          }
          const fieldName = detail.label === 'Date Receveived' ? 'Date Received' : detail.label;
          const field = unitForm.elements.namedItem(fieldName);
          if (field && typeof field.value !== 'undefined') field.value = detail.value || '';
        });
        const inclusionsDetail = unit.details.find(detail => detail.label === 'Inclusions');
        const inclusionValues = String(inclusionsDetail && inclusionsDetail.value || '').split('; ');
        inclusionFields.forEach(field => {
          field.checked = inclusionValues.includes(field.value) ||
            field.value === 'Others' && inclusionValues.some(value => value.startsWith('Others: '));
        });
        const otherValue = inclusionValues.find(value => value.startsWith('Others: '));
        otherInclusionsField.value = otherValue ? otherValue.slice('Others: '.length) : '';
        const bagColorDetail = unit.details.find(detail => detail.label === 'Laptop Bag Color');
        laptopBagColorField.value = bagColorDetail ? bagColorDetail.value : '';
        if (intent !== 'repair') {
          updateInclusionVisibility();
        }
        unitForm.elements.Technician.value = unit.technicianUsername || '';
        unitForm.elements.Technician.disabled = Boolean(unit.technicianUsername);
      }
      updateWarrantyPaymentVisibility();
      updateYoutubeUrlVisibility();

      unitFormDialog.showModal();
      if (intent === 'repair') {
        findingsField.focus();
      } else {
        unitForm.elements.Code.focus();
      }
    }

    function updateYoutubeUrlVisibility() {
      const selectedVideoStatus = videoStatusFieldset.querySelector(':checked');
      const youtubeSelected = selectedVideoStatus && selectedVideoStatus.value === 'Youtube';
      youtubeUrlContainer.hidden = formIntent !== 'repair' || !youtubeSelected;
      youtubeUrlField.required = formIntent === 'repair' && youtubeSelected;
      if (!youtubeSelected) youtubeUrlField.value = '';
    }

    function updateWarrantyPaymentVisibility() {
      const needsPaymentAnswer = formIntent !== 'repair' &&
        /^without warranty$/i.test(warrantySelect.value.trim());
      warrantyClientPaymentField.hidden = !needsPaymentAnswer;
      clientPaysSelect.required = needsPaymentAnswer;
      if (!needsPaymentAnswer) clientPaysSelect.value = '';
    }

    function updateInclusionVisibility() {
      const selectedInclusions = inclusionFields.filter(field => field.checked).map(field => field.value);
      const hasOtherInclusions = selectedInclusions.includes('Others');
      const hasLaptopBag = selectedInclusions.includes('Laptop Bag');
      const otherField = unitForm.querySelector('[data-other-inclusions]');
      const bagColorField = unitForm.querySelector('[data-bag-color]');
      otherField.hidden = !hasOtherInclusions;
      bagColorField.hidden = !hasLaptopBag;
      otherInclusionsField.required = hasOtherInclusions;
      laptopBagColorField.required = hasLaptopBag;
      if (!hasOtherInclusions) otherInclusionsField.value = '';
      if (!hasLaptopBag) laptopBagColorField.value = '';
    }

    function unitStatusIsTerminal(status) {
      return ['At Branch', 'Released', 'Pulled Out', 'Replaced'].includes(status);
    }

    function unitFollowUpIsClosed(unit) {
      return ['Released', 'Replaced'].includes(unit.status) ||
        unit.status === 'Pulled Out' && Boolean(unitDateDetail(unit, 'Released At'));
    }

    function parseUnitDate(dateValue) {
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateValue || ''));
      if (!match) return null;
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      const date = new Date(Date.UTC(year, month - 1, day));
      if (date.getUTCFullYear() !== year ||
          date.getUTCMonth() !== month - 1 ||
          date.getUTCDate() !== day) return null;
      return date.getTime();
    }

    function localDateString(date) {
      return [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, '0'),
        String(date.getDate()).padStart(2, '0'),
      ].join('-');
    }

    function calendarDaysBetween(startDate, endDate) {
      const start = parseUnitDate(startDate);
      const end = parseUnitDate(endDate);
      if (start === null || end === null || end < start) return null;
      return Math.floor((end - start) / 86400000);
    }

    function unitDateDetail(unit, label) {
      const detail = (unit.details || []).find(item => item.label === label);
      return detail ? detail.value : '';
    }

    function unitHasOpenFollowUp(unit) {
      const followUp = unit.followUp || {};
      return Boolean(followUp.note && followUp.dueDate && followUp.ownerUsername &&
        !followUp.completedAt);
    }

    function canEditUnitFollowUp(unit) {
      if (unitFollowUpIsClosed(unit)) return false;
      if (unitAccountRole === 'admin' || !unitHasOpenFollowUp(unit)) return true;
      return unit.followUp.ownerUsername === unitAccountUsername;
    }

    function unitFollowUpIsOverdue(unit) {
      if (!unitHasOpenFollowUp(unit)) return false;
      const today = new Date();
      const todayValue = [
        today.getFullYear(),
        String(today.getMonth() + 1).padStart(2, '0'),
        String(today.getDate()).padStart(2, '0'),
      ].join('-');
      return unit.followUp.dueDate < todayValue;
    }

    function renderUnitFollowUp(unit) {
      const followUp = unit.followUp || {};
      const open = unitHasOpenFollowUp(unit);
      const followUpClosed = unitFollowUpIsClosed(unit);
      const canEdit = canEditUnitFollowUp(unit);
      const overdue = unitFollowUpIsOverdue(unit);
      const lastCompletedAt = followUp.lastCompletedAt || followUp.completedAt;
      const lastCompletedBy = followUp.lastCompletedByName ||
        followUp.lastCompletedByUsername || 'NOT RECORDED';
      unitFollowUpState.dataset.overdue = String(overdue);
      if (open) {
        const ownerOption = Array.from(unitFollowUpOwner.options)
          .find(option => option.value === followUp.ownerUsername);
        if (!ownerOption) {
          unitFollowUpOwner.add(new Option(
            followUp.ownerName || followUp.ownerUsername,
            followUp.ownerUsername
          ));
        }
        unitFollowUpNote.value = followUp.note;
        unitFollowUpOwner.value = followUp.ownerUsername;
        unitFollowUpDueDate.value = followUp.dueDate;
        const followUpState = [
          followUpClosed ? 'CLOSED UNIT / ACTION STILL OPEN' : overdue ? 'OVERDUE' : 'OPEN',
          'DUE ' + followUp.dueDate,
          'OWNER ' + (followUp.ownerName || followUp.ownerUsername),
        ];
        if (lastCompletedAt) {
          followUpState.push(
            'LAST FOLLOW-UP COMPLETED ' + lastCompletedAt + ' / BY ' + lastCompletedBy
          );
        }
        if (!followUpClosed && unitAccountRole !== 'admin' &&
            followUp.ownerUsername !== unitAccountUsername) {
          followUpState.push('ASK AN ADMIN TO UPDATE THIS FOLLOW-UP');
        }
        unitFollowUpState.textContent = followUpState.join(' / ');
      } else {
        unitFollowUpNote.value = '';
        unitFollowUpOwner.value = unitAccountRole === 'admin' ? '' : unitAccountUsername;
        unitFollowUpDueDate.value = '';
        unitFollowUpState.textContent = lastCompletedAt
          ? 'LAST FOLLOW-UP COMPLETED / ' + lastCompletedAt + ' / BY ' + lastCompletedBy
          : followUpClosed ? 'CLOSED UNIT / NO OPEN FOLLOW-UP' : 'NO OPEN FOLLOW-UP';
      }
      unitFollowUpNote.disabled = !canEdit;
      unitFollowUpOwner.disabled = !canEdit || unitAccountRole !== 'admin';
      unitFollowUpDueDate.disabled = !canEdit;
      saveUnitFollowUpButton.disabled = !canEdit;
      saveUnitFollowUpButton.textContent = open ? 'UPDATE FOLLOW-UP' : 'SCHEDULE FOLLOW-UP';
      completeUnitFollowUpButton.hidden = !open;
      unitFollowUpFormDirty = false;
    }

    function showUnitDetails(unit, options) {
      const refreshOnly = options && options.refreshOnly;
      const unitChanged = !selectedUnit || selectedUnit.code !== unit.code;
      selectedUnit = unit;
      if (!refreshOnly || unitChanged) unitTakeoverReason.value = '';
      if (!refreshOnly) unitActionFeedback.textContent = '';
      unitDialogTitle.textContent = unit.clientName || 'Unnamed client';
      unitDialogSubtitle.textContent = 'UNIT RECORD / ' + (unit.code || 'NO CODE');
      unitDialogDetails.replaceChildren();
      unit.details.forEach(detail => {
        const row = document.createElement('div');
        row.className = 'unit-card-detail';
        const label = document.createElement('dt');
        label.textContent = detail.label;
        const value = document.createElement('dd');
        value.textContent = detail.value || '—';
        row.append(label, value);
        unitDialogDetails.append(row);
      });
      const readyDate = unit.details.find(detail => detail.label === 'Date Left Technical');
      const releasedAt = unit.details.find(detail => detail.label === 'Released At');
      const transferredBy = unit.details.find(detail => detail.label === 'Transferred to Branch By');
      const releasedBy = unit.details.find(detail => detail.label === 'Released by');
      const statusDetail = unit.details.find(detail => detail.label === 'Status');
      const status = unit.status || (statusDetail && statusDetail.value) ||
        (releasedAt && releasedAt.value ? 'Released' :
          transferredBy && transferredBy.value || releasedBy && releasedBy.value ? 'At Branch' :
            readyDate && readyDate.value ? 'Ready for Release' : 'In Repair');
      const technicianAssigned = Boolean(unit.technicianUsername);
      assignmentSelect.disabled = technicianAssigned;
      assignTechnicianButton.disabled = technicianAssigned;
      assignTechnicianButton.textContent = technicianAssigned ? 'ASSIGNED' : 'ASSIGN';
      statusMenuToggle.hidden = !['In Repair', 'Ready for Release', 'Warehouse', 'For Replacement', 'For Warehouse'].includes(status);
      if (!refreshOnly) {
        statusMenu.hidden = true;
        statusMenuToggle.setAttribute('aria-expanded', 'false');
      }
      setReadyStatusButton.disabled = status !== 'In Repair';
      setWarehouseStatusButton.disabled = status !== 'For Warehouse';
      setTechnicalStatusButton.disabled = !['Warehouse', 'For Replacement'].includes(status);
      replacementStatusButton.disabled = !['In Repair', 'Ready for Release'].includes(status);
      forWarehouseStatusButton.disabled = !['In Repair', 'Ready for Release'].includes(status);
      pullOutStatusButton.disabled = !['In Repair', 'Ready for Release', 'For Warehouse'].includes(status);
      transferUnitOutButton.hidden = !['Ready for Release', 'Pull Out', 'For Replacement', 'For Warehouse'].includes(status);
      releaseUnitToCustomerButton.hidden =
        !['At Branch', 'Pulled Out'].includes(status) || Boolean(releasedAt && releasedAt.value);
      releaseUnitToCustomerButton.disabled = false;
      transferUnitOutButton.textContent = status === 'For Replacement'
        ? 'REPLACE UNIT'
        : status === 'For Warehouse'
          ? 'SEND TO WAREHOUSE'
          : status === 'Pull Out'
            ? 'PULL OUT TO CUSTOMER'
            : 'TRANSFER TO BRANCH';
      transferUnitOutButton.disabled = false;
      submitRepairButton.hidden = status !== 'In Repair';
      viewRepairRecordsButton.hidden = !(unit.repairRecordCount > 0);
      viewRepairRecordsButton.textContent = 'VIEW REPAIR RECORDS';
      viewRepairRecordsButton.setAttribute(
        'aria-label',
        'View Repair Records, ' + String(unit.repairRecordCount || 0) + ' saved'
      );
      assignmentSelect.value = unit.technicianUsername || '';
      renderUnitTakeover(unit);
      if (!refreshOnly || unitChanged || !unitFollowUpFormDirty) {
        renderUnitFollowUp(unit);
      }
      if (!unitDialog.open) unitDialog.showModal();
    }

    function applyUpdatedUnit(snapshot) {
      if (!snapshot || !snapshot.code) return null;
      const currentUnit = currentUnits.find(unit => unit.code === snapshot.code);
      if (!currentUnit) return null;

      const technicianUsername = String(
        snapshot.technicianUsername || snapshot.technician || ''
      ).trim().toLowerCase();
      const technicianOption = Array.from(assignmentSelect.options)
        .find(option => option.value === technicianUsername);
      const updatedUnit = {
        ...currentUnit,
        ...snapshot,
        technicianUsername,
        technician: technicianOption ? technicianOption.textContent : technicianUsername,
        repairRecordCount: currentUnit.repairRecordCount,
        details: snapshot.details.map(detail => ({
          ...detail,
          value: detail.label === 'Technician' && technicianOption
            ? technicianOption.textContent
            : detail.value,
        })),
      };

      currentUnits = currentUnits.map(unit =>
        unit.code === updatedUnit.code ? updatedUnit : unit
      );
      unitsMutationVersion += 1;
      lastUnitsSnapshot = JSON.stringify(currentUnits);
      updateUnitFilterOptions(currentUnits);
      applyUnitFilters();
      return updatedUnit;
    }

    async function syncUpdatedUnit(result, code) {
      const updatedUnit = result && result.unit && applyUpdatedUnit(result.unit);
      if (updatedUnit) return updatedUnit;
      const units = await refreshUnits();
      return units && units.find(unit => unit.code === code);
    }

    async function saveUnitFollowUp(event) {
      event.preventDefault();
      if (!selectedUnit || !canEditUnitFollowUp(selectedUnit) ||
          !unitFollowUpForm.reportValidity()) return;
      if (unitAccountRole !== 'admin' && unitFollowUpOwner.value !== unitAccountUsername) {
        unitFollowUpState.textContent = 'ONLY ADMINISTRATORS CAN ASSIGN FOLLOW-UPS TO OTHERS';
        return;
      }
      const code = selectedUnit.code;
      const fields = [unitFollowUpNote, unitFollowUpOwner, unitFollowUpDueDate];
      fields.forEach(field => { field.disabled = true; });
      saveUnitFollowUpButton.disabled = true;
      completeUnitFollowUpButton.disabled = true;
      unitFollowUpState.textContent = 'SAVING FOLLOW-UP…';
      try {
        const result = await callBackend('saveUnitFollowUp', {
          token,
          code,
          note: unitFollowUpNote.value,
          ownerUsername: unitFollowUpOwner.value,
          dueDate: unitFollowUpDueDate.value,
        });
        const updatedUnit = await syncUpdatedUnit(result, code);
        if (!updatedUnit) throw new Error('The saved unit could not be refreshed.');
        unitFollowUpFormDirty = false;
        showUnitDetails(updatedUnit, { refreshOnly: true });
        unitActionFeedback.textContent = 'FOLLOW-UP SAVED';
      } catch (error) {
        if (error.message.includes('session expired')) {
          redirectToLogin(true);
          return;
        }
        unitFollowUpState.textContent = 'SAVE FAILED / ' + error.message;
      } finally {
        const canEdit = Boolean(selectedUnit && canEditUnitFollowUp(selectedUnit));
        fields.forEach((field, index) => {
          field.disabled = !canEdit || (index === 1 && unitAccountRole !== 'admin');
        });
        saveUnitFollowUpButton.disabled = !canEdit;
        completeUnitFollowUpButton.disabled = false;
      }
    }

    async function completeUnitFollowUp() {
      if (!selectedUnit || completeUnitFollowUpButton.disabled) return;
      const code = selectedUnit.code;
      const fields = [unitFollowUpNote, unitFollowUpOwner, unitFollowUpDueDate];
      fields.forEach(field => { field.disabled = true; });
      saveUnitFollowUpButton.disabled = true;
      completeUnitFollowUpButton.disabled = true;
      unitFollowUpState.textContent = 'MARKING FOLLOW-UP COMPLETE…';
      try {
        const result = await callBackend('completeUnitFollowUp', { token, code });
        const updatedUnit = await syncUpdatedUnit(result, code);
        if (!updatedUnit) throw new Error('The saved unit could not be refreshed.');
        unitFollowUpFormDirty = false;
        showUnitDetails(updatedUnit, { refreshOnly: true });
        unitActionFeedback.textContent = 'FOLLOW-UP COMPLETED';
      } catch (error) {
        if (error.message.includes('session expired')) {
          redirectToLogin(true);
          return;
        }
        unitFollowUpState.textContent = 'COMPLETION FAILED / ' + error.message;
      } finally {
        const canEdit = Boolean(selectedUnit && canEditUnitFollowUp(selectedUnit));
        fields.forEach((field, index) => {
          field.disabled = !canEdit || (index === 1 && unitAccountRole !== 'admin');
        });
        saveUnitFollowUpButton.disabled = !canEdit;
        completeUnitFollowUpButton.disabled = false;
      }
    }

    function openUnitTakeoverDialog() {
      if (!selectedUnit || unitTakeoverActionInProgress) return;
      unitTakeoverDialogAction = 'request';
      unitTakeoverReason.value = '';
      unitTakeoverDialogFeedback.textContent = '';
      const isAdmin = unitAccountRole === 'admin';
      const title = document.createTextNode(isAdmin ? 'Take over work' : 'Request takeover');
      const accent = document.createElement('span');
      accent.textContent = '.';
      unitTakeoverDialogTitle.replaceChildren(title, accent);
      unitTakeoverDialogSubtitle.textContent = [
        'UNIT / ' + selectedUnit.code,
        selectedUnit.clientName || 'Unnamed client',
        isAdmin
          ? 'The assignment will update immediately.'
          : 'An administrator will review your request.',
      ].join(' / ');
      unitTakeoverSubmitButton.textContent = isAdmin ? 'TAKE OVER WORK' : 'REQUEST TAKEOVER';
      unitTakeoverDialog.showModal();
      unitTakeoverReason.focus();
    }

    function renderUnitTakeover(unit) {
      const request = unit.takeoverRequest;
      const isAdmin = unitAccountRole === 'admin';
      const isTerminal = unitStatusIsTerminal(unit.status);
      const assignedUsername = String(unit.technicianUsername || '').toLowerCase();
      const assignedToCurrentUser = assignedUsername === unitAccountUsername;
      requestUnitTakeoverButton.hidden = true;
      directUnitTakeoverButton.hidden = true;
      approveUnitTakeoverButton.hidden = true;
      declineUnitTakeoverButton.hidden = true;
      cancelUnitTakeoverButton.hidden = true;

      if (request) {
        unitTakeoverState.textContent = [
          'PENDING / REQUESTED BY ' + (request.requesterName || request.requesterUsername),
          request.requestedAt,
          'REASON: ' + request.reason,
        ].filter(Boolean).join(' / ');
        approveUnitTakeoverButton.hidden = !isAdmin;
        declineUnitTakeoverButton.hidden = !isAdmin;
        cancelUnitTakeoverButton.hidden = request.requesterUsername !== unitAccountUsername;
      } else if (isTerminal) {
        unitTakeoverState.textContent = 'TAKEOVER UNAVAILABLE / UNIT HAS LEFT THE WORKSTATION';
      } else if (!assignedUsername) {
        unitTakeoverState.textContent = 'ASSIGN A TECHNICIAN BEFORE REQUESTING A TAKEOVER';
      } else if (assignedToCurrentUser) {
        unitTakeoverState.textContent = 'ALREADY ASSIGNED TO YOU';
      } else {
        unitTakeoverState.textContent = isAdmin
          ? 'ADMIN TAKEOVER AVAILABLE'
          : 'YOU CAN REQUEST A TAKEOVER';
        directUnitTakeoverButton.hidden = !isAdmin;
        requestUnitTakeoverButton.hidden = isAdmin;
      }

      [
        requestUnitTakeoverButton,
        directUnitTakeoverButton,
        approveUnitTakeoverButton,
        declineUnitTakeoverButton,
        cancelUnitTakeoverButton,
      ].forEach(button => {
        button.disabled = unitTakeoverActionInProgress;
      });
    }

    async function handleUnitTakeover(action) {
      if (!selectedUnit || unitTakeoverActionInProgress) return;
      const code = selectedUnit.code;
      const reason = unitTakeoverReason.value.trim();
      if (action === 'request' && !reason) {
        unitTakeoverDialogFeedback.textContent = 'ENTER A REASON BEFORE REQUESTING A TAKEOVER';
        unitTakeoverReason.focus();
        return;
      }

      unitTakeoverActionInProgress = true;
      renderUnitTakeover(selectedUnit);
      if (action === 'request') {
        unitTakeoverSubmitButton.disabled = true;
        unitTakeoverReason.disabled = true;
        unitTakeoverDialogFeedback.textContent = 'SUBMITTING TAKEOVER…';
        unitTakeoverDialog.querySelector('.unit-dialog-close').disabled = true;
        document.getElementById('cancel-unit-takeover-dialog').disabled = true;
      }
      unitActionFeedback.textContent = action === 'request'
        ? 'SUBMITTING TAKEOVER…'
        : action === 'approve' || action === 'decline'
          ? 'REVIEWING TAKEOVER REQUEST…'
          : 'CANCELLING TAKEOVER REQUEST…';
      try {
        const backendAction = action === 'approve' || action === 'decline'
          ? 'reviewUnitTakeover'
          : action === 'cancel'
            ? 'cancelUnitTakeover'
            : 'requestUnitTakeover';
        const result = await callBackend(backendAction, {
          token,
          code,
          reason: reason,
          decision: action,
        });
        const units = await refreshUnits();
        const refreshedUnit = units && units.find(unit => unit.code === code);
        if (refreshedUnit) showUnitDetails(refreshedUnit, { refreshOnly: true });
        unitTakeoverReason.value = '';
        unitTakeoverDialogFeedback.textContent = '';
        if (unitTakeoverDialog.open) unitTakeoverDialog.close();
        unitActionFeedback.textContent = result.assigned
          ? 'WORK TAKEN OVER / ASSIGNMENT UPDATED'
          : result.requested
            ? 'TAKEOVER REQUEST SUBMITTED / AWAITING ADMIN REVIEW'
            : result.cancelled
              ? 'TAKEOVER REQUEST CANCELLED'
              : result.decision === 'Approved'
                ? 'TAKEOVER APPROVED / WORK ASSIGNED'
                : result.decision === 'Declined'
                  ? 'TAKEOVER REQUEST DECLINED'
                  : result.decision === 'Superseded'
                    ? 'REQUEST CLOSED / UNIT ASSIGNMENT OR STATUS CHANGED'
                    : '';
      } catch (error) {
        if (error.message.includes('session expired')) {
          redirectToLogin(true);
          return;
        }
        unitActionFeedback.textContent = error.message;
        if (action === 'request') unitTakeoverDialogFeedback.textContent = error.message;
      } finally {
        unitTakeoverActionInProgress = false;
        if (action === 'request') {
          unitTakeoverSubmitButton.disabled = false;
          unitTakeoverReason.disabled = false;
          unitTakeoverDialog.querySelector('.unit-dialog-close').disabled = false;
          document.getElementById('cancel-unit-takeover-dialog').disabled = false;
        }
        if (selectedUnit && selectedUnit.code === code) renderUnitTakeover(selectedUnit);
      }
    }

    function renderRepairRecords(records, unit) {
      repairRecordsSubtitle.textContent =
        'UNIT / ' + (unit.code || 'NO CODE') + ' / ' + records.length + ' RECORDS';
      const cards = records.map((record, index) => {
        const card = document.createElement('article');
        card.className = 'repair-record-card';

        const meta = document.createElement('div');
        meta.className = 'repair-record-meta';
        const sequence = document.createElement('span');
        sequence.textContent = 'REPAIR LOG / ' + String(records.length - index).padStart(2, '0');
        const submitted = document.createElement('span');
        submitted.textContent = [
          record.submittedAt || 'DATE NOT RECORDED',
          record.submittedBy ? 'BY / ' + record.submittedBy : '',
        ].filter(Boolean).join('  /  ');
        meta.append(sequence, submitted);

        const findings = document.createElement('p');
        findings.className = 'repair-record-findings';
        findings.textContent = record.findings || 'No findings recorded.';

        const video = document.createElement('div');
        video.className = 'repair-record-video';
        const videoStatus = document.createElement('span');
        videoStatus.textContent = 'VIDEO / ' + (record.videoStatus || 'NOT RECORDED');
        video.append(videoStatus);
        if (/^https:\/\/(?:(?:www|m)\.)?youtube\.com\/\S+$/i.test(record.youtubeUrl) ||
          /^https:\/\/youtu\.be\/\S+$/i.test(record.youtubeUrl)) {
          const link = document.createElement('a');
          link.href = record.youtubeUrl;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = 'OPEN YOUTUBE VIDEO ↗';
          video.append(link);
        }
        if (record.technician) {
          const technician = document.createElement('span');
          technician.textContent = 'TECH / ' + record.technician;
          video.append(technician);
        }
        card.append(meta, findings, video);
        return card;
      });

      if (!cards.length) {
        const emptyState = document.createElement('p');
        emptyState.className = 'unit-action-feedback';
        emptyState.textContent = 'NO REPAIR RECORDS ARE AVAILABLE FOR THIS UNIT.';
        cards.push(emptyState);
      }
      repairRecordList.replaceChildren(...cards);
    }

    async function refreshOpenRepairRecords() {
      if (!repairRecordsDialog.open || !selectedUnit || repairRecordsRefreshInProgress) return;
      repairRecordsRefreshInProgress = true;
      const code = selectedUnit.code;
      try {
        const records = await callBackend('repairRecords', { token, code });
        if (!repairRecordsDialog.open || !selectedUnit || selectedUnit.code !== code) return;
        const snapshot = JSON.stringify(records);
        if (snapshot !== lastRepairRecordsSnapshot) {
          lastRepairRecordsSnapshot = snapshot;
          selectedUnit.repairRecordCount = records.length;
          viewRepairRecordsButton.hidden = records.length === 0;
          viewRepairRecordsButton.setAttribute(
            'aria-label',
            'View Repair Records, ' + records.length + ' saved'
          );
          renderRepairRecords(records, selectedUnit);
        }
        repairRecordsSync.textContent = 'ARCHIVE SYNC / LIVE';
      } catch (error) {
        if (error.message.includes('session expired')) {
          redirectToLogin(true);
          return;
        }
        repairRecordsSync.textContent = 'ARCHIVE SYNC ISSUE / ' + error.message;
      } finally {
        repairRecordsRefreshInProgress = false;
      }
    }

    function getUnitFollowUpAgeDays(unit) {
      if (unitStatusIsTerminal(unit.status)) return null;
      const lastCompletedAt = unit.followUp && unit.followUp.lastCompletedAt;
      const followUpStartDate = lastCompletedAt
        ? lastCompletedAt.slice(0, 10)
        : unitDateDetail(unit, 'Date Transferred from Warehouse to Technical') ||
          unitDateDetail(unit, 'Date Transferred to Technical');
      return calendarDaysBetween(
        followUpStartDate,
        localDateString(new Date())
      );
    }

    function getUnitAgeMetrics(unit) {
      const terminal = unitStatusIsTerminal(unit.status);
      const stopDate = terminal ? unit.statusUpdatedAt : localDateString(new Date());
      const metrics = [
        {
          label: 'RECEIVED',
          days: calendarDaysBetween(unit.receivedDate, stopDate),
        },
        {
          label: 'TECHNICAL',
          days: calendarDaysBetween(
            unitDateDetail(unit, 'Date Transferred from Warehouse to Technical') ||
              unitDateDetail(unit, 'Date Transferred to Technical'),
            stopDate
          ),
        },
      ];

      const warehouseStart = unitDateDetail(unit, 'Date Transferred to Warehouse');
      if (warehouseStart) {
        const warehouseReturn = unitDateDetail(unit, 'Date Transferred from Warehouse to Technical');
        let warehouseEnd = '';
        if (unit.status === 'Warehouse' && !terminal) {
          warehouseEnd = localDateString(new Date());
        } else if (calendarDaysBetween(warehouseStart, warehouseReturn) !== null) {
          warehouseEnd = warehouseReturn;
        } else if (terminal) {
          warehouseEnd = unit.statusUpdatedAt;
        }
        metrics.push({
          label: 'WAREHOUSE',
          days: calendarDaysBetween(warehouseStart, warehouseEnd),
        });
      }

      return { metrics: metrics, stopped: terminal };
    }

    function unitNeedsFollowUp(unit) {
      const activeStatuses = [
        'In Repair',
        'Ready for Release',
        'Warehouse',
        'For Warehouse',
        'For Replacement',
        'Pull Out',
      ];
      const age = getUnitFollowUpAgeDays(unit);
      return activeStatuses.includes(unit.status) && age !== null && age >= unitFollowUpDays;
    }

    function updateUnitFilterOptions(units) {
      const replaceOptions = (select, label, entries) => {
        const selected = select.value;
        const options = [new Option(label, '')].concat(entries.map(entry =>
          new Option(entry.label, entry.value)
        ));
        select.replaceChildren(...options);
        if (entries.some(entry => entry.value === selected)) select.value = selected;
      };
      const statuses = Array.from(new Set(units.map(unit => unit.status).filter(Boolean)))
        .sort((left, right) => left.localeCompare(right));
      const technicians = new Map();
      units.forEach(unit => {
        const key = unit.technicianUsername || '__unassigned__';
        technicians.set(key, unit.technician || 'Unassigned');
      });
      const branches = Array.from(new Set(units.map(unit => unit.branch).filter(Boolean)))
        .sort((left, right) => left.localeCompare(right));
      replaceOptions(unitStatusFilter, 'All statuses', statuses.map(status => ({
        label: status,
        value: status,
      })));
      replaceOptions(unitTechnicianFilter, 'All technicians', Array.from(technicians, ([value, label]) => ({
        label: label,
        value: value,
      })).sort((left, right) => left.label.localeCompare(right.label)));
      replaceOptions(unitBranchFilter, 'All branches', branches.map(branch => ({
        label: branch,
        value: branch,
      })));
    }

    function applyUnitFilters() {
      const query = unitSearch.value.trim().toLowerCase();
      const status = unitStatusFilter.value;
      const technician = unitTechnicianFilter.value;
      const branch = unitBranchFilter.value;
      const attention = unitAttentionFilter.value;
      const filteredUnits = currentUnits.filter(unit => {
        const searchable = [
          unit.code,
          unit.clientName,
          unit.unit,
          unit.branch,
        ].join(' ').toLowerCase();
        if (query && !searchable.includes(query)) return false;
        if (status && unit.status !== status) return false;
        if (technician && (unit.technicianUsername || '__unassigned__') !== technician) return false;
        if (branch && unit.branch !== branch) return false;
        if (attention === 'follow-up' && !unitNeedsFollowUp(unit)) return false;
        if (attention === 'overdue-follow-up' && !unitFollowUpIsOverdue(unit)) return false;
        if (attention === 'takeover-request' && !unit.takeoverRequest) return false;
        return true;
      });
      const sortBy = unitSort.value;
      filteredUnits.sort((left, right) => {
        const clientCompare = String(left.clientName || '').localeCompare(String(right.clientName || ''));
        if (sortBy === 'client') return clientCompare;
        if (sortBy === 'status') {
          const statusOrder = String(left.status || '').localeCompare(String(right.status || ''));
          return statusOrder || clientCompare;
        }
        const leftDate = left.receivedDate || '';
        const rightDate = right.receivedDate || '';
        if (!leftDate && rightDate) return 1;
        if (leftDate && !rightDate) return -1;
        if (leftDate !== rightDate) {
          return sortBy === 'oldest'
            ? leftDate.localeCompare(rightDate)
            : rightDate.localeCompare(leftDate);
        }
        const leftStatusTime = left.statusUpdatedAt || '';
        const rightStatusTime = right.statusUpdatedAt || '';
        if (leftStatusTime !== rightStatusTime) {
          return sortBy === 'oldest'
            ? leftStatusTime.localeCompare(rightStatusTime)
            : rightStatusTime.localeCompare(leftStatusTime);
        }
        const leftRow = Number(left.rowNumber) || 0;
        const rightRow = Number(right.rowNumber) || 0;
        return sortBy === 'oldest'
          ? leftRow - rightRow
          : rightRow - leftRow;
      });
      renderUnits(filteredUnits, currentUnits.length);
      const followUpCount = currentUnits.filter(unitNeedsFollowUp).length;
      const overdueCount = currentUnits.filter(unitFollowUpIsOverdue).length;
      unitFilterSummary.textContent =
        'SHOWING ' + filteredUnits.length + ' OF ' + currentUnits.length +
        ' / AGING ' + unitFollowUpDays + '+ DAYS: ' + followUpCount +
        ' / OVERDUE ACTIONS: ' + overdueCount;
    }

    function renderUnits(units, totalCount) {
      const cards = units.map(unit => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'unit-card';
        card.dataset.rowNumber = String(unit.rowNumber);

        const cardHeader = document.createElement('span');
        cardHeader.className = 'unit-card-header';
        const title = document.createElement('div');
        title.className = 'unit-card-title';
        const clientName = document.createElement('span');
        clientName.className = 'unit-card-client';
        clientName.textContent = unit.clientName || 'Unnamed client';
        const code = document.createElement('span');
        code.className = 'unit-card-code';
        code.textContent = 'CODE / ' + (unit.code || 'NOT RECORDED');
        title.append(clientName, code);
        const openLabel = document.createElement('span');
        openLabel.className = 'unit-card-open-label';
        openLabel.textContent = 'VIEW RECORD';
        const status = document.createElement('span');
        status.className = 'unit-card-status';
        status.textContent = unit.status || 'In Repair';
        status.dataset.status = (unit.status || 'In Repair').toLowerCase().replace(/ /g, '-');
        cardHeader.append(title, status, openLabel);

        const metadata = document.createElement('div');
        metadata.className = 'unit-card-meta';
        [
          ['UNIT', unit.unit],
          ['BRANCH', unit.branch],
          ['CURRENT LOCATION', unit.currentLocation],
          ['TECHNICIAN', unit.technician],
        ].forEach(([label, value]) => {
          const item = document.createElement('span');
          item.className = 'unit-card-meta-item';
          const itemLabel = document.createElement('span');
          itemLabel.className = 'unit-card-meta-label';
          itemLabel.textContent = label;
          const itemValue = document.createElement('span');
          itemValue.className = 'unit-card-meta-value';
          itemValue.textContent = value || '—';
          item.append(itemLabel, itemValue);
          metadata.append(item);
        });

        const summaryContent = document.createElement('div');
        summaryContent.className = 'unit-card-summary-content';
        summaryContent.append(cardHeader, metadata);
        const needsFollowUp = unitNeedsFollowUp(unit);
        const ageLabel = document.createElement('span');
        ageLabel.className = 'unit-card-aging';
        ageLabel.dataset.followUp = String(needsFollowUp);
        const ageMetrics = getUnitAgeMetrics(unit);
        ageMetrics.metrics.forEach(metric => {
          const item = document.createElement('span');
          item.className = 'unit-card-aging-item';
          const label = document.createElement('span');
          label.className = 'unit-card-aging-label';
          label.textContent = metric.label;
          const value = document.createElement('span');
          value.className = 'unit-card-aging-value';
          value.textContent = metric.days === null ? '—' :
            metric.days + (metric.days === 1 ? ' DAY' : ' DAYS');
          item.append(label, value);
          ageLabel.append(item);
        });
        if (needsFollowUp) {
          const followUpCue = document.createElement('span');
          followUpCue.className = 'unit-card-aging-follow-up';
          followUpCue.textContent = 'FOLLOW UP';
          ageLabel.append(followUpCue);
        }
        if (ageMetrics.stopped) {
          const stopped = document.createElement('span');
          stopped.className = 'unit-card-aging-stopped';
          stopped.textContent = 'STOPPED';
          ageLabel.append(stopped);
        }
        summaryContent.append(ageLabel);
        if (unitHasOpenFollowUp(unit)) {
          const followUp = document.createElement('span');
          const overdue = unitFollowUpIsOverdue(unit);
          followUp.className = 'unit-card-follow-up';
          followUp.dataset.overdue = String(overdue);
          followUp.textContent = [
            overdue ? 'OVERDUE ACTION' : 'NEXT ACTION',
            'DUE ' + unit.followUp.dueDate,
            unit.followUp.ownerName || unit.followUp.ownerUsername,
          ].join(' / ');
          summaryContent.append(followUp);
        }
        if (unit.followUp && unit.followUp.lastCompletedAt) {
          const lastFollowUp = document.createElement('span');
          lastFollowUp.className = 'unit-card-follow-up';
          lastFollowUp.dataset.overdue = 'false';
          lastFollowUp.textContent = 'LAST FOLLOW-UP COMPLETED / ' +
            unit.followUp.lastCompletedAt + ' / BY ' +
            (unit.followUp.lastCompletedByName ||
              unit.followUp.lastCompletedByUsername || 'NOT RECORDED');
          summaryContent.append(lastFollowUp);
        }
        if (!/^(?:with|under)\s+warranty|^(?:yes|true|covered|active)$/i.test(String(unit.warranty || '').trim())) {
          const payment = document.createElement('span');
          payment.className = 'unit-card-payment';
          payment.textContent = 'PAYMENT / ' + (unit.payment || 'NOT RECORDED');
          summaryContent.append(payment);
        }
        card.append(summaryContent);
        card.addEventListener('click', () => showUnitDetails(unit));
        return card;
      });

      if (!cards.length) {
        const emptyState = document.createElement('p');
        emptyState.className = 'units-empty';
        emptyState.textContent = totalCount
          ? 'No units match your search and filters.'
          : 'No unit records are in the Database sheet yet.';
        cards.push(emptyState);
      }
      unitsGrid.replaceChildren(...cards);
    }

    async function refreshUnits() {
      if (unitsRefreshInProgress) return;
      unitsRefreshInProgress = true;
      const mutationVersion = unitsMutationVersion;
      try {
        const result = await callBackend('units', { token });
        if (mutationVersion !== unitsMutationVersion) return currentUnits;
        unitAccountUsername = String(result.username || '').toLowerCase();
        unitAccountRole = String(result.role || 'user').toLowerCase();
        currentUnits = result.units;
        const dataSnapshot = JSON.stringify(result.units);
        const today = new Date();
        const renderSnapshot = dataSnapshot + '|' + result.username + '|' + result.role + '|' +
          today.getFullYear() + '-' + today.getMonth() + '-' + today.getDate();
        if (dataSnapshot !== lastUnitsSnapshot) {
          updateUnitFilterOptions(result.units);
          lastUnitsSnapshot = dataSnapshot;
        }
        if (renderSnapshot !== lastUnitsRenderSnapshot) {
          applyUnitFilters();
          lastUnitsRenderSnapshot = renderSnapshot;
          if (unitDialog.open && selectedUnit) {
            const updatedUnit = result.units.find(unit => unit.code === selectedUnit.code);
            if (updatedUnit) showUnitDetails(updatedUnit, { refreshOnly: true });
          }
        }
        document.getElementById('units-count').textContent =
          result.units.length + (result.units.length === 1 ? ' UNIT' : ' UNITS');
        document.getElementById('account-name').textContent = result.username;
        const technicianSnapshot = JSON.stringify(result.technicians);
        if (technicianSnapshot !== lastTechnicianSnapshot) {
          const selectedUsername = technicianSelect.value;
          const selectedAssignee = assignmentSelect.value;
          const selectedFollowUpOwner = unitFollowUpOwner.value;
          const options = [new Option('Unassigned', '')];
          result.technicians.forEach(technician => {
            options.push(new Option(
              technician.name || technician.username,
              technician.username
            ));
          });
          technicianSelect.replaceChildren(...options.map(option => option.cloneNode(true)));
          assignmentSelect.replaceChildren(...options);
          technicianSelect.value = selectedUsername;
          assignmentSelect.value = selectedAssignee;
          const canAssignFollowUps = unitAccountRole === 'admin';
          const followUpOwnerOptions = [new Option(
            canAssignFollowUps ? 'Select an owner' : 'Assigned to me',
            canAssignFollowUps ? '' : unitAccountUsername
          )];
          result.technicians
            .filter(technician => technician.username !== 'warehouse' &&
              (canAssignFollowUps || technician.username !== unitAccountUsername))
            .forEach(technician => {
              followUpOwnerOptions.push(new Option(
                technician.name || technician.username,
                technician.username
              ));
            });
          if (selectedFollowUpOwner &&
              !followUpOwnerOptions.some(option => option.value === selectedFollowUpOwner)) {
            followUpOwnerOptions.push(new Option(selectedFollowUpOwner, selectedFollowUpOwner));
          }
          unitFollowUpOwner.replaceChildren(...followUpOwnerOptions);
          unitFollowUpOwner.value = selectedFollowUpOwner ||
            (canAssignFollowUps ? '' : unitAccountUsername);
          lastTechnicianSnapshot = technicianSnapshot;
        }
        unitsStatus.textContent = 'CONNECTED / ' + result.username + ' / SYNCED ' +
          new Date(result.lastSync).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          });
        document.querySelector('.shell').hidden = false;
        return result.units;
      } catch (error) {
        if (error.message.includes('session expired')) {
          redirectToLogin(true);
          return;
        }
        unitsStatus.textContent = 'CONNECTION ISSUE / ' + error.message;
        document.querySelector('.shell').hidden = false;
        return null;
      } finally {
        unitsRefreshInProgress = false;
      }
    }

    if (!config.appsScriptUrl) {
      unitsStatus.textContent = 'Setup required: add the deployed Apps Script URL.';
      document.querySelector('.shell').hidden = false;
      return;
    }

    refreshUnits();
    pageRefreshTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshUnits();
        refreshOpenRepairRecords();
      }
    }, LIVE_DATA_REFRESH_INTERVAL_MS);
    pageVisibilityHandler = () => {
      if (document.visibilityState === 'visible') {
        refreshUnits();
        refreshOpenRepairRecords();
      }
    };
    document.addEventListener('visibilitychange', pageVisibilityHandler);
    return;
  }

  let dashboardRefreshInProgress = false;
  let lastDashboardSnapshot = '';
  async function refreshDashboard() {
    if (dashboardRefreshInProgress) return;
    dashboardRefreshInProgress = true;
    try {
      const data = await callBackend('dashboard', { token });
      const snapshot = JSON.stringify({
        activeRepairs: data.activeRepairs,
        readyForRelease: data.readyForRelease,
        pullOuts: data.pullOuts,
        released: data.released,
        warehouse: data.warehouse,
        overdueFollowUps: data.overdueFollowUps,
        totalRepairs: data.totalRepairs,
        activities: data.activities,
        username: data.username,
      });
      if (snapshot !== lastDashboardSnapshot) {
        updateDashboard(data);
        lastDashboardSnapshot = snapshot;
      } else {
        document.querySelector('.shell').hidden = false;
      }
      updateLastDataSync(data.lastSync);
    } catch (error) {
      if (error.message.includes('session expired')) {
        redirectToLogin(true);
        return;
      }
      showDashboardError(error.message);
    } finally {
      dashboardRefreshInProgress = false;
    }
  }

  if (!config.appsScriptUrl) {
    showDashboardError('Setup required: add the deployed Apps Script URL in the site configuration.');
    return;
  }

  initializeMonthlyReport();
  refreshDashboard();
  pageRefreshTimer = window.setInterval(() => {
    if (document.visibilityState === 'visible') refreshDashboard();
  }, 30000);
  pageVisibilityHandler = () => {
    if (document.visibilityState === 'visible') refreshDashboard();
  };
  document.addEventListener('visibilitychange', pageVisibilityHandler);
  }

  function isWorkspaceUrl(url) {
    return url.origin === window.location.origin &&
    /\/pages\/(?:dashboard|units|services)\.html$/.test(url.pathname);
  }

  function showNavigationError(error) {
    const unitsStatus = document.getElementById('units-status');
    if (unitsStatus) {
      unitsStatus.textContent = 'NAVIGATION ISSUE / ' + error.message;
      return;
    }
    const connectionCopy = document.querySelector('.connection-copy');
    if (connectionCopy) connectionCopy.textContent = 'Could not open that workspace: ' + error.message;
  }

  async function navigateTo(url, addHistoryEntry) {
    const requestId = ++navigationRequestId;
    if (url.pathname === renderedPath) {
      if (addHistoryEntry) window.history.pushState(null, '', url.href);
      if (url.hash) document.querySelector(url.hash)?.scrollIntoView({ behavior: 'smooth' });
      return;
    }

    let targetShell;
    let targetTitle;
    const cachedPage = shellCache.get(url.pathname);
    if (cachedPage) {
      targetShell = cachedPage.shell.cloneNode(true);
      targetTitle = cachedPage.title;
    } else {
      try {
        const response = await fetch(url.href, {
          credentials: 'same-origin',
          headers: { Accept: 'text/html' },
        });
        if (!response.ok) throw new Error('The page returned HTTP ' + response.status + '.');
        const page = new DOMParser().parseFromString(await response.text(), 'text/html');
        if (requestId !== navigationRequestId) return;
        const fetchedShell = page.querySelector('.shell');
        if (!fetchedShell) throw new Error('The requested page is not part of the signed-in workspace.');
        targetShell = fetchedShell.cloneNode(true);
        targetTitle = page.title;
        shellCache.set(url.pathname, { shell: targetShell.cloneNode(true), title: targetTitle });
      } catch (error) {
        if (requestId === navigationRequestId) showNavigationError(error);
        return;
      }
    }
    if (requestId !== navigationRequestId) return;

    const currentShell = document.querySelector('.shell');
    shellCache.set(renderedPath, {
      shell: currentShell.cloneNode(true),
      title: document.title,
    });
    currentShell.replaceWith(targetShell);
    document.title = targetTitle;
    renderedPath = url.pathname;
    if (addHistoryEntry) window.history.pushState(null, '', url.href);
    else if (url.href !== window.location.href) window.history.replaceState(null, '', url.href);
    window.scrollTo(0, 0);
    initializeAuthenticatedPage();

    if (url.hash) {
      requestAnimationFrame(() => {
        document.querySelector(url.hash)?.scrollIntoView({ behavior: 'smooth' });
      });
    }
  }

  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey ||
      event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href]');
    if (!link || link.target || link.hasAttribute('download')) return;
    const url = new URL(link.href, window.location.href);
    if (!isWorkspaceUrl(url)) return;
    event.preventDefault();
    navigateTo(url, true);
  });
  window.addEventListener('popstate', () => {
    const url = new URL(window.location.href);
    if (isWorkspaceUrl(url)) navigateTo(url, false);
  });

  initializeAuthenticatedPage();
  const initialShell = document.querySelector('.shell');
  if (initialShell) {
    shellCache.set(window.location.pathname, {
      shell: initialShell.cloneNode(true),
      title: document.title,
    });
  }
})();
