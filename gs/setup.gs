function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('MotherBox')
    .addItem('Set up dashboard sheets', 'setupDashboardSheets')
    .addItem('Add or reset approved account', 'addOrResetApprovedAccount')
    .addItem('Deactivate account', 'deactivateAccount')
    .addToUi();
}

function setupDashboardSheets() {
  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  let accounts = spreadsheet.getSheetByName(ACCOUNTS_SHEET);

  if (!accounts) {
    accounts = spreadsheet.insertSheet(ACCOUNTS_SHEET);
    accounts.getRange(1, 1, 1, ACCOUNT_HEADERS.length).setValues([ACCOUNT_HEADERS]);
    accounts.setFrozenRows(1);
  } else {
    const accountColumnCount = Math.max(accounts.getLastColumn(), ACCOUNT_HEADERS.length);
    const accountHeaders = accounts.getRange(1, 1, 1, accountColumnCount)
      .getDisplayValues()[0].map(value => String(value).trim());
    if (accountHeaders.every(header => !header)) {
      accounts.getRange(1, 1, 1, ACCOUNT_HEADERS.length).setValues([ACCOUNT_HEADERS]);
      accounts.setFrozenRows(1);
    } else {
      ensureHeaderAfter_(accounts, 'Name', 'Username');
      ensureHeaderAfter_(accounts, 'Role', 'Created At');
      ensureHeaderAfter_(accounts, 'Technician Color', 'Role');
      ensureHeaders_(accounts, ACCOUNT_HEADERS);
    }
  }
  backfillAccountRoles_(accounts);
  backfillTechnicianColors_(accounts);
  ensureWarehouseTechnician_(accounts);

  const database = spreadsheet.getSheetByName(DATABASE_SHEET);
  if (!database) {
    throw new Error('The "Database" worksheet was not found. Check its tab name.');
  }

  ensureRepairRecordsSheet_(spreadsheet);
  ensureServicesSheet_(spreadsheet);
  backfillCommissionRequestedAmounts_(spreadsheet.getSheetByName(SERVICES_SHEET));
  const activityLog = getActivityLogSheet_(spreadsheet);
  repairCommissionPayoutActivitySummaries_(spreadsheet, activityLog);
  getUnitTakeoverSheet_(spreadsheet);
  ensureDatabaseChangeTrigger_(spreadsheet);
  ensureServicesCacheTrigger_();
  ensureDatabaseHeaders_(database);
  backfillLastFollowUpCompleter_(database, activityLog);
  migratePrematureLinkedServiceReleases_(spreadsheet, activityLog);
  backfillServiceReleaseTimes_(spreadsheet, activityLog);
  migrateLegacyRepairColumns_(database, spreadsheet.getSheetByName(REPAIR_RECORDS_SHEET));
  setTechnicianAccountValidation_(database, accounts);
  warmServicesCache_();
  SpreadsheetApp.getUi().alert('Dashboard sheets are ready.');
}

function backfillLastFollowUpCompleter_(sheet, activityLog) {
  const data = sheet.getDataRange().getValues();
  const headers = data[0].map(value => String(value).trim());
  const codeIndex = headers.indexOf('Code');
  const lastCompletedAtIndex = headers.indexOf('Last Follow-up Completed At');
  const lastCompletedByIndex = headers.indexOf('Last Follow-up Completed By');
  if ([codeIndex, lastCompletedAtIndex, lastCompletedByIndex].includes(-1)) {
    throw new Error('The Database sheet is missing follow-up completion columns.');
  }

  const activityValues = activityLog.getDataRange().getValues();
  const activityHeaders = activityValues[0].map(value => String(value).trim());
  const activityTimestampIndex = activityHeaders.indexOf('Timestamp');
  const activityUserIndex = activityHeaders.indexOf('User');
  const activityActionIndex = activityHeaders.indexOf('Action');
  const activityCodeIndex = activityHeaders.indexOf('Code');
  if ([activityTimestampIndex, activityUserIndex, activityActionIndex, activityCodeIndex].includes(-1)) {
    throw new Error('The Activity Log sheet is missing required headers.');
  }

  const latestCompletionByCode = new Map();
  activityValues.slice(1).forEach(row => {
    if (String(row[activityActionIndex] || '') !== 'Unit follow-up completed') return;
    const code = String(row[activityCodeIndex] || '').trim().toLowerCase();
    const username = String(row[activityUserIndex] || '').trim();
    const timestamp = row[activityTimestampIndex] instanceof Date
      ? row[activityTimestampIndex].getTime()
      : Date.parse(String(row[activityTimestampIndex] || ''));
    if (!code || !username || !Number.isFinite(timestamp)) return;
    const previous = latestCompletionByCode.get(code);
    if (!previous || timestamp >= previous.timestamp) {
      latestCompletionByCode.set(code, { timestamp: timestamp, username: username });
    }
  });

  const rows = data.slice(1).map(row => [row[lastCompletedByIndex] || '']);
  let changed = false;
  data.slice(1).forEach((row, index) => {
    if (!row[lastCompletedAtIndex] || rows[index][0]) return;
    const code = String(row[codeIndex] || '').trim().toLowerCase();
    const completion = latestCompletionByCode.get(code);
    if (!completion) return;
    rows[index][0] = completion.username;
    changed = true;
  });
  if (changed && rows.length) {
    sheet.getRange(2, lastCompletedByIndex + 1, rows.length, 1).setValues(rows);
  }
}

function ensureWarehouseTechnician_(sheet) {
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0].map(value => String(value).trim());
  const usernameColumn = accountColumnIndex_(headers, 'Username');
  const nameColumn = accountColumnIndex_(headers, 'Name');
  const activeColumn = accountColumnIndex_(headers, 'Active');
  const createdColumn = accountColumnIndex_(headers, 'Created At');
  const roleColumn = accountColumnIndex_(headers, 'Role');
  const colorColumn = accountColumnIndex_(headers, 'Technician Color');
  const values = sheet.getDataRange().getValues();
  const existingIndex = values.findIndex((row, index) =>
    index > 0 && normalizeUsername_(row[usernameColumn]) === WAREHOUSE_TECHNICIAN_USERNAME
  );
  const account = existingIndex === -1
    ? Array(headers.length).fill('')
    : values[existingIndex].slice();
  account[usernameColumn] = WAREHOUSE_TECHNICIAN_USERNAME;
  account[nameColumn] = 'Warehouse';
  account[activeColumn] = true;
  account[createdColumn] = account[createdColumn] || new Date();
  account[roleColumn] = account[roleColumn] || 'User';
  account[colorColumn] = account[colorColumn] || nextTechnicianColor_(sheet, headers);
  const rowNumber = existingIndex === -1 ? sheet.getLastRow() + 1 : existingIndex + 1;
  sheet.getRange(rowNumber, 1, 1, headers.length).setValues([account]);
}

function ensureServicesSheet_(spreadsheet) {
  let sheet = spreadsheet.getSheetByName(SERVICES_SHEET);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(SERVICES_SHEET);
    sheet.getRange(1, 1, 1, SERVICE_HEADERS.length).setValues([SERVICE_HEADERS]);
    sheet.setFrozenRows(1);
    return;
  }
  const existingHeaders = sheet.getRange(
    1,
    1,
    1,
    Math.max(sheet.getLastColumn(), SERVICE_HEADERS.length)
  ).getDisplayValues()[0].map(value => String(value).trim());
  const missingHeaders = SERVICE_HEADERS.filter(header => !existingHeaders.includes(header));
  if (missingHeaders.length) {
    sheet.getRange(1, sheet.getLastColumn() + 1, 1, missingHeaders.length)
      .setValues([missingHeaders]);
  }
  ensureHeaders_(sheet, SERVICE_HEADERS);
  sheet.setFrozenRows(1);
}

function backfillCommissionRequestedAmounts_(sheet) {
  const data = sheet.getDataRange().getValues();
  if (!data.length) return;
  const headers = data[0].map(value => String(value).trim());
  const column = name => {
    const index = headers.indexOf(name);
    if (index === -1) throw new Error('The Services sheet is missing the "' + name + '" column.');
    return index;
  };
  const requestIdIndex = column('Commission Request ID');
  const requestStatusIndex = column('Commission Request Status');
  const requestedAmountIndex = column('Commission Requested Amount');
  const paymentIndex = column('Payment');
  data.slice(1).forEach((row, index) => {
    const hasRequest = String(row[requestIdIndex] || '').trim() &&
      String(row[requestStatusIndex] || '').trim();
    const amountIsBlank = row[requestedAmountIndex] === '' ||
      row[requestedAmountIndex] === null;
    if (!hasRequest) return;
    const amountCell = sheet.getRange(index + 2, requestedAmountIndex + 1);
    const storedAmount = Number(row[requestedAmountIndex]);
    const amountIsZero = !amountIsBlank && storedAmount === 0;
    if (!amountIsBlank && !amountIsZero) {
      amountCell.setNumberFormat('#,##0.00');
      return;
    }
    const paymentText = String(row[paymentIndex] == null ? '' : row[paymentIndex])
      .trim().replace(/,/g, '');
    const payment = paymentText ? Number(paymentText) : NaN;
    if (!Number.isFinite(payment) || payment < 0) {
      throw new Error(
        'Cannot backfill the commission amount for Services row ' + (index + 2) +
        ': its Payment value is invalid.'
      );
    }
    const commission = Math.round(payment * 30) / 100;
    if (amountIsZero && commission === 0) {
      amountCell.setNumberFormat('#,##0.00');
      return;
    }
    amountCell
      .setValue(commission)
      .setNumberFormat('#,##0.00');
  });
}

function repairCommissionPayoutActivitySummaries_(spreadsheet, activityLog) {
  const services = spreadsheet.getSheetByName(SERVICES_SHEET);
  const serviceData = services.getDataRange().getValues();
  const serviceHeaders = serviceData[0].map(value => String(value).trim());
  const serviceColumn = name => {
    const index = serviceHeaders.indexOf(name);
    if (index === -1) throw new Error('The Services sheet is missing the "' + name + '" column.');
    return index;
  };
  const serviceRequestIdIndex = serviceColumn('Commission Request ID');
  const serviceRequestStatusIndex = serviceColumn('Commission Request Status');
  const serviceAmountIndex = serviceColumn('Commission Requested Amount');
  const serviceTechnicianIndex = serviceColumn('Technician');
  const serviceTechnicianUsernameIndex = serviceColumn('Technician Username');
  const requests = new Map();
  serviceData.slice(1).forEach(row => {
    const requestId = String(row[serviceRequestIdIndex] || '').trim();
    const requestStatus = String(row[serviceRequestStatusIndex] || '').trim();
    if (!requestId || !requestStatus) return;
    const items = requests.get(requestId) || [];
    items.push({
      technicianUsername: normalizeUsername_(row[serviceTechnicianUsernameIndex]),
      technicianName: String(row[serviceTechnicianIndex] || ''),
      amount: Number(row[serviceAmountIndex]) || 0,
    });
    requests.set(requestId, items);
  });

  const activityData = activityLog.getDataRange().getValues();
  const activityHeaders = activityData[0].map(value => String(value).trim());
  const activityColumn = name => {
    const index = activityHeaders.indexOf(name);
    if (index === -1) throw new Error('The Activity Log sheet is missing the "' + name + '" column.');
    return index;
  };
  const actionIndex = activityColumn('Action');
  const requestIdIndex = activityColumn('Code');
  const detailsIndex = activityColumn('Details');
  activityData.slice(1).forEach((row, index) => {
    const action = String(row[actionIndex] || '').trim();
    if (action !== 'Commission payout requested' &&
        action !== 'Commission payout released') return;
    const requestId = String(row[requestIdIndex] || '').trim();
    const items = requests.get(requestId);
    if (!items) return;
    const details = commissionPayoutActivityDetails_(items);
    if (String(row[detailsIndex] || '') !== details) {
      activityLog.getRange(index + 2, detailsIndex + 1).setValue(details);
    }
  });
  CacheService.getScriptCache().remove('motherbox-dashboard-v1');
}

function backfillServiceReleaseTimes_(spreadsheet, activityLog) {
  const services = spreadsheet.getSheetByName(SERVICES_SHEET);
  const serviceData = services.getDataRange().getValues();
  const serviceHeaders = serviceData[0].map(value => String(value).trim());
  const serviceColumn = name => {
    const index = serviceHeaders.indexOf(name);
    if (index === -1) throw new Error('The Services sheet is missing the "' + name + '" column.');
    return index;
  };
  const logData = activityLog.getDataRange().getValues();
  const logHeaders = logData[0].map(value => String(value).trim());
  const logColumn = name => {
    const index = logHeaders.indexOf(name);
    if (index === -1) throw new Error('The Activity Log sheet is missing the "' + name + '" column.');
    return index;
  };
  const keyFor = (code, client) =>
    String(code || '').trim().toLowerCase() + '\u0000' +
    String(client || '').trim().toLowerCase();
  const servicesByKey = new Map();
  serviceData.slice(1).forEach((row, index) => {
    const key = keyFor(row[serviceColumn('Code')], row[serviceColumn('Client Name')]);
    if (key === '\u0000') return;
    const entries = servicesByKey.get(key) || [];
    entries.push({ rowNumber: index + 2, releasedAt: row[serviceColumn('Released At')] });
    servicesByKey.set(key, entries);
  });

  const releaseEventsByKey = new Map();
  logData.slice(1).forEach(row => {
    const action = String(row[logColumn('Action')] || '').trim();
    const isRelease = action === 'Service released' ||
      action === 'Unit released to customer';
    const timestamp = row[logColumn('Timestamp')];
    if (!isRelease || !(timestamp instanceof Date)) return;
    const key = keyFor(row[logColumn('Code')], row[logColumn('Client')]);
    const events = releaseEventsByKey.get(key) || [];
    events.push(timestamp);
    releaseEventsByKey.set(key, events);
  });

  let backfilled = false;
  servicesByKey.forEach((serviceRows, key) => {
    const releaseEvents = releaseEventsByKey.get(key) || [];
    if (serviceRows.length !== 1 || releaseEvents.length !== 1 ||
        serviceRows[0].releasedAt) return;
    services.getRange(serviceRows[0].rowNumber, serviceColumn('Released At') + 1)
      .setValue(releaseEvents[0])
      .setNumberFormat('yyyy-mm-dd hh:mm:ss');
    backfilled = true;
  });
  if (backfilled) invalidateServicesCache_();
}

function migratePrematureLinkedServiceReleases_(spreadsheet, activityLog) {
  const database = spreadsheet.getSheetByName(DATABASE_SHEET);
  const services = spreadsheet.getSheetByName(SERVICES_SHEET);
  if (!database || !services) throw new Error('The Database or Services sheet is missing.');

  const databaseValues = database.getDataRange().getDisplayValues();
  const databaseHeaders = databaseValues[0].map(value => String(value).trim());
  const databaseColumn = name => databaseHeaders.indexOf(name);
  const databaseCodeIndex = databaseColumn('Code');
  const databaseClientIndex = databaseColumn('Client Name');
  const databaseStatusIndex = databaseColumn('Status');
  if ([databaseCodeIndex, databaseClientIndex, databaseStatusIndex].includes(-1)) {
    throw new Error('The Database sheet is missing a required service-release migration column.');
  }
  const branchUnits = new Set(databaseValues.slice(1)
    .filter(row => ['At Branch', 'Pulled Out'].includes(String(row[databaseStatusIndex] || '').trim()))
    .map(row => keyForReleaseMigration_(row[databaseCodeIndex], row[databaseClientIndex]))
    .filter(key => key !== '\u0000'));

  const activityValues = activityLog.getDataRange().getDisplayValues();
  const activityHeaders = activityValues[0].map(value => String(value).trim());
  const activityCodeIndex = activityHeaders.indexOf('Code');
  const activityClientIndex = activityHeaders.indexOf('Client');
  const activityActionIndex = activityHeaders.indexOf('Action');
  if ([activityCodeIndex, activityClientIndex, activityActionIndex].includes(-1)) {
    throw new Error('The Activity Log sheet is missing a required service-release migration column.');
  }
  const manuallyReleasedServices = new Set(activityValues.slice(1)
    .filter(row => String(row[activityActionIndex] || '').trim() === 'Service released')
    .map(row => keyForReleaseMigration_(row[activityCodeIndex], row[activityClientIndex])));

  const serviceValues = services.getDataRange().getDisplayValues();
  const serviceHeaders = serviceValues[0].map(value => String(value).trim());
  const serviceColumn = name => serviceHeaders.indexOf(name);
  const serviceCodeIndex = serviceColumn('Code');
  const serviceClientIndex = serviceColumn('Client Name');
  const serviceStatusIndex = serviceColumn('Status');
  const serviceReleasedAtIndex = serviceColumn('Released At');
  const requestIdIndex = serviceColumn('Commission Request ID');
  const requestStatusIndex = serviceColumn('Commission Request Status');
  if ([serviceCodeIndex, serviceClientIndex, serviceStatusIndex, serviceReleasedAtIndex,
    requestIdIndex, requestStatusIndex].includes(-1)) {
    throw new Error('The Services sheet is missing a required service-release migration column.');
  }

  serviceValues.slice(1).forEach((row, index) => {
    const key = keyForReleaseMigration_(row[serviceCodeIndex], row[serviceClientIndex]);
    if (key === '\u0000' || !branchUnits.has(key) || manuallyReleasedServices.has(key) ||
        String(row[serviceStatusIndex] || '').trim() !== 'Released' ||
        String(row[requestIdIndex] || '').trim() ||
        String(row[requestStatusIndex] || '').trim()) return;
    const rowNumber = index + 2;
    services.getRange(rowNumber, serviceStatusIndex + 1).setValue('Ready for Release');
    services.getRange(rowNumber, serviceReleasedAtIndex + 1).clearContent();
  });
  invalidateServicesCache_();
}

function keyForReleaseMigration_(code, clientName) {
  return String(code || '').trim().toLowerCase() + '\u0000' +
    String(clientName || '').trim().toLowerCase();
}

function backfillTechnicianColors_(sheet) {
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0].map(value => String(value).trim());
  const usernameColumn = headers.indexOf('Username');
  const colorColumn = headers.indexOf('Technician Color');
  if (usernameColumn === -1 || colorColumn === -1) {
    throw new Error('The Accounts sheet is missing the Username or Technician Color column.');
  }
  const lastRow = sheet.getLastRow();
  for (let row = 2; row <= lastRow; row += 1) {
    const username = sheet.getRange(row, usernameColumn + 1).getDisplayValue().trim();
    const color = sheet.getRange(row, colorColumn + 1).getDisplayValue().trim();
    if (username && !color) {
      sheet.getRange(row, colorColumn + 1).setValue(nextTechnicianColor_(sheet, headers));
    }
  }
}

function backfillAccountRoles_(sheet) {
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return;

  const headers = values[0].map(value => String(value).trim());
  const roleColumn = accountColumnIndex_(headers, 'Role');
  const roleValues = values.slice(1).map(row => [row[roleColumn] || 'User']);
  sheet.getRange(2, roleColumn + 1, roleValues.length, 1).setValues(roleValues);
}

function ensureDatabaseChangeTrigger_(spreadsheet) {
  const triggerExists = ScriptApp.getProjectTriggers().some(trigger =>
    trigger.getHandlerFunction() === 'onDatabaseChange' &&
    trigger.getTriggerSourceId() === spreadsheet.getId()
  );
  if (!triggerExists) {
    ScriptApp.newTrigger('onDatabaseChange').forSpreadsheet(spreadsheet).onChange().create();
  }
}

function ensureServicesCacheTrigger_() {
  const triggerExists = ScriptApp.getProjectTriggers().some(trigger =>
    trigger.getHandlerFunction() === 'warmServicesCache_'
  );
  if (!triggerExists) {
    ScriptApp.newTrigger('warmServicesCache_').timeBased().everyMinutes(5).create();
  }
}

function ensureRepairRecordsSheet_(spreadsheet) {
  let sheet = spreadsheet.getSheetByName(REPAIR_RECORDS_SHEET);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(REPAIR_RECORDS_SHEET);
    sheet.getRange(1, 1, 1, REPAIR_RECORD_HEADERS.length).setValues([REPAIR_RECORD_HEADERS]);
    sheet.setFrozenRows(1);
    return;
  }
  ensureHeaders_(sheet, REPAIR_RECORD_HEADERS);
  sheet.setFrozenRows(1);
}

function migrateLegacyRepairColumns_(database, records) {
  const legacyHeaders = [
    'Technician Findings',
    'Video Status',
    'Youtube URL',
    'Repair Record Submitted At',
  ];
  const databaseValues = database.getDataRange().getValues();
  const databaseHeaders = databaseValues[0].map(value => String(value).trim());
  const codeIndex = databaseHeaders.indexOf('Code');
  if (codeIndex === -1) throw new Error('The Database sheet is missing its Code header.');

  const legacyIndexes = legacyHeaders.map(header => databaseHeaders.indexOf(header));
  if (legacyIndexes.every(index => index === -1)) return;

  const recordValues = records.getDataRange().getValues();
  const recordHeaders = recordValues[0].map(value => String(value).trim());
  const recordIndex = header => recordHeaders.indexOf(header);
  const recordCodeIndex = recordIndex('Code');
  if (recordCodeIndex === -1) throw new Error('The Repair Records sheet is missing its Code header.');
  const archivedRecordsByCode = new Map();
  recordValues.slice(1).forEach(row => {
    const code = String(row[recordCodeIndex] || '').trim().toLowerCase();
    if (code) archivedRecordsByCode.set(code, row);
  });
  const requiredRecordHeaders = REPAIR_RECORD_HEADERS.filter(header => !recordHeaders.includes(header));
  if (requiredRecordHeaders.length) {
    throw new Error('Missing headers in "' + REPAIR_RECORDS_SHEET + '": ' + requiredRecordHeaders.join(', '));
  }

  const databaseIndex = header => databaseHeaders.indexOf(header);
  const clientNameIndex = databaseIndex('Client Name');
  const unitIndex = databaseIndex('Unit');
  const technicianIndex = databaseIndex('Technician');
  const findingsIndex = databaseIndex('Technician Findings');
  const videoStatusIndex = databaseIndex('Video Status');
  const youtubeUrlIndex = databaseIndex('Youtube URL');
  const submittedAtIndex = databaseIndex('Repair Record Submitted At');
  const legacyDataIndexes = [
    findingsIndex,
    videoStatusIndex,
    youtubeUrlIndex,
    submittedAtIndex,
  ];

  databaseValues.slice(1).forEach(row => {
    const code = String(row[codeIndex] || '').trim();
    if (!code) return;
    if (!legacyDataIndexes.some(index => index !== -1 && row[index] !== '' && row[index] !== null)) return;

    const archivedRecord = {
      Code: code,
      'Client Name': clientNameIndex === -1 ? '' : row[clientNameIndex] || '',
      Unit: unitIndex === -1 ? '' : row[unitIndex] || '',
      Technician: technicianIndex === -1 ? '' : row[technicianIndex] || '',
      'Technician Findings': findingsIndex === -1 ? '' : row[findingsIndex] || '',
      'Video Status': videoStatusIndex === -1 ? '' : row[videoStatusIndex] || '',
      'Youtube URL': youtubeUrlIndex === -1 ? '' : row[youtubeUrlIndex] || '',
      'Submitted At': submittedAtIndex === -1 ? '' : row[submittedAtIndex] || '',
      'Submitted By': '',
    };
    const previousRecord = archivedRecordsByCode.get(code.toLowerCase());
    if (previousRecord && [
      'Technician Findings',
      'Video Status',
      'Youtube URL',
      'Submitted At',
    ].every(header => String(previousRecord[recordIndex(header)] || '') ===
      String(archivedRecord[header] || ''))) return;

    records.appendRow(recordHeaders.map(header =>
      archivedRecord[header] === undefined ? '' : archivedRecord[header]
    ));
    if (archivedRecord['Submitted At'] instanceof Date) {
      records.getRange(records.getLastRow(), recordIndex('Submitted At') + 1)
        .setNumberFormat('yyyy-mm-dd hh:mm');
    }
    archivedRecordsByCode.set(
      code.toLowerCase(),
      recordHeaders.map(header => archivedRecord[header] === undefined ? '' : archivedRecord[header])
    );
  });

  legacyIndexes.filter(index => index !== -1)
    .sort((left, right) => right - left)
    .forEach(index => database.deleteColumn(index + 1));
}

function setTechnicianAccountValidation_(database, accounts) {
  const databaseHeaders = database.getRange(1, 1, 1, database.getLastColumn())
    .getDisplayValues()[0].map(value => String(value).trim());
  const accountHeaders = accounts.getRange(1, 1, 1, accounts.getLastColumn())
    .getDisplayValues()[0].map(value => String(value).trim());
  const technicianColumn = databaseHeaders.indexOf('Technician') + 1;
  const usernameColumn = accountHeaders.indexOf('Username') + 1;
  if (!technicianColumn || !usernameColumn) {
    throw new Error('The Accounts or Database sheet is missing its Technician or Username header.');
  }

  const usernames = accounts.getRange(2, usernameColumn, accounts.getMaxRows() - 1, 1);
  const technicianCells = database.getRange(
    2,
    technicianColumn,
    database.getMaxRows() - 1,
    1
  );
  const validation = SpreadsheetApp.newDataValidation()
    .requireValueInRange(usernames, true)
    .setAllowInvalid(true)
    .build();
  technicianCells.setDataValidation(validation);
}

function ensureHeaders_(sheet, expectedHeaders) {
  const firstRow = sheet.getRange(1, 1, 1, expectedHeaders.length).getValues()[0];
  if (firstRow.every(value => value === '')) {
    sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
    sheet.setFrozenRows(1);
    return;
  }

  const actualHeaders = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), expectedHeaders.length))
    .getValues()[0]
    .map(value => String(value).trim());
  const missingHeaders = expectedHeaders.filter(header => !actualHeaders.includes(header));
  if (missingHeaders.length) {
    throw new Error('Missing headers in "' + sheet.getName() + '": ' + missingHeaders.join(', '));
  }
}

function ensureDatabaseHeaders_(sheet) {
  const columnCount = Math.max(sheet.getLastColumn(), DATABASE_HEADERS.length);
  const headers = sheet.getRange(1, 1, 1, columnCount).getValues()[0]
    .map(value => String(value).trim());

  if (headers.every(header => !header)) {
    sheet.getRange(1, 1, 1, DATABASE_HEADERS.length).setValues([DATABASE_HEADERS]);
    sheet.setFrozenRows(1);
    return;
  }

  const warrantyIndex = headers.indexOf('Warranty');
  const legacyWarrantyIndex = headers.indexOf('Warranty (With/Without Warranty)');
  if (warrantyIndex === -1 && legacyWarrantyIndex !== -1) {
    sheet.getRange(1, legacyWarrantyIndex + 1).setValue('Warranty');
    headers[legacyWarrantyIndex] = 'Warranty';
  }
  consolidateClientPaysColumn_(sheet);

  const clientNameIndex = headers.indexOf('Client Name');
  if (clientNameIndex === -1) {
    throw new Error('Missing header in "' + sheet.getName() + '": Client Name');
  }

  if (!headers.includes('Contact Info')) {
    const updatedClientNameIndex = sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .getDisplayValues()[0].map(value => String(value).trim()).indexOf('Client Name');
    sheet.insertColumnAfter(updatedClientNameIndex + 1);
    sheet.getRange(1, updatedClientNameIndex + 2).setValue('Contact Info');
  }

  ensureHeaderAfter_(sheet, 'Status', 'Client Name');
  ensureHeaderAfter_(sheet, 'Reported Concern', 'Status');
  ensureHeaderAfter_(sheet, 'Previous Status', 'Status');
  ensureHeaderAfter_(sheet, 'Status Updated At', 'Previous Status');
  removeDatabaseColumn_(sheet, 'Status Age at Stop (Days)');
  ensureHeaderAfter_(sheet, 'Follow-up Note', 'Status Updated At');
  ensureHeaderAfter_(sheet, 'Follow-up Due Date', 'Follow-up Note');
  ensureHeaderAfter_(sheet, 'Follow-up Owner', 'Follow-up Due Date');
  ensureHeaderAfter_(sheet, 'Follow-up Completed At', 'Follow-up Owner');
  ensureHeaderAfter_(sheet, 'Last Follow-up Completed At', 'Follow-up Completed At');
  ensureHeaderAfter_(sheet, 'Last Follow-up Completed By', 'Last Follow-up Completed At');
  ensureHeaderAfter_(sheet, 'Branch', 'Contact Info');
  ensureHeaderAfter_(sheet, 'Current Location', 'Branch');
  ensureHeaderAfter_(sheet, 'Inclusions', 'Warranty');
  ensureHeaderAfter_(sheet, 'Client Pays?', 'Warranty');
  ensureHeaderAfter_(sheet, 'Laptop Bag Color', 'Inclusions');
  ensureHeaderAfter_(sheet, 'Transferred to Branch By', 'Date Left Technical');
  ensureHeaderAfter_(sheet, 'Released At', 'Transferred to Branch By');
  ensureHeaderAfter_(sheet, 'Released by', 'Released At');
  ensureHeaderAfter_(sheet, 'Date Replaced', 'Released by');
  ensureHeaderAfter_(sheet, 'Technician', 'Date Replaced');
  ensureHeaderAfter_(sheet, 'Technician Before Warehouse', 'Technician');
  ensureHeaderAfter_(sheet, 'Date Transferred to Warehouse', 'Date Transferred to Technical');
  ensureHeaderAfter_(
    sheet,
    'Date Transferred from Warehouse to Technical',
    'Date Transferred to Warehouse'
  );
  ensureHeaders_(sheet, DATABASE_HEADERS);
  backfillLastFollowUpCompletedAt_(sheet);
  backfillUnitStatuses_(sheet);
  migrateLegacyReleasedUnits_(sheet);
  backfillUnitLocations_(sheet);
  backfillUnitStatusTimestamps_(sheet);
}

function backfillLastFollowUpCompletedAt_(sheet) {
  const data = sheet.getDataRange().getValues();
  const headers = data[0].map(value => String(value).trim());
  const completedAtIndex = headers.indexOf('Follow-up Completed At');
  const lastCompletedAtIndex = headers.indexOf('Last Follow-up Completed At');
  if ([completedAtIndex, lastCompletedAtIndex].includes(-1)) {
    throw new Error('The Database sheet is missing follow-up completion columns.');
  }

  data.slice(1).forEach((row, index) => {
    if (row[completedAtIndex] && !row[lastCompletedAtIndex]) {
      sheet.getRange(index + 2, lastCompletedAtIndex + 1)
        .setValue(row[completedAtIndex])
        .setNumberFormat('yyyy-mm-dd hh:mm:ss');
    }
  });
}

function removeDatabaseColumn_(sheet, header) {
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0].map(value => String(value).trim());
  for (let index = headers.length - 1; index >= 0; index--) {
    if (headers[index] === header) sheet.deleteColumn(index + 1);
  }
}

function consolidateClientPaysColumn_(sheet) {
  const historicalHeaders = ['Technician Pays?', 'Legacy Technician Pays?'];
  historicalHeaders.forEach(historicalHeader => {
    let headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .getDisplayValues()[0].map(value => String(value).trim());
    const historicalIndex = headers.indexOf(historicalHeader);
    if (historicalIndex === -1) return;

    let clientPaysIndex = headers.indexOf('Client Pays?');
    if (clientPaysIndex === -1) {
      sheet.getRange(1, historicalIndex + 1).setValue('Client Pays?');
      return;
    }

    const lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      const historicalValues = sheet.getRange(2, historicalIndex + 1, lastRow - 1, 1)
        .getDisplayValues();
      const clientPaysValues = sheet.getRange(2, clientPaysIndex + 1, lastRow - 1, 1)
        .getDisplayValues();
      historicalValues.forEach((row, index) => {
        const historicalValue = String(row[0] || '').trim();
        const clientPaysValue = String(clientPaysValues[index][0] || '').trim();
        if (historicalValue && clientPaysValue && historicalValue !== clientPaysValue) {
          throw new Error(
            'Conflicting client-payment answers exist in rows ' + (index + 2) +
            '. Resolve them before removing the old payment column.'
          );
        }
        if (historicalValue && !clientPaysValue) {
          clientPaysValues[index][0] = historicalValue;
        }
      });
      sheet.getRange(2, clientPaysIndex + 1, lastRow - 1, 1).setValues(clientPaysValues);
    }
    sheet.deleteColumn(historicalIndex + 1);
  });
}

function backfillUnitStatuses_(sheet) {
  const data = sheet.getDataRange().getValues();
  const headers = data[0].map(value => String(value).trim());
  const statusIndex = headers.indexOf('Status');
  const releasedAtIndex = headers.indexOf('Released At');
  const transferredByIndex = headers.indexOf('Transferred to Branch By');
  const releasedByIndex = headers.indexOf('Released by');
  const readyDateIndex = headers.indexOf('Date Left Technical');
  if ([statusIndex, releasedAtIndex, transferredByIndex, releasedByIndex, readyDateIndex].includes(-1)) {
    throw new Error('The Database sheet is missing one or more status migration columns.');
  }

  data.slice(1).forEach((row, index) => {
    if (!row.some(value => value !== '') || String(row[statusIndex] || '').trim()) return;
    const status = row[releasedAtIndex] ? 'Released' :
      row[transferredByIndex] || row[releasedByIndex] ? 'At Branch' :
        row[readyDateIndex] ? 'Ready for Release' : 'In Repair';
    sheet.getRange(index + 2, statusIndex + 1).setValue(status);
  });
}

function migrateLegacyReleasedUnits_(sheet) {
  const data = sheet.getDataRange().getValues();
  const headers = data[0].map(value => String(value).trim());
  const statusIndex = headers.indexOf('Status');
  const releasedAtIndex = headers.indexOf('Released At');
  const releasedByIndex = headers.indexOf('Released by');
  const transferredByIndex = headers.indexOf('Transferred to Branch By');
  if ([statusIndex, releasedAtIndex, releasedByIndex, transferredByIndex].includes(-1)) {
    throw new Error('The Database sheet is missing one or more release migration columns.');
  }

  data.slice(1).forEach((row, index) => {
    let status = String(row[statusIndex] || '').trim();
    const releasedAt = row[releasedAtIndex];
    if (status === 'Released' && !releasedAt) {
      sheet.getRange(index + 2, statusIndex + 1).setValue('At Branch');
      status = 'At Branch';
    }

    if (status === 'At Branch' && !releasedAt) {
      const releasedBy = String(row[releasedByIndex] || '').trim();
      const transferredBy = String(row[transferredByIndex] || '').trim();
      if (releasedBy && !transferredBy) {
        sheet.getRange(index + 2, transferredByIndex + 1).setValue(releasedBy);
      }
      if (releasedBy) sheet.getRange(index + 2, releasedByIndex + 1).clearContent();
    }
  });
}

function backfillUnitLocations_(sheet) {
  const data = sheet.getDataRange().getDisplayValues();
  const headers = data[0].map(value => String(value).trim());
  const locationIndex = headers.indexOf('Current Location');
  const statusIndex = headers.indexOf('Status');
  const branchIndex = headers.indexOf('Branch');
  if ([locationIndex, statusIndex, branchIndex].includes(-1)) {
    throw new Error('The Database sheet is missing one or more location migration columns.');
  }

  data.slice(1).forEach((row, index) => {
    if (!row.some(value => value !== '')) return;
    const status = String(row[statusIndex] || '').trim();
    const location = status === 'Warehouse'
      ? 'Warehouse'
      : ['At Branch', 'Pulled Out'].includes(status)
        ? String(row[branchIndex] || '').trim() || 'Unknown'
        : ['Released', 'Replaced'].includes(status)
          ? 'Customer'
          : 'Technical';
    sheet.getRange(index + 2, locationIndex + 1).setValue(location);
  });
}

function backfillUnitStatusTimestamps_(sheet) {
  const data = sheet.getDataRange().getValues();
  const headers = data[0].map(value => String(value).trim());
  const codeIndex = headers.indexOf('Code');
  const statusIndex = headers.indexOf('Status');
  const updatedAtIndex = headers.indexOf('Status Updated At');
  if ([codeIndex, statusIndex, updatedAtIndex].includes(-1)) {
    throw new Error('The Database sheet is missing the Code, Status, or Status Updated At column.');
  }

  const activitySheet = sheet.getParent().getSheetByName(ACTIVITY_LOG_SHEET);
  if (!activitySheet) throw new Error('The Activity Log sheet is missing.');
  const activityValues = activitySheet.getDataRange().getValues();
  const activityHeaders = activityValues[0].map(value => String(value).trim());
  const activityCodeIndex = activityHeaders.indexOf('Code');
  const activityActionIndex = activityHeaders.indexOf('Action');
  const activityTimestampIndex = activityHeaders.indexOf('Timestamp');
  if ([activityCodeIndex, activityActionIndex, activityTimestampIndex].includes(-1)) {
    throw new Error('The Activity Log sheet is missing a required header.');
  }
  const activityDetailsIndex = activityHeaders.indexOf('Details');
  const statusActions = [
    'Unit registered',
    'Status changed',
    'Status changed in sheet',
    'Unit transferred to branch',
    'Unit released to customer',
    'Unit pulled out',
  ];
  const statusEventsByCode = new Map();
  activityValues.slice(1).forEach(row => {
    const code = String(row[activityCodeIndex] || '').trim().toLowerCase();
    const action = String(row[activityActionIndex] || '').trim();
    const timestamp = row[activityTimestampIndex];
    if (!code || !statusActions.includes(action) || !(timestamp instanceof Date)) return;
    if (!statusEventsByCode.has(code)) statusEventsByCode.set(code, []);
    statusEventsByCode.get(code).push({
      action: action,
      timestamp: timestamp,
      details: activityDetailsIndex === -1 ? '' : String(row[activityDetailsIndex] || ''),
    });
  });

  const timezone = sheet.getParent().getSpreadsheetTimeZone();
  data.slice(1).forEach((row, index) => {
    if (!row.some(value => value !== '')) return;
    const code = String(row[codeIndex] || '').trim().toLowerCase();
    const currentStatus = String(row[statusIndex] || '').trim();
    const events = (statusEventsByCode.get(code) || [])
      .sort((left, right) => left.timestamp - right.timestamp);
    let historyStatus = '';
    let statusStartedAt = null;
    let repeatedStatusAt = null;

    events.forEach(event => {
      const transition = event.details.match(/(?:^Status:\s*)?(.+?)\s*→\s*([^;]+)/);
      if (transition) {
        const from = transition[1].replace(/^Status:\s*/, '').trim();
        const to = transition[2].trim();
        if (from === to) {
          if (to === historyStatus && statusStartedAt) repeatedStatusAt = event.timestamp;
          return;
        }
        historyStatus = to;
        statusStartedAt = event.timestamp;
        repeatedStatusAt = null;
        return;
      }

      const initialStatus = event.details.match(/^Initial status:\s*(.+)$/);
      if (event.action === 'Unit registered' && initialStatus) {
        historyStatus = initialStatus[1].trim();
        statusStartedAt = event.timestamp;
        repeatedStatusAt = null;
      }
    });

    if (!statusStartedAt || historyStatus !== currentStatus) return;
    const existingTimestamp = row[updatedAtIndex];
    const isMissingTimestamp = !existingTimestamp;
    const wasRefreshedByRepeat = existingTimestamp instanceof Date &&
      repeatedStatusAt &&
      Utilities.formatDate(existingTimestamp, timezone, 'yyyy-MM-dd') ===
        Utilities.formatDate(repeatedStatusAt, timezone, 'yyyy-MM-dd');
    if (!isMissingTimestamp && !wasRefreshedByRepeat) return;

    sheet.getRange(index + 2, updatedAtIndex + 1)
      .setValue(statusStartedAt)
      .setNumberFormat('yyyy-mm-dd hh:mm:ss');
  });
}

function ensureHeaderAfter_(sheet, header, previousHeader) {
  const readHeaders = () => sheet.getRange(
    1,
    1,
    1,
    Math.max(sheet.getLastColumn(), 1)
  ).getDisplayValues()[0].map(value => String(value).trim());
  let headers = readHeaders();
  const previousIndex = headers.indexOf(previousHeader);
  if (previousIndex === -1) {
    throw new Error('Missing header in "' + sheet.getName() + '": ' + previousHeader);
  }

  let headerIndex = headers.indexOf(header);
  if (headerIndex === -1) {
    sheet.insertColumnAfter(previousIndex + 1);
    sheet.getRange(1, previousIndex + 2).setValue(header);
    return;
  }
  if (headerIndex === previousIndex + 1) return;

  sheet.moveColumns(
    sheet.getRange(1, headerIndex + 1, sheet.getMaxRows(), 1),
    headerIndex < previousIndex ? previousIndex + 1 : previousIndex + 2
  );
  headers = readHeaders();
  const updatedPreviousIndex = headers.indexOf(previousHeader);
  if (updatedPreviousIndex === -1 || headers[updatedPreviousIndex + 1] !== header) {
    throw new Error('Could not position "' + header + '" after "' + previousHeader + '".');
  }
}
