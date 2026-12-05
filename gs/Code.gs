const SPREADSHEET_ID = '1E7YLkgF9uCFcKTESZ88lpIeNrPoQJKCR4aB7iqXq4j4';
const DATABASE_SHEET = 'Database';
const ACCOUNTS_SHEET = 'Accounts';
const REPAIR_RECORDS_SHEET = 'Repair Records';
const ACTIVITY_LOG_SHEET = 'Activity Log';
const SERVICES_SHEET = 'Services';
const UNIT_TAKEOVER_SHEET = 'Takeover Requests';
const WAREHOUSE_TECHNICIAN_USERNAME = 'warehouse';
const DEFAULT_COMMISSION_RATE_PERCENT = 30;
const COMMISSION_RATE_PROPERTY = 'motherbox.commissionRatePercent';
const ACTIVITY_LOG_HEADERS = ['Timestamp', 'User', 'Action', 'Code', 'Client', 'Details'];
const UNIT_TAKEOVER_HEADERS = [
  'Requested At',
  'Code',
  'Client',
  'Previous Technician',
  'Requested By',
  'Reason',
  'Status',
  'Reviewed At',
  'Reviewed By',
];
const SERVICE_HEADERS = [
  'Code',
  'Branch',
  'Client Name',
  'Unit',
  'Issue',
  'Service Done',
  'Status',
  'Payment',
  'Technician',
  'Technician Username',
  'Added At',
  'Released At',
  'Commission Request ID',
  'Commission Request Status',
  'Commission Requested At',
  'Commission Requested Amount',
  'Commission Requested By',
  'Commission Payout Released At',
];
const TECHNICIAN_COLORS = [
  '#62dce2',
  '#ff7597',
  '#aa8bff',
  '#c3ec85',
  '#f0bf70',
  '#6ea8fe',
  '#ff9f6b',
  '#52d1bd',
  '#ec75cf',
  '#ff786f',
  '#67c8f2',
  '#9edb7d',
];
const REPAIR_RECORD_HEADERS = [
  'Code',
  'Client Name',
  'Unit',
  'Technician',
  'Technician Findings',
  'Video Status',
  'Youtube URL',
  'Submitted At',
  'Submitted By',
];
const ACCOUNT_HEADERS = ['Username', 'Name', 'Password Salt', 'Password Hash', 'Active', 'Created At', 'Role', 'Technician Color'];
const DATABASE_HEADERS = [
  'Code',
  'Client Name',
  'Status',
  'Previous Status',
  'Status Updated At',
  'Follow-up Note',
  'Follow-up Due Date',
  'Follow-up Owner',
  'Follow-up Completed At',
  'Last Follow-up Completed At',
  'Last Follow-up Completed By',
  'Reported Concern',
  'Contact Info',
  'Branch',
  'Current Location',
  'Unit',
  'Warranty',
  'Client Pays?',
  'Inclusions',
  'Laptop Bag Color',
  'Date Purchased',
  'Date Receveived',
  'Date Transferred to Technical',
  'Date Transferred to Warehouse',
  'Date Transferred from Warehouse to Technical',
  'Date Left Technical',
  'Transferred to Branch By',
  'Released At',
  'Released by',
  'Date Replaced',
  'Technician',
  'Technician Before Warehouse',
  'Payment',
];
const SESSION_TTL_SECONDS = 21600;
const PASSWORD_HASH_ITERATIONS = 20000;

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Bridge')
    .setTitle('MotherBox connection')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doPost(event) {
  const body = event && event.postData ? String(event.postData.contents || '') : '';
  if (!body || body.length > 262144) {
    return jsonApiOutput_({ ok: false, error: 'Request body is empty or too large.' });
  }

  let request;
  try {
    request = JSON.parse(body);
  } catch (error) {
    return jsonApiOutput_({ ok: false, error: 'Request must be valid JSON.' });
  }

  if (!request || typeof request !== 'object' || Array.isArray(request) ||
      typeof request.action !== 'string' || !request.action.trim()) {
    return jsonApiOutput_({ ok: false, error: 'Request must include an action.' });
  }

  try {
    const result = apiDispatch(request.action, request.payload || {});
    return jsonApiOutput_({ ok: true, result: result });
  } catch (error) {
    return jsonApiOutput_({
      ok: false,
      error: error && error.message ? String(error.message) : 'The request failed.',
    });
  }
}

function jsonApiOutput_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

function apiDispatch(action, payload) {
  if (action === 'login') return login_(payload);
  if (action === 'loginChallenge') return loginChallenge_(payload);
  if (action === 'loginVerify') return loginVerify_(payload);
  if (action === 'adminLogin') return adminLogin_(payload);
  if (action === 'adminAccounts') return getAdminAccounts_(payload);
  if (action === 'adminCommissionRate') return getAdminCommissionRate_(payload);
  if (action === 'adminSaveCommissionRate') return saveAdminCommissionRate_(payload);
  if (action === 'adminSaveAccount') return saveAdminAccount_(payload);
  if (action === 'adminDeactivateAccount') return deactivateAdminAccount_(payload);
  if (action === 'logout') return logout_(payload);
  if (action === 'dashboard') return getDashboard_(payload);
  if (action === 'monthlyReport') return getMonthlyReport_(payload);
  if (action === 'progressReport') return getProgressReport_(payload);
  if (action === 'accomplishmentReport') return getAccomplishmentReport_(payload);
  if (action === 'units') return getUnits_(payload);
  if (action === 'saveUnitFollowUp') return saveUnitFollowUp_(payload);
  if (action === 'completeUnitFollowUp') return completeUnitFollowUp_(payload);
  if (action === 'repairRecords') return getRepairRecords_(payload);
  if (action === 'createUnit') return createUnit_(payload);
  if (action === 'submitRepairRecord') return submitRepairRecord_(payload);
  if (action === 'updateUnit') return updateUnit_(payload);
  if (action === 'markUnitReady') return markUnitReady_(payload);
  if (action === 'markUnitPullOut') return markUnitPullOut_(payload);
  if (action === 'markUnitForWarehouse') return markUnitForWarehouse_(payload);
  if (action === 'setWarehouseStatus') return setWarehouseStatus_(payload);
  if (action === 'transferUnitOut') return transferUnitOut_(payload);
  if (action === 'releaseUnitToCustomer') return releaseUnitToCustomer_(payload);
  if (action === 'assignTechnician') return assignTechnician_(payload);
  if (action === 'requestUnitTakeover') return requestUnitTakeover_(payload);
  if (action === 'reviewUnitTakeover') return reviewUnitTakeover_(payload);
  if (action === 'cancelUnitTakeover') return cancelUnitTakeover_(payload);
  if (action === 'services') return getServices_(payload);
  if (action === 'requestCommissionPayout') return requestCommissionPayout_(payload);
  if (action === 'releaseCommissionPayout') return releaseCommissionPayout_(payload);
  if (action === 'createService') return createService_(payload);
  if (action === 'updateService') return updateService_(payload);
  if (action === 'readyService') return readyService_(payload);
  if (action === 'releaseService') return releaseService_(payload);
  throw new Error('Unsupported request.');
}

function addOrResetApprovedAccount() {
  const ui = SpreadsheetApp.getUi();
  const usernameResponse = ui.prompt(
    'Add or reset approved account',
    'Enter the username. Usernames are case-insensitive.',
    ui.ButtonSet.OK_CANCEL
  );
  if (usernameResponse.getSelectedButton() !== ui.Button.OK) return;

  const username = normalizeUsername_(usernameResponse.getResponseText());
  if (!username) {
    ui.alert('Enter a username containing at least 3 characters.');
    return;
  }

  const nameResponse = ui.prompt(
    'Set account name',
    'Enter the person’s name as it should appear for technician assignments.',
    ui.ButtonSet.OK_CANCEL
  );
  if (nameResponse.getSelectedButton() !== ui.Button.OK) return;

  const name = nameResponse.getResponseText().trim();
  if (!name || name.length > 100) {
    ui.alert('Enter a name containing 1 to 100 characters.');
    return;
  }

  const passwordResponse = ui.prompt(
    'Set account password',
    'Enter a password with at least 4 characters.',
    ui.ButtonSet.OK_CANCEL
  );
  if (passwordResponse.getSelectedButton() !== ui.Button.OK) return;

  const password = passwordResponse.getResponseText();
  if (password.length < 4) {
    ui.alert('Password must contain at least 4 characters.');
    return;
  }

  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(ACCOUNTS_SHEET);
  if (!sheet) throw new Error('Run "Set up dashboard sheets" first.');

  const values = sheet.getDataRange().getValues();
  const headers = values[0].map(value => String(value).trim());
  const usernameColumn = accountColumnIndex_(headers, 'Username');
  const nameColumn = accountColumnIndex_(headers, 'Name');
  const saltColumn = accountColumnIndex_(headers, 'Password Salt');
  const hashColumn = accountColumnIndex_(headers, 'Password Hash');
  const activeColumn = accountColumnIndex_(headers, 'Active');
  const createdColumn = accountColumnIndex_(headers, 'Created At');
  const roleColumn = accountColumnIndex_(headers, 'Role');

  let row = values.findIndex((record, index) =>
    index > 0 && normalizeUsername_(record[usernameColumn]) === username
  ) + 1;
  if (row === 0) row = sheet.getLastRow() + 1;

  const salt = Utilities.getUuid() + Utilities.getUuid();
  const hash = hashPassword_(password, salt);
  const account = row <= values.length ? values[row - 1].slice() : Array(headers.length).fill('');
  account[usernameColumn] = username;
  account[nameColumn] = name;
  account[saltColumn] = salt;
  account[hashColumn] = hash;
  account[activeColumn] = true;
  account[createdColumn] = account[createdColumn] || new Date();
  account[roleColumn] = account[roleColumn] || 'User';
  account[accountColumnIndex_(headers, 'Technician Color')] =
    account[accountColumnIndex_(headers, 'Technician Color')] || nextTechnicianColor_(sheet, headers);
  sheet.getRange(row, 1, 1, headers.length).setValues([account]);

  ui.alert('Approved account saved. The password itself was not stored.');
}

function deactivateAccount() {
  const ui = SpreadsheetApp.getUi();
  const response = ui.prompt(
    'Deactivate account',
    'Enter the username to deactivate.',
    ui.ButtonSet.OK_CANCEL
  );
  if (response.getSelectedButton() !== ui.Button.OK) return;

  const username = normalizeUsername_(response.getResponseText());
  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(ACCOUNTS_SHEET);
  if (!sheet) throw new Error('Run "Set up dashboard sheets" first.');

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another account is being changed. Please try again.');
  try {
    const values = sheet.getDataRange().getValues();
    const headers = values[0].map(value => String(value).trim());
    const usernameColumn = accountColumnIndex_(headers, 'Username');
    const activeColumn = accountColumnIndex_(headers, 'Active');
    const roleColumn = accountColumnIndex_(headers, 'Role');
    const rowIndex = values.findIndex((record, index) =>
      index > 0 && normalizeUsername_(record[usernameColumn]) === username
    );
    if (rowIndex < 1) {
      ui.alert('Account not found.');
      return;
    }

    const activeAdmin = row => row[activeColumn] === true &&
      String(row[roleColumn] || '').trim().toLowerCase() === 'admin';
    if (activeAdmin(values[rowIndex]) && values.slice(1).filter(activeAdmin).length <= 1) {
      ui.alert('The last active administrator cannot be deactivated.');
      return;
    }

    sheet.getRange(rowIndex + 1, activeColumn + 1).setValue(false);
  } finally {
    lock.releaseLock();
  }

  ui.alert('Account deactivated.');
}

function adminLogin_(payload) {
  return login_(payload, true);
}

function getAdminAccounts_(payload) {
  const context = getAdminAccountContext_(payload && payload.token);
  return context.values.slice(1)
    .filter(row => String(row[context.usernameColumn] || '').trim())
    .map(row => ({
      username: String(row[context.usernameColumn]).trim(),
      name: String(row[context.nameColumn] || '').trim(),
      active: row[context.activeColumn] === true,
      createdAt: String(row[context.createdColumn] || ''),
      role: String(row[context.roleColumn] || 'User').trim(),
    }));
}

function getAdminCommissionRate_(payload) {
  getAdminAccountContext_(payload && payload.token);
  return { rate: getCommissionRate_() };
}

function saveAdminCommissionRate_(payload) {
  const rate = payload && payload.rate;
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0 || rate > 100) {
    throw new Error('Commission rate must be a number from 0 to 100.');
  }

  const token = payload && payload.token;
  getAdminAccountContext_(token);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another setting is being changed. Please try again.');
  try {
    const context = getAdminAccountContext_(token);
    const previousRate = getCommissionRate_();
    PropertiesService.getScriptProperties()
      .setProperty(COMMISSION_RATE_PROPERTY, String(rate));
    if (previousRate !== rate) {
      logActivity_(
        SpreadsheetApp.openById(SPREADSHEET_ID),
        context.username,
        'Commission rate updated',
        '',
        '',
        'Commission rate changed from ' + previousRate + '% to ' + rate + '%'
      );
    }
    return { rate: rate };
  } finally {
    lock.releaseLock();
  }
}

function saveAdminAccount_(payload) {
  const username = normalizeUsername_(payload && payload.username);
  const name = String(payload && payload.name || '').trim();
  const password = String(payload && payload.password || '');
  if (!username) throw new Error('Username must contain 3 to 64 characters.');
  if (!name || name.length > 100) throw new Error('Name must contain 1 to 100 characters.');
  if (password.length < 4) throw new Error('Password must contain at least 4 characters.');

  getAdminAccountContext_(payload && payload.token);
  const salt = Utilities.getUuid() + Utilities.getUuid();
  const hash = hashPassword_(password, salt);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another account is being changed. Please try again.');
  try {
    const context = getAdminAccountContext_(payload && payload.token);
    const currentIndex = context.values.findIndex((row, index) =>
      index > 0 && normalizeUsername_(row[context.usernameColumn]) === username
    );
    const targetRow = currentIndex === -1 ? context.values.length + 1 : currentIndex + 1;
    const account = currentIndex === -1
      ? Array(context.headers.length).fill('')
      : context.values[currentIndex].slice();
    account[context.usernameColumn] = username;
    account[context.nameColumn] = name;
    account[context.saltColumn] = salt;
    account[context.hashColumn] = hash;
    account[context.activeColumn] = true;
    account[context.createdColumn] = account[context.createdColumn] || new Date();
    account[context.roleColumn] = account[context.roleColumn] || 'User';
    const colorColumn = accountColumnIndex_(context.headers, 'Technician Color');
    account[colorColumn] = account[colorColumn] || nextTechnicianColor_(context.sheet, context.headers);
    context.sheet.getRange(targetRow, 1, 1, context.headers.length).setValues([account]);

    return {
      username: username,
      created: currentIndex === -1,
      account: {
        username: username,
        name: name,
        active: true,
        createdAt: String(account[context.createdColumn] || ''),
        role: String(account[context.roleColumn] || 'User'),
      },
    };
  } finally {
    lock.releaseLock();
  }
}

function deactivateAdminAccount_(payload) {
  const username = normalizeUsername_(payload && payload.username);
  if (!username) throw new Error('Enter a valid username.');

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another account is being changed. Please try again.');
  try {
    const context = getAdminAccountContext_(payload && payload.token);
    if (username === context.username) {
      throw new Error('You cannot deactivate the account you are currently using.');
    }

    const rowIndex = context.values.findIndex((row, index) =>
      index > 0 && normalizeUsername_(row[context.usernameColumn]) === username
    );
    if (rowIndex < 1) throw new Error('Account not found.');
    if (context.values[rowIndex][context.activeColumn] !== true) {
      throw new Error('This account is already inactive.');
    }

    const isAdmin = row => String(row[context.roleColumn] || '').trim().toLowerCase() === 'admin' &&
      row[context.activeColumn] === true;
    if (isAdmin(context.values[rowIndex]) && context.values.slice(1).filter(isAdmin).length <= 1) {
      throw new Error('The last active administrator cannot be deactivated.');
    }

    context.sheet.getRange(rowIndex + 1, context.activeColumn + 1).setValue(false);
    return { username: username, deactivated: true };
  } finally {
    lock.releaseLock();
  }
}

function login_(payload, adminOnly) {
  const username = normalizeUsername_(payload && payload.username);
  const password = String(payload && payload.password || '');
  if (!username || !password) throw new Error('Enter your username and password.');

  const cache = CacheService.getScriptCache();
  const attemptKey = 'login-attempts:' + hashKey_(username);
  const attempts = Number(cache.get(attemptKey) || 0);
  if (attempts >= 8) {
    throw new Error('Too many sign-in attempts. Try again in a few minutes.');
  }

  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(ACCOUNTS_SHEET);
  if (!sheet) throw new Error('Accounts are not set up yet. Contact the administrator.');

  const values = sheet.getDataRange().getValues();
  const headers = values[0].map(value => String(value).trim());
  const usernameColumn = accountColumnIndex_(headers, 'Username');
  const saltColumn = accountColumnIndex_(headers, 'Password Salt');
  const hashColumn = accountColumnIndex_(headers, 'Password Hash');
  const activeColumn = accountColumnIndex_(headers, 'Active');
  const roleColumn = adminOnly ? accountColumnIndex_(headers, 'Role') : -1;
  const account = values.slice(1).find(record => normalizeUsername_(record[usernameColumn]) === username);
  const salt = account ? String(account[saltColumn]) : 'motherbox-invalid-account-salt';
  const actualHash = hashPassword_(password, salt);
  const expectedHash = account ? String(account[hashColumn]) : 'A'.repeat(44);
  const valid = constantTimeEquals_(actualHash, expectedHash);

  if (!account || !valid || account[activeColumn] !== true) {
    cache.put(attemptKey, String(attempts + 1), 300);
    throw new Error('Username or password is incorrect, or the account is inactive.');
  }

  cache.remove(attemptKey);
  if (adminOnly && String(account[roleColumn] || '').trim().toLowerCase() !== 'admin') {
    throw new Error('Administrator access is required.');
  }

  const token = Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid();
  cache.put('session:' + token, username, SESSION_TTL_SECONDS);
  return { token: token, username: username };
}

function loginChallenge_(payload) {
  const username = normalizeUsername_(payload && payload.username);
  if (!username) throw new Error('Enter your username and password.');

  const cache = CacheService.getScriptCache();
  const attemptKey = 'login-attempts:' + hashKey_(username);
  if (Number(cache.get(attemptKey) || 0) >= 8) {
    throw new Error('Too many sign-in attempts. Try again in a few minutes.');
  }

  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(ACCOUNTS_SHEET);
  if (!sheet) throw new Error('Accounts are not set up yet. Contact the administrator.');
  const values = sheet.getDataRange().getValues();
  if (!values.length) throw new Error('The Accounts sheet has no header row.');
  const headers = values[0].map(value => String(value).trim());
  const usernameColumn = accountColumnIndex_(headers, 'Username');
  const saltColumn = accountColumnIndex_(headers, 'Password Salt');
  const account = values.slice(1).find(row =>
    normalizeUsername_(row[usernameColumn]) === username
  );
  const salt = account
    ? String(account[saltColumn] || 'motherbox-invalid-account-salt')
    : 'motherbox-invalid-account-salt';
  const challengeId = Utilities.getUuid();
  const nonce = Utilities.getUuid();
  cache.put('login-challenge:' + challengeId, JSON.stringify({ username: username, nonce: nonce }), 120);
  return {
    challengeId: challengeId,
    nonce: nonce,
    salt: salt,
    iterations: PASSWORD_HASH_ITERATIONS,
  };
}

function loginVerify_(payload) {
  const username = normalizeUsername_(payload && payload.username);
  const challengeId = String(payload && payload.challengeId || '');
  const proof = String(payload && payload.proof || '');
  if (!username || !challengeId) throw new Error('Sign-in check expired. Please try again.');

  const cache = CacheService.getScriptCache();
  const attemptKey = 'login-attempts:' + hashKey_(username);
  const attempts = Number(cache.get(attemptKey) || 0);
  if (attempts >= 8) {
    throw new Error('Too many sign-in attempts. Try again in a few minutes.');
  }

  const challengeKey = 'login-challenge:' + challengeId;
  const cachedChallenge = cache.get(challengeKey);
  cache.remove(challengeKey);
  if (!cachedChallenge) throw new Error('Sign-in check expired. Please try again.');
  const challenge = JSON.parse(cachedChallenge);
  if (challenge.username !== username) {
    cache.put(attemptKey, String(attempts + 1), 300);
    throw new Error('Username or password is incorrect, or the account is inactive.');
  }

  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(ACCOUNTS_SHEET);
  if (!sheet) throw new Error('Accounts are not set up yet. Contact the administrator.');
  const values = sheet.getDataRange().getValues();
  if (!values.length) throw new Error('The Accounts sheet has no header row.');
  const headers = values[0].map(value => String(value).trim());
  const usernameColumn = accountColumnIndex_(headers, 'Username');
  const hashColumn = accountColumnIndex_(headers, 'Password Hash');
  const activeColumn = accountColumnIndex_(headers, 'Active');
  const account = values.slice(1).find(row =>
    normalizeUsername_(row[usernameColumn]) === username
  );
  const expectedHash = account ? String(account[hashColumn] || '') : 'A'.repeat(44);
  const expectedProof = Utilities.base64Encode(Utilities.computeHmacSha256Signature(
    Utilities.newBlob(challenge.nonce).getBytes(),
    Utilities.base64Decode(expectedHash)
  ));
  const valid = constantTimeEquals_(proof, expectedProof);

  if (!account || !valid || account[activeColumn] !== true) {
    cache.put(attemptKey, String(attempts + 1), 300);
    throw new Error('Username or password is incorrect, or the account is inactive.');
  }

  cache.remove(attemptKey);
  const token = Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid();
  cache.put('session:' + token, username, SESSION_TTL_SECONDS);
  return { token: token, username: username };
}

function logout_(payload) {
  const token = String(payload && payload.token || '');
  if (token) CacheService.getScriptCache().remove('session:' + token);
  return { signedOut: true };
}

function requireSession_(token) {
  const value = String(token || '');
  const cache = CacheService.getScriptCache();
  const username = value ? cache.get('session:' + value) : null;
  if (!username) throw new Error('Your session expired. Sign in again.');
  cache.put('session:' + value, username, SESSION_TTL_SECONDS);
  return username;
}

function getAdminAccountContext_(token) {
  const username = requireSession_(token);
  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(ACCOUNTS_SHEET);
  if (!sheet) throw new Error('Accounts are not set up yet. Contact the administrator.');

  const values = sheet.getDataRange().getValues();
  if (!values.length) throw new Error('The Accounts sheet has no header row.');
  const headers = values[0].map(value => String(value).trim());
  const usernameColumn = accountColumnIndex_(headers, 'Username');
  const nameColumn = accountColumnIndex_(headers, 'Name');
  const activeColumn = accountColumnIndex_(headers, 'Active');
  const roleColumn = accountColumnIndex_(headers, 'Role');
  const account = values.slice(1).find(row =>
    normalizeUsername_(row[usernameColumn]) === username
  );
  if (!account || account[activeColumn] !== true ||
      String(account[roleColumn] || '').trim().toLowerCase() !== 'admin') {
    throw new Error('Administrator access is required.');
  }
  return {
    username: username,
    name: account && nameColumn >= 0 ? String(account[nameColumn] || '').trim() || username : username,
    sheet: sheet,
    values: values,
    headers: headers,
    usernameColumn: usernameColumn,
    nameColumn: nameColumn,
    saltColumn: accountColumnIndex_(headers, 'Password Salt'),
    hashColumn: accountColumnIndex_(headers, 'Password Hash'),
    activeColumn: activeColumn,
    createdColumn: accountColumnIndex_(headers, 'Created At'),
    roleColumn: roleColumn,
  };
}

function getDashboard_(payload) {
  const username = requireSession_(payload && payload.token);
  const cache = CacheService.getScriptCache();
  const cacheKey = 'motherbox-dashboard-v1';
  const cached = cache.get(cacheKey);
  if (cached) {
    try {
      const cachedData = JSON.parse(cached);
      cachedData.username = username;
      cachedData.lastSync = new Date().toISOString();
      return cachedData;
    } catch (error) {
      cache.remove(cacheKey);
    }
  }
  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheet = spreadsheet.getSheetByName(DATABASE_SHEET);
  if (!sheet) throw new Error('The "Database" worksheet was not found.');

  const values = sheet.getDataRange().getValues();
  if (!values.length) throw new Error('The "Database" worksheet has no header row.');

  const headers = values[0].map(value => String(value).trim());
  const receivedDateIndex = headers.indexOf('Date Receveived');
  const technicalDoneIndex = headers.indexOf('Date Left Technical');
  const releasedAtIndex = headers.indexOf('Released At');
  const transferredByIndex = headers.indexOf('Transferred to Branch By');
  const releasedByIndex = headers.indexOf('Released by');
  const statusIndex = headers.indexOf('Status');
  if ([receivedDateIndex, technicalDoneIndex, releasedAtIndex, transferredByIndex, releasedByIndex, statusIndex].includes(-1)) {
    throw new Error('The Database sheet is missing one or more expected headers.');
  }

  const repairs = values.slice(1).filter(row => row.some(value => value !== ''));
  const statusOf = row => String(row[statusIndex] || '').trim() ||
    (row[releasedAtIndex] ? 'Released' :
      row[transferredByIndex] || row[releasedByIndex] ? 'At Branch' :
        row[technicalDoneIndex] ? 'Ready for Release' : 'In Repair');
  const active = repairs.filter(row => statusOf(row) === 'In Repair').length;
  const ready = repairs.filter(row => statusOf(row) === 'Ready for Release').length;
  const pullOuts = repairs.filter(row => ['Pull Out', 'Pulled Out'].includes(statusOf(row))).length;
  const atBranch = repairs.filter(row =>
    statusOf(row) === 'At Branch' ||
    (statusOf(row) === 'Pulled Out' && !row[releasedAtIndex])
  ).length;
  const released = repairs.filter(row => statusOf(row) === 'Released' || row[releasedAtIndex]).length;
  const warehouse = repairs.filter(row => statusOf(row) === 'Warehouse').length;
  const forWarehouse = repairs.filter(row => statusOf(row) === 'For Warehouse').length;
  const followUpNoteIndex = headers.indexOf('Follow-up Note');
  const followUpDueDateIndex = headers.indexOf('Follow-up Due Date');
  const followUpCompletedIndex = headers.indexOf('Follow-up Completed At');
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const overdueFollowUps = repairs.filter(row => {
    if (followUpDueDateIndex === -1 || followUpCompletedIndex === -1) return false;
    const dueDate = row[followUpDueDateIndex];
    const completed = row[followUpCompletedIndex];
    const note = followUpNoteIndex === -1 ? '' : row[followUpNoteIndex];
    if (!note || completed || !(dueDate instanceof Date)) return false;
    const due = new Date(dueDate);
    due.setHours(0, 0, 0, 0);
    return due < today;
  }).length;
  const accountNames = getAccountNameMap_(spreadsheet);
  const activitySheet = getActivityLogSheet_(spreadsheet);
  const activityHeaders = activitySheet.getRange(
    1,
    1,
    1,
    Math.max(activitySheet.getLastColumn(), ACTIVITY_LOG_HEADERS.length)
  ).getDisplayValues()[0].map(value => String(value).trim());
  const activityCount = Math.max(activitySheet.getLastRow() - 1, 0);
  const activityStartRow = Math.max(activitySheet.getLastRow() - 11, 2);
  const activities = activityCount
    ? activitySheet.getRange(
      activityStartRow,
      1,
      activitySheet.getLastRow() - activityStartRow + 1,
      activityHeaders.length
    ).getValues().reverse().map(row => {
      const username = String(row[activityHeaders.indexOf('User')] || '');
      return {
        timestamp: row[activityHeaders.indexOf('Timestamp')] instanceof Date
          ? row[activityHeaders.indexOf('Timestamp')].toISOString()
          : String(row[activityHeaders.indexOf('Timestamp')] || ''),
        username: username,
        displayName: accountDisplayName_(accountNames, username),
        action: String(row[activityHeaders.indexOf('Action')] || ''),
        code: String(row[activityHeaders.indexOf('Code')] || ''),
        clientName: String(row[activityHeaders.indexOf('Client')] || ''),
        details: String(row[activityHeaders.indexOf('Details')] || ''),
      };
    })
    : [];
  const result = {
    username: username,
    activeRepairs: active,
    readyForRelease: ready,
    pullOuts: pullOuts,
    atBranch: atBranch,
    released: released,
    warehouse: warehouse,
    forWarehouse: forWarehouse,
    overdueFollowUps: overdueFollowUps,
    activities: activities,
    lastSync: new Date().toISOString(),
    totalRepairs: repairs.length,
  };
  const cachePayload = JSON.parse(JSON.stringify(result));
  delete cachePayload.username;
  cache.put(cacheKey, JSON.stringify(cachePayload), 1);
  return result;
}

function getMonthlyReport_(payload) {
  const context = getAdminAccountContext_(payload && payload.token);
  const month = String(payload && payload.month || '').trim();
  if (!/^\d{4}-\d{2}$/.test(month)) throw new Error('Choose a valid report month.');

  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheet = spreadsheet.getSheetByName(DATABASE_SHEET);
  if (!sheet) throw new Error('The "Database" worksheet was not found.');

  const values = sheet.getDataRange().getValues();
  if (!values.length) throw new Error('The "Database" worksheet has no header row.');
  const headers = values[0].map(value => String(value).trim());
  if (clientPaysColumnIndex_(headers) === -1) {
    throw new Error('The Database sheet is missing the Client Pays? column. Run "Set up dashboard sheets" first.');
  }
  const requiredHeaders = [
    'Code',
    'Client Name',
    'Status',
    'Reported Concern',
    'Contact Info',
    'Branch',
    'Current Location',
    'Unit',
    'Warranty',
    'Date Receveived',
    'Date Transferred to Technical',
    'Date Left Technical',
    'Date Replaced',
    'Transferred to Branch By',
    'Released At',
    'Released by',
    'Technician',
  ];
  const missingHeaders = requiredHeaders.filter(header => headers.indexOf(header) === -1);
  if (missingHeaders.length) {
    throw new Error('The Database sheet is missing required headers: ' + missingHeaders.join(', '));
  }
  const clientPaysColumn = clientPaysColumnIndex_(headers);

  const column = header => headers.indexOf(header);
  const statusColumn = column('Status');
  const releasedAtColumn = column('Released At');
  const transferredByColumn = column('Transferred to Branch By');
  const releasedByColumn = column('Released by');
  const receivedColumn = column('Date Receveived');
  const transferredColumn = column('Date Transferred to Technical');
  const leftExactColumn = column('Date Left Technical');
  const lastFollowUpCompletedAtColumn = column('Last Follow-up Completed At');
  const lastFollowUpCompletedByColumn = column('Last Follow-up Completed By');
  const accountNames = getAccountNameMap_(spreadsheet);
  const technicianColumn = column('Technician');
  const records = values.slice(1).filter(row => row.some(value => value !== '')).filter(row => {
    const transferred = row[transferredColumn];
    if (!(transferred instanceof Date)) return false;
    const yearMonth = Utilities.formatDate(transferred, Session.getScriptTimeZone(), 'yyyy-MM');
    return yearMonth === month;
  }).map(row => {
    const status = String(row[statusColumn] || '').trim() ||
      (row[releasedAtColumn] ? 'Released' :
        row[transferredByColumn] || row[releasedByColumn] ? 'At Branch' :
          row[leftExactColumn] ? 'Ready for Release' : 'In Repair');
    const technicianUsername = String(row[technicianColumn] || '').trim();
    return {
      code: String(row[column('Code')] || '').trim(),
      clientName: String(row[column('Client Name')] || '').trim(),
      unit: String(row[column('Unit')] || '').trim(),
      branch: String(row[column('Branch')] || '').trim(),
      currentLocation: String(row[column('Current Location')] || '').trim(),
      concern: String(row[column('Reported Concern')] || '').trim(),
      contactInfo: String(row[column('Contact Info')] || '').trim(),
      warranty: String(row[column('Warranty')] || '').trim(),
      clientPays: String(row[clientPaysColumn] || '').trim(),
      technician: accountDisplayName_(accountNames, technicianUsername) || technicianUsername,
      receivedDate: row[receivedColumn] instanceof Date
        ? Utilities.formatDate(row[receivedColumn], Session.getScriptTimeZone(), 'yyyy-MM-dd')
        : '',
      transferredDate: row[transferredColumn] instanceof Date
        ? Utilities.formatDate(row[transferredColumn], Session.getScriptTimeZone(), 'yyyy-MM-dd')
        : '',
      leftTechnicalDate: row[column('Date Left Technical')] instanceof Date
        ? Utilities.formatDate(row[column('Date Left Technical')], Session.getScriptTimeZone(), 'yyyy-MM-dd')
        : '',
      lastFollowUpCompletedAt: lastFollowUpCompletedAtColumn >= 0 &&
        row[lastFollowUpCompletedAtColumn] instanceof Date
        ? Utilities.formatDate(
          row[lastFollowUpCompletedAtColumn],
          Session.getScriptTimeZone(),
          'yyyy-MM-dd'
        )
        : '',
      lastFollowUpCompletedBy: lastFollowUpCompletedByColumn >= 0
        ? accountDisplayName_(accountNames, row[lastFollowUpCompletedByColumn]) ||
          String(row[lastFollowUpCompletedByColumn] || '').trim()
        : '',
      dateReplaced: row[column('Date Replaced')] instanceof Date
        ? Utilities.formatDate(row[column('Date Replaced')], Session.getScriptTimeZone(), 'yyyy-MM-dd')
        : '',
      releasedAt: row[releasedAtColumn] instanceof Date
        ? Utilities.formatDate(row[releasedAtColumn], Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss')
        : '',
      status: status,
      releasedBy: String(row[releasedByColumn] || '').trim(),
      transferredBy: String(row[transferredByColumn] || '').trim(),
    };
  }).sort((first, second) => {
    const firstTime = first.transferredDate ? new Date(first.transferredDate + 'T00:00:00').getTime() : 0;
    const secondTime = second.transferredDate ? new Date(second.transferredDate + 'T00:00:00').getTime() : 0;
    if (firstTime !== secondTime) return firstTime - secondTime;
    return String(first.code || '').localeCompare(String(second.code || ''));
  });

  const statusCounts = {};
  const technicianCounts = {};
  records.forEach(record => {
    statusCounts[record.status] = (statusCounts[record.status] || 0) + 1;
    const technician = record.technician || 'Unassigned';
    technicianCounts[technician] = (technicianCounts[technician] || 0) + 1;
  });
  const releasedToCustomerCount = records.filter(record =>
    record.status === 'Released' || record.releasedAt
  ).length;
  const branchOrPulledOutCount = records.filter(record =>
    record.status === 'At Branch' ||
    record.status === 'Pull Out' ||
    record.status === 'Pulled Out' && !record.releasedAt
  ).length;
  const monthlyOperations = getMonthlyOperationalActivity_(
    spreadsheet,
    month,
    values,
    headers,
    accountNames
  );
  const monthlyActivity = monthlyOperations.counts;
  monthlyActivity.technicalTransfers = records.length;
  monthlyActivity.repairUpdates = getMonthlyRepairUpdateCount_(spreadsheet, month);
  const currentSnapshot = getCurrentOperationsSnapshot_(values, headers);

  return {
    month: month,
    generatedAt: new Date().toISOString(),
    generatedBy: context.name,
    totalUnits: records.length,
    statusCounts: statusCounts,
    releasedToCustomerCount: releasedToCustomerCount,
    branchOrPulledOutCount: branchOrPulledOutCount,
    technicianCounts: technicianCounts,
    monthlyActivity: monthlyActivity,
    currentSnapshot: currentSnapshot,
    unitActivities: monthlyOperations.unitActivities,
    records: records,
  };
}

function getMonthlyOperationalActivity_(spreadsheet, month, databaseValues, databaseHeaders, accountNames) {
  const sheet = spreadsheet.getSheetByName(ACTIVITY_LOG_SHEET);
  if (!sheet) {
    throw new Error('The Activity Log sheet is missing. Run "Set up dashboard sheets" first.');
  }
  const values = sheet.getDataRange().getValues();
  if (!values.length) throw new Error('The Activity Log sheet has no header row.');
  const headers = values[0].map(value => String(value).trim());
  const requiredHeaders = ['Timestamp', 'User', 'Action', 'Code', 'Client', 'Details'];
  const missingHeaders = requiredHeaders.filter(header => headers.indexOf(header) === -1);
  if (missingHeaders.length) {
    throw new Error('The Activity Log sheet is missing required headers: ' + missingHeaders.join(', '));
  }
  const column = header => headers.indexOf(header);
  const timestampColumn = column('Timestamp');
  const userColumn = column('User');
  const actionColumn = column('Action');
  const codeColumn = column('Code');
  const clientColumn = column('Client');
  const detailsColumn = column('Details');
  const databaseColumn = header => databaseHeaders.indexOf(header);
  const codeIndex = databaseColumn('Code');
  const clientNameIndex = databaseColumn('Client Name');
  const unitIndex = databaseColumn('Unit');
  const unitDetailsByCode = new Map();
  databaseValues.slice(1).forEach(row => {
    const code = String(row[codeIndex] || '').trim();
    if (!code) return;
    unitDetailsByCode.set(code.toLowerCase(), {
      code: code,
      clientName: String(row[clientNameIndex] || '').trim(),
      unit: String(row[unitIndex] || '').trim(),
    });
  });
  const counts = {
    unitsRegistered: 0,
    technicalCompletions: 0,
    branchTransfers: 0,
    customerReleases: 0,
    replacements: 0,
    followUpsCompleted: 0,
    servicesRecorded: 0,
    serviceCompletions: 0,
    serviceReleases: 0,
    unitActivityEvents: 0,
    unitsWithActivity: 0,
  };
  const unitActivities = [];
  const activeUnitCodes = new Set();

  values.slice(1).forEach(row => {
    const timestamp = reportDateValue_(row[timestampColumn]);
    if (!timestamp ||
        Utilities.formatDate(timestamp, Session.getScriptTimeZone(), 'yyyy-MM') !== month) return;

    const action = String(row[actionColumn] || '').trim();
    const details = String(row[detailsColumn] || '');
    const code = String(row[codeColumn] || '').trim();
    const isUnitStatusChange = ['Status changed', 'Status changed in sheet'].includes(action);
    const statusChange = details.match(/→\s*([^;]+)/);
    const nextStatus = statusChange ? statusChange[1].trim() : '';

    if (action === 'Unit registered') counts.unitsRegistered += 1;
    if (isUnitStatusChange && nextStatus === 'Ready for Release') counts.technicalCompletions += 1;
    if (action === 'Unit transferred to branch' ||
        isUnitStatusChange && nextStatus === 'At Branch') counts.branchTransfers += 1;
    if (action === 'Unit released to customer' ||
        action === 'Pulled-out unit released to customer' ||
        isUnitStatusChange && nextStatus === 'Released') counts.customerReleases += 1;
    if (isUnitStatusChange && nextStatus === 'Replaced') counts.replacements += 1;
    if (action === 'Unit follow-up completed') counts.followUpsCompleted += 1;
    if (action === 'Service recorded') counts.servicesRecorded += 1;
    if (action === 'Service completion recorded') counts.serviceCompletions += 1;
    if (action === 'Service released') counts.serviceReleases += 1;

    const unit = unitDetailsByCode.get(code.toLowerCase());
    if (!unit) return;
    counts.unitActivityEvents += 1;
    activeUnitCodes.add(code.toLowerCase());
    unitActivities.push({
      timestampValue: timestamp.getTime(),
      timestamp: Utilities.formatDate(
        timestamp,
        Session.getScriptTimeZone(),
        'MMM d, yyyy h:mm a'
      ),
      code: unit.code,
      clientName: unit.clientName || String(row[clientColumn] || '').trim(),
      unit: unit.unit,
      action: action,
      user: accountDisplayName_(accountNames, row[userColumn]) || 'Unknown',
      details: details,
    });
  });
  counts.unitsWithActivity = activeUnitCodes.size;
  unitActivities.sort((first, second) => first.timestampValue - second.timestampValue);
  unitActivities.forEach(activity => { delete activity.timestampValue; });
  return {
    counts: counts,
    unitActivities: unitActivities,
  };
}

function getMonthlyRepairUpdateCount_(spreadsheet, month) {
  const sheet = spreadsheet.getSheetByName(REPAIR_RECORDS_SHEET);
  if (!sheet) {
    throw new Error('The Repair Records sheet is missing. Run "Set up dashboard sheets" first.');
  }
  const values = sheet.getDataRange().getValues();
  if (!values.length) throw new Error('The Repair Records sheet has no header row.');
  const headers = values[0].map(value => String(value).trim());
  const codeColumn = headers.indexOf('Code');
  const submittedAtColumn = headers.indexOf('Submitted At');
  if ([codeColumn, submittedAtColumn].includes(-1)) {
    throw new Error('The Repair Records sheet is missing the Code or Submitted At column.');
  }
  return values.slice(1).filter(row => {
    const submittedAt = reportDateValue_(row[submittedAtColumn]);
    return String(row[codeColumn] || '').trim() && submittedAt &&
      Utilities.formatDate(submittedAt, Session.getScriptTimeZone(), 'yyyy-MM') === month;
  }).length;
}

function getCurrentOperationsSnapshot_(values, headers) {
  const column = header => headers.indexOf(header);
  const statusColumn = column('Status');
  const releasedAtColumn = column('Released At');
  const transferredByColumn = column('Transferred to Branch By');
  const releasedByColumn = column('Released by');
  const technicalDoneColumn = column('Date Left Technical');
  const receivedColumn = column('Date Receveived');
  const followUpNoteColumn = column('Follow-up Note');
  const followUpDueColumn = column('Follow-up Due Date');
  const followUpCompletedColumn = column('Follow-up Completed At');
  const timezone = Session.getScriptTimeZone();
  const today = new Date();
  const todayNumber = reportDayNumber_(today, timezone);
  const openRows = values.slice(1).filter(row => row.some(value => value !== '')).filter(row => {
    const status = String(row[statusColumn] || '').trim() ||
      (row[releasedAtColumn] ? 'Released' :
        row[transferredByColumn] || row[releasedByColumn] ? 'At Branch' :
          row[technicalDoneColumn] ? 'Ready for Release' : 'In Repair');
    return !['Released', 'Replaced', 'Pulled Out'].includes(status);
  });

  let agedOpenUnits = 0;
  let overdueFollowUps = 0;
  openRows.forEach(row => {
    const received = reportDateValue_(row[receivedColumn]);
    if (received &&
        todayNumber - reportDayNumber_(received, timezone) > 30 * 24 * 60 * 60 * 1000) {
      agedOpenUnits += 1;
    }

    const dueDate = reportDateValue_(row[followUpDueColumn]);
    const hasOpenFollowUp = String(row[followUpNoteColumn] || '').trim() &&
      !row[followUpCompletedColumn];
    if (hasOpenFollowUp && dueDate && reportDayNumber_(dueDate, timezone) < todayNumber) {
      overdueFollowUps += 1;
    }
  });

  return {
    generatedAt: today.toISOString(),
    openUnits: openRows.length,
    agedOpenUnits: agedOpenUnits,
    overdueFollowUps: overdueFollowUps,
  };
}

function reportDateValue_(value) {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value;
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
}

function reportDayNumber_(date, timezone) {
  const parts = Utilities.formatDate(date, timezone, 'yyyy-MM-dd').split('-').map(Number);
  return Date.UTC(parts[0], parts[1] - 1, parts[2]);
}

function getAccomplishmentReport_(payload) {
  const report = getMonthlyReport_(payload);
  const monthLabel = Utilities.formatDate(
    new Date(Number(report.month.split('-')[0]), Number(report.month.split('-')[1]) - 1, 1),
    Session.getScriptTimeZone(),
    'MMMM yyyy'
  );
  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  const accountNames = getAccountNameMap_(spreadsheet);

  const repairSheet = spreadsheet.getSheetByName(REPAIR_RECORDS_SHEET);
  const repairHeaders = repairSheet
    ? repairSheet.getRange(1, 1, 1, Math.max(repairSheet.getLastColumn(), REPAIR_RECORD_HEADERS.length))
      .getDisplayValues()[0].map(value => String(value).trim())
    : [];
  const repairColumn = header => repairHeaders.indexOf(header);
  const repairValues = repairSheet && repairHeaders.length
    ? repairSheet.getDataRange().getValues().slice(1)
    : [];
  const submittedAtColumn = repairColumn('Submitted At');
  const repairUpdateByCode = new Map();
  repairValues.filter(row => {
    const submittedAt = reportDateValue_(row[submittedAtColumn]);
    return submittedAt &&
      Utilities.formatDate(submittedAt, Session.getScriptTimeZone(), 'yyyy-MM') === report.month &&
      String(row[repairColumn('Code')] || '').trim();
  }).map(row => {
    const submittedAt = reportDateValue_(row[submittedAtColumn]);
    const technicianUsername = String(row[repairColumn('Technician')] || '').trim();
    return {
      code: String(row[repairColumn('Code')] || '').trim(),
      clientName: String(row[repairColumn('Client Name')] || '').trim(),
      unit: String(row[repairColumn('Unit')] || '').trim(),
      technician: accountDisplayName_(accountNames, technicianUsername) || technicianUsername || 'Unassigned',
      submittedBy: accountDisplayName_(accountNames, row[repairColumn('Submitted By')]) ||
        String(row[repairColumn('Submitted By')] || '').trim(),
      submittedAt: Utilities.formatDate(submittedAt, Session.getScriptTimeZone(), 'MMM d, yyyy h:mm a'),
      findings: String(row[repairColumn('Technician Findings')] || '').trim(),
      videoStatus: String(row[repairColumn('Video Status')] || '').trim(),
      videoUrl: String(row[repairColumn('Youtube URL')] || '').trim(),
      submittedTimestamp: submittedAt.getTime(),
    };
  }).sort((first, second) => first.submittedTimestamp - second.submittedTimestamp)
    .forEach(update => {
      repairUpdateByCode.set(String(update.code).toLowerCase(), update);
    });
  const repairUpdates = Array.from(repairUpdateByCode.values())
    .sort((first, second) => String(first.code).localeCompare(String(second.code)))
    .map(update => {
      delete update.submittedTimestamp;
      return update;
    });

  const movementActivityByCode = new Map();
  (report.unitActivities || []).filter(activity => {
    const text = (activity.action + ' ' + activity.details).toLowerCase();
    return /branch|warehouse|pull.?out|released|release|replac|ready for release|at branch|in repair|for technical/.test(text);
  }).sort((first, second) => (first.timestampValue || 0) - (second.timestampValue || 0))
    .forEach(activity => {
      movementActivityByCode.set(String(activity.code || '').toLowerCase(), activity);
    });
  const movementActivities = Array.from(movementActivityByCode.values())
    .sort((first, second) => (first.timestampValue || 0) - (second.timestampValue || 0));

  const completedThisMonthCodes = new Set();
  (report.unitActivities || []).forEach(activity => {
    if ((activity.action + ' ' + activity.details).toLowerCase().includes('ready for release')) {
      completedThisMonthCodes.add(String(activity.code || '').toLowerCase());
    }
  });
  const databaseSheet = spreadsheet.getSheetByName(DATABASE_SHEET);
  const databaseValues = databaseSheet ? databaseSheet.getDataRange().getValues() : [];
  const databaseHeaders = databaseValues.length
    ? databaseValues[0].map(value => String(value).trim())
    : [];
  const databaseColumn = header => databaseHeaders.indexOf(header);
  const technicianDatabaseColumn = databaseColumn('Technician');
  const statusDatabaseColumn = databaseColumn('Status');
  const databaseUnits = databaseValues.slice(1).filter(row => row.some(value => value !== '')).map(row => {
    const code = String(row[databaseColumn('Code')] || '').trim();
    const status = String(row[statusDatabaseColumn] || '').trim();
    return {
      code: code,
      clientName: String(row[databaseColumn('Client Name')] || '').trim(),
      unit: String(row[databaseColumn('Unit')] || '').trim(),
      branch: String(row[databaseColumn('Branch')] || '').trim(),
      technician: accountDisplayName_(accountNames, row[technicianDatabaseColumn]) ||
        String(row[technicianDatabaseColumn] || '').trim() || 'Unassigned',
      status: status,
    };
  });
  const completedThisMonthUnits = databaseUnits
    .filter(record => completedThisMonthCodes.has(String(record.code || '').toLowerCase()))
    .filter(record => record.status !== 'In Repair');
  const currentlyReadyUnits = databaseUnits
    .filter(record => record.status === 'Ready for Release');
  const completedUnits = completedThisMonthUnits;

  const technicianCounts = {};
  const technicianCompletedCounts = {};
  const technicianRepairUpdateCounts = {};
  repairUpdates.forEach(update => {
    technicianCounts[update.technician] = (technicianCounts[update.technician] || 0) + 1;
    technicianRepairUpdateCounts[update.technician] =
      (technicianRepairUpdateCounts[update.technician] || 0) + 1;
  });
  completedUnits.forEach(record => {
    const technician = record.technician || 'Unassigned';
    technicianCounts[technician] = (technicianCounts[technician] || 0) + 1;
    technicianCompletedCounts[technician] =
      (technicianCompletedCounts[technician] || 0) + 1;
  });

  const document = DocumentApp.create('MotherBox Accomplishment Report - ' + monthLabel);
  const tempFile = DriveApp.getFileById(document.getId());
  const body = document.getBody();
  try {
    body.setMarginTop(48).setMarginBottom(36).setMarginLeft(48).setMarginRight(48);

    const header = document.addHeader();
    const runningHeader = header.appendParagraph(
      'MOTHERBOX  /  MONTHLY ACCOMPLISHMENT REPORT  /  ' + monthLabel
    );
    runningHeader.setAlignment(DocumentApp.HorizontalAlignment.RIGHT);
    styleProgressReportText_(runningHeader, 7, '#71808C', true);
    runningHeader.setSpacingBefore(0);
    runningHeader.setSpacingAfter(0);

    const footer = document.addFooter();
    const footerLine = footer.appendParagraph('INTERNAL ACCOMPLISHMENT REPORT  |  ' + monthLabel);
    footerLine.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
    styleProgressReportText_(footerLine, 8, '#71808C', false);

    appendProgressReportBrand_(body);

    const title = body.appendParagraph('MONTHLY ACCOMPLISHMENT REPORT');
    title.setHeading(DocumentApp.ParagraphHeading.TITLE);
    styleProgressReportText_(title, 25, '#152A3A', true);
    title.setSpacingBefore(0);
    title.setSpacingAfter(2);

    const subtitle = body.appendParagraph(
      'Completed work, technician assignments, movements, releases, and repair findings  /  ' +
      monthLabel
    );
    styleProgressReportText_(subtitle, 11, '#526573', false);
    subtitle.setSpacingAfter(8);

    const metadata = body.appendTable([
      ['REPORTING PERIOD', monthLabel, 'PREPARED BY', report.generatedBy || 'MotherBox Administrator'],
      ['GENERATED', Utilities.formatDate(
        new Date(report.generatedAt),
        Session.getScriptTimeZone(),
        'MMMM d, yyyy  |  h:mm a'
      ), 'DATA BASIS', 'Activity Log and repair records'],
    ]);
    styleProgressReportTable_(metadata, {
      labelColumns: [0, 2],
      columnWidths: [78, 150, 78, 154],
      fontSize: 7.5,
    });

    const monthlyActivity = report.monthlyActivity || {};
    const unitsCompleted = completedThisMonthUnits.length ||
      Number(monthlyActivity.technicalCompletions || 0);
    const branchTransfers = Number(monthlyActivity.branchTransfers || 0);
    const customerReleases = Number(monthlyActivity.customerReleases || 0);
    const replacements = Number(monthlyActivity.replacements || 0);

    const executiveHeading = body.appendParagraph('Executive Summary');
    executiveHeading.setHeading(DocumentApp.ParagraphHeading.HEADING1);
    styleProgressReportText_(executiveHeading, 15, '#152A3A', true);
    executiveHeading.setSpacingBefore(10);
    executiveHeading.setSpacingAfter(5);

    const executiveParagraph = body.appendParagraph(
      'During ' + monthLabel + ', MotherBox recorded ' + unitsCompleted +
      ' technical completion(s), ' + branchTransfers + ' branch transfer(s), ' +
      customerReleases + ' customer release(s), ' + replacements +
      ' replacement(s), and ' + repairUpdates.length +
      ' submitted repair update(s). These results represent the operational work captured through ' +
      'unit status changes, movement records, and the repair archive for the reporting period. ' +
      'Completed this month means that a Ready for Release status change was recorded during ' + monthLabel +
      '. Currently ready means that the unit remains Ready for Release at report generation. ' +
      'Repair updates alone are reported as technician work, not as completed units.'
    );
    styleProgressReportText_(executiveParagraph, 9.5, '#294554', false);
    executiveParagraph.setSpacingAfter(8);

    const highlightsHeading = body.appendParagraph('Key Highlights');
    highlightsHeading.setHeading(DocumentApp.ParagraphHeading.HEADING2);
    styleProgressReportText_(highlightsHeading, 12, '#087E8B', true);
    highlightsHeading.setSpacingBefore(8);
    highlightsHeading.setSpacingAfter(4);

    const highlightParagraph = body.appendParagraph(
      (unitsCompleted > 0
        ? 'Technical completion activity resulted in ' + unitsCompleted +
          ' unit(s) progressing toward release or further disposition.'
        : 'No technical completions were recorded for the reporting period.') +
      ' ' +
      (customerReleases > 0
        ? customerReleases + ' customer release(s) were documented.'
        : 'No customer releases were documented.') +
      ' ' +
      (repairUpdates.length > 0
        ? repairUpdates.length + ' repair update(s) provide technical documentation of work completed, findings, and supporting material.'
        : 'No repair updates were added to the repair archive.')
    );
    styleProgressReportText_(highlightParagraph, 9.5, '#294554', false);
    highlightParagraph.setSpacingAfter(8);

    const summary = body.appendTable([
      ['COMPLETED THIS MONTH', String(unitsCompleted)],
      ['CURRENTLY READY FOR RELEASE', String(currentlyReadyUnits.length)],
      ['BRANCH TRANSFERS', String(branchTransfers)],
      ['CUSTOMER RELEASES', String(customerReleases)],
      ['REPAIR UPDATES', String(repairUpdates.length)],
      ['REPLACEMENTS', String(replacements)],
    ]);
    styleProgressReportTable_(summary, {
      labelColumns: [0],
      columnWidths: [170, 290],
      fontSize: 8,
    });

    const completedHeading = body.appendParagraph(
      'Completed This Month  /  ' + completedUnits.length
    );
    completedHeading.setHeading(DocumentApp.ParagraphHeading.HEADING1);
    styleProgressReportText_(completedHeading, 15, '#152A3A', true);
    completedHeading.setSpacingBefore(12);
    completedHeading.setSpacingAfter(5);
    if (!completedUnits.length) {
      body.appendParagraph('No completed unit accomplishments were recorded during this period.');
    } else {
      const completedRows = [['Code', 'Client', 'Unit', 'Branch', 'Technician', 'Status']];
      completedUnits.forEach(unit => completedRows.push([
        unit.code || '—',
        unit.clientName || '—',
        unit.unit || '—',
        unit.branch || '—',
        unit.technician || 'Unassigned',
        unit.status || '—',
      ]));
      const completedTable = body.appendTable(completedRows);
      styleProgressReportTable_(completedTable, {
        header: true,
        headerColor: '#1C7880',
        columnWidths: [58, 92, 92, 70, 82, 66],
        fontSize: 7,
      });
    }

      const completedAnalysisHeading = body.appendParagraph('Workload Interpretation');
      completedAnalysisHeading.setHeading(DocumentApp.ParagraphHeading.HEADING2);
      styleProgressReportText_(completedAnalysisHeading, 12, '#087E8B', true);
      completedAnalysisHeading.setSpacingBefore(8);
      completedAnalysisHeading.setSpacingAfter(4);
      const completedAnalysis = body.appendParagraph(
        completedUnits.length > 0
          ? 'The completed-unit record demonstrates technical progress across ' +
            completedUnits.length + ' unit(s). Management may use the table above to verify ' +
            'assignment ownership, branch destination, and final disposition for each item.'
          : 'There was no sufficient completed-unit evidence in the selected month. ' +
            'This should be interpreted as a reporting or data-entry condition until cross-checked with the Activity Log.'
      );
      styleProgressReportText_(completedAnalysis, 9.5, '#294554', false);
      completedAnalysis.setSpacingAfter(8);

    const currentlyReadyHeading = body.appendParagraph(
      'Currently Ready for Release  /  ' + currentlyReadyUnits.length
    );
    currentlyReadyHeading.setHeading(DocumentApp.ParagraphHeading.HEADING2);
    styleProgressReportText_(currentlyReadyHeading, 12, '#087E8B', true);
    currentlyReadyHeading.setSpacingBefore(8);
    currentlyReadyHeading.setSpacingAfter(4);
    const currentlyReadyParagraph = body.appendParagraph(
      'This is a current-snapshot section, separate from monthly completions. ' +
      'A unit may appear here even if it was completed in an earlier month.'
    );
    styleProgressReportText_(currentlyReadyParagraph, 9.5, '#294554', false);
    currentlyReadyParagraph.setSpacingAfter(4);
    if (!currentlyReadyUnits.length) {
      body.appendParagraph('No units are currently recorded as Ready for Release.');
    } else {
      const currentlyReadyRows = [['Code', 'Client', 'Unit', 'Branch', 'Technician']];
      currentlyReadyUnits.forEach(unit => currentlyReadyRows.push([
        unit.code || '—',
        unit.clientName || '—',
        unit.unit || '—',
        unit.branch || '—',
        unit.technician || 'Unassigned',
      ]));
      const currentlyReadyTable = body.appendTable(currentlyReadyRows);
      styleProgressReportTable_(currentlyReadyTable, {
        header: true,
        headerColor: '#1C7880',
        columnWidths: [70, 120, 120, 80, 70],
        fontSize: 7,
      });
    }

    const movementHeading = body.appendParagraph(
      'Branch, Warehouse, Pull-out, and Release Movements  /  ' + movementActivities.length
    );
    movementHeading.setHeading(DocumentApp.ParagraphHeading.HEADING1);
    styleProgressReportText_(movementHeading, 15, '#152A3A', true);
    movementHeading.setSpacingBefore(12);
    movementHeading.setSpacingAfter(5);
    if (!movementActivities.length) {
      body.appendParagraph('No matching unit movements or releases were recorded during this period.');
    } else {
      const movementRows = [['Date', 'Code', 'Unit', 'Client', 'Activity', 'User', 'Details']];
      movementActivities.forEach(activity => movementRows.push([
        activity.timestamp || '—',
        activity.code || '—',
        activity.unit || '—',
        activity.clientName || '—',
        activity.action || '—',
        activity.user || '—',
        activity.details || '—',
      ]));
      const movementTable = body.appendTable(movementRows);
      styleProgressReportTable_(movementTable, {
        header: true,
        headerColor: '#1C7880',
        columnWidths: [68, 52, 80, 75, 72, 65, 148],
        fontSize: 6.5,
      });
    }

    const movementParagraph = body.appendParagraph(
      movementActivities.length > 0
        ? 'A total of ' + movementActivities.length +
          ' relevant movement or disposition event(s) were recorded. ' +
          'This table shows only the latest relevant monthly movement for each unit to prevent duplicate status entries. ' +
          'It provides an audit trail of branch, warehouse, pull-out, replacement, technical-release, ' +
          'and customer-release activity during ' + monthLabel + '. A unit may also appear in the monthly completion section ' +
          'because the completion category records when technical work became ready, while this category records its latest movement.'
        : 'No branch, warehouse, pull-out, replacement, or customer-release movements were ' +
          'documented in the selected reporting period.'
    );
    styleProgressReportText_(movementParagraph, 9.5, '#294554', false);
    movementParagraph.setSpacingBefore(5);
    movementParagraph.setSpacingAfter(8);

    const findingsHeading = body.appendParagraph(
      'Technician Findings and Repair Updates  /  ' + repairUpdates.length
    );
    findingsHeading.setHeading(DocumentApp.ParagraphHeading.HEADING1);
    styleProgressReportText_(findingsHeading, 15, '#152A3A', true);
    findingsHeading.setSpacingBefore(12);
    findingsHeading.setSpacingAfter(5);
    if (!repairUpdates.length) {
      body.appendParagraph('No repair updates or technician findings were submitted during this period.');
    } else {
      const findingsRows = [[
        'Code', 'Unit / Client', 'Technician', 'Submitted', 'Video', 'Findings'
      ]];
      repairUpdates.forEach(update => {
        findingsRows.push([
          update.code || '—',
          [update.unit, update.clientName].filter(Boolean).join(' / ') || '—',
          update.technician || 'Unassigned',
          update.submittedAt || '—',
          update.videoStatus || '—',
          update.findings || '—',
        ]);
      });
      const findingsTable = body.appendTable(findingsRows);
      styleProgressReportTable_(findingsTable, {
        header: true,
        headerColor: '#1C7880',
        columnWidths: [48, 92, 72, 78, 58, 112],
        fontSize: 6.5,
      });
      repairUpdates.forEach((update, index) => {
        if (!update.videoUrl) return;
        const videoCell = findingsTable.getRow(index + 1).getCell(4);
        for (let childIndex = 0; childIndex < videoCell.getNumChildren(); childIndex += 1) {
          const child = videoCell.getChild(childIndex);
          if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) continue;
          child.asParagraph().editAsText().setLinkUrl(update.videoUrl);
        }
      });
    }

    const findingsParagraph = body.appendParagraph(
      repairUpdates.length > 0
        ? 'The repair archive contains ' + repairUpdates.length +
          ' unique technician update(s) for this period after keeping the latest entry for each unit. ' +
          'The compact table identifies the assigned technician, submission date, video status, and written technical findings.'
        : 'No technician repair updates were available in the repair archive for this period.'
    );
    styleProgressReportText_(findingsParagraph, 9.5, '#294554', false);
    findingsParagraph.setSpacingBefore(5);
    findingsParagraph.setSpacingAfter(8);

    const technicianHeading = body.appendParagraph('Technician Accomplishment Summary');
    technicianHeading.setHeading(DocumentApp.ParagraphHeading.HEADING1);
    styleProgressReportText_(technicianHeading, 15, '#152A3A', true);
    technicianHeading.setSpacingBefore(12);
    technicianHeading.setSpacingAfter(5);
    const technicianNames = new Set([
      ...Object.keys(technicianCompletedCounts),
      ...Object.keys(technicianRepairUpdateCounts),
    ]);
    const technicianRows = [['Technician', 'Completed Units', 'Repair Updates']];
    Array.from(technicianNames).sort().forEach(technician =>
      technicianRows.push([
        technician,
        String(technicianCompletedCounts[technician] || 0),
        String(technicianRepairUpdateCounts[technician] || 0),
      ])
    );
    if (technicianRows.length === 1) technicianRows.push(['No assignments recorded', '0', '0']);
    const technicianTable = body.appendTable(technicianRows);
    styleProgressReportTable_(technicianTable, {
      header: true,
      headerColor: '#1C7880',
      columnWidths: [260, 100, 100],
      fontSize: 8,
    });

    const observationsHeading = body.appendParagraph('Management Observations and Recommendations');
    observationsHeading.setHeading(DocumentApp.ParagraphHeading.HEADING1);
    styleProgressReportText_(observationsHeading, 15, '#152A3A', true);
    observationsHeading.setSpacingBefore(12);
    observationsHeading.setSpacingAfter(5);

    const observations = [
      'Maintain complete technical findings and video documentation for every repair update to support accountability and client communication.',
      'Cross-check units marked Ready for Release with branch transfer and customer release records before closing the monthly reporting cycle.',
      'Review units without a documented movement or finding for possible missing entries, delayed updates, or incomplete technician action.',
      'Use this report alongside the technical progress report and live dashboard to reconcile monthly accomplishment totals with current unit status.'
    ];
    observations.forEach(text => {
      const observation = body.appendListItem(text);
      styleProgressReportText_(observation, 9.5, '#294554', false);
      observation.setSpacingAfter(4);
    });

    const conclusionHeading = body.appendParagraph('Conclusion');
    conclusionHeading.setHeading(DocumentApp.ParagraphHeading.HEADING1);
    styleProgressReportText_(conclusionHeading, 15, '#152A3A', true);
    conclusionHeading.setSpacingBefore(12);
    conclusionHeading.setSpacingAfter(5);
    const conclusion = body.appendParagraph(
      'For ' + monthLabel + ', the report documents ' + unitsCompleted +
      ' completed unit(s) this month and ' + customerReleases +
      ' customer release(s), with ' + repairUpdates.length +
      ' unique repair update(s) and ' + currentlyReadyUnits.length +
      ' unit(s) currently ready for release. ' +
      'These results provide a clear distinction between work completed during the period and work that remains ready at report generation. ' +
      'Management should reconcile any discrepancy between monthly completions, latest movements, and current readiness before official submission.'
    );
    styleProgressReportText_(conclusion, 9.5, '#294554', false);
    conclusion.setSpacingAfter(8);

    document.saveAndClose();

    const pdfBlob = tempFile.getAs('application/pdf');
    pdfBlob.setName('MotherBox-Accomplishment-Report-' + report.month + '.pdf');
    const accomplishmentCount =
      completedUnits.length + movementActivities.length + repairUpdates.length;

    return {
      month: report.month,
      monthLabel: monthLabel,
      pdfName: pdfBlob.getName(),
      pdfBase64: Utilities.base64Encode(pdfBlob.getBytes()),
      accomplishmentCount: accomplishmentCount,
    };
  } finally {
    if (tempFile && tempFile.getId()) tempFile.setTrashed(true);
  }
}

function getProgressReport_(payload) {
  const report = getMonthlyReport_(payload);
  const monthLabel = Utilities.formatDate(
    new Date(Number(report.month.split('-')[0]), Number(report.month.split('-')[1]) - 1, 1),
    Session.getScriptTimeZone(),
    'MMMM yyyy'
  );
  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  const repairSheet = spreadsheet.getSheetByName(REPAIR_RECORDS_SHEET);
  const repairHeaders = repairSheet
    ? repairSheet.getRange(1, 1, 1, Math.max(repairSheet.getLastColumn(), REPAIR_RECORD_HEADERS.length))
      .getDisplayValues()[0].map(value => String(value).trim())
    : [];
  const repairIndex = header => repairHeaders.indexOf(header);
  const repairValues = repairSheet && repairHeaders.length
    ? repairSheet.getDataRange().getValues().slice(1)
    : [];
  const requiredRepairHeaders = [
    'Code',
    'Client Name',
    'Unit',
    'Technician',
    'Technician Findings',
    'Video Status',
    'Youtube URL',
    'Submitted At',
    'Submitted By',
  ];
  const missingRepairHeaders = requiredRepairHeaders.filter(header => repairIndex(header) < 0);
  if (missingRepairHeaders.length) {
    throw new Error('The Repair Records sheet is missing required headers: ' +
      missingRepairHeaders.join(', '));
  }
  const accountNames = getAccountNameMap_(spreadsheet);
  const repairColumn = header => repairIndex(header);
  const repairCodeColumn = repairColumn('Code');
  const submittedAtColumn = repairColumn('Submitted At');
  const monthlyRepairUpdates = repairValues.filter(row => {
    if (submittedAtColumn < 0) return false;
    const submittedAt = reportDateValue_(row[submittedAtColumn]);
    return String(row[repairCodeColumn] || '').trim() && submittedAt &&
      Utilities.formatDate(submittedAt, Session.getScriptTimeZone(), 'yyyy-MM') === report.month;
  }).map(row => {
    const submittedAt = reportDateValue_(row[submittedAtColumn]);
    const technician = repairColumn('Technician') >= 0
      ? accountDisplayName_(accountNames, row[repairColumn('Technician')])
      : '';
    return {
      submittedAt: submittedAt,
      code: String(row[repairColumn('Code')] || '').trim(),
      unit: String(row[repairColumn('Unit')] || '').trim(),
      clientName: String(row[repairColumn('Client Name')] || '').trim(),
      technician: technician || 'Unassigned',
      submittedBy: repairColumn('Submitted By') >= 0
        ? accountDisplayName_(accountNames, row[repairColumn('Submitted By')])
        : '',
      findings: String(row[repairColumn('Technician Findings')] || '').trim(),
      videoStatus: String(row[repairColumn('Video Status')] || '').trim(),
      videoUrl: String(row[repairColumn('Youtube URL')] || '').trim(),
    };
  }).sort((first, second) => first.submittedAt.getTime() - second.submittedAt.getTime());
  report.monthlyActivity.repairUpdates = monthlyRepairUpdates.length;
  const repairUpdatesByTechnician = {};
  monthlyRepairUpdates.forEach(update => {
    repairUpdatesByTechnician[update.technician] =
      (repairUpdatesByTechnician[update.technician] || 0) + 1;
  });

  const document = DocumentApp.create('MotherBox Progress Report - ' + monthLabel);
  const tempFile = DriveApp.getFileById(document.getId());
  const body = document.getBody();
  try {
    body.setMarginTop(48).setMarginBottom(36).setMarginLeft(48).setMarginRight(48);

    const header = document.addHeader();
    const runningHeader = header.appendParagraph(
      'MOTHERBOX  /  MONTHLY TECHNICAL PROGRESS REPORT  /  ' + monthLabel
    );
    runningHeader.setAlignment(DocumentApp.HorizontalAlignment.RIGHT);
    styleProgressReportText_(runningHeader, 7, '#71808C', true);
    runningHeader.setSpacingBefore(0);
    runningHeader.setSpacingAfter(0);

    const footer = document.addFooter();
    const footerLine = footer.appendParagraph('INTERNAL OPERATIONS REPORT  |  ' + monthLabel);
    footerLine.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
    styleProgressReportText_(footerLine, 8, '#71808C', false);

    appendProgressReportBrand_(body);

    const title = body.appendParagraph('MONTHLY TECHNICAL PROGRESS REPORT');
    title.setHeading(DocumentApp.ParagraphHeading.TITLE);
    styleProgressReportText_(title, 25, '#152A3A', true);
    title.setSpacingBefore(0);
    title.setSpacingAfter(2);

    const subtitle = body.appendParagraph(
      'Repair operations, service activity, and current workload  /  ' + monthLabel
    );
    styleProgressReportText_(subtitle, 11, '#526573', false);
    subtitle.setSpacingAfter(8);

    const metadata = body.appendTable([
      ['REPORTING PERIOD', monthLabel, 'PREPARED BY', report.generatedBy || 'MotherBox Administrator'],
      ['GENERATED', Utilities.formatDate(
        new Date(report.generatedAt),
        Session.getScriptTimeZone(),
        'MMMM d, yyyy  |  h:mm a'
      ), 'REPORT BASIS', 'Activity Log; repair submission dates'],
    ]);
    styleProgressReportTable_(metadata, {
      labelColumns: [0, 2],
      columnWidths: [78, 150, 78, 154],
      fontSize: 7.5,
    });

    const summaryHeading = body.appendParagraph('Executive Summary');
    summaryHeading.setHeading(DocumentApp.ParagraphHeading.HEADING1);
    styleProgressReportText_(summaryHeading, 15, '#152A3A', true);
    summaryHeading.setSpacingBefore(10);
    summaryHeading.setSpacingAfter(5);

    const monthlyActivity = report.monthlyActivity;
    const currentSnapshot = report.currentSnapshot;
    const executiveSummary = body.appendParagraph(
      monthLabel + ': ' + monthlyActivity.unitsRegistered + ' unit(s) registered, ' +
      monthlyActivity.technicalCompletions + ' technical completion(s), and ' +
      monthlyActivity.customerReleases + ' customer release(s). ' +
      monthlyActivity.unitsWithActivity + ' unit(s) had recorded activity during the period. ' +
      'At report generation, ' +
      currentSnapshot.openUnits + ' unit(s) remain open; ' +
      currentSnapshot.agedOpenUnits + ' have been open for more than 30 days and ' +
      currentSnapshot.overdueFollowUps + ' follow-up(s) are overdue.'
    );
    styleProgressReportText_(executiveSummary, 9, '#294554', false);
    executiveSummary.setSpacingAfter(8);

    const highlightsHeading = body.appendParagraph('Key Highlights');
    highlightsHeading.setHeading(DocumentApp.ParagraphHeading.HEADING2);
    styleProgressReportText_(highlightsHeading, 12, '#087E8B', true);
    highlightsHeading.setSpacingBefore(8);
    highlightsHeading.setSpacingAfter(4);
    const highlights = body.appendParagraph(
      monthlyActivity.technicalCompletions + ' technical completion(s) and ' +
      monthlyActivity.customerReleases + ' customer release(s) were logged during the month, ' +
      'alongside ' + monthlyActivity.repairUpdates + ' repair update(s) and ' +
      monthlyActivity.followUpsCompleted + ' completed follow-up(s). ' +
      'The report covers ' + report.records.length +
      ' technical intake record(s) and activity across ' +
      monthlyActivity.unitsWithActivity + ' unit(s); activity can include units transferred in an earlier month.'
    );
    styleProgressReportText_(highlights, 9, '#294554', false);
    highlights.setSpacingAfter(8);

    const interpretationHeading = body.appendParagraph('Reporting Interpretation');
    interpretationHeading.setHeading(DocumentApp.ParagraphHeading.HEADING2);
    styleProgressReportText_(interpretationHeading, 12, '#087E8B', true);
    interpretationHeading.setSpacingBefore(6);
    interpretationHeading.setSpacingAfter(4);
    const interpretation = body.appendParagraph(
      'Monthly completions count logged status changes to Ready for Release during ' +
      monthLabel + '. Current open, aging, and overdue-follow-up figures are measured at report ' +
      'generation and are not month-end historical values. Monthly activity and current workload ' +
      'therefore describe different time bases and should be read separately.'
    );
    styleProgressReportText_(interpretation, 9, '#294554', false);
    interpretation.setSpacingAfter(8);

    const activityHeading = body.appendParagraph('Monthly Activity');
    activityHeading.setHeading(DocumentApp.ParagraphHeading.HEADING2);
    styleProgressReportText_(activityHeading, 12, '#152A3A', true);
    activityHeading.setSpacingBefore(5);
    activityHeading.setSpacingAfter(4);
    const activityTable = body.appendTable([
      ['OPERATING MEASURE', 'COUNT'],
      ['Units registered', String(monthlyActivity.unitsRegistered)],
      ['Units with recorded activity', String(monthlyActivity.unitsWithActivity)],
      ['Units transferred to technical', String(monthlyActivity.technicalTransfers)],
      ['Technical completions', String(monthlyActivity.technicalCompletions)],
      ['Branch handoffs', String(monthlyActivity.branchTransfers)],
      ['Customer releases', String(monthlyActivity.customerReleases)],
      ['Units replaced', String(monthlyActivity.replacements)],
      ['Repair updates submitted', String(monthlyActivity.repairUpdates)],
      ['Follow-ups completed', String(monthlyActivity.followUpsCompleted)],
      ['Services recorded', String(monthlyActivity.servicesRecorded)],
      ['Service completions', String(monthlyActivity.serviceCompletions)],
      ['Services released', String(monthlyActivity.serviceReleases)],
    ]);
    styleProgressReportTable_(activityTable, {
      header: true,
      headerColor: '#1C7880',
      rightAlignedColumns: [1],
      columnWidths: [350, 110],
      fontSize: 8,
    });

    const snapshotHeading = body.appendParagraph('Current Workload Snapshot');
    snapshotHeading.setHeading(DocumentApp.ParagraphHeading.HEADING2);
    styleProgressReportText_(snapshotHeading, 12, '#152A3A', true);
    snapshotHeading.setSpacingBefore(10);
    snapshotHeading.setSpacingAfter(4);
    const snapshotTable = body.appendTable([
      ['CURRENT MEASURE', 'COUNT'],
      ['Open units', String(currentSnapshot.openUnits)],
      ['Open more than 30 days', String(currentSnapshot.agedOpenUnits)],
      ['Overdue follow-ups', String(currentSnapshot.overdueFollowUps)],
    ]);
    styleProgressReportTable_(snapshotTable, {
      header: true,
      headerColor: '#1C7880',
      rightAlignedColumns: [1],
      columnWidths: [350, 110],
      fontSize: 8,
    });
    const methodologyNote = body.appendParagraph(
      'Monthly activity reflects recorded events; legacy actions absent from the Activity Log are not included. Workload, aging, and overdue follow-ups are a live snapshot at report generation, not a historical month-end snapshot. MotherBox does not currently store operational targets or dated payment history, so target attainment and financial totals are not reported.'
    );
    styleProgressReportText_(methodologyNote, 8, '#71808C', false);
    methodologyNote.setSpacingBefore(5);

    const statusCounts = report.statusCounts;
    const statusHeading = body.appendParagraph(
      'Current Status of Units Transferred to Technical During the Period'
    );
    statusHeading.setHeading(DocumentApp.ParagraphHeading.HEADING2);
    styleProgressReportText_(statusHeading, 12, '#152A3A', true);
    statusHeading.setSpacingBefore(10);
    statusHeading.setSpacingAfter(4);
    const statuses = Object.keys(statusCounts).sort();
    if (statuses.length) {
      const statusTable = body.appendTable([
        ['CURRENT STATUS', 'UNIT COUNT'],
        ...statuses.map(status => [status, String(statusCounts[status])]),
      ]);
      styleProgressReportTable_(statusTable, {
        header: true,
        headerColor: '#1C7880',
        rightAlignedColumns: [1],
        columnWidths: [350, 110],
        fontSize: 8,
      });
    } else {
      body.appendParagraph('No units were transferred to technical service during this period.');
    }

    const assignmentHeading = body.appendParagraph(
      'Current Technician Assignments for Monthly Technical Intake'
    );
    assignmentHeading.setHeading(DocumentApp.ParagraphHeading.HEADING2);
    styleProgressReportText_(assignmentHeading, 12, '#152A3A', true);
    assignmentHeading.setSpacingBefore(10);
    assignmentHeading.setSpacingAfter(4);
    const technicians = Object.keys(report.technicianCounts).sort();
    if (!technicians.length) {
      body.appendParagraph('No technician assignments recorded.');
    } else {
      const technicianTable = body.appendTable([
        ['TECHNICIAN', 'UNITS ASSIGNED'],
        ...technicians.map(technician => [technician, String(report.technicianCounts[technician])]),
      ]);
      styleProgressReportTable_(technicianTable, {
        header: true,
        headerColor: '#1C7880',
        rightAlignedColumns: [1],
        columnWidths: [350, 110],
        fontSize: 8,
      });
    }

    const productivityHeading = body.appendParagraph('Repair Updates by Technician');
    productivityHeading.setHeading(DocumentApp.ParagraphHeading.HEADING2);
    styleProgressReportText_(productivityHeading, 12, '#152A3A', true);
    productivityHeading.setSpacingBefore(10);
    productivityHeading.setSpacingAfter(4);
    const updateTechnicians = Object.keys(repairUpdatesByTechnician).sort();
    if (!updateTechnicians.length) {
      body.appendParagraph('No repair updates were submitted during this reporting period.');
    } else {
      const productivityTable = body.appendTable([
        ['TECHNICIAN', 'UPDATES SUBMITTED'],
        ...updateTechnicians.map(technician => [
          technician,
          String(repairUpdatesByTechnician[technician]),
        ]),
      ]);
      styleProgressReportTable_(productivityTable, {
        header: true,
        headerColor: '#1C7880',
        rightAlignedColumns: [1],
        columnWidths: [350, 110],
        fontSize: 8,
      });
    }

    const updatesHeading = body.appendParagraph(
      'Repair Updates Submitted During the Period  /  ' + monthlyRepairUpdates.length + ' updates'
    );
    updatesHeading.setHeading(DocumentApp.ParagraphHeading.HEADING1);
    styleProgressReportText_(updatesHeading, 15, '#152A3A', true);
    updatesHeading.setSpacingBefore(12);
    updatesHeading.setSpacingAfter(5);
    if (!monthlyRepairUpdates.length) {
      body.appendParagraph('No repair updates were submitted during this reporting period.');
    } else {
      const updateRows = monthlyRepairUpdates.map(update => [
        Utilities.formatDate(
          update.submittedAt,
          Session.getScriptTimeZone(),
          'MMM d, yyyy h:mm a'
        ),
        update.code || '—',
        [update.unit, update.clientName].filter(Boolean).join(' / ') || '—',
        update.technician,
        update.submittedBy || '—',
        [
          update.findings || 'No findings recorded.',
          update.videoStatus ? 'Video: ' + update.videoStatus : '',
          update.videoUrl ? 'Reference: ' + update.videoUrl : '',
        ].filter(Boolean).join(' | '),
      ]);
      const updateTable = body.appendTable([
        ['SUBMITTED', 'CODE', 'UNIT / CLIENT', 'TECHNICIAN', 'SUBMITTED BY', 'FINDINGS / VIDEO'],
        ...updateRows,
      ]);
      styleProgressReportTable_(updateTable, {
        header: true,
        headerColor: '#1C7880',
        columnWidths: [52, 42, 78, 62, 62, 164],
        fontSize: 7,
      });
    }

    const unitActivities = report.unitActivities || [];
    const unitActivityHeading = body.appendParagraph(
      'Unit Activity Recorded During the Period  /  ' + unitActivities.length + ' events'
    );
    unitActivityHeading.setHeading(DocumentApp.ParagraphHeading.HEADING1);
    styleProgressReportText_(unitActivityHeading, 15, '#152A3A', true);
    unitActivityHeading.setSpacingBefore(12);
    unitActivityHeading.setSpacingAfter(5);
    if (!unitActivities.length) {
      body.appendParagraph('No recorded unit activity was found during this reporting period.');
    } else {
      const unitActivityRows = unitActivities.map(activity => [
        activity.timestamp,
        activity.code,
        [activity.unit, activity.clientName].filter(Boolean).join(' / ') || '—',
        activity.action,
        activity.user,
        formatProgressReportCellValue_(activity.details) || '—',
      ]);
      const unitActivityTable = body.appendTable([
        ['DATE', 'CODE', 'UNIT / CLIENT', 'ACTIVITY', 'USER', 'DETAILS'],
        ...unitActivityRows,
      ]);
      styleProgressReportTable_(unitActivityTable, {
        header: true,
        headerColor: '#1C7880',
        columnWidths: [50, 45, 82, 72, 65, 146],
        fontSize: 7,
      });
    }

    const detailsHeading = body.appendParagraph(
      'Units Transferred to Technical During the Period  /  ' + report.records.length + ' units'
    );
    detailsHeading.setHeading(DocumentApp.ParagraphHeading.HEADING1);
    styleProgressReportText_(detailsHeading, 15, '#152A3A', true);
    detailsHeading.setSpacingBefore(12);
    detailsHeading.setSpacingAfter(5);
    if (!report.records.length) {
      body.appendParagraph('No units were transferred to technical during this reporting period.');
    }

    report.records.forEach((unit, index) => {
      const unitHeading = body.appendParagraph(
        'UNIT ' + (index + 1) + '  /  ' + (unit.code || 'No Code') +
        '  /  ' + (unit.unit || 'Unknown Unit')
      );
      unitHeading.setHeading(DocumentApp.ParagraphHeading.HEADING2);
      styleProgressReportText_(unitHeading, 13, '#087E8B', true);
      unitHeading.setSpacingBefore(index === 0 ? 6 : 9);
      unitHeading.setSpacingAfter(4);

      const details = [
        ['Client', unit.clientName],
        ['Contact information', unit.contactInfo],
        ['Branch', unit.branch],
        ['Reported concern', unit.concern],
        ['Warranty', unit.warranty],
        ['Client payment responsibility', unit.clientPays],
        ['Assigned technician', unit.technician || 'Unassigned'],
        ['Date replaced', unit.dateReplaced],
        ['Date received by Branch', unit.receivedDate],
        ['Transferred to technical', unit.transferredDate],
        ['Date left technical', unit.leftTechnicalDate],
        ['Last follow-up completed', unit.lastFollowUpCompletedAt],
        ['Follow-up completed by', unit.lastFollowUpCompletedBy],
        ['Current location', unit.currentLocation],
        ['Transferred to branch by', unit.transferredBy],
        ['Released at', unit.releasedAt],
        ['Current status', unit.status],
        ['Released by', unit.releasedBy],
      ];
      const table = body.appendTable(details.map(detail => [detail[0], detail[1] || '—']));
      styleProgressReportTable_(table, {
        labelColumns: [0],
        columnWidths: [130, 330],
        fontSize: 8,
      });
    });

    const observationsHeading = body.appendParagraph('Management Observations and Recommendations');
    observationsHeading.setHeading(DocumentApp.ParagraphHeading.HEADING1);
    styleProgressReportText_(observationsHeading, 15, '#152A3A', true);
    observationsHeading.setSpacingBefore(12);
    observationsHeading.setSpacingAfter(5);
    const observations = [];
    if (Number(currentSnapshot.agedOpenUnits || 0) > 0) {
      observations.push(
        'Prioritize review of ' + currentSnapshot.agedOpenUnits +
        ' currently open unit(s) older than 30 days, documenting the blocker and next action.'
      );
    } else {
      observations.push('No currently open units are older than 30 days in this snapshot.');
    }
    if (Number(currentSnapshot.overdueFollowUps || 0) > 0) {
      observations.push(
        'Resolve or reschedule ' + currentSnapshot.overdueFollowUps +
        ' overdue follow-up(s) and ensure each has a current owner.'
      );
    } else {
      observations.push('No overdue follow-ups are present in the current snapshot.');
    }
    if (!monthlyRepairUpdates.length) {
      observations.push(
        'Record technician findings for repair work so monthly progress can be supported by a traceable service record.'
      );
    } else {
      observations.push(
        'Continue recording technician findings and supporting references with each repair update.'
      );
    }
    observations.forEach(text => {
      const observation = body.appendListItem(text);
      styleProgressReportText_(observation, 9, '#294554', false);
      observation.setSpacingAfter(4);
    });

    const conclusionHeading = body.appendParagraph('Conclusion');
    conclusionHeading.setHeading(DocumentApp.ParagraphHeading.HEADING1);
    styleProgressReportText_(conclusionHeading, 15, '#152A3A', true);
    conclusionHeading.setSpacingBefore(12);
    conclusionHeading.setSpacingAfter(5);
    const conclusion = body.appendParagraph(
      'For ' + monthLabel + ', MotherBox recorded ' +
      monthlyActivity.technicalCompletions + ' technical completion(s), ' +
      monthlyActivity.customerReleases + ' customer release(s), and ' +
      monthlyRepairUpdates.length + ' repair update(s). At report generation, ' +
      currentSnapshot.openUnits + ' unit(s) remain open, including ' +
      currentSnapshot.agedOpenUnits + ' older than 30 days. Management should use the monthly ' +
      'event totals as the period record and the workload figures as a current snapshot, then ' +
      'reconcile outstanding items before finalizing the report.'
    );
    styleProgressReportText_(conclusion, 9, '#294554', false);
    conclusion.setSpacingAfter(8);

    document.saveAndClose();

    const pdfBlob = tempFile.getAs('application/pdf');
    pdfBlob.setName('MotherBox-Progress-Report-' + report.month + '.pdf');
    const docxBlob = exportGoogleDocAsDocx_(document.getId());
    docxBlob.setName('MotherBox-Progress-Report-' + report.month + '.docx');

    return {
      month: report.month,
      monthLabel: monthLabel,
      pdfName: pdfBlob.getName(),
      pdfBase64: Utilities.base64Encode(pdfBlob.getBytes()),
      docxName: docxBlob.getName(),
      docxBase64: Utilities.base64Encode(docxBlob.getBytes()),
      totalUnits: report.totalUnits,
    };
  } finally {
    if (tempFile && tempFile.getId()) tempFile.setTrashed(true);
  }
}

function styleProgressReportText_(paragraph, fontSize, color, bold) {
  const text = paragraph.editAsText();
  text.setFontFamily('Arial');
  text.setFontSize(fontSize);
  text.setForegroundColor(color);
  text.setBold(Boolean(bold));
}

function formatProgressReportCellValue_(value) {
  return String(value == null ? '' : value).replace(/\s*→\s*/g, ' to ');
}

function appendProgressReportBrand_(body) {
  const masthead = body.appendTable([['', '']]);
  masthead.setBorderColor('#142536');
  masthead.setBorderWidth(0);
  masthead.setColumnWidth(0, 72);
  masthead.setColumnWidth(1, 390);

  const logoCell = masthead.getRow(0).getCell(0);
  logoCell.setBackgroundColor('#142536');
  logoCell.setPaddingTop(9);
  logoCell.setPaddingBottom(9);
  logoCell.setPaddingLeft(9);
  logoCell.setPaddingRight(5);
  logoCell.setVerticalAlignment(DocumentApp.VerticalAlignment.CENTER);
  const logoParagraph = logoCell.getChild(0).asParagraph();
  logoParagraph.setSpacingBefore(0);
  logoParagraph.setSpacingAfter(0);
  const logo = logoParagraph.appendInlineImage(getMotherBoxReportLogo_());
  logo.setWidth(52);
  logo.setHeight(52);

  const brandCell = masthead.getRow(0).getCell(1);
  brandCell.setBackgroundColor('#142536');
  brandCell.setPaddingTop(9);
  brandCell.setPaddingBottom(9);
  brandCell.setPaddingLeft(5);
  brandCell.setPaddingRight(10);
  brandCell.setVerticalAlignment(DocumentApp.VerticalAlignment.CENTER);
  const wordmark = brandCell.getChild(0).asParagraph();
  wordmark.appendText('MOTHERBOX');
  styleProgressReportText_(wordmark, 18, '#FFFFFF', true);
  wordmark.setSpacingBefore(0);
  wordmark.setSpacingAfter(3);
  const descriptor = brandCell.appendParagraph('TECHNICAL HUB  /  REPAIR OPERATIONS');
  styleProgressReportText_(descriptor, 8, '#8EDCE2', true);
  descriptor.setSpacingBefore(0);
  descriptor.setSpacingAfter(0);
}

function getMotherBoxReportLogo_() {
  const logoUrl = 'https://drive.google.com/uc?export=download&id=1hcopj2FGoCSuVM-c3WlTDXqEB31YBfRe';
  const response = UrlFetchApp.fetch(logoUrl, {
    followRedirects: true,
    muteHttpExceptions: true,
  });
  if (response.getResponseCode() !== 200) {
    throw new Error('Could not download the MotherBox report logo (HTTP ' +
      response.getResponseCode() + '). Check that its Drive sharing is set to anyone with the link.');
  }
  const blob = response.getBlob();
  if (blob.getContentType() !== 'image/png') {
    throw new Error('The MotherBox report logo URL did not return a PNG image.');
  }
  return blob.setName('motherbox-logo.png');
}

function styleProgressReportTable_(table, options) {
  const settings = options || {};
  const labelColumns = settings.labelColumns || [];
  const rightAlignedColumns = settings.rightAlignedColumns || [];
  table.setBorderColor('#D6E0E6');
  table.setBorderWidth(0.5);
  (settings.columnWidths || []).forEach((width, columnIndex) => {
    if (columnIndex < table.getRow(0).getNumCells()) {
      table.setColumnWidth(columnIndex, width);
    }
  });

  for (let rowIndex = 0; rowIndex < table.getNumRows(); rowIndex += 1) {
    const row = table.getRow(rowIndex);
    for (let columnIndex = 0; columnIndex < row.getNumCells(); columnIndex += 1) {
      const cell = row.getCell(columnIndex);
      cell.setPaddingTop(3);
      cell.setPaddingBottom(3);
      cell.setPaddingLeft(5);
      cell.setPaddingRight(5);
      cell.setVerticalAlignment(DocumentApp.VerticalAlignment.CENTER);
      const isHeader = settings.header && rowIndex === 0;
      const isLabel = !isHeader && labelColumns.includes(columnIndex);
      const bodyRowIndex = rowIndex - (settings.header ? 1 : 0);
      cell.setBackgroundColor(isHeader
        ? settings.headerColor || '#142536'
        : isLabel
          ? '#EAF1F4'
          : bodyRowIndex % 2 === 0 ? '#F5F8FA' : '#FFFFFF');

      for (let childIndex = 0; childIndex < cell.getNumChildren(); childIndex += 1) {
        const child = cell.getChild(childIndex);
        if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) continue;
        const paragraph = child.asParagraph();
        paragraph.setSpacingBefore(0);
        paragraph.setSpacingAfter(0);

        if (isHeader) {
          styleProgressReportText_(paragraph, settings.fontSize || 8, '#FFFFFF', true);
        } else if (isLabel) {
          styleProgressReportText_(paragraph, settings.fontSize || 8, '#294554', true);
        } else {
          styleProgressReportText_(paragraph, settings.fontSize || 8, '#263640', false);
        }
        paragraph.setAlignment(rightAlignedColumns.includes(columnIndex)
          ? DocumentApp.HorizontalAlignment.RIGHT
          : DocumentApp.HorizontalAlignment.LEFT);
      }
    }
  }
}

function authorizeProgressReportServices() {
  let temporaryFile = null;
  try {
    const document = DocumentApp.create('MotherBox progress report authorization check');
    temporaryFile = DriveApp.getFileById(document.getId());
    const body = document.getBody();
    body.setMarginTop(48).setMarginBottom(48).setMarginLeft(48).setMarginRight(48);

    const header = document.addHeader();
    const headerLine = header.appendParagraph('MOTHERBOX  /  TECHNICAL HUB');
    styleProgressReportText_(headerLine, 8, '#527080', true);

    const footer = document.addFooter();
    footer.appendParagraph('INTERNAL OPERATIONS REPORT');
    appendProgressReportBrand_(body);
    body.appendParagraph('MotherBox progress report authorization check.');
    const testTable = body.appendTable([['REPORT CHECK', 'STATUS'], ['Formatting', 'Ready']]);
    styleProgressReportTable_(testTable, { header: true, fontSize: 9 });
    body.appendPageBreak();
    body.appendParagraph('Page-break check.');
    document.saveAndClose();
    const docxBlob = exportGoogleDocAsDocx_(document.getId());
    if (!docxBlob.getBytes().length) {
      throw new Error('The DOCX export test returned an empty file.');
    }
  } finally {
    if (temporaryFile) temporaryFile.setTrashed(true);
  }
}

function exportGoogleDocAsDocx_(fileId) {
  const mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const url = 'https://www.googleapis.com/drive/v3/files/' +
    encodeURIComponent(fileId) + '/export?mimeType=' + encodeURIComponent(mimeType);
  const response = UrlFetchApp.fetch(url, {
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    muteHttpExceptions: true,
  });
  const responseCode = response.getResponseCode();
  if (responseCode !== 200) {
    const responseText = response.getContentText();
    if (responseCode === 403 && /accessNotConfigured|SERVICE_DISABLED/i.test(responseText)) {
      throw new Error(
        'The Google Drive API is not enabled for this Apps Script project. Enable the Google Drive API in its linked Google Cloud project, then run authorizeProgressReportServices again.'
      );
    }
    if (responseCode === 401 || responseCode === 403) {
      throw new Error(
        'Google Drive DOCX export is not authorized. Run authorizeProgressReportServices in the Apps Script editor and approve the requested permissions.'
      );
    }
    throw new Error('Google Drive could not export the DOCX file (HTTP ' + responseCode + ').');
  }
  return response.getBlob().setName('MotherBox-Progress-Report.docx');
}

function getActivityLogSheet_(spreadsheet) {
  let sheet = spreadsheet.getSheetByName(ACTIVITY_LOG_SHEET);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(ACTIVITY_LOG_SHEET);
    sheet.getRange(1, 1, 1, ACTIVITY_LOG_HEADERS.length).setValues([ACTIVITY_LOG_HEADERS]);
    sheet.setFrozenRows(1);
    return sheet;
  }

  const headers = sheet.getRange(
    1,
    1,
    1,
    Math.max(sheet.getLastColumn(), ACTIVITY_LOG_HEADERS.length)
  ).getDisplayValues()[0].map(value => String(value).trim());
  const missingHeaders = ACTIVITY_LOG_HEADERS.filter(header => !headers.includes(header));
  if (missingHeaders.length) {
    throw new Error('The Activity Log sheet is missing required headers: ' + missingHeaders.join(', '));
  }
  return sheet;
}

function getUnitTakeoverSheet_(spreadsheet) {
  let sheet = spreadsheet.getSheetByName(UNIT_TAKEOVER_SHEET);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(UNIT_TAKEOVER_SHEET);
    sheet.getRange(1, 1, 1, UNIT_TAKEOVER_HEADERS.length)
      .setValues([UNIT_TAKEOVER_HEADERS]);
    sheet.setFrozenRows(1);
    return sheet;
  }

  const headers = sheet.getRange(
    1,
    1,
    1,
    Math.max(sheet.getLastColumn(), UNIT_TAKEOVER_HEADERS.length)
  ).getDisplayValues()[0].map(value => String(value).trim());
  const missingHeaders = UNIT_TAKEOVER_HEADERS.filter(header => !headers.includes(header));
  if (missingHeaders.length) {
    throw new Error('The Takeover Requests sheet is missing required headers: ' +
      missingHeaders.join(', '));
  }
  return sheet;
}

function getAccountNameMap_(spreadsheet) {
  const accountsSheet = spreadsheet.getSheetByName(ACCOUNTS_SHEET);
  if (!accountsSheet) throw new Error('Accounts are not set up yet. Contact the administrator.');
  const accountValues = accountsSheet.getDataRange().getDisplayValues();
  if (!accountValues.length) throw new Error('The Accounts sheet has no header row.');
  const accountHeaders = accountValues[0].map(value => String(value).trim());
  const usernameIndex = accountColumnIndex_(accountHeaders, 'Username');
  const nameIndex = accountColumnIndex_(accountHeaders, 'Name');
  return new Map(accountValues.slice(1)
    .map(row => [
      normalizeUsername_(row[usernameIndex]),
      String(row[nameIndex] || '').trim(),
    ])
    .filter(([username, name]) => username && name));
}

function accountDisplayName_(accountNames, value) {
  const username = normalizeUsername_(value);
  return accountNames.get(username) || String(value || '');
}

function logActivity_(spreadsheet, username, action, code, clientName, details) {
  const sheet = getActivityLogSheet_(spreadsheet);
  const headers = sheet.getRange(
    1,
    1,
    1,
    Math.max(sheet.getLastColumn(), ACTIVITY_LOG_HEADERS.length)
  ).getDisplayValues()[0].map(value => String(value).trim());
  const values = {
    Timestamp: new Date(),
    User: username,
    Action: action,
    Code: code,
    Client: clientName,
    Details: details,
  };
  sheet.appendRow(headers.map(header => values[header] === undefined ? '' : values[header]));
  sheet.getRange(sheet.getLastRow(), headers.indexOf('Timestamp') + 1)
    .setNumberFormat('yyyy-mm-dd hh:mm:ss');
  CacheService.getScriptCache().remove('motherbox-dashboard-v1');
  invalidateServicesCache_();
}

function onEdit(event) {
  if (!event || !event.range) return;
  CacheService.getScriptCache().remove('motherbox-dashboard-v1');
  const editedSheet = event.range.getSheet();
  const sheetName = editedSheet.getName();
  if ([DATABASE_SHEET, SERVICES_SHEET, ACCOUNTS_SHEET].includes(sheetName)) {
    invalidateServicesCache_();
  }
  if (![DATABASE_SHEET, REPAIR_RECORDS_SHEET].includes(sheetName)) return;

  const lastColumn = editedSheet.getLastColumn();
  const headers = editedSheet.getRange(1, 1, 1, lastColumn)
    .getDisplayValues()[0].map(value => String(value).trim());
  const firstDataRow = Math.max(event.range.getRow(), 2);
  const lastDataRow = event.range.getLastRow();
  if (firstDataRow > lastDataRow) return;

  const firstColumn = event.range.getColumn();
  const lastEditedColumn = event.range.getLastColumn();
  const changedHeaders = headers.slice(firstColumn - 1, lastEditedColumn)
    .filter(header => header);
  if (!changedHeaders.length) return;

  const codeIndex = headers.indexOf('Code');
  const clientIndex = headers.indexOf('Client Name');
  for (let rowNumber = firstDataRow; rowNumber <= lastDataRow; rowNumber++) {
    const row = editedSheet.getRange(rowNumber, 1, 1, lastColumn).getDisplayValues()[0];
    const code = codeIndex === -1 ? '' : row[codeIndex];
    const clientName = clientIndex === -1 ? '' : row[clientIndex];
    if (!code && !clientName) continue;

    const isStatusEdit = sheetName === DATABASE_SHEET && changedHeaders.includes('Status');
    const statusIndex = headers.indexOf('Status');
    const isSingleStatusCellEdit = isStatusEdit &&
      event.range.getNumRows() === 1 &&
      event.range.getNumColumns() === 1;
    const currentStatus = isStatusEdit
      ? String(row[statusIndex] || '').trim()
      : '';
    const previousStatus = isSingleStatusCellEdit
      ? String(event.oldValue || '').trim()
      : '';
    if (isSingleStatusCellEdit && currentStatus === previousStatus) continue;

    const action = isStatusEdit
      ? 'Status changed in sheet'
      : sheetName === DATABASE_SHEET ? 'Unit record edited in sheet' : 'Repair record edited in sheet';
    let details = 'Changed fields: ' + changedHeaders.join(', ');
    if (isStatusEdit) {
      const changedAt = new Date();
      const followUpCompleted = updateUnitTerminalMetadata_(
        editedSheet,
        rowNumber,
        headers,
        previousStatus,
        currentStatus,
        changedAt,
        'Spreadsheet editor'
      );
      updateUnitLocationForStatus_(editedSheet, rowNumber, headers, currentStatus);
      if (['At Branch', 'Pulled Out'].includes(currentStatus)) {
        const dateLeftTechnicalIndex = headers.indexOf('Date Left Technical');
        const transferredByIndex = headers.indexOf('Transferred to Branch By');
        if (dateLeftTechnicalIndex === -1 || transferredByIndex === -1) {
          throw new Error('The Database sheet is missing branch transfer columns. Run "Set up dashboard sheets" first.');
        }
        if (!editedSheet.getRange(rowNumber, dateLeftTechnicalIndex + 1).getValue()) {
          setDateOnly_(editedSheet, rowNumber, dateLeftTechnicalIndex + 1, changedAt);
        }
        if (!editedSheet.getRange(rowNumber, transferredByIndex + 1).getValue()) {
          editedSheet.getRange(rowNumber, transferredByIndex + 1).setValue('Spreadsheet editor');
        }
      } else if (currentStatus === 'Released') {
        const releasedAtIndex = headers.indexOf('Released At');
        const releasedByIndex = headers.indexOf('Released by');
        if (releasedAtIndex === -1 || releasedByIndex === -1) {
          throw new Error('The Database sheet is missing customer release columns. Run "Set up dashboard sheets" first.');
        }
        const releasedAtCell = editedSheet.getRange(rowNumber, releasedAtIndex + 1);
        let releasedAt = releasedAtCell.getValue();
        if (!(releasedAt instanceof Date)) {
          releasedAt = changedAt;
          releasedAtCell.setValue(releasedAt).setNumberFormat('yyyy-mm-dd hh:mm:ss');
        }
        const releasedByCell = editedSheet.getRange(rowNumber, releasedByIndex + 1);
        if (!releasedByCell.getValue()) releasedByCell.setValue('Spreadsheet editor');
        if (code && clientName) {
          saveLinkedServiceReleaseTime_(event.source, code, clientName, releasedAt);
        }
      }
      const statusUpdatedAtIndex = headers.indexOf('Status Updated At');
      if (statusUpdatedAtIndex !== -1) {
        editedSheet.getRange(rowNumber, statusUpdatedAtIndex + 1)
          .setValue(changedAt)
          .setNumberFormat('yyyy-mm-dd hh:mm:ss');
      }
      if (isSingleStatusCellEdit) {
        applyWarehouseTransition_(
          editedSheet,
          rowNumber,
          previousStatus,
          String(currentStatus || '').trim()
        );
      }
      details = 'Status: ' +
        (previousStatus ? previousStatus + ' → ' : '') +
        currentStatus +
        (followUpCompleted ? '; pending follow-up completed because the unit was closed' : '');
    }
    logActivity_(
      event.source,
      'Spreadsheet editor',
      action,
      code,
      clientName,
      details
    );
  }
}

function onDatabaseChange(event) {
  if (!event || !event.source ||
    !['INSERT_ROW', 'REMOVE_ROW', 'INSERT_COLUMN', 'REMOVE_COLUMN'].includes(event.changeType)) return;

  const sheet = event.source.getActiveSheet();
  const sheetName = sheet.getName();
  if (![DATABASE_SHEET, REPAIR_RECORDS_SHEET, SERVICES_SHEET].includes(sheetName)) return;
  const action = event.changeType === 'REMOVE_ROW'
    ? 'Rows removed in sheet'
    : 'Sheet structure changed';
  logActivity_(
    event.source,
    'Spreadsheet editor',
    action,
    '',
    '',
    event.changeType + ' / ' + sheetName
  );
}

function getUnits_(payload) {
  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  const context = getServiceAccountContext_(payload && payload.token, spreadsheet);
  const username = context.username;
  const sheet = spreadsheet.getSheetByName(DATABASE_SHEET);
  if (!sheet) throw new Error('The "Database" worksheet was not found.');
  const repairRecordsSheet = spreadsheet.getSheetByName(REPAIR_RECORDS_SHEET);
  if (!repairRecordsSheet) {
    throw new Error('The Repair Records sheet is missing. Run "Set up dashboard sheets" first.');
  }
  const repairCounts = getRepairRecordCounts_(repairRecordsSheet);

  const dataRange = sheet.getDataRange();
  const values = dataRange.getDisplayValues();
  const rawValues = dataRange.getValues();
  if (!values.length) throw new Error('The "Database" worksheet has no header row.');

  const headers = values[0].map(value => String(value).trim());
  if (clientPaysColumnIndex_(headers) === -1) {
    throw new Error('The Database sheet is missing the Client Pays? column. Run "Set up dashboard sheets" first.');
  }
  const column = name => headers.indexOf(name);
  const statusUpdatedAtIndex = column('Status Updated At');
  const receivedDateIndex = column('Date Receveived');
  const followUpHeaders = [
    'Follow-up Note',
    'Follow-up Due Date',
    'Follow-up Owner',
    'Follow-up Completed At',
    'Last Follow-up Completed At',
    'Last Follow-up Completed By',
  ];
  if ([statusUpdatedAtIndex, receivedDateIndex].includes(-1)) {
    throw new Error('The Database sheet is missing status timestamp or received-date columns. Run "Set up dashboard sheets" first.');
  }
  if (followUpHeaders.some(header => column(header) === -1)) {
    throw new Error('The Database sheet is missing follow-up columns. Run "Set up dashboard sheets" first.');
  }
  const valueAt = (row, name) => {
    const index = column(name);
    return index === -1 ? '' : row[index];
  };
  const accountsSheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(ACCOUNTS_SHEET);
  if (!accountsSheet) throw new Error('Accounts are not set up yet. Contact the administrator.');
  const accountValues = accountsSheet.getDataRange().getDisplayValues();
  const accountHeaders = accountValues[0].map(value => String(value).trim());
  const accountUsernameIndex = accountColumnIndex_(accountHeaders, 'Username');
  const accountNameIndex = accountColumnIndex_(accountHeaders, 'Name');
  const accountActiveIndex = accountColumnIndex_(accountHeaders, 'Active');
  const technicians = accountValues.slice(1)
    .map(account => ({
      username: normalizeUsername_(account[accountUsernameIndex]),
      name: String(account[accountNameIndex] || '').trim(),
      active: String(account[accountActiveIndex]).toLowerCase() === 'true',
    }))
    .filter(account => account.username && account.active);
  const technicianNames = new Map(accountValues.slice(1)
    .map(account => [
      normalizeUsername_(account[accountUsernameIndex]),
      String(account[accountNameIndex] || '').trim(),
    ])
    .filter(account => account[0] && account[1]));
  const takeoverSheet = getUnitTakeoverSheet_(spreadsheet);
  const takeoverValues = takeoverSheet.getDataRange().getValues();
  const takeoverHeaders = takeoverValues[0].map(value => String(value).trim());
  const takeoverColumn = name => takeoverHeaders.indexOf(name);
  const pendingTakeovers = new Map();
  takeoverValues.slice(1).forEach(row => {
    if (String(row[takeoverColumn('Status')] || '').trim() !== 'Pending') return;
    const code = String(row[takeoverColumn('Code')] || '').trim();
    const key = code.toLowerCase();
    if (!key || pendingTakeovers.has(key)) return;
    const requesterUsername = normalizeUsername_(row[takeoverColumn('Requested By')]);
    const requestedAt = row[takeoverColumn('Requested At')];
    pendingTakeovers.set(key, {
      requesterUsername: requesterUsername,
      requesterName: technicianNames.get(requesterUsername) || requesterUsername,
      reason: String(row[takeoverColumn('Reason')] || ''),
      requestedAt: requestedAt instanceof Date
        ? Utilities.formatDate(
          requestedAt,
          spreadsheet.getSpreadsheetTimeZone(),
          'yyyy-MM-dd HH:mm'
        )
        : '',
    });
  });
  const units = values.slice(1)
    .map((row, index) => {
      const technicianUsername = valueAt(row, 'Technician');
      const technician = technicianNames.get(normalizeUsername_(technicianUsername)) || technicianUsername;
      const followUpOwnerUsername = normalizeUsername_(valueAt(row, 'Follow-up Owner'));
      const followUpDueDate = rawValues[index + 1][column('Follow-up Due Date')];
      const followUpCompletedAt = rawValues[index + 1][column('Follow-up Completed At')];
      const lastFollowUpCompletedAt = rawValues[index + 1][column('Last Follow-up Completed At')];
      const lastFollowUpCompletedByUsername =
        String(valueAt(row, 'Last Follow-up Completed By') || '').trim();
      const releasedAt = valueAt(row, 'Released At');
      const transferredBy = valueAt(row, 'Transferred to Branch By');
      const releasedBy = valueAt(row, 'Released by');
      const readyDate = valueAt(row, 'Date Left Technical');
      const status = valueAt(row, 'Status') || (releasedAt ? 'Released' :
        transferredBy || releasedBy ? 'At Branch' : readyDate ? 'Ready for Release' : 'In Repair');
      return {
        rowNumber: index + 2,
        clientName: valueAt(row, 'Client Name'),
        code: valueAt(row, 'Code'),
        technicianUsername: normalizeUsername_(technicianUsername),
        unit: valueAt(row, 'Unit'),
        branch: valueAt(row, 'Branch'),
        currentLocation: valueAt(row, 'Current Location'),
        status: status,
        receivedDate: rawValues[index + 1][receivedDateIndex] instanceof Date
          ? Utilities.formatDate(
            rawValues[index + 1][receivedDateIndex],
            sheet.getParent().getSpreadsheetTimeZone(),
            'yyyy-MM-dd'
          )
          : '',
        statusUpdatedAt: rawValues[index + 1][statusUpdatedAtIndex] instanceof Date
          ? Utilities.formatDate(
            rawValues[index + 1][statusUpdatedAtIndex],
            sheet.getParent().getSpreadsheetTimeZone(),
            'yyyy-MM-dd'
          )
          : '',
        technician: technician,
        takeoverRequest: pendingTakeovers.get(
          String(valueAt(row, 'Code')).trim().toLowerCase()
        ) || null,
        warranty: valueAt(row, 'Warranty'),
        payment: valueAt(row, 'Payment'),
        followUp: {
          note: valueAt(row, 'Follow-up Note'),
          dueDate: followUpDueDate instanceof Date
            ? Utilities.formatDate(
              followUpDueDate,
              sheet.getParent().getSpreadsheetTimeZone(),
              'yyyy-MM-dd'
            )
            : '',
          ownerUsername: followUpOwnerUsername,
          ownerName: technicianNames.get(followUpOwnerUsername) || followUpOwnerUsername,
          completedAt: followUpCompletedAt instanceof Date
            ? Utilities.formatDate(
              followUpCompletedAt,
              sheet.getParent().getSpreadsheetTimeZone(),
              'yyyy-MM-dd HH:mm:ss'
            )
            : '',
          lastCompletedAt: lastFollowUpCompletedAt instanceof Date
            ? Utilities.formatDate(
              lastFollowUpCompletedAt,
              sheet.getParent().getSpreadsheetTimeZone(),
              'yyyy-MM-dd HH:mm:ss'
            )
            : '',
          lastCompletedByUsername: lastFollowUpCompletedByUsername,
          lastCompletedByName: technicianNames.get(
            normalizeUsername_(lastFollowUpCompletedByUsername)
          ) || lastFollowUpCompletedByUsername,
        },
        repairRecordCount: repairCounts.get(String(valueAt(row, 'Code')).trim().toLowerCase()) || 0,
        details: headers.reduce((result, header, detailIndex) => {
          if (['Technician Findings', 'Video Status', 'Youtube URL', 'Repair Record Submitted At',
            'Technician Before Warehouse', 'Legacy Technician Pays?', 'Status Updated At',
            'Follow-up Note', 'Follow-up Due Date', 'Follow-up Owner',
            'Follow-up Completed At', 'Last Follow-up Completed At',
            'Last Follow-up Completed By']
            .includes(header)) return result;
          if (header === 'Technician Pays?' && headers.includes('Client Pays?')) return result;
          let value = row[detailIndex] || '';
          if (header === 'Technician') value = technician;
          if (header === 'Status') value = status;
          if (/^Date /.test(header) && rawValues[index + 1][detailIndex] instanceof Date) {
            value = Utilities.formatDate(
              rawValues[index + 1][detailIndex],
              sheet.getParent().getSpreadsheetTimeZone(),
              'yyyy-MM-dd'
            );
          }
          if (header && !['Technician Pays?', 'Legacy Technician Pays?'].includes(header)) {
            result.push({ label: header, value: value });
          }
          return result;
        }, []),
      };
    })
    .filter((unit, index) => values[index + 1].some(value => value !== ''));

  return {
    username: username,
    role: context.role,
    lastSync: new Date().toISOString(),
    technicians: technicians,
    units: units,
  };
}

function saveUnitFollowUp_(payload) {
  const code = String(payload && payload.code || '').trim();
  const note = String(payload && payload.note || '').trim();
  const rawOwnerUsername = String(payload && payload.ownerUsername || '').trim();
  const ownerUsername = normalizeUsername_(rawOwnerUsername);
  const dueDateValue = String(payload && payload.dueDate || '').trim();
  if (!code) throw new Error('The unit record could not be identified.');
  if (!note || note.length > 500) {
    throw new Error('Enter a follow-up note of 500 characters or fewer.');
  }
  if (!ownerUsername) throw new Error('Choose an active follow-up owner.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDateValue)) {
    throw new Error('Choose a valid follow-up due date.');
  }
  const dueDate = new Date(dueDateValue + 'T12:00:00');
  if (isNaN(dueDate.getTime()) || dueDate.toISOString().slice(0, 10) !== dueDateValue) {
    throw new Error('Choose a valid follow-up due date.');
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another unit is being saved. Please try again.');
  try {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const context = getServiceAccountContext_(payload && payload.token, spreadsheet);
    if (context.role !== 'admin' && ownerUsername !== context.username) {
      throw new Error('Only administrators can schedule follow-ups for other users.');
    }
    const owner = context.technicians.find(technician => technician.username === ownerUsername);
    if (!owner) throw new Error('Choose an active follow-up owner.');

    const sheet = spreadsheet.getSheetByName(DATABASE_SHEET);
    if (!sheet) throw new Error('The "Database" worksheet was not found.');
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .getDisplayValues()[0].map(value => String(value).trim());
    const codeIndex = headers.indexOf('Code');
    const statusIndex = headers.indexOf('Status');
    const noteIndex = headers.indexOf('Follow-up Note');
    const dueDateIndex = headers.indexOf('Follow-up Due Date');
    const ownerIndex = headers.indexOf('Follow-up Owner');
    const completedAtIndex = headers.indexOf('Follow-up Completed At');
    const releasedAtIndex = headers.indexOf('Released At');
    if ([codeIndex, statusIndex, noteIndex, dueDateIndex, ownerIndex, completedAtIndex,
      releasedAtIndex].includes(-1)) {
      throw new Error('The Database sheet is missing follow-up columns. Run "Set up dashboard sheets" first.');
    }

    const rowNumber = findUnitRow_(sheet, codeIndex, code);
    const status = String(sheet.getRange(rowNumber, statusIndex + 1).getDisplayValue()).trim();
    const releasedAt = sheet.getRange(rowNumber, releasedAtIndex + 1).getValue();
    if (isUnitFollowUpClosed_(status, releasedAt)) {
      throw new Error('Follow-ups cannot be scheduled for a unit that has been released or replaced.');
    }
    const noteCell = sheet.getRange(rowNumber, noteIndex + 1);
    noteCell.setValue(/^[=+\-@]/.test(note) ? "'" + note : note);
    sheet.getRange(rowNumber, dueDateIndex + 1).setValue(dueDate).setNumberFormat('yyyy-mm-dd');
    sheet.getRange(rowNumber, ownerIndex + 1).setValue(ownerUsername);
    sheet.getRange(rowNumber, completedAtIndex + 1).clearContent();

    const clientIndex = headers.indexOf('Client Name');
    const clientName = clientIndex === -1
      ? ''
      : sheet.getRange(rowNumber, clientIndex + 1).getDisplayValue();
    logActivity_(
      spreadsheet,
      context.username,
      'Unit follow-up scheduled',
      code,
      clientName,
      'Due: ' + dueDateValue + '; Owner: ' + owner.name + '; Note: ' + note
    );
    return { saved: true, code: code, unit: getUnitSnapshot_(sheet, rowNumber) };
  } finally {
    lock.releaseLock();
  }
}

function completeUnitFollowUp_(payload) {
  const code = String(payload && payload.code || '').trim();
  if (!code) throw new Error('The unit record could not be identified.');

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another unit is being saved. Please try again.');
  try {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const context = getServiceAccountContext_(payload && payload.token, spreadsheet);
    const sheet = spreadsheet.getSheetByName(DATABASE_SHEET);
    if (!sheet) throw new Error('The "Database" worksheet was not found.');
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .getDisplayValues()[0].map(value => String(value).trim());
    const codeIndex = headers.indexOf('Code');
    const noteIndex = headers.indexOf('Follow-up Note');
    const completedAtIndex = headers.indexOf('Follow-up Completed At');
    const lastCompletedAtIndex = headers.indexOf('Last Follow-up Completed At');
    const lastCompletedByIndex = headers.indexOf('Last Follow-up Completed By');
    if ([codeIndex, noteIndex, completedAtIndex, lastCompletedAtIndex,
      lastCompletedByIndex].includes(-1)) {
      throw new Error('The Database sheet is missing follow-up columns. Run "Set up dashboard sheets" first.');
    }

    const rowNumber = findUnitRow_(sheet, codeIndex, code);
    const note = String(sheet.getRange(rowNumber, noteIndex + 1).getDisplayValue()).trim();
    const completedAtCell = sheet.getRange(rowNumber, completedAtIndex + 1);
    if (!note) throw new Error('There is no follow-up action to complete.');
    if (completedAtCell.getValue()) {
      return { completed: true, code: code, unit: getUnitSnapshot_(sheet, rowNumber) };
    }
    const completedAt = new Date();
    completedAtCell.setValue(completedAt).setNumberFormat('yyyy-mm-dd hh:mm:ss');
    sheet.getRange(rowNumber, lastCompletedAtIndex + 1)
      .setValue(completedAt)
      .setNumberFormat('yyyy-mm-dd hh:mm:ss');
    sheet.getRange(rowNumber, lastCompletedByIndex + 1).setValue(context.username);
    const clientIndex = headers.indexOf('Client Name');
    const clientName = clientIndex === -1
      ? ''
      : sheet.getRange(rowNumber, clientIndex + 1).getDisplayValue();
    logActivity_(
      spreadsheet,
      context.username,
      'Unit follow-up completed',
      code,
      clientName,
      'Completed action: ' + note
    );
    return { completed: true, code: code, unit: getUnitSnapshot_(sheet, rowNumber) };
  } finally {
    lock.releaseLock();
  }
}

function getUnitSnapshot_(sheet, rowNumber) {
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0].map(value => String(value).trim());
  const rowRange = sheet.getRange(rowNumber, 1, 1, headers.length);
  const values = rowRange.getDisplayValues()[0];
  const rawValues = rowRange.getValues()[0];
  const timezone = sheet.getParent().getSpreadsheetTimeZone();
  const valueAt = name => {
    const index = headers.indexOf(name);
    return index === -1 ? '' : values[index] || '';
  };
  const technicianUsername = normalizeUsername_(valueAt('Technician'));
  const releasedAt = valueAt('Released At');
  const transferredBy = valueAt('Transferred to Branch By');
  const releasedBy = valueAt('Released by');
  const readyDate = valueAt('Date Left Technical');
  const statusUpdatedAt = rawValues[headers.indexOf('Status Updated At')];
  const followUpDueDateIndex = headers.indexOf('Follow-up Due Date');
  const followUpCompletedAtIndex = headers.indexOf('Follow-up Completed At');
  const lastFollowUpCompletedAtIndex = headers.indexOf('Last Follow-up Completed At');
  const followUpOwnerUsername = normalizeUsername_(valueAt('Follow-up Owner'));
  const accountNames = getAccountNameMap_(sheet.getParent());
  const followUpOwnerName = followUpOwnerUsername
    ? accountDisplayName_(accountNames, followUpOwnerUsername)
    : '';
  const lastFollowUpCompletedByUsername = String(valueAt('Last Follow-up Completed By') || '').trim();
  const lastFollowUpCompletedByName = lastFollowUpCompletedByUsername
    ? accountDisplayName_(accountNames, lastFollowUpCompletedByUsername)
    : '';
  const status = valueAt('Status') || (releasedAt ? 'Released' :
    transferredBy || releasedBy ? 'At Branch' : readyDate ? 'Ready for Release' : 'In Repair');
  const hiddenDetails = [
    'Technician Findings',
    'Video Status',
    'Youtube URL',
    'Repair Record Submitted At',
    'Technician Before Warehouse',
  ];

  return {
    rowNumber: rowNumber,
    clientName: valueAt('Client Name'),
    code: valueAt('Code'),
    technicianUsername: technicianUsername,
    unit: valueAt('Unit'),
    branch: valueAt('Branch'),
    currentLocation: valueAt('Current Location'),
    status: status,
    statusUpdatedAt: statusUpdatedAt instanceof Date
      ? Utilities.formatDate(statusUpdatedAt, timezone, 'yyyy-MM-dd')
      : '',
    technician: technicianUsername,
    warranty: valueAt('Warranty'),
    payment: valueAt('Payment'),
    followUp: {
      note: valueAt('Follow-up Note'),
      dueDate: followUpDueDateIndex !== -1 && rawValues[followUpDueDateIndex] instanceof Date
        ? Utilities.formatDate(rawValues[followUpDueDateIndex], timezone, 'yyyy-MM-dd')
        : '',
      ownerUsername: followUpOwnerUsername,
      ownerName: followUpOwnerName,
      completedAt: followUpCompletedAtIndex !== -1 && rawValues[followUpCompletedAtIndex] instanceof Date
        ? Utilities.formatDate(rawValues[followUpCompletedAtIndex], timezone, 'yyyy-MM-dd HH:mm:ss')
        : '',
      lastCompletedAt: lastFollowUpCompletedAtIndex !== -1 &&
        rawValues[lastFollowUpCompletedAtIndex] instanceof Date
        ? Utilities.formatDate(rawValues[lastFollowUpCompletedAtIndex], timezone, 'yyyy-MM-dd HH:mm:ss')
        : '',
      lastCompletedByUsername: lastFollowUpCompletedByUsername,
      lastCompletedByName: lastFollowUpCompletedByName,
    },
    details: headers.reduce((result, header, index) => {
      if (header && !hiddenDetails.includes(header)) {
        if ([
          'Legacy Technician Pays?',
          'Technician Pays?',
          'Status Updated At',
          'Follow-up Note',
          'Follow-up Due Date',
          'Follow-up Owner',
          'Follow-up Completed At',
          'Last Follow-up Completed At',
          'Last Follow-up Completed By',
        ].includes(header)) return result;
        let value = header === 'Status' ? status : values[index] || '';
        if (/^Date /.test(header) && rawValues[index] instanceof Date) {
          value = Utilities.formatDate(rawValues[index], timezone, 'yyyy-MM-dd');
        }
        result.push({ label: header, value: value });
      }
      return result;
    }, []),
  };
}

function clientPaysColumnIndex_(headers) {
  return headers.indexOf('Client Pays?');
}

function hasClientPaysField_(fields) {
  return Object.prototype.hasOwnProperty.call(fields, 'Client Pays?');
}

function clientPaysFieldValue_(fields) {
  return String(fields['Client Pays?'] || '').trim();
}

function getRepairRecordCounts_(sheet) {
  const values = sheet.getDataRange().getDisplayValues();
  if (!values.length) throw new Error('The Repair Records sheet has no header row.');
  const headers = values[0].map(value => String(value).trim());
  const codeIndex = headers.indexOf('Code');
  if (codeIndex === -1) throw new Error('The Repair Records sheet is missing its Code header.');
  return values.slice(1).reduce((counts, row) => {
    const code = String(row[codeIndex] || '').trim().toLowerCase();
    if (code) counts.set(code, (counts.get(code) || 0) + 1);
    return counts;
  }, new Map());
}

function getRepairRecords_(payload) {
  requireSession_(payload && payload.token);
  const code = String(payload && payload.code || '').trim();
  if (!code) throw new Error('The unit record could not be identified.');
  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheet = spreadsheet.getSheetByName(REPAIR_RECORDS_SHEET);
  if (!sheet) {
    throw new Error('The Repair Records sheet is missing. Run "Set up dashboard sheets" first.');
  }
  const accountNames = getAccountNameMap_(spreadsheet);

  const values = sheet.getDataRange().getValues();
  if (!values.length) throw new Error('The Repair Records sheet has no header row.');
  const headers = values[0].map(value => String(value).trim());
  const indexOf = name => headers.indexOf(name);
  const codeIndex = indexOf('Code');
  if (codeIndex === -1) throw new Error('The Repair Records sheet is missing its Code header.');

  const repairRecords = values.slice(1)
    .filter(row => String(row[codeIndex] || '').trim().toLowerCase() === code.toLowerCase())
    .map(row => {
      const submittedAt = row[indexOf('Submitted At')];
      return {
        findings: String(row[indexOf('Technician Findings')] || ''),
        videoStatus: String(row[indexOf('Video Status')] || ''),
        youtubeUrl: String(row[indexOf('Youtube URL')] || ''),
        technician: accountDisplayName_(accountNames, row[indexOf('Technician')]),
        submittedBy: accountDisplayName_(accountNames, row[indexOf('Submitted By')]),
        submittedAt: submittedAt instanceof Date
          ? Utilities.formatDate(
            submittedAt,
            sheet.getParent().getSpreadsheetTimeZone(),
            'yyyy-MM-dd HH:mm'
          )
          : String(submittedAt || ''),
      };
    })
    .reverse();
  if (repairRecords.length) return repairRecords;

  return [];
}

function createUnit_(payload) {
  const username = requireSession_(payload && payload.token);
  const fields = payload && payload.fields;
  if (!fields || typeof fields !== 'object') throw new Error('Enter the unit details.');

  const code = String(fields.Code || '').trim();
  const clientName = String(fields['Client Name'] || '').trim();
  const unit = String(fields.Unit || '').trim();
  if (!code || !clientName || !unit) {
    throw new Error('Code, client name, and unit are required.');
  }
  ['Date Left Technical', 'Transferred to Branch By', 'Released At', 'Released by', 'Date Replaced'].forEach(header => {
    if (String(fields[header] || '').trim()) {
      throw new Error('"' + header + '" is recorded only when the unit is transferred out.');
    }
  });
  if (code.length > 100 || clientName.length > 200 || unit.length > 200) {
    throw new Error('Code, client name, or unit is too long.');
  }
  const warranty = String(fields.Warranty || '').trim();
  const clientPays = clientPaysFieldValue_(fields);
  if (/^without warranty$/i.test(warranty) && !['Yes', 'No'].includes(clientPays)) {
    throw new Error('Choose whether the client will have to pay for a unit without warranty.');
  }
  const inclusions = normalizeInclusions_(fields);
  const reportedConcern = String(fields['Reported Concern'] || '').trim();
  if (reportedConcern.length > 5000) throw new Error('Reported Concern must be 5000 characters or fewer.');

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another unit is being saved. Please try again.');
  try {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sheet = spreadsheet.getSheetByName(DATABASE_SHEET);
    if (!sheet) throw new Error('The "Database" worksheet was not found.');

    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .getDisplayValues()[0].map(value => String(value).trim());
    const codeIndex = headers.indexOf('Code');
    const clientPaysIndex = clientPaysColumnIndex_(headers);
    if (codeIndex === -1 || headers.indexOf('Technician') === -1 || clientPaysIndex === -1) {
      throw new Error('Run "Set up dashboard sheets" first.');
    }

    const duplicate = sheet.getRange(2, codeIndex + 1, Math.max(sheet.getLastRow() - 1, 1), 1)
      .getDisplayValues()
      .some(row => String(row[0]).trim().toLowerCase() === code.toLowerCase());
    if (duplicate) throw new Error('A unit with this code is already registered.');

    const rawTechnician = String(fields.Technician || '').trim();
    const technicianUsername = rawTechnician ? normalizeUsername_(rawTechnician) : '';
    if (rawTechnician && !technicianUsername) {
      throw new Error('Choose an active technician account.');
    }
    if (technicianUsername) {
      const accountsSheet = spreadsheet.getSheetByName(ACCOUNTS_SHEET);
      if (!accountsSheet) throw new Error('Accounts are not set up yet. Contact the administrator.');
      const accountValues = accountsSheet.getDataRange().getDisplayValues();
      const accountHeaders = accountValues[0].map(value => String(value).trim());
      const usernameIndex = accountColumnIndex_(accountHeaders, 'Username');
      const activeIndex = accountColumnIndex_(accountHeaders, 'Active');
      const activeTechnician = accountValues.slice(1).some(account =>
        normalizeUsername_(account[usernameIndex]) === technicianUsername &&
        String(account[activeIndex]).toLowerCase() === 'true'
      );
      if (!activeTechnician) throw new Error('Choose an active technician account.');
    }

    const today = Utilities.formatDate(
      new Date(),
      spreadsheet.getSpreadsheetTimeZone(),
      'yyyy-MM-dd'
    ).split('-').map(Number);
    const transferredDateSerial =
      Math.floor(Date.UTC(today[0], today[1] - 1, today[2]) / 86400000) + 25569;
    const insertValues = headers.map(header => {
      if (header === 'Status') return 'In Repair';
      if (header === 'Current Location') return 'Technical';
      if (header === 'Previous Status') return '';
      if (header === 'Status Updated At') return new Date();
      if (header === 'Date Transferred to Technical') return transferredDateSerial;
      if (header === 'Date Left Technical' || header === 'Transferred to Branch By' ||
          header === 'Released At' || header === 'Released by' ||
          header === 'Date Replaced' ||
          header === 'Date Transferred to Warehouse' ||
          header === 'Date Transferred from Warehouse to Technical' ||
          header === 'Technician Before Warehouse') return '';
      if (headers.indexOf(header) === clientPaysIndex) {
        return /^without warranty$/i.test(warranty) ? clientPays : '';
      }
      let value = String(fields[header] || '').trim();
      if (header === 'Inclusions') value = inclusions.value;
      if (header === 'Laptop Bag Color') value = inclusions.laptopBagColor;
      if (header === 'Reported Concern') value = reportedConcern;
      if (!value) return '';
      if (/^Date /.test(header)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
          throw new Error('Enter a valid date for "' + header + '".');
        }
        const date = new Date(value + 'T12:00:00');
        if (isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
          throw new Error('Enter a valid date for "' + header + '".');
        }
        return date;
      }
      const maxLength = header === 'Reported Concern' ? 5000 : 500;
      if (value.length > maxLength) throw new Error('A field is too long: "' + header + '".');
      return /^[=+\-@]/.test(value) ? "'" + value : value;
    });

    const rowNumber = Math.max(sheet.getLastRow() + 1, 2);
    sheet.getRange(rowNumber, 1, 1, headers.length).setValues([insertValues]);
    headers.forEach((header, index) => {
      if (header === 'Status Updated At' && insertValues[index]) {
        sheet.getRange(rowNumber, index + 1).setNumberFormat('yyyy-mm-dd hh:mm:ss');
      } else if (/^Date /.test(header) && insertValues[index]) {
        sheet.getRange(rowNumber, index + 1).setNumberFormat('yyyy-mm-dd');
      }
    });
    logActivity_(spreadsheet, username, 'Unit registered', code, clientName, 'Initial status: In Repair');
    return { saved: true, code: code, unit: getUnitSnapshot_(sheet, rowNumber) };
  } finally {
    lock.releaseLock();
  }
}

function normalizeInclusions_(fields) {
  const allowedInclusions = [
    'Charger',
    'Laptop Bag',
    'Mouse',
    'Mousepad',
    'Earphones',
    'Smartwatch',
    'Laptop Table',
    'Others',
  ];
  const supplied = Array.isArray(fields.Inclusions)
    ? fields.Inclusions.map(value => String(value).trim())
    : fields.Inclusions ? [String(fields.Inclusions).trim()] : [];
  const selected = Array.from(new Set(supplied));
  if (selected.some(value => !allowedInclusions.includes(value))) {
    throw new Error('Choose valid unit inclusions.');
  }
  const otherInclusions = String(fields['Other Inclusions'] || '').trim();
  if (otherInclusions.length > 500) throw new Error('Other inclusions must be 500 characters or fewer.');
  if (selected.includes('Others') && !otherInclusions) {
    throw new Error('Describe the other included items.');
  }

  const laptopBagColor = String(fields['Laptop Bag Color'] || '').trim();
  const allowedBagColors = ['Black', 'Gray', 'Blue'];
  if (selected.includes('Laptop Bag') && !allowedBagColors.includes(laptopBagColor)) {
    throw new Error('Choose the laptop bag color.');
  }

  const values = selected.filter(value => value !== 'Others');
  if (selected.includes('Others')) {
    values.push('Others: ' + otherInclusions.replace(/;/g, ','));
  }
  return {
    value: values.join('; '),
    laptopBagColor: selected.includes('Laptop Bag') ? laptopBagColor : '',
  };
}

function updateUnit_(payload) {
  const username = requireSession_(payload && payload.token);
  const originalCode = String(payload && payload.originalCode || '').trim();
  const fields = payload && payload.fields;
  if (!originalCode || !fields || typeof fields !== 'object') {
    throw new Error('The unit record could not be identified.');
  }
  ['Date Left Technical', 'Transferred to Branch By', 'Released At', 'Released by', 'Date Replaced'].forEach(header => {
    if (String(fields[header] || '').trim()) {
      throw new Error('"' + header + '" is recorded only when the unit is transferred out.');
    }
  });
  const code = String(fields.Code || '').trim();
  const clientName = String(fields['Client Name'] || '').trim();
  const unit = String(fields.Unit || '').trim();
  if (!code || !clientName || !unit) {
    throw new Error('Code, client name, and unit are required.');
  }
  if (code.length > 100 || clientName.length > 200 || unit.length > 200) {
    throw new Error('Code, client name, or unit is too long.');
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another unit is being saved. Please try again.');
  try {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sheet = spreadsheet.getSheetByName(DATABASE_SHEET);
    if (!sheet) throw new Error('The "Database" worksheet was not found.');

    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .getDisplayValues()[0].map(value => String(value).trim());
    const codeIndex = headers.indexOf('Code');
    const technicianIndex = headers.indexOf('Technician');
    if (codeIndex === -1 || technicianIndex === -1) {
      throw new Error('Run "Set up dashboard sheets" first.');
    }

    const codes = sheet.getRange(2, codeIndex + 1, Math.max(sheet.getLastRow() - 1, 1), 1)
      .getDisplayValues().map(row => String(row[0]).trim().toLowerCase());
    const matchingRows = codes
      .map((value, index) => value === originalCode.toLowerCase() ? index + 2 : 0)
      .filter(rowNumber => rowNumber);
    if (matchingRows.length !== 1) {
      throw new Error(matchingRows.length ? 'This code matches multiple records; ask an administrator to resolve the duplicates.' : 'This unit record no longer exists. Refresh and try again.');
    }
    const rowNumber = matchingRows[0];
    const warrantyIndex = headers.indexOf('Warranty');
    const clientPaysIndex = clientPaysColumnIndex_(headers);
    if ([warrantyIndex, clientPaysIndex].includes(-1)) {
      throw new Error('The Database sheet is missing the Warranty or Client Pays? column. Run "Set up dashboard sheets" first.');
    }
    const warranty = Object.prototype.hasOwnProperty.call(fields, 'Warranty')
      ? String(fields.Warranty || '').trim()
      : sheet.getRange(rowNumber, warrantyIndex + 1).getDisplayValue().trim();
    const clientPays = hasClientPaysField_(fields)
      ? clientPaysFieldValue_(fields)
      : sheet.getRange(rowNumber, clientPaysIndex + 1).getDisplayValue().trim();
    if (/^without warranty$/i.test(warranty) && !['Yes', 'No'].includes(clientPays)) {
      throw new Error('Choose whether the client will have to pay for a unit without warranty.');
    }
    const currentTechnician = normalizeUsername_(
      sheet.getRange(rowNumber, technicianIndex + 1).getDisplayValue()
    );
    const requestedTechnician = normalizeUsername_(fields.Technician);
    if (currentTechnician && requestedTechnician !== currentTechnician) {
      throw new Error('The technician is already assigned and cannot be changed through the website.');
    }
    if (codes.some((value, index) => value === code.toLowerCase() && index + 2 !== matchingRows[0])) {
      throw new Error('A unit with this code is already registered.');
    }

    const technicianUsername = requestedTechnician;
    if (String(fields.Technician || '').trim() && !technicianUsername) {
      throw new Error('Choose an active technician account.');
    }
    if (technicianUsername) {
      const accountsSheet = spreadsheet.getSheetByName(ACCOUNTS_SHEET);
      if (!accountsSheet) throw new Error('Accounts are not set up yet. Contact the administrator.');
      const accountValues = accountsSheet.getDataRange().getDisplayValues();
      const accountHeaders = accountValues[0].map(value => String(value).trim());
      const usernameIndex = accountColumnIndex_(accountHeaders, 'Username');
      const activeIndex = accountColumnIndex_(accountHeaders, 'Active');
      const activeTechnician = accountValues.slice(1).some(account =>
        normalizeUsername_(account[usernameIndex]) === technicianUsername &&
        String(account[activeIndex]).toLowerCase() === 'true'
      );
      if (!activeTechnician) throw new Error('Choose an active technician account.');
    }

    const updates = headers.reduce((result, header, index) => {
      if ([
        'Previous Status',
        'Current Location',
        'Date Transferred to Technical',
        'Date Transferred to Warehouse',
        'Date Transferred from Warehouse to Technical',
        'Date Left Technical',
        'Transferred to Branch By',
        'Released At',
        'Released by',
        'Date Replaced',
        'Technician Before Warehouse',
      ].includes(header)) return result;
      const isClientPaysColumn = clientPaysColumnIndex_(headers) === index;
      if (!header || (!Object.prototype.hasOwnProperty.call(fields, header) &&
          !(isClientPaysColumn && hasClientPaysField_(fields)))) return result;
      let value = isClientPaysColumn
        ? clientPays
        : String(fields[header] || '').trim();
      if (header === 'Reported Concern' && value.length > 5000) {
        throw new Error('Reported Concern must be 5000 characters or fewer.');
      }
      if (header === 'Inclusions' || header === 'Laptop Bag Color') {
        const inclusions = normalizeInclusions_(fields);
        value = header === 'Inclusions' ? inclusions.value : inclusions.laptopBagColor;
      }
      if (isClientPaysColumn && !/^without warranty$/i.test(warranty)) {
        value = '';
      }
      if (!value) {
        result.push({ column: index + 1, header: header, value: '' });
        return result;
      }
      if (/^Date /.test(header)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
          throw new Error('Enter a valid date for "' + header + '".');
        }
        const date = new Date(value + 'T12:00:00');
        if (isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
          throw new Error('Enter a valid date for "' + header + '".');
        }
        result.push({ column: index + 1, header: header, value: date });
        return result;
      }
      const maxLength = ['Technician Findings', 'Reported Concern'].includes(header) ? 5000 : 500;
      if (value.length > maxLength) throw new Error('A field is too long: "' + header + '".');
      result.push({
        column: index + 1,
        header: header,
        value: /^[=+\-@]/.test(value) ? "'" + value : value,
      });
      return result;
    }, []);

    const changedFields = updates.map(update => {
      const cell = sheet.getRange(rowNumber, update.column);
      const previousValue = cell.getValue();
      const previous = previousValue instanceof Date
        ? Utilities.formatDate(previousValue, spreadsheet.getSpreadsheetTimeZone(), 'yyyy-MM-dd')
        : cell.getDisplayValue();
      const next = update.value instanceof Date
        ? Utilities.formatDate(update.value, spreadsheet.getSpreadsheetTimeZone(), 'yyyy-MM-dd')
        : String(update.value).replace(/^'/, '');
      return { header: update.header, previous: previous, next: next };
    }).filter(change => change.previous !== change.next);

    updates.forEach(update => {
      if (update.header === 'Status') {
        const previousStatusIndex = headers.indexOf('Previous Status');
        if (previousStatusIndex === -1) {
          throw new Error('The Database sheet is missing the Previous Status column. Run "Set up dashboard sheets" first.');
        }
        setUnitStatus_(sheet, rowNumber, update.column - 1, previousStatusIndex, update.value, username);
        return;
      }
      const cell = sheet.getRange(rowNumber, update.column);
      cell.setValue(update.value);
      if (/^Date /.test(update.header) && update.value) {
        cell.setNumberFormat('yyyy-mm-dd');
      }
    });
    if (changedFields.length) {
      const statusChange = changedFields.find(change => change.header === 'Status');
      const otherChanges = changedFields.filter(change => change.header !== 'Status');
      const details = [
        statusChange ? 'Status: ' + (statusChange.previous || 'Unspecified') + ' → ' + statusChange.next : '',
        otherChanges.length ? 'Changed fields: ' + otherChanges.map(change => change.header).join(', ') : '',
      ].filter(Boolean).join('; ');
      logActivity_(
        spreadsheet,
        username,
        statusChange ? 'Status changed' : 'Unit details updated',
        code,
        clientName,
        details
      );
    }
    return { saved: true, code: code, unit: getUnitSnapshot_(sheet, rowNumber) };
  } finally {
    lock.releaseLock();
  }
}

function submitRepairRecord_(payload) {
  const submittedBy = requireSession_(payload && payload.token);
  const fields = payload && payload.fields;
  if (!fields || typeof fields !== 'object') {
    throw new Error('Enter the technician findings and video status.');
  }

  const findings = String(fields['Technician Findings'] || '').trim();
  const videoStatus = String(fields['Video Status'] || '').trim();
  const youtubeUrl = String(fields['Youtube URL'] || '').trim();
  const allowedVideoStatuses = ['No Video', 'Sent to Messenger', 'Youtube'];
  if (!findings) throw new Error('Enter the technician findings.');
  if (findings.length > 5000) throw new Error('Technician findings must be 5000 characters or fewer.');
  if (!allowedVideoStatuses.includes(videoStatus)) {
    throw new Error('Choose one valid video status.');
  }
  if (videoStatus === 'Youtube') {
    const youtubeUrlPattern = /^https:\/\/(?:(?:www|m)\.)?youtube\.com\/\S+$/i;
    const shortYoutubeUrlPattern = /^https:\/\/youtu\.be\/\S+$/i;
    if (!youtubeUrlPattern.test(youtubeUrl) && !shortYoutubeUrlPattern.test(youtubeUrl)) {
      throw new Error('Enter an HTTPS URL from youtube.com or youtu.be.');
    }
  }

  const code = String(payload && payload.originalCode || '').trim();
  if (!code) throw new Error('The unit record could not be identified.');
  const storedYoutubeUrl = videoStatus === 'Youtube' ? youtubeUrl : '';
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another unit is being saved. Please try again.');
  try {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const database = spreadsheet.getSheetByName(DATABASE_SHEET);
    const records = spreadsheet.getSheetByName(REPAIR_RECORDS_SHEET);
    if (!database) throw new Error('The "Database" worksheet was not found.');
    if (!records) {
      throw new Error('The Repair Records sheet is missing. Run "Set up dashboard sheets" first.');
    }

    const databaseHeaders = database.getRange(1, 1, 1, database.getLastColumn())
      .getDisplayValues()[0].map(value => String(value).trim());
    const codeIndex = databaseHeaders.indexOf('Code');
    const unitStatusIndex = databaseHeaders.indexOf('Status');
    if ([codeIndex, unitStatusIndex].includes(-1)) {
      throw new Error('Run "Set up dashboard sheets" first.');
    }
    const rowNumber = findUnitRow_(database, codeIndex, code);
    if (String(database.getRange(rowNumber, unitStatusIndex + 1).getDisplayValue()).trim() !== 'In Repair') {
      throw new Error('Repair records can only be submitted while the unit is In Repair.');
    }
    const safeFindings = /^[=+\-@]/.test(findings) ? "'" + findings : findings;
    const submittedAt = new Date();
    const recordHeaders = records.getRange(1, 1, 1, records.getLastColumn())
      .getDisplayValues()[0].map(value => String(value).trim());
    const recordValues = {
      Code: code,
      'Client Name': database.getRange(rowNumber, databaseHeaders.indexOf('Client Name') + 1).getDisplayValue(),
      Unit: databaseHeaders.indexOf('Unit') === -1 ? '' :
        database.getRange(rowNumber, databaseHeaders.indexOf('Unit') + 1).getDisplayValue(),
      Technician: databaseHeaders.indexOf('Technician') === -1 ? '' :
        database.getRange(rowNumber, databaseHeaders.indexOf('Technician') + 1).getDisplayValue(),
      'Technician Findings': safeFindings,
      'Video Status': videoStatus,
      'Youtube URL': storedYoutubeUrl,
      'Submitted At': submittedAt,
      'Submitted By': submittedBy,
    };
    const missingRecordHeaders = REPAIR_RECORD_HEADERS.filter(header => !recordHeaders.includes(header));
    if (missingRecordHeaders.length) {
      throw new Error('Missing headers in "' + REPAIR_RECORDS_SHEET + '": ' + missingRecordHeaders.join(', '));
    }
    records.appendRow(recordHeaders.map(header => recordValues[header] === undefined ? '' : recordValues[header]));
    records.getRange(records.getLastRow(), recordHeaders.indexOf('Submitted At') + 1)
      .setNumberFormat('yyyy-mm-dd hh:mm');

    logActivity_(
      spreadsheet,
      submittedBy,
      'Repair record submitted',
      code,
      recordValues['Client Name'],
      'Video status: ' + videoStatus
    );
    return { saved: true, code: code };
  } finally {
    lock.releaseLock();
  }
}

function markUnitReady_(payload) {
  const username = requireSession_(payload && payload.token);
  const code = String(payload && payload.code || '').trim();
  if (!code) throw new Error('The unit record could not be identified.');

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another unit is being saved. Please try again.');
  try {
    const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(DATABASE_SHEET);
    if (!sheet) throw new Error('The "Database" worksheet was not found.');
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .getDisplayValues()[0].map(value => String(value).trim());
    const codeIndex = headers.indexOf('Code');
    const readyIndex = headers.indexOf('Date Left Technical');
    const statusIndex = headers.indexOf('Status');
    const previousStatusIndex = headers.indexOf('Previous Status');
    if ([codeIndex, readyIndex, statusIndex, previousStatusIndex].includes(-1)) {
      throw new Error('The Database sheet is missing the Code, Status, Previous Status, or Date Left Technical column.');
    }

    const rowNumber = findUnitRow_(sheet, codeIndex, code);
    const statusCell = sheet.getRange(rowNumber, statusIndex + 1);
    const currentStatus = String(statusCell.getDisplayValue()).trim();
    if (['At Branch', 'Released', 'Pulled Out'].includes(currentStatus)) {
      throw new Error('This unit has already left the technical department.');
    }
    if (!['In Repair', 'Ready for Release'].includes(currentStatus)) {
      throw new Error('Only units In Repair can be marked Ready for Release.');
    }
    if (currentStatus === 'Ready for Release') {
      return { ready: true, code: code, unit: getUnitSnapshot_(sheet, rowNumber) };
    }

    setUnitStatus_(sheet, rowNumber, statusIndex, previousStatusIndex, 'Ready for Release', username);
    const clientNameIndex = headers.indexOf('Client Name');
    logActivity_(
      sheet.getParent(),
      username,
      'Status changed',
      code,
      clientNameIndex === -1 ? '' : sheet.getRange(rowNumber, clientNameIndex + 1).getDisplayValue(),
      currentStatus + ' → Ready for Release'
    );
    invalidateServicesCache_();
    return { ready: true, code: code, unit: getUnitSnapshot_(sheet, rowNumber) };
  } finally {
    lock.releaseLock();
  }
}

function transferUnitOut_(payload) {
  const username = requireSession_(payload && payload.token);
  const code = String(payload && payload.code || '').trim();
  if (!code) throw new Error('The unit record could not be identified.');

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another unit is being saved. Please try again.');
  try {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sheet = spreadsheet.getSheetByName(DATABASE_SHEET);
    if (!sheet) throw new Error('The "Database" worksheet was not found.');
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .getDisplayValues()[0].map(value => String(value).trim());
    const codeIndex = headers.indexOf('Code');
    const statusIndex = headers.indexOf('Status');
    const previousStatusIndex = headers.indexOf('Previous Status');
    const dateLeftTechnicalIndex = headers.indexOf('Date Left Technical');
    const transferredByIndex = headers.indexOf('Transferred to Branch By');
    const locationIndex = headers.indexOf('Current Location');
    const releasedAtIndex = headers.indexOf('Released At');
    const releasedByIndex = headers.indexOf('Released by');
    if ([codeIndex, statusIndex, previousStatusIndex, dateLeftTechnicalIndex, transferredByIndex,
      locationIndex, releasedAtIndex, releasedByIndex].includes(-1)) {
      throw new Error('The Database sheet is missing a required branch transfer column. Run "Set up dashboard sheets" first.');
    }

    const accountsSheet = spreadsheet.getSheetByName(ACCOUNTS_SHEET);
    if (!accountsSheet) throw new Error('Accounts are not set up yet. Contact the administrator.');
    const accountValues = accountsSheet.getDataRange().getDisplayValues();
    const accountHeaders = accountValues[0].map(value => String(value).trim());
    const usernameIndex = accountColumnIndex_(accountHeaders, 'Username');
    const nameIndex = accountColumnIndex_(accountHeaders, 'Name');
    const activeIndex = accountColumnIndex_(accountHeaders, 'Active');
    const account = accountValues.slice(1).find(row =>
      normalizeUsername_(row[usernameIndex]) === username &&
      String(row[activeIndex]).toLowerCase() === 'true'
    );
    if (!account) throw new Error('Your account is no longer active. Sign in again.');

    const rowNumber = findUnitRow_(sheet, codeIndex, code);
    const statusCell = sheet.getRange(rowNumber, statusIndex + 1);
    const currentStatus = String(statusCell.getDisplayValue()).trim();
    if (!['Ready for Release', 'Pull Out'].includes(currentStatus)) {
      throw new Error('Set the unit status to Ready for Release or Pull Out before transferring it out.');
    }
    const accountName = String(account[nameIndex] || '').trim() || username;
    const isCustomerPullOut = currentStatus === 'Pull Out';
    if (isCustomerPullOut && sheet.getRange(rowNumber, releasedAtIndex + 1).getValue()) {
      throw new Error('This pulled-out unit has already been released to the customer.');
    }
    const dateLeftTechnicalCell = sheet.getRange(rowNumber, dateLeftTechnicalIndex + 1);
    if (!dateLeftTechnicalCell.getValue()) {
      const today = Utilities.formatDate(new Date(), spreadsheet.getSpreadsheetTimeZone(), 'yyyy-MM-dd')
        .split('-').map(Number);
      const dateSerial = Math.floor(Date.UTC(today[0], today[1] - 1, today[2]) / 86400000) + 25569;
      dateLeftTechnicalCell.setValue(dateSerial).setNumberFormat('yyyy-mm-dd');
    }
    const releasedAt = isCustomerPullOut ? new Date() : null;
    if (isCustomerPullOut) {
      sheet.getRange(rowNumber, releasedAtIndex + 1)
        .setValue(releasedAt)
        .setNumberFormat('yyyy-mm-dd hh:mm:ss');
      sheet.getRange(rowNumber, releasedByIndex + 1).setValue(accountName);
    } else {
      sheet.getRange(rowNumber, transferredByIndex + 1).setValue(accountName);
    }
    const finalStatus = isCustomerPullOut ? 'Pulled Out' : 'At Branch';
    const clientNameIndex = headers.indexOf('Client Name');
    const clientName = clientNameIndex === -1
      ? ''
      : sheet.getRange(rowNumber, clientNameIndex + 1).getDisplayValue();
    setUnitStatus_(sheet, rowNumber, statusIndex, previousStatusIndex, finalStatus, username);
    if (isCustomerPullOut) {
      sheet.getRange(rowNumber, locationIndex + 1).setValue('Customer');
    }
    logActivity_(
      spreadsheet,
      username,
      isCustomerPullOut ? 'Unit pulled out to customer' : 'Unit transferred to branch',
      code,
      clientName,
      isCustomerPullOut
        ? currentStatus + ' → Pulled Out; released by ' + accountName
        : currentStatus + ' → ' + finalStatus + '; transferred by ' + accountName
    );
    invalidateServicesCache_();
    return {
      transferredOut: true,
      status: finalStatus,
      code: code,
      customerReleased: isCustomerPullOut,
      transferredBy: isCustomerPullOut ? '' : accountName,
      releasedAt: releasedAt ? releasedAt.toISOString() : '',
      releasedBy: isCustomerPullOut ? accountName : '',
      unit: getUnitSnapshot_(sheet, rowNumber),
    };
  } finally {
    lock.releaseLock();
  }
}

function releaseUnitToCustomer_(payload) {
  const username = requireSession_(payload && payload.token);
  const code = String(payload && payload.code || '').trim();
  if (!code) throw new Error('The unit record could not be identified.');

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another unit is being updated. Please try again.');
  try {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sheet = spreadsheet.getSheetByName(DATABASE_SHEET);
    if (!sheet) throw new Error('The "Database" worksheet was not found.');
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .getDisplayValues()[0].map(value => String(value).trim());
    const codeIndex = headers.indexOf('Code');
    const statusIndex = headers.indexOf('Status');
    const previousStatusIndex = headers.indexOf('Previous Status');
    const releasedAtIndex = headers.indexOf('Released At');
    const releasedByIndex = headers.indexOf('Released by');
    const locationIndex = headers.indexOf('Current Location');
    const statusUpdatedAtIndex = headers.indexOf('Status Updated At');
    if ([codeIndex, statusIndex, previousStatusIndex, releasedAtIndex, releasedByIndex,
      locationIndex].includes(-1)) {
      throw new Error('The Database sheet is missing customer release columns. Run "Set up dashboard sheets" first.');
    }

    const rowNumber = findUnitRow_(sheet, codeIndex, code);
    const currentStatus = String(sheet.getRange(rowNumber, statusIndex + 1).getDisplayValue()).trim();
    const existingReleasedAt = sheet.getRange(rowNumber, releasedAtIndex + 1).getValue();
    if (currentStatus === 'Pulled Out' && existingReleasedAt) {
      sheet.getRange(rowNumber, locationIndex + 1).setValue('Customer');
      return {
        released: true,
        alreadyReleased: true,
        status: 'Pulled Out',
        code: code,
        releasedAt: existingReleasedAt instanceof Date ? existingReleasedAt.toISOString() : '',
        unit: getUnitSnapshot_(sheet, rowNumber),
      };
    }
    if (!['At Branch', 'Pulled Out'].includes(currentStatus)) {
      throw new Error('Only units at a branch can be released to the customer.');
    }

    const releasedAt = new Date();
    const accountName = accountDisplayName_(getAccountNameMap_(spreadsheet), username) || username;
    sheet.getRange(rowNumber, releasedAtIndex + 1)
      .setValue(releasedAt)
      .setNumberFormat('yyyy-mm-dd hh:mm:ss');
    sheet.getRange(rowNumber, releasedByIndex + 1).setValue(accountName);
    const clientNameIndex = headers.indexOf('Client Name');
    const clientName = clientNameIndex === -1
      ? ''
      : sheet.getRange(rowNumber, clientNameIndex + 1).getDisplayValue();
    let finalStatus = 'Released';
    let followUpCompleted = false;
    if (currentStatus === 'At Branch') {
      setUnitStatus_(sheet, rowNumber, statusIndex, previousStatusIndex, finalStatus, username);
    } else {
      finalStatus = 'Pulled Out';
      sheet.getRange(rowNumber, locationIndex + 1).setValue('Customer');
      if (statusUpdatedAtIndex !== -1) {
        sheet.getRange(rowNumber, statusUpdatedAtIndex + 1)
          .setValue(releasedAt)
          .setNumberFormat('yyyy-mm-dd hh:mm:ss');
      }
      saveLinkedServiceReleaseTime_(spreadsheet, code, clientName, releasedAt);
      followUpCompleted = completeOpenUnitFollowUp_(
        sheet,
        rowNumber,
        headers,
        releasedAt,
        username
      );
      if (followUpCompleted) {
        logActivity_(
          spreadsheet,
          username,
          'Unit follow-up completed',
          code,
          clientName,
          'Automatically completed because the pulled-out unit was released to the customer'
        );
      }
    }

    logActivity_(
      spreadsheet,
      username,
      currentStatus === 'At Branch'
        ? 'Unit released to customer'
        : 'Pulled-out unit released to customer',
      code,
      clientName,
      currentStatus === finalStatus
        ? currentStatus + '; released by ' + accountName
        : currentStatus + ' → ' + finalStatus + '; released by ' + accountName
    );
    invalidateServicesCache_();
    return {
      released: true,
      status: finalStatus,
      code: code,
      releasedAt: releasedAt.toISOString(),
      releasedBy: accountName,
      unit: getUnitSnapshot_(sheet, rowNumber),
    };
  } finally {
    lock.releaseLock();
  }
}

function markUnitPullOut_(payload) {
  const username = requireSession_(payload && payload.token);
  const code = String(payload && payload.code || '').trim();
  if (!code) throw new Error('The unit record could not be identified.');

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another unit is being saved. Please try again.');
  try {
    const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(DATABASE_SHEET);
    if (!sheet) throw new Error('The "Database" worksheet was not found.');
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .getDisplayValues()[0].map(value => String(value).trim());
    const codeIndex = headers.indexOf('Code');
    const statusIndex = headers.indexOf('Status');
    const previousStatusIndex = headers.indexOf('Previous Status');
    if ([codeIndex, statusIndex, previousStatusIndex].includes(-1)) {
      throw new Error('The Database sheet is missing the Code, Status, or Previous Status column.');
    }

    const rowNumber = findUnitRow_(sheet, codeIndex, code);
    const statusCell = sheet.getRange(rowNumber, statusIndex + 1);
    const currentStatus = String(statusCell.getDisplayValue()).trim();
    if (!['In Repair', 'Ready for Release', 'For Warehouse', 'Pull Out'].includes(currentStatus)) {
      throw new Error('Only units In Repair, Ready for Release, or For Warehouse can be marked Pull Out.');
    }
    if (currentStatus === 'Pull Out') {
      return { status: 'Pull Out', code: code, unit: getUnitSnapshot_(sheet, rowNumber) };
    }
    setUnitStatus_(sheet, rowNumber, statusIndex, previousStatusIndex, 'Pull Out', username);
    const clientNameIndex = headers.indexOf('Client Name');
    logActivity_(
      sheet.getParent(),
      username,
      'Status changed',
      code,
      clientNameIndex === -1 ? '' : sheet.getRange(rowNumber, clientNameIndex + 1).getDisplayValue(),
      currentStatus + ' → Pull Out'
    );
    return { status: 'Pull Out', code: code, unit: getUnitSnapshot_(sheet, rowNumber) };
  } finally {
    lock.releaseLock();
  }
}

function markUnitForWarehouse_(payload) {
  const username = requireSession_(payload && payload.token);
  const code = String(payload && payload.code || '').trim();
  if (!code) throw new Error('The unit record could not be identified.');

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another unit is being saved. Please try again.');
  try {
    const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(DATABASE_SHEET);
    if (!sheet) throw new Error('The "Database" worksheet was not found.');
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .getDisplayValues()[0].map(value => String(value).trim());
    const codeIndex = headers.indexOf('Code');
    const statusIndex = headers.indexOf('Status');
    const previousStatusIndex = headers.indexOf('Previous Status');
    if ([codeIndex, statusIndex, previousStatusIndex].includes(-1)) {
      throw new Error('The Database sheet is missing the Code, Status, or Previous Status column.');
    }

    const rowNumber = findUnitRow_(sheet, codeIndex, code);
    const currentStatus = sheet.getRange(rowNumber, statusIndex + 1).getDisplayValue().trim();
    if (!['In Repair', 'Ready for Release', 'For Warehouse'].includes(currentStatus)) {
      throw new Error('Only units In Repair or Ready for Release can be marked For Warehouse.');
    }
    if (currentStatus === 'For Warehouse') {
      return { status: 'For Warehouse', code: code, unit: getUnitSnapshot_(sheet, rowNumber) };
    }
    setUnitStatus_(sheet, rowNumber, statusIndex, previousStatusIndex, 'For Warehouse', username);
    const clientNameIndex = headers.indexOf('Client Name');
    logActivity_(
      sheet.getParent(),
      username,
      'Status changed',
      code,
      clientNameIndex === -1 ? '' : sheet.getRange(rowNumber, clientNameIndex + 1).getDisplayValue(),
      currentStatus + ' → For Warehouse'
    );
    return { status: 'For Warehouse', code: code, unit: getUnitSnapshot_(sheet, rowNumber) };
  } finally {
    lock.releaseLock();
  }
}

function isTerminalUnitStatus_(status) {
  return ['At Branch', 'Released', 'Pulled Out', 'Replaced'].includes(String(status || '').trim());
}

function isUnitFollowUpClosed_(status, releasedAt) {
  const normalizedStatus = String(status || '').trim();
  return ['Released', 'Replaced'].includes(normalizedStatus) ||
    normalizedStatus === 'Pulled Out' && Boolean(releasedAt);
}

function updateUnitTerminalMetadata_(
  sheet,
  rowNumber,
  headers,
  previousStatus,
  nextStatus,
  changedAt,
  username
) {
  const releasedAtIndex = headers.indexOf('Released At');
  const releasedAt = releasedAtIndex === -1
    ? ''
    : sheet.getRange(rowNumber, releasedAtIndex + 1).getValue();
  const wasFollowUpClosed = isUnitFollowUpClosed_(previousStatus, releasedAt);
  const isFollowUpClosed = isUnitFollowUpClosed_(nextStatus, releasedAt);
  return isFollowUpClosed && !wasFollowUpClosed
    ? completeOpenUnitFollowUp_(sheet, rowNumber, headers, changedAt, username)
    : false;
}

function completeOpenUnitFollowUp_(sheet, rowNumber, headers, completedAt, username) {
  const followUpNoteIndex = headers.indexOf('Follow-up Note');
  const followUpCompletedIndex = headers.indexOf('Follow-up Completed At');
  const lastFollowUpCompletedIndex = headers.indexOf('Last Follow-up Completed At');
  const lastFollowUpCompletedByIndex = headers.indexOf('Last Follow-up Completed By');
  if ([followUpNoteIndex, followUpCompletedIndex, lastFollowUpCompletedByIndex].includes(-1)) {
    throw new Error('The Database sheet is missing follow-up completion columns.');
  }

  const note = String(sheet.getRange(rowNumber, followUpNoteIndex + 1).getDisplayValue()).trim();
  const completedAtCell = sheet.getRange(rowNumber, followUpCompletedIndex + 1);
  if (!note || completedAtCell.getValue()) return false;

  completedAtCell.setValue(completedAt).setNumberFormat('yyyy-mm-dd hh:mm:ss');
  if (lastFollowUpCompletedIndex !== -1) {
    sheet.getRange(rowNumber, lastFollowUpCompletedIndex + 1)
      .setValue(completedAt)
      .setNumberFormat('yyyy-mm-dd hh:mm:ss');
  }
  sheet.getRange(rowNumber, lastFollowUpCompletedByIndex + 1)
    .setValue(username || 'Unknown');
  return true;
}

function setUnitStatus_(sheet, rowNumber, statusIndex, previousStatusIndex, nextStatus, username) {
  const statusCell = sheet.getRange(rowNumber, statusIndex + 1);
  const previousStatus = String(statusCell.getDisplayValue()).trim();
  if (previousStatus === nextStatus) return;
  if (nextStatus === 'Warehouse') requireWarehouseTechnician_(sheet.getParent());
  applyWarehouseTransition_(sheet, rowNumber, previousStatus, nextStatus);
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0].map(value => String(value).trim());
  updateUnitLocationForStatus_(sheet, rowNumber, headers, nextStatus);
  const changedAt = new Date();
  const followUpCompleted = updateUnitTerminalMetadata_(
    sheet,
    rowNumber,
    headers,
    previousStatus,
    nextStatus,
    changedAt,
    username
  );
  sheet.getRange(rowNumber, previousStatusIndex + 1).setValue(previousStatus);
  statusCell.setValue(nextStatus);
  const updatedAtIndex = headers.indexOf('Status Updated At');
  if (updatedAtIndex !== -1) {
    sheet.getRange(rowNumber, updatedAtIndex + 1)
      .setValue(changedAt)
      .setNumberFormat('yyyy-mm-dd hh:mm:ss');
  }
  const releasedAtIndex = headers.indexOf('Released At');
  const customerReleasedPulledOut = nextStatus === 'Pulled Out' &&
    releasedAtIndex !== -1 && sheet.getRange(rowNumber, releasedAtIndex + 1).getValue();
  if (nextStatus === 'Released' || customerReleasedPulledOut) {
    const codeIndex = headers.indexOf('Code');
    const clientIndex = headers.indexOf('Client Name');
    if (codeIndex === -1 || clientIndex === -1) {
      throw new Error('The Database sheet is missing the Code or Client Name column.');
    }
    saveLinkedServiceReleaseTime_(
      sheet.getParent(),
      sheet.getRange(rowNumber, codeIndex + 1).getDisplayValue(),
      sheet.getRange(rowNumber, clientIndex + 1).getDisplayValue(),
      nextStatus === 'Released' ? changedAt : sheet.getRange(rowNumber, releasedAtIndex + 1).getValue()
    );
  }
  if (followUpCompleted && username) {
    const codeIndex = headers.indexOf('Code');
    const clientIndex = headers.indexOf('Client Name');
    logActivity_(
      sheet.getParent(),
      username,
      'Unit follow-up completed',
      codeIndex === -1 ? '' : sheet.getRange(rowNumber, codeIndex + 1).getDisplayValue(),
      clientIndex === -1 ? '' : sheet.getRange(rowNumber, clientIndex + 1).getDisplayValue(),
      'Automatically completed because the unit status changed to ' + nextStatus
    );
  }
}

function updateUnitLocationForStatus_(sheet, rowNumber, headers, status) {
  const locationIndex = headers.indexOf('Current Location');
  if (locationIndex === -1) {
    throw new Error('The Database sheet is missing the Current Location column. Run "Set up dashboard sheets" first.');
  }

  let location = '';
  if (status === 'Warehouse') {
    location = 'Warehouse';
  } else if (['In Repair', 'Ready for Release', 'For Warehouse', 'For Replacement', 'Pull Out'].includes(status)) {
    location = 'Technical';
  } else if (['At Branch', 'Pulled Out'].includes(status)) {
    const branchIndex = headers.indexOf('Branch');
    if (branchIndex === -1) throw new Error('The Database sheet is missing the Branch column.');
    location = String(sheet.getRange(rowNumber, branchIndex + 1).getDisplayValue() || '').trim() || 'Unknown';
  } else if (['Released', 'Replaced'].includes(status)) {
    location = 'Customer';
  } else {
    return;
  }
  sheet.getRange(rowNumber, locationIndex + 1).setValue(location);
}

function requireWarehouseTechnician_(spreadsheet) {
  const accounts = spreadsheet.getSheetByName(ACCOUNTS_SHEET);
  if (!accounts) throw new Error('Accounts are not set up yet. Contact the administrator.');
  const values = accounts.getDataRange().getDisplayValues();
  if (!values.length) throw new Error('The Accounts sheet has no header row.');
  const headers = values[0].map(value => String(value).trim());
  const usernameIndex = accountColumnIndex_(headers, 'Username');
  const activeIndex = accountColumnIndex_(headers, 'Active');
  const warehouseIsActive = values.slice(1).some(row =>
    normalizeUsername_(row[usernameIndex]) === WAREHOUSE_TECHNICIAN_USERNAME &&
    String(row[activeIndex]).toLowerCase() === 'true'
  );
  if (!warehouseIsActive) {
    throw new Error('The Warehouse technician is missing or inactive. Run "Set up dashboard sheets" first.');
  }
}

function applyWarehouseTransition_(sheet, rowNumber, previousStatus, nextStatus) {
  if (previousStatus !== 'Warehouse' && nextStatus !== 'Warehouse') return;
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0].map(value => String(value).trim());
  const column = name => headers.indexOf(name) + 1;
  const warehouseDateColumn = column('Date Transferred to Warehouse');
  const technicalDateColumn = column('Date Transferred from Warehouse to Technical');
  const technicianColumn = column('Technician');
  const previousTechnicianColumn = column('Technician Before Warehouse');
  if ([warehouseDateColumn, technicalDateColumn, technicianColumn, previousTechnicianColumn]
    .some(index => index === 0)) {
    throw new Error('The Database sheet is missing Warehouse transfer columns. Run "Set up dashboard sheets" first.');
  }

  if (nextStatus === 'Warehouse') {
    const technicianCell = sheet.getRange(rowNumber, technicianColumn);
    const assignedTechnician = normalizeUsername_(technicianCell.getDisplayValue());
    if (previousStatus !== 'Warehouse') {
      sheet.getRange(rowNumber, previousTechnicianColumn)
        .setValue(assignedTechnician === WAREHOUSE_TECHNICIAN_USERNAME ? '' : assignedTechnician);
    }
    technicianCell.setValue(WAREHOUSE_TECHNICIAN_USERNAME);
    setDateOnly_(sheet, rowNumber, warehouseDateColumn, new Date());
    return;
  }

  if (previousStatus === 'Warehouse' && nextStatus === 'In Repair') {
    const previousTechnicianCell = sheet.getRange(rowNumber, previousTechnicianColumn);
    previousTechnicianCell.clearContent();
    setDateOnly_(sheet, rowNumber, technicalDateColumn, new Date());
  }
}

function setDateOnly_(sheet, rowNumber, column, date) {
  const cell = sheet.getRange(rowNumber, column);
  cell.setValue(date);
  cell.setNumberFormat('yyyy-mm-dd');
}

function setWarehouseStatus_(payload) {
  const username = requireSession_(payload && payload.token);
  const code = String(payload && payload.code || '').trim();
  const nextStatus = String(payload && payload.status || '').trim();
  if (!code || !['Warehouse', 'In Repair', 'For Replacement', 'Replaced'].includes(nextStatus)) {
    throw new Error('Choose a valid unit status transition.');
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another unit is being updated. Please try again.');
  try {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sheet = spreadsheet.getSheetByName(DATABASE_SHEET);
    if (!sheet) throw new Error('The "Database" worksheet was not found.');
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .getDisplayValues()[0].map(value => String(value).trim());
    const codeIndex = headers.indexOf('Code');
    const statusIndex = headers.indexOf('Status');
    const previousStatusIndex = headers.indexOf('Previous Status');
    if ([codeIndex, statusIndex, previousStatusIndex].includes(-1)) {
      throw new Error('The Database sheet is missing the Code, Status, or Previous Status column.');
    }
    const rowNumber = findUnitRow_(sheet, codeIndex, code);
    const currentStatus = sheet.getRange(rowNumber, statusIndex + 1).getDisplayValue().trim();
    const validTransition =
      (nextStatus === 'Warehouse' && currentStatus === 'For Warehouse') ||
      (nextStatus === 'In Repair' && currentStatus === 'Warehouse') ||
      (nextStatus === 'For Replacement' && ['In Repair', 'Ready for Release'].includes(currentStatus)) ||
      (nextStatus === 'Replaced' && currentStatus === 'For Replacement');
    if (!validTransition) throw new Error('This unit cannot make that status transition.');

    setUnitStatus_(sheet, rowNumber, statusIndex, previousStatusIndex, nextStatus, username);
    if (nextStatus === 'Replaced') {
      const dateReplacedIndex = headers.indexOf('Date Replaced');
      if (dateReplacedIndex === -1) {
        throw new Error('The Database sheet is missing the Date Replaced column. Run "Set up dashboard sheets" first.');
      }
      const dateReplacedCell = sheet.getRange(rowNumber, dateReplacedIndex + 1);
      if (!dateReplacedCell.getValue()) {
        setDateOnly_(sheet, rowNumber, dateReplacedIndex + 1, new Date());
      }
    }
    const clientNameIndex = headers.indexOf('Client Name');
    logActivity_(
      spreadsheet,
      username,
      'Status changed',
      code,
      clientNameIndex === -1 ? '' : sheet.getRange(rowNumber, clientNameIndex + 1).getDisplayValue(),
      currentStatus + ' → ' + nextStatus
    );
    return { status: nextStatus, code: code, unit: getUnitSnapshot_(sheet, rowNumber) };
  } finally {
    lock.releaseLock();
  }
}

function assignTechnician_(payload) {
  const username = requireSession_(payload && payload.token);
  const code = String(payload && payload.code || '').trim();
  const rawTechnician = String(payload && payload.technicianUsername || '').trim();
  const technicianUsername = rawTechnician ? normalizeUsername_(rawTechnician) : '';
  if (!code) throw new Error('The unit record could not be identified.');
  if (!technicianUsername) throw new Error('Choose an active technician account.');

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another unit is being saved. Please try again.');
  try {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sheet = spreadsheet.getSheetByName(DATABASE_SHEET);
    if (!sheet) throw new Error('The "Database" worksheet was not found.');
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .getDisplayValues()[0].map(value => String(value).trim());
    const codeIndex = headers.indexOf('Code');
    const technicianIndex = headers.indexOf('Technician');
    if (codeIndex === -1 || technicianIndex === -1) {
      throw new Error('The Database sheet is missing the Code or Technician column.');
    }

    if (technicianUsername) {
      const accountsSheet = spreadsheet.getSheetByName(ACCOUNTS_SHEET);
      if (!accountsSheet) throw new Error('Accounts are not set up yet. Contact the administrator.');
      const accountValues = accountsSheet.getDataRange().getDisplayValues();
      const accountHeaders = accountValues[0].map(value => String(value).trim());
      const usernameIndex = accountColumnIndex_(accountHeaders, 'Username');
      const activeIndex = accountColumnIndex_(accountHeaders, 'Active');
      const activeTechnician = accountValues.slice(1).some(row =>
        normalizeUsername_(row[usernameIndex]) === technicianUsername &&
        String(row[activeIndex]).toLowerCase() === 'true'
      );
      if (!activeTechnician) throw new Error('Choose an active technician account.');
    }

    const rowNumber = findUnitRow_(sheet, codeIndex, code);
    const technicianCell = sheet.getRange(rowNumber, technicianIndex + 1);
    if (normalizeUsername_(technicianCell.getDisplayValue())) {
      throw new Error('A technician is already assigned and cannot be changed through the website.');
    }
    technicianCell.setValue(technicianUsername);
    const clientNameIndex = headers.indexOf('Client Name');
    logActivity_(
      spreadsheet,
      username,
      'Technician assigned',
      code,
      clientNameIndex === -1 ? '' : sheet.getRange(rowNumber, clientNameIndex + 1).getDisplayValue(),
      'Assigned technician: ' + technicianUsername
    );
    return {
      assigned: true,
      code: code,
      technicianUsername: technicianUsername,
      unit: getUnitSnapshot_(sheet, rowNumber),
    };
  } finally {
    lock.releaseLock();
  }
}

function requestUnitTakeover_(payload) {
  const code = String(payload && payload.code || '').trim();
  const reason = String(payload && payload.reason || '').trim();
  if (!code) throw new Error('The unit record could not be identified.');
  if (!reason || reason.length > 500) {
    throw new Error('Enter a takeover reason of 500 characters or fewer.');
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another unit is being saved. Please try again.');
  try {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const context = getServiceAccountContext_(payload && payload.token, spreadsheet);
    if (!context.technicians.some(technician => technician.username === context.username)) {
      throw new Error('Only active technicians can request a takeover.');
    }

    const database = spreadsheet.getSheetByName(DATABASE_SHEET);
    if (!database) throw new Error('The "Database" worksheet was not found.');
    const headers = database.getRange(1, 1, 1, database.getLastColumn())
      .getDisplayValues()[0].map(value => String(value).trim());
    const codeIndex = headers.indexOf('Code');
    const clientIndex = headers.indexOf('Client Name');
    const statusIndex = headers.indexOf('Status');
    const technicianIndex = headers.indexOf('Technician');
    if ([codeIndex, clientIndex, statusIndex, technicianIndex].includes(-1)) {
      throw new Error('The Database sheet is missing a required takeover column.');
    }

    const rowNumber = findUnitRow_(database, codeIndex, code);
    const status = String(database.getRange(rowNumber, statusIndex + 1).getDisplayValue()).trim();
    if (isTerminalUnitStatus_(status)) {
      throw new Error('A unit that has left the workstation cannot be taken over.');
    }
    const technicianCell = database.getRange(rowNumber, technicianIndex + 1);
    const previousTechnician = normalizeUsername_(technicianCell.getDisplayValue());
    if (!previousTechnician) {
      throw new Error('Assign a technician before requesting a takeover.');
    }
    if (previousTechnician === context.username) {
      throw new Error('This unit is already assigned to you.');
    }
    const clientName = String(database.getRange(rowNumber, clientIndex + 1).getDisplayValue());

    if (context.role === 'admin') {
      technicianCell.setValue(context.username);
      logActivity_(
        spreadsheet,
        context.username,
        'Technician takeover',
        code,
        clientName,
        'Taken over from ' + previousTechnician + '. Reason: ' + reason
      );
      return {
        assigned: true,
        code: code,
        technicianUsername: context.username,
        unit: getUnitSnapshot_(database, rowNumber),
      };
    }

    const requests = getUnitTakeoverSheet_(spreadsheet);
    const requestHeaders = requests.getRange(
      1,
      1,
      1,
      Math.max(requests.getLastColumn(), UNIT_TAKEOVER_HEADERS.length)
    ).getDisplayValues()[0].map(value => String(value).trim());
    const requestColumn = name => requestHeaders.indexOf(name);
    const requestValues = requests.getDataRange().getValues();
    const hasPendingRequest = requestValues.slice(1).some(row =>
      String(row[requestColumn('Code')] || '').trim().toLowerCase() === code.toLowerCase() &&
      String(row[requestColumn('Status')] || '').trim() === 'Pending'
    );
    if (hasPendingRequest) {
      throw new Error('A takeover request is already pending for this unit.');
    }

    const request = {
      'Requested At': new Date(),
      Code: code,
      Client: clientName,
      'Previous Technician': previousTechnician,
      'Requested By': context.username,
      Reason: reason,
      Status: 'Pending',
      'Reviewed At': '',
      'Reviewed By': '',
    };
    requests.appendRow(requestHeaders.map(header =>
      request[header] === undefined ? '' : request[header]
    ));
    logActivity_(
      spreadsheet,
      context.username,
      'Technician takeover requested',
      code,
      clientName,
      'Requested from ' + previousTechnician + '. Reason: ' + reason
    );
    return { requested: true, code: code };
  } finally {
    lock.releaseLock();
  }
}

function reviewUnitTakeover_(payload) {
  const code = String(payload && payload.code || '').trim();
  const decision = String(payload && payload.decision || '').trim().toLowerCase();
  if (!code || !['approve', 'decline'].includes(decision)) {
    throw new Error('Refresh the unit and choose a valid takeover decision.');
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another unit is being saved. Please try again.');
  try {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const context = getServiceAccountContext_(payload && payload.token, spreadsheet);
    if (context.role !== 'admin') throw new Error('Administrator access is required.');

    const requests = getUnitTakeoverSheet_(spreadsheet);
    const requestHeaders = requests.getRange(
      1,
      1,
      1,
      Math.max(requests.getLastColumn(), UNIT_TAKEOVER_HEADERS.length)
    ).getDisplayValues()[0].map(value => String(value).trim());
    const requestColumn = name => {
      const index = requestHeaders.indexOf(name);
      if (index === -1) throw new Error('The Takeover Requests sheet is missing "' + name + '".');
      return index;
    };
    const requestValues = requests.getDataRange().getValues();
    const matchingRows = requestValues.slice(1).map((row, index) => ({
      row: row,
      rowNumber: index + 2,
    })).filter(entry =>
      String(entry.row[requestColumn('Code')] || '').trim().toLowerCase() === code.toLowerCase() &&
      String(entry.row[requestColumn('Status')] || '').trim() === 'Pending'
    );
    if (matchingRows.length !== 1) {
      throw new Error(matchingRows.length
        ? 'Multiple takeover requests are pending. Ask an administrator to resolve them.'
        : 'There is no pending takeover request for this unit.');
    }

    const request = matchingRows[0];
    const statusIndex = requestColumn('Status');
    const reviewedAtIndex = requestColumn('Reviewed At');
    const reviewedByIndex = requestColumn('Reviewed By');
    const requestedBy = normalizeUsername_(request.row[requestColumn('Requested By')]);
    const previousTechnician = normalizeUsername_(
      request.row[requestColumn('Previous Technician')]
    );
    const reason = String(request.row[requestColumn('Reason')] || '');
    const database = spreadsheet.getSheetByName(DATABASE_SHEET);
    if (!database) throw new Error('The "Database" worksheet was not found.');
    const databaseHeaders = database.getRange(1, 1, 1, database.getLastColumn())
      .getDisplayValues()[0].map(value => String(value).trim());
    const codeIndex = databaseHeaders.indexOf('Code');
    const clientIndex = databaseHeaders.indexOf('Client Name');
    const statusIndexInDatabase = databaseHeaders.indexOf('Status');
    const technicianIndex = databaseHeaders.indexOf('Technician');
    if ([codeIndex, clientIndex, statusIndexInDatabase, technicianIndex].includes(-1)) {
      throw new Error('The Database sheet is missing a required takeover column.');
    }
    const unitRow = findUnitRow_(database, codeIndex, code);
    const clientName = String(database.getRange(unitRow, clientIndex + 1).getDisplayValue());
    const unitStatus = String(database.getRange(unitRow, statusIndexInDatabase + 1).getDisplayValue()).trim();
    const technicianCell = database.getRange(unitRow, technicianIndex + 1);
    const currentTechnician = normalizeUsername_(technicianCell.getDisplayValue());

    let finalDecision = decision === 'approve' ? 'Approved' : 'Declined';
    if (decision === 'approve' &&
        (isTerminalUnitStatus_(unitStatus) ||
          currentTechnician !== previousTechnician ||
          !context.technicians.some(technician => technician.username === requestedBy))) {
      finalDecision = 'Superseded';
    }
    if (finalDecision === 'Approved') technicianCell.setValue(requestedBy);

    requests.getRange(request.rowNumber, statusIndex + 1).setValue(finalDecision);
    requests.getRange(request.rowNumber, reviewedAtIndex + 1)
      .setValue(new Date()).setNumberFormat('yyyy-mm-dd hh:mm:ss');
    requests.getRange(request.rowNumber, reviewedByIndex + 1).setValue(context.username);

    const activity = finalDecision === 'Approved'
      ? 'Technician takeover approved'
      : finalDecision === 'Declined'
        ? 'Technician takeover declined'
        : 'Technician takeover superseded';
    const details = finalDecision === 'Approved'
      ? 'Reassigned from ' + previousTechnician + ' to ' + requestedBy + '. Reason: ' + reason
      : finalDecision === 'Declined'
        ? 'Declined by administrator. Requested by ' + requestedBy + '. Reason: ' + reason
        : 'Request closed because the unit status, assignment, or requester eligibility changed.';
    logActivity_(spreadsheet, context.username, activity, code, clientName, details);

    return {
      reviewed: true,
      decision: finalDecision,
      code: code,
      unit: getUnitSnapshot_(database, unitRow),
    };
  } finally {
    lock.releaseLock();
  }
}

function cancelUnitTakeover_(payload) {
  const code = String(payload && payload.code || '').trim();
  if (!code) throw new Error('The unit record could not be identified.');

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another unit is being saved. Please try again.');
  try {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const context = getServiceAccountContext_(payload && payload.token, spreadsheet);
    const requests = getUnitTakeoverSheet_(spreadsheet);
    const headers = requests.getRange(
      1,
      1,
      1,
      Math.max(requests.getLastColumn(), UNIT_TAKEOVER_HEADERS.length)
    ).getDisplayValues()[0].map(value => String(value).trim());
    const column = name => headers.indexOf(name);
    const requestValues = requests.getDataRange().getValues();
    const matchingRows = requestValues.slice(1).map((row, index) => ({
      row: row,
      rowNumber: index + 2,
    })).filter(entry =>
      String(entry.row[column('Code')] || '').trim().toLowerCase() === code.toLowerCase() &&
      String(entry.row[column('Status')] || '').trim() === 'Pending' &&
      normalizeUsername_(entry.row[column('Requested By')]) === context.username
    );
    if (matchingRows.length !== 1) {
      throw new Error('You do not have a pending takeover request for this unit.');
    }

    const requestRow = matchingRows[0].rowNumber;
    requests.getRange(requestRow, column('Status') + 1).setValue('Cancelled');
    requests.getRange(requestRow, column('Reviewed At') + 1)
      .setValue(new Date()).setNumberFormat('yyyy-mm-dd hh:mm:ss');
    requests.getRange(requestRow, column('Reviewed By') + 1).setValue(context.username);
    const clientName = String(matchingRows[0].row[column('Client')] || '');
    logActivity_(
      spreadsheet,
      context.username,
      'Technician takeover cancelled',
      code,
      clientName,
      'Requester cancelled the pending takeover request.'
    );
    return { cancelled: true, code: code };
  } finally {
    lock.releaseLock();
  }
}

function findUnitRow_(sheet, codeIndex, code) {
  const codes = sheet.getRange(2, codeIndex + 1, Math.max(sheet.getLastRow() - 1, 1), 1)
    .getDisplayValues().map(row => String(row[0]).trim().toLowerCase());
  const matchingRows = codes
    .map((value, index) => value === code.toLowerCase() ? index + 2 : 0)
    .filter(rowNumber => rowNumber);
  if (matchingRows.length !== 1) {
    throw new Error(matchingRows.length
      ? 'This code matches multiple records; ask an administrator to resolve the duplicates.'
      : 'This unit record no longer exists. Refresh and try again.');
  }
  return matchingRows[0];
}

function accountColumnIndex_(headers, name) {
  const index = headers.indexOf(name);
  if (index === -1) {
    throw new Error('Accounts sheet is missing the "' + name + '" column. Run "Set up dashboard sheets" first.');
  }
  return index;
}

function hashPassword_(password, salt) {
  const key = Utilities.newBlob(password).getBytes();
  const saltBytes = Utilities.newBlob(salt).getBytes().concat([0, 0, 0, 1]);
  let digest = Utilities.computeHmacSha256Signature(saltBytes, key);
  const derived = digest.slice();

  for (let iteration = 1; iteration < PASSWORD_HASH_ITERATIONS; iteration += 1) {
    digest = Utilities.computeHmacSha256Signature(digest, key);
    for (let byte = 0; byte < derived.length; byte += 1) {
      derived[byte] ^= digest[byte];
    }
  }

  return Utilities.base64Encode(derived);
}

function constantTimeEquals_(left, right) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

function hashKey_(value) {
  return Utilities.base64Encode(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value)
  ).replace(/[^a-zA-Z0-9]/g, '');
}

function normalizeUsername_(value) {
  const username = String(value || '').trim().toLowerCase();
  return username.length >= 3 && username.length <= 64 ? username : '';
}

function nextTechnicianColor_(sheet, headers) {
  const usernameColumn = headers.indexOf('Username');
  const colorColumn = headers.indexOf('Technician Color');
  if (usernameColumn === -1 || colorColumn === -1) {
    throw new Error('The Accounts sheet is missing the Username or Technician Color column. Run "Set up dashboard sheets" first.');
  }
  const used = new Set(sheet.getDataRange().getDisplayValues().slice(1)
    .map(row => String(row[colorColumn] || '').trim().toLowerCase())
    .filter(Boolean));
  return TECHNICIAN_COLORS.find(color => !used.has(color)) ||
    TECHNICIAN_COLORS[used.size % TECHNICIAN_COLORS.length];
}

function getServiceAccountContext_(token, spreadsheet) {
  const username = requireSession_(token);
  const workbook = spreadsheet || SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheet = workbook.getSheetByName(ACCOUNTS_SHEET);
  if (!sheet) throw new Error('Accounts are not set up yet. Contact the administrator.');
  const values = sheet.getDataRange().getDisplayValues();
  if (!values.length) throw new Error('The Accounts sheet has no header row.');
  const headers = values[0].map(value => String(value).trim());
  const usernameColumn = accountColumnIndex_(headers, 'Username');
  const nameColumn = accountColumnIndex_(headers, 'Name');
  const activeColumn = accountColumnIndex_(headers, 'Active');
  const roleColumn = accountColumnIndex_(headers, 'Role');
  const colorColumn = accountColumnIndex_(headers, 'Technician Color');
  const account = values.slice(1).find(row =>
    normalizeUsername_(row[usernameColumn]) === username &&
    String(row[activeColumn]).toLowerCase() === 'true'
  );
  if (!account) throw new Error('Your account is no longer active. Sign in again.');
  const technicians = values.slice(1).map(row => ({
    username: normalizeUsername_(row[usernameColumn]),
    name: String(row[nameColumn] || '').trim(),
    role: String(row[roleColumn] || 'User').trim(),
    active: String(row[activeColumn]).toLowerCase() === 'true',
    color: TECHNICIAN_COLORS.includes(String(row[colorColumn] || '').trim().toLowerCase())
      ? String(row[colorColumn]).trim().toLowerCase()
      : TECHNICIAN_COLORS[0],
  })).filter(technician =>
    technician.username &&
    technician.active &&
    technician.username !== WAREHOUSE_TECHNICIAN_USERNAME
  );
  return {
    username: username,
    name: String(account[nameColumn] || '').trim() || username,
    role: String(account[roleColumn] || 'User').trim().toLowerCase(),
    technicians: technicians,
  };
}

function getServices_(payload) {
  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  const context = getServiceAccountContext_(payload && payload.token, spreadsheet);
  const allServices = getCachedServices_(spreadsheet, false);
  const commissionRate = getCommissionRate_();

  const technicianByUsername = new Map(context.technicians.map(technician => [
    technician.username,
    technician,
  ]));
  const services = allServices
    .map(service => {
    const technicianUsername = service.technicianUsername;
    const technician = technicianByUsername.get(technicianUsername);
    const released = service.status.toLowerCase() === 'released';
    return {
      rowNumber: service.rowNumber,
      code: service.code,
      branch: service.branch,
      clientName: service.clientName,
      unit: service.unit,
      issue: service.issue,
      serviceDone: service.serviceDone,
      status: service.status,
      payment: service.payment,
      hasPayment: service.hasPayment,
      technician: technician ? technician.name : service.technicianFallback || technicianUsername,
      technicianUsername: technicianUsername,
      technicianColor: technician ? technician.color : TECHNICIAN_COLORS[0],
      commission: calculateServiceCommission_(service, commissionRate),
      commissionRequestId: service.commissionRequestId,
      commissionRequestStatus: service.commissionRequestStatus,
      commissionRequestedAt: service.commissionRequestedAt,
      commissionRequestedAmount: service.commissionRequestedAmount,
      commissionRequestedBy: service.commissionRequestedBy,
      commissionPayoutReleasedAt: service.commissionPayoutReleasedAt,
      commissionRequested: Boolean(service.commissionRequestId || service.commissionRequestStatus),
      commissionPayoutReleased: service.commissionRequestStatus.toLowerCase() === 'released',
      releasedAt: service.releasedAt,
      released: released,
      addedAt: service.addedAt,
    };
  });

  return {
    username: context.username,
    name: context.name,
    role: context.role,
    technicians: context.technicians,
    services: services,
    lastSync: new Date().toISOString(),
  };
}

function warmServicesCache_() {
  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  getCachedServices_(spreadsheet, true);
}

function invalidateServicesCache_() {
  CacheService.getScriptCache().removeAll([
    'motherbox-services-v6',
    'motherbox-services-v7',
    'motherbox-services-v8',
    'motherbox-services-v9',
  ]);
}

function getCachedServices_(spreadsheet, refresh) {
  const cache = CacheService.getScriptCache();
  const cacheKey = 'motherbox-services-v9';
  const cached = refresh ? null : cache.get(cacheKey);
  if (cached) return JSON.parse(decodeURIComponent(cached));

  const servicesSheet = spreadsheet.getSheetByName(SERVICES_SHEET);
  if (!servicesSheet) throw new Error('The Services sheet is missing. Run "Set up dashboard sheets" first.');
  ensureServiceHeaders_(servicesSheet);
  const data = servicesSheet.getDataRange().getValues();
  if (!data.length) throw new Error('The Services sheet has no header row.');
  const headers = data[0].map(value => String(value).trim());
  const column = name => {
    const index = headers.indexOf(name);
    if (index === -1) throw new Error('The Services sheet is missing the "' + name + '" column.');
    return index;
  };
  const database = spreadsheet.getSheetByName(DATABASE_SHEET);
  if (!database) throw new Error('The "Database" worksheet was not found.');
  const databaseValues = database.getDataRange().getValues();
  if (!databaseValues.length) throw new Error('The Database sheet has no header row.');
  const databaseHeaders = databaseValues[0].map(value => String(value).trim());
  const databaseCodeIndex = databaseHeaders.indexOf('Code');
  const databaseStatusIndex = databaseHeaders.indexOf('Status');
  const databaseReleasedAtIndex = databaseHeaders.indexOf('Released At');
  const databaseTransferredByIndex = databaseHeaders.indexOf('Transferred to Branch By');
  const databaseReleasedByIndex = databaseHeaders.indexOf('Released by');
  const databaseReadyDateIndex = databaseHeaders.indexOf('Date Left Technical');
  if (databaseCodeIndex === -1 || databaseStatusIndex === -1) {
    throw new Error('The Database sheet is missing the Code or Status column.');
  }

  const databaseStatuses = new Map();
  databaseValues.slice(1).forEach(row => {
    const code = String(row[databaseCodeIndex] || '').trim().toLowerCase();
    if (!code) return;
    const storedStatus = String(row[databaseStatusIndex] || '').trim();
    const isCustomerReleased = storedStatus === 'Released' ||
      databaseReleasedAtIndex !== -1 && Boolean(row[databaseReleasedAtIndex]);
    const status = isCustomerReleased ? 'Released' : storedStatus ||
      (databaseTransferredByIndex !== -1 && row[databaseTransferredByIndex] ||
        databaseReleasedByIndex !== -1 && row[databaseReleasedByIndex]
        ? 'At Branch'
        : databaseReadyDateIndex !== -1 && row[databaseReadyDateIndex]
          ? 'Ready for Release'
          : 'In Repair');
    const matches = databaseStatuses.get(code) || [];
    matches.push(status);
    databaseStatuses.set(code, matches);
  });

  const allServices = data.slice(1).map((row, index) => {
    const code = String(row[column('Code')] || '').trim();
    const matchingStatuses = databaseStatuses.get(code.toLowerCase()) || [];
    const savedStatus = String(row[column('Status')] || '').trim();
    const databaseStatus = matchingStatuses.length === 1 ? matchingStatuses[0] : '';
    const unitAtBranch = databaseStatus === 'At Branch';
    const savedReleased = !unitAtBranch && savedStatus.toLowerCase() === 'released';
    const status = savedReleased
      ? 'Released'
      : matchingStatuses.length > 1
        ? 'AMBIGUOUS DATABASE CODE'
        : unitAtBranch
          ? 'At Branch'
        : ['Pull Out', 'Pulled Out'].includes(databaseStatus)
          ? databaseStatus
          : databaseStatus === 'Released'
            ? 'Released'
            : databaseStatus || savedStatus;
    const addedAt = row[column('Added At')];
    const releasedAt = unitAtBranch ? '' : row[column('Released At')];
    const paymentValue = row[column('Payment')];
    return {
      rowNumber: index + 2,
      code: code,
      branch: String(row[column('Branch')] || ''),
      clientName: String(row[column('Client Name')] || ''),
      unit: String(row[column('Unit')] || ''),
      issue: String(row[column('Issue')] || ''),
      serviceDone: String(row[column('Service Done')] || ''),
      serviceStatus: savedStatus,
      status: status,
      payment: Number(paymentValue) || 0,
      hasPayment: paymentValue !== '' && paymentValue !== null,
      technicianUsername: normalizeUsername_(row[column('Technician Username')]),
      technicianFallback: String(row[column('Technician')] || ''),
      commissionRequestId: String(row[column('Commission Request ID')] || ''),
      commissionRequestStatus: String(row[column('Commission Request Status')] || '').trim(),
      commissionRequestedAt: row[column('Commission Requested At')] instanceof Date
        ? Utilities.formatDate(
          row[column('Commission Requested At')],
          spreadsheet.getSpreadsheetTimeZone(),
          'yyyy-MM-dd HH:mm'
        )
        : String(row[column('Commission Requested At')] || ''),
      commissionRequestedAmount: Number(row[column('Commission Requested Amount')]) || 0,
      commissionRequestedBy: String(row[column('Commission Requested By')] || ''),
      commissionPayoutReleasedAt: row[column('Commission Payout Released At')] instanceof Date
        ? Utilities.formatDate(
          row[column('Commission Payout Released At')],
          spreadsheet.getSpreadsheetTimeZone(),
          'yyyy-MM-dd HH:mm:ss'
        )
        : String(row[column('Commission Payout Released At')] || ''),
      releasedAt: releasedAt instanceof Date
        ? Utilities.formatDate(
          releasedAt,
          spreadsheet.getSpreadsheetTimeZone(),
          'yyyy-MM-dd HH:mm:ss'
        )
        : String(releasedAt || ''),
      addedAt: addedAt instanceof Date
        ? Utilities.formatDate(addedAt, spreadsheet.getSpreadsheetTimeZone(), 'yyyy-MM-dd HH:mm')
        : String(addedAt || ''),
    };
  }).filter(service => service.code && service.clientName);

  const serialized = encodeURIComponent(JSON.stringify(allServices));
  if (serialized.length <= 95000) cache.put(cacheKey, serialized, 360);
  return allServices;
}

function saveLinkedServiceReleaseTime_(spreadsheet, code, clientName, releasedAt) {
  const sheet = spreadsheet.getSheetByName(SERVICES_SHEET);
  if (!sheet) throw new Error('The Services sheet is missing. Run "Set up dashboard sheets" first.');
  const values = sheet.getDataRange().getValues();
  if (!values.length) throw new Error('The Services sheet has no header row.');
  const headers = values[0].map(value => String(value).trim());
  const column = name => {
    const index = headers.indexOf(name);
    if (index === -1) throw new Error('The Services sheet is missing the "' + name + '" column.');
    return index;
  };
  const codeIndex = column('Code');
  const clientIndex = column('Client Name');
  const statusIndex = column('Status');
  const releasedAtIndex = column('Released At');
  const normalizedCode = String(code || '').trim().toLowerCase();
  const normalizedClient = String(clientName || '').trim().toLowerCase();
  let updated = false;
  values.slice(1).forEach((row, index) => {
    if (String(row[codeIndex] || '').trim().toLowerCase() !== normalizedCode ||
        String(row[clientIndex] || '').trim().toLowerCase() !== normalizedClient) return;
    const rowNumber = index + 2;
    if (String(row[statusIndex] || '').trim() !== 'Released') {
      sheet.getRange(rowNumber, statusIndex + 1).setValue('Released');
      updated = true;
    }
    const previousReleasedAt = row[releasedAtIndex];
    if (!(previousReleasedAt instanceof Date) ||
        previousReleasedAt.getTime() !== releasedAt.getTime()) {
      sheet.getRange(rowNumber, releasedAtIndex + 1)
        .setValue(releasedAt)
        .setNumberFormat('yyyy-mm-dd hh:mm:ss');
      updated = true;
    }
  });
  if (updated) invalidateServicesCache_();
}

function requestCommissionPayout_(payload) {
  const rowNumbers = payload && payload.rowNumbers;
  const expectedCodes = payload && payload.expectedCodes;
  const expectedClients = payload && payload.expectedClients;
  if (!Array.isArray(rowNumbers) || rowNumbers.length < 1 || rowNumbers.length > 50) {
    throw new Error('Select between 1 and 50 released commissions to request.');
  }
  const uniqueRows = Array.from(new Set(rowNumbers.map(Number)));
  if (uniqueRows.length !== rowNumbers.length ||
      uniqueRows.some(rowNumber => !Number.isInteger(rowNumber) || rowNumber < 2)) {
    throw new Error('The selected commission list is invalid. Refresh and try again.');
  }
  if (expectedCodes !== undefined &&
      (!Array.isArray(expectedCodes) || expectedCodes.length !== uniqueRows.length ||
        expectedCodes.some(code => !String(code || '').trim()))) {
    throw new Error('The selected commission details are invalid. Refresh and try again.');
  }
  if (expectedClients !== undefined &&
      (!Array.isArray(expectedClients) || expectedClients.length !== uniqueRows.length)) {
    throw new Error('The selected client details are invalid. Refresh and try again.');
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another request is being processed. Please try again.');
  try {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const context = getServiceAccountContext_(payload && payload.token, spreadsheet);
    const sheet = spreadsheet.getSheetByName(SERVICES_SHEET);
    if (!sheet) throw new Error('The Services sheet is missing. Run "Set up dashboard sheets" first.');
    ensureServiceHeaders_(sheet);
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .getDisplayValues()[0].map(value => String(value).trim());
    const column = name => {
      const index = headers.indexOf(name);
      if (index === -1) {
        throw new Error('The Services sheet is missing the "' + name + '" column. Run sheet setup again.');
      }
      return index;
    };
    const requestIdIndex = column('Commission Request ID');
    const requestStatusIndex = column('Commission Request Status');
    const requestedAtIndex = column('Commission Requested At');
    const requestedAmountIndex = column('Commission Requested Amount');
    const requestedByIndex = column('Commission Requested By');
    const payoutReleasedAtIndex = column('Commission Payout Released At');
    if (requestStatusIndex !== requestIdIndex + 1 ||
        requestedAtIndex !== requestStatusIndex + 1 ||
        requestedAmountIndex !== requestedAtIndex + 1) {
      throw new Error('Commission request columns are out of order. Run sheet setup again.');
    }

    const services = getCachedServices_(spreadsheet, true);
    const commissionRate = getCommissionRate_();
    const selectedServices = uniqueRows.map((rowNumber, index) => {
      const service = services.find(item => item.rowNumber === rowNumber);
      const expectedCode = expectedCodes === undefined
        ? ''
        : String(expectedCodes[index] || '').trim().toLowerCase();
      const expectedClient = expectedClients === undefined
        ? ''
        : String(expectedClients[index] || '').trim().toLowerCase();
      let unavailableReason = '';
      if (!service) unavailableReason = 'the service row no longer exists';
      else if (expectedCode && service.code.toLowerCase() !== expectedCode) {
        unavailableReason = 'the service row changed after selection';
      } else if (expectedClient &&
          service.clientName.trim().toLowerCase() !== expectedClient) {
        unavailableReason = 'the selected client no longer matches this service row';
      } else if (context.role !== 'admin' && service.technicianUsername !== context.username) {
        unavailableReason = 'it is assigned to another technician';
      } else if (service.technicianUsername === WAREHOUSE_TECHNICIAN_USERNAME) {
        unavailableReason = 'warehouse services do not earn commissions';
      } else if (String(service.status || '').trim().toLowerCase() !== 'released') {
        unavailableReason = 'its Services row says "' +
          (service.serviceStatus || 'blank') + '" and its effective status is "' +
          service.status + '"';
      } else if (calculateServiceCommission_(service, commissionRate) <= 0) {
        unavailableReason = 'its recorded commission is zero';
      } else if (service.commissionRequestId || service.commissionRequestStatus) {
        unavailableReason = 'a payout request is already recorded';
      }
      if (unavailableReason) {
        const clientName = service && service.clientName || expectedClients && expectedClients[index];
        const serviceCode = service && service.code || expectedCodes && expectedCodes[index];
        const commissionLabel = clientName
          ? 'Commission for "' + clientName + '"'
          : 'Commission';
        const codeLabel = serviceCode ? ' (code ' + serviceCode + ')' : '';
        throw new Error(
          commissionLabel + codeLabel + ' is unavailable because ' + unavailableReason +
          '. Refresh the Services list and reselect.'
        );
      }
      return Object.assign({}, service, {
        commission: calculateServiceCommission_(service, commissionRate),
      });
    });

    const requestId = Utilities.getUuid();
    const requestedAt = new Date();
    selectedServices.forEach(service => {
      sheet.getRange(service.rowNumber, requestIdIndex + 1, 1, 3).setValues([[
        requestId,
        'Requested',
        requestedAt,
      ]]);
      sheet.getRange(service.rowNumber, requestedAtIndex + 1)
        .setNumberFormat('yyyy-mm-dd hh:mm:ss');
      sheet.getRange(service.rowNumber, requestedAmountIndex + 1)
        .setValue(service.commission)
        .setNumberFormat('#,##0.00');
      sheet.getRange(service.rowNumber, requestedByIndex + 1).setValue(context.name || context.username);
      sheet.getRange(service.rowNumber, payoutReleasedAtIndex + 1).clearContent();
    });
    const requestActivityItems = selectedServices.map(service => ({
      technicianUsername: service.technicianUsername,
      technicianName: service.technicianFallback,
      amount: service.commission,
    }));
    logActivity_(
      spreadsheet,
      context.username,
      'Commission payout requested',
      requestId,
      '',
      commissionPayoutActivityDetails_(requestActivityItems)
    );
    invalidateServicesCache_();
    return {
      requested: true,
      requestId: requestId,
      count: selectedServices.length,
      amount: selectedServices.reduce((total, service) => total + service.commission, 0),
      requestedAt: Utilities.formatDate(
        requestedAt,
        spreadsheet.getSpreadsheetTimeZone(),
        'yyyy-MM-dd HH:mm:ss'
      ),
      requestedBy: context.name || context.username,
      items: selectedServices.map(service => ({
        code: service.code,
        clientName: service.clientName,
        unit: service.unit,
        branch: service.branch,
        serviceDone: service.serviceDone,
        payment: service.payment,
        technicianUsername: service.technicianUsername,
        technician: service.technicianFallback,
        commission: service.commission,
        releasedAt: service.releasedAt,
      })),
    };
  } finally {
    lock.releaseLock();
  }
}

function releaseCommissionPayout_(payload) {
  const requestId = String(payload && payload.requestId || '').trim();
  if (!requestId || requestId.length > 100) {
    throw new Error('Choose a valid payout request to release.');
  }
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another request is being processed. Please try again.');
  try {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const context = getServiceAccountContext_(payload && payload.token, spreadsheet);
    if (context.role !== 'admin') {
      throw new Error('Only administrators can release commission payouts.');
    }
    const sheet = spreadsheet.getSheetByName(SERVICES_SHEET);
    if (!sheet) throw new Error('The Services sheet is missing. Run "Set up dashboard sheets" first.');
    ensureServiceHeaders_(sheet);
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .getDisplayValues()[0].map(value => String(value).trim());
    const column = name => {
      const index = headers.indexOf(name);
      if (index === -1) throw new Error('The Services sheet is missing the "' + name + '" column.');
      return index;
    };
    const requestIdIndex = column('Commission Request ID');
    const statusIndex = column('Commission Request Status');
    const amountIndex = column('Commission Requested Amount');
    const releasedAtIndex = column('Commission Payout Released At');
    const technicianIndex = column('Technician');
    const technicianUsernameIndex = column('Technician Username');
    const data = sheet.getDataRange().getValues();
    const matchingRows = data.slice(1).map((row, index) => ({
      rowNumber: index + 2,
      row: row,
    })).filter(item => String(item.row[requestIdIndex] || '').trim() === requestId);
    if (!matchingRows.length) throw new Error('Payout request not found. Refresh and try again.');

    const statuses = matchingRows.map(item =>
      String(item.row[statusIndex] || '').trim().toLowerCase()
    );
    if (statuses.every(status => status === 'released')) {
      return {
        released: false,
        alreadyReleased: true,
        requestId: requestId,
        count: matchingRows.length,
        amount: matchingRows.reduce((total, item) => total + (Number(item.row[amountIndex]) || 0), 0),
      };
    }
    if (statuses.some(status => status !== 'requested')) {
      throw new Error('This payout request has inconsistent statuses. Review the Services sheet before releasing it.');
    }

    const releasedAt = new Date();
    const amount = matchingRows.reduce((total, item) =>
      total + (Number(item.row[amountIndex]) || 0), 0
    );
    matchingRows.forEach(item => {
      sheet.getRange(item.rowNumber, statusIndex + 1).setValue('Released');
      sheet.getRange(item.rowNumber, releasedAtIndex + 1)
        .setValue(releasedAt)
        .setNumberFormat('yyyy-mm-dd hh:mm:ss');
    });
    const releaseActivityItems = matchingRows.map(item => ({
      technicianUsername: normalizeUsername_(item.row[technicianUsernameIndex]),
      technicianName: String(item.row[technicianIndex] || ''),
      amount: Number(item.row[amountIndex]) || 0,
    }));
    logActivity_(
      spreadsheet,
      context.username,
      'Commission payout released',
      requestId,
      '',
      commissionPayoutActivityDetails_(releaseActivityItems)
    );
    invalidateServicesCache_();
    return {
      released: true,
      requestId: requestId,
      count: matchingRows.length,
      amount: amount,
      releasedAt: Utilities.formatDate(
        releasedAt,
        spreadsheet.getSpreadsheetTimeZone(),
        'yyyy-MM-dd HH:mm:ss'
      ),
    };
  } finally {
    lock.releaseLock();
  }
}

function commissionPayoutActivityDetails_(items) {
  const technicianTotals = new Map();
  let total = 0;
  items.forEach(item => {
    const name = String(item.technicianName || item.technicianUsername || 'Unknown technician');
    const key = String(item.technicianUsername || name);
    const current = technicianTotals.get(key) || { name: name, amount: 0 };
    const amount = Number(item.amount) || 0;
    current.amount += amount;
    total += amount;
    technicianTotals.set(key, current);
  });
  const technicianSummary = Array.from(technicianTotals.values())
    .map(technician => technician.name + ': PHP ' + technician.amount.toFixed(2))
    .join('; ');
  return items.length + ' commission(s); by technician: ' + technicianSummary +
    '; request total: PHP ' + total.toFixed(2);
}

function ensureServiceHeaders_(sheet) {
  const lastColumn = Math.max(sheet.getLastColumn(), 1);
  const headers = sheet.getRange(1, 1, 1, lastColumn)
    .getDisplayValues()[0].map(value => String(value).trim());
  const missingHeaders = SERVICE_HEADERS.filter(header => !headers.includes(header));
  if (missingHeaders.length) {
    sheet.getRange(1, lastColumn + 1, 1, missingHeaders.length)
      .setValues([missingHeaders]);
  }
}

function calculateServiceCommission_(service, commissionRate) {
  if (!service ||
      String(service.status || '').trim().toLowerCase() !== 'released' ||
      service.technicianUsername === WAREHOUSE_TECHNICIAN_USERNAME) {
    return 0;
  }
  const payment = Number(service.payment);
  return calculatePaymentCommission_(payment, commissionRate);
}

function calculatePaymentCommission_(payment, commissionRate) {
  return Number.isFinite(payment)
    ? Math.round(payment * commissionRate) / 100
    : 0;
}

function getCommissionRate_() {
  const storedRate = PropertiesService.getScriptProperties()
    .getProperty(COMMISSION_RATE_PROPERTY);
  if (storedRate === null || storedRate === '') return DEFAULT_COMMISSION_RATE_PERCENT;
  const rate = Number(storedRate);
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
    throw new Error('The saved commission rate is invalid. Set it again in the standalone app.');
  }
  return rate;
}

function createService_(payload) {
  const token = payload && payload.token;
  const fields = payload && payload.fields;
  if (!fields || typeof fields !== 'object') throw new Error('Enter the service details before saving.');
  const clean = {};
  ['Code', 'Branch', 'Client Name', 'Unit', 'Issue', 'Service Done', 'Status'].forEach(header => {
    clean[header] = String(fields[header] || '').trim();
  });
  const requiredHeaders = ['Code', 'Branch', 'Client Name', 'Unit', 'Issue', 'Status'];
  const missing = requiredHeaders.find(header => !clean[header]);
  if (missing) throw new Error(missing + ' is required.');
  if (clean.Code.length > 100 || clean.Branch.length > 200 ||
      clean['Client Name'].length > 200 || clean.Unit.length > 200 ||
      clean.Issue.length > 2000 || clean['Service Done'].length > 5000) {
    throw new Error('One or more service details exceed the allowed length.');
  }
  if (clean.Status !== 'In Repair') {
    throw new Error('New services start In Repair. Record completion details when marking the service ready for release.');
  }
  const paymentText = String(fields.Payment == null ? '' : fields.Payment).trim();
  if (clean['Service Done'] || paymentText) {
    throw new Error('Service Done and Payment are recorded when the service is marked ready for release.');
  }
  const payment = paymentText ? Number(paymentText.replace(/,/g, '')) : null;
  if (paymentText && (!Number.isFinite(payment) || payment < 0 || payment > 1000000000)) {
    throw new Error('Enter a valid payment amount of 0 or more.');
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another service is being saved. Please try again.');
  try {
    const context = getServiceAccountContext_(token);
    const requestedTechnician = normalizeUsername_(payload.technicianUsername);
    const technicianUsername = context.role === 'admin' ? requestedTechnician : context.username;
    if (!technicianUsername) throw new Error('Choose an active technician.');
    const technician = context.technicians.find(item => item.username === technicianUsername);
    if (!technician) throw new Error('Choose an active technician account.');

    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const database = spreadsheet.getSheetByName(DATABASE_SHEET);
    if (!database) throw new Error('The "Database" worksheet was not found.');
    const databaseData = database.getDataRange().getDisplayValues();
    if (!databaseData.length) throw new Error('The Database sheet has no header row.');
    const databaseHeaders = databaseData[0].map(value => String(value).trim());
    const databaseCodeIndex = databaseHeaders.indexOf('Code');
    const databaseStatusIndex = databaseHeaders.indexOf('Status');
    if (databaseCodeIndex === -1 || databaseStatusIndex === -1) {
      throw new Error('The Database sheet is missing the Code or Status column.');
    }
    const matchingRows = databaseData.slice(1).filter(row =>
      String(row[databaseCodeIndex] || '').trim().toLowerCase() === clean.Code.toLowerCase()
    );
    if (matchingRows.length > 1) {
      throw new Error('This code matches multiple Database records. Ask an administrator to resolve the duplicates.');
    }
    if (matchingRows.length === 1) {
      const databaseReleasedAtIndex = databaseHeaders.indexOf('Released At');
      const databaseTransferredByIndex = databaseHeaders.indexOf('Transferred to Branch By');
      const databaseReleasedByIndex = databaseHeaders.indexOf('Released by');
      const databaseReadyDateIndex = databaseHeaders.indexOf('Date Left Technical');
      const storedStatus = String(matchingRows[0][databaseStatusIndex] || '').trim();
      const databaseStatus = storedStatus === 'Released' ||
        databaseReleasedAtIndex !== -1 && Boolean(matchingRows[0][databaseReleasedAtIndex])
        ? 'Released'
        : storedStatus ||
          (databaseTransferredByIndex !== -1 && matchingRows[0][databaseTransferredByIndex] ||
            databaseReleasedByIndex !== -1 && matchingRows[0][databaseReleasedByIndex]
            ? 'At Branch'
            : databaseReadyDateIndex !== -1 && matchingRows[0][databaseReadyDateIndex]
              ? 'Ready for Release'
              : 'In Repair');
      const serviceStatus = databaseStatus === 'Pulled Out'
        ? 'Pull Out'
        : databaseStatus === 'At Branch'
          ? 'Ready for Release'
          : databaseStatus;
      if (clean.Status !== serviceStatus) {
        throw new Error('This code is in the Database. Update its status in WorkStation first, then use that status here.');
      }
    }

    const sheet = spreadsheet.getSheetByName(SERVICES_SHEET);
    if (!sheet) throw new Error('The Services sheet is missing. Run "Set up dashboard sheets" first.');
    ensureServiceHeaders_(sheet);
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .getDisplayValues()[0].map(value => String(value).trim());
    const missingHeaders = SERVICE_HEADERS.filter(header => !headers.includes(header));
    if (missingHeaders.length) {
      throw new Error('The Services sheet is missing required columns: ' + missingHeaders.join(', '));
    }
    const values = {
      Code: clean.Code,
      Branch: clean.Branch,
      'Client Name': clean['Client Name'],
      Unit: clean.Unit,
      Issue: clean.Issue,
      'Service Done': clean['Service Done'],
      Status: clean.Status,
      Payment: payment === null ? '' : payment,
      Technician: technician.name,
      'Technician Username': technician.username,
      'Added At': new Date(),
    };
    sheet.appendRow(headers.map(header => values[header] === undefined ? '' : values[header]));
    const rowNumber = sheet.getLastRow();
    sheet.getRange(rowNumber, headers.indexOf('Payment') + 1).setNumberFormat('#,##0.00');
    sheet.getRange(rowNumber, headers.indexOf('Added At') + 1).setNumberFormat('yyyy-mm-dd hh:mm');
    logActivity_(
      spreadsheet,
      context.username,
      'Service recorded',
      clean.Code,
      clean['Client Name'],
      'Technician: ' + technician.name + '; status: In Repair'
    );
    invalidateServicesCache_();
    return { saved: true };
  } finally {
    lock.releaseLock();
  }
}

function updateService_(payload) {
  const rowNumber = Number(payload && payload.rowNumber);
  const code = String(payload && payload.code || '').trim();
  const technicianUsername = normalizeUsername_(payload && payload.technicianUsername);
  const previousTechnicianUsername = normalizeUsername_(
    payload && payload.previousTechnicianUsername
  );
  const fields = payload && payload.fields;
  if (!Number.isInteger(rowNumber) || rowNumber < 2 || !code || !technicianUsername) {
    throw new Error('Refresh the service list and try again.');
  }
  if (!fields || typeof fields !== 'object') {
    throw new Error('Enter the corrected service details before saving.');
  }

  const editableFields = ['Branch', 'Client Name', 'Unit', 'Issue', 'Service Done'];
  const clean = {};
  editableFields.forEach(header => {
    clean[header] = String(fields[header] || '').trim();
  });
  const requiredFields = ['Branch', 'Client Name', 'Unit', 'Issue'];
  const missing = requiredFields.find(header => !clean[header]);
  if (missing) throw new Error(missing + ' is required.');
  if (clean.Branch.length > 200 || clean['Client Name'].length > 200 ||
      clean.Unit.length > 200 || clean.Issue.length > 2000 ||
      clean['Service Done'].length > 5000) {
    throw new Error('One or more service details exceed the allowed length.');
  }
  const paymentText = String(fields.Payment == null ? '' : fields.Payment).trim();
  const payment = paymentText ? Number(paymentText.replace(/,/g, '')) : null;
  if (paymentText && (!Number.isFinite(payment) || payment < 0 || payment > 1000000000)) {
    throw new Error('Enter a valid payment amount of 0 or more.');
  }
  clean.Payment = payment;

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another service is being updated. Please try again.');
  try {
    const context = getServiceAccountContext_(payload && payload.token);
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sheet = spreadsheet.getSheetByName(SERVICES_SHEET);
    if (!sheet) throw new Error('The Services sheet is missing. Run "Set up dashboard sheets" first.');
    ensureServiceHeaders_(sheet);
    if (rowNumber > sheet.getLastRow()) {
      throw new Error('This service record changed. Refresh and try again.');
    }
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .getDisplayValues()[0].map(value => String(value).trim());
    const column = name => {
      const index = headers.indexOf(name);
      if (index === -1) throw new Error('The Services sheet is missing the "' + name + '" column.');
      return index;
    };
    const codeIndex = column('Code');
    const technicianIndex = column('Technician Username');
    const row = sheet.getRange(rowNumber, 1, 1, headers.length).getValues()[0];
    if (String(row[codeIndex] || '').trim().toLowerCase() !== code.toLowerCase() ||
        normalizeUsername_(row[technicianIndex]) !== previousTechnicianUsername) {
      throw new Error('This service record changed. Refresh and try again.');
    }
    if (String(row[column('Commission Request ID')] || '').trim() ||
        String(row[column('Commission Request Status')] || '').trim()) {
      throw new Error('This service has a payout request and cannot be corrected.');
    }
    const currentTechnicianUsername = normalizeUsername_(row[technicianIndex]);
    if (context.role !== 'admin' && context.username !== currentTechnicianUsername) {
      throw new Error('You can only correct your own service records.');
    }
    if (context.role !== 'admin' && technicianUsername !== currentTechnicianUsername) {
      throw new Error('Only administrators can change the assigned technician.');
    }
    const currentStatus = String(row[column('Status')] || '').trim();
    if (currentStatus !== 'In Repair' && (!clean['Service Done'] || payment === null)) {
      throw new Error('Service Done and Payment are required for services ready for release.');
    }

    let nextTechnicianName = String(row[column('Technician')] || '');
    if (technicianUsername !== currentTechnicianUsername) {
      const assignedTechnician = context.technicians.find(technician =>
        technician.username === technicianUsername
      );
      if (!assignedTechnician) throw new Error('Choose an active technician account.');
      nextTechnicianName = assignedTechnician.name;
    }

    const changedHeaders = editableFields.concat(payment === null ? [] : ['Payment']);
    const changes = changedHeaders.reduce((result, header) => {
      const index = column(header);
      const previous = row[index];
      const next = clean[header];
      const same = header === 'Payment'
        ? Number(previous) === next
        : String(previous || '').trim() === next;
      if (!same) {
        result.push({
          header: header,
          index: index,
          previous: previous,
          next: next,
        });
      }
      return result;
    }, []);
    if (technicianUsername !== currentTechnicianUsername) {
      changes.push({
        header: 'Technician',
        index: column('Technician'),
        previous: row[column('Technician')],
        next: nextTechnicianName,
      });
      changes.push({
        header: 'Technician Username',
        index: technicianIndex,
        previous: row[technicianIndex],
        next: technicianUsername,
      });
    }
    if (!changes.length) return { updated: true, unchanged: true, code: code };

    changes.forEach(change => {
      sheet.getRange(rowNumber, change.index + 1).setValue(change.next);
    });
    const paymentIndex = headers.indexOf('Payment');
    sheet.getRange(rowNumber, paymentIndex + 1).setNumberFormat('#,##0.00');
    const clientName = clean['Client Name'];
    const details = changes.map(change =>
      change.header + ': ' + JSON.stringify(change.previous) + ' -> ' +
      JSON.stringify(change.next)
    ).join('; ');
    logActivity_(
      spreadsheet,
      context.username,
      'Service corrected',
      code,
      clientName,
      details
    );
    invalidateServicesCache_();
    return { updated: true, code: code };
  } finally {
    lock.releaseLock();
  }
}

function readyService_(payload) {
  const rowNumber = Number(payload && payload.rowNumber);
  const code = String(payload && payload.code || '').trim();
  const technicianUsername = normalizeUsername_(payload && payload.technicianUsername);
  const fields = payload && payload.fields;
  if (!Number.isInteger(rowNumber) || rowNumber < 2 || !code || !technicianUsername) {
    throw new Error('Refresh the service list and try again.');
  }
  if (!fields || typeof fields !== 'object') {
    throw new Error('Enter Service Done and Payment before marking this service ready.');
  }
  const serviceDone = String(fields['Service Done'] || '').trim();
  if (!serviceDone || serviceDone.length > 5000) {
    throw new Error('Enter Service Done with 1 to 5000 characters.');
  }
  const paymentText = String(fields.Payment == null ? '' : fields.Payment).trim();
  const payment = Number(paymentText.replace(/,/g, ''));
  if (!paymentText || !Number.isFinite(payment) || payment < 0 || payment > 1000000000) {
    throw new Error('Enter a valid payment amount of 0 or more.');
  }
  if (technicianUsername === WAREHOUSE_TECHNICIAN_USERNAME) {
    throw new Error('Warehouse service records cannot be marked Ready for Release.');
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another service is being updated. Please try again.');
  try {
    const context = getServiceAccountContext_(payload && payload.token);
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const servicesSheet = spreadsheet.getSheetByName(SERVICES_SHEET);
    if (!servicesSheet) {
      throw new Error('The Services sheet is missing. Run "Set up dashboard sheets" first.');
    }
    if (rowNumber > servicesSheet.getLastRow()) {
      throw new Error('This service record changed. Refresh and try again.');
    }
    const serviceHeaders = servicesSheet.getRange(1, 1, 1, servicesSheet.getLastColumn())
      .getDisplayValues()[0].map(value => String(value).trim());
    const serviceColumn = name => {
      const index = serviceHeaders.indexOf(name);
      if (index === -1) {
        throw new Error('The Services sheet is missing the "' + name + '" column.');
      }
      return index;
    };
    const serviceRow = servicesSheet.getRange(rowNumber, 1, 1, serviceHeaders.length)
      .getValues()[0];
    const serviceCodeIndex = serviceColumn('Code');
    const serviceTechnicianIndex = serviceColumn('Technician Username');
    const statusIndex = serviceColumn('Status');
    if (String(serviceRow[serviceCodeIndex] || '').trim().toLowerCase() !== code.toLowerCase() ||
        normalizeUsername_(serviceRow[serviceTechnicianIndex]) !== technicianUsername) {
      throw new Error('This service record changed. Refresh and try again.');
    }
    const currentTechnicianUsername = normalizeUsername_(serviceRow[serviceTechnicianIndex]);
    if (context.role !== 'admin' && context.username !== currentTechnicianUsername) {
      throw new Error('You can only change the status of your own service records.');
    }

    const database = spreadsheet.getSheetByName(DATABASE_SHEET);
    if (!database) throw new Error('The "Database" worksheet was not found.');
    const databaseValues = database.getDataRange().getDisplayValues();
    if (!databaseValues.length) throw new Error('The Database sheet has no header row.');
    const databaseHeaders = databaseValues[0].map(value => String(value).trim());
    const databaseCodeIndex = databaseHeaders.indexOf('Code');
    const databaseStatusIndex = databaseHeaders.indexOf('Status');
    if (databaseCodeIndex === -1 || databaseStatusIndex === -1) {
      throw new Error('The Database sheet is missing the Code or Status column.');
    }
    const databaseMatches = databaseValues.slice(1).reduce((matches, row, index) => {
      if (String(row[databaseCodeIndex] || '').trim().toLowerCase() === code.toLowerCase()) {
        matches.push({ row: row, rowNumber: index + 2 });
      }
      return matches;
    }, []);
    if (databaseMatches.length > 1) {
      throw new Error('This code matches multiple Database records. Ask an administrator to resolve the duplicates.');
    }

    const savedStatus = String(serviceRow[statusIndex] || '').trim();
    let currentStatus = savedStatus;
    let databaseMatch = null;
    if (databaseMatches.length === 1) {
      databaseMatch = databaseMatches[0];
      const releasedAtIndex = databaseHeaders.indexOf('Released At');
      const transferredByIndex = databaseHeaders.indexOf('Transferred to Branch By');
      const releasedByIndex = databaseHeaders.indexOf('Released by');
      const readyDateIndex = databaseHeaders.indexOf('Date Left Technical');
      const storedStatus = String(databaseMatch.row[databaseStatusIndex] || '').trim();
      const databaseStatus = storedStatus === 'Released' ||
        releasedAtIndex !== -1 && Boolean(databaseMatch.row[releasedAtIndex])
        ? 'Released'
        : storedStatus ||
          (transferredByIndex !== -1 && databaseMatch.row[transferredByIndex] ||
            releasedByIndex !== -1 && databaseMatch.row[releasedByIndex]
            ? 'At Branch'
            : readyDateIndex !== -1 && databaseMatch.row[readyDateIndex]
              ? 'Ready for Release'
              : 'In Repair');
      currentStatus = ['Pull Out', 'Pulled Out'].includes(databaseStatus)
        ? databaseStatus
        : databaseStatus === 'Released' || savedStatus === 'Released'
          ? 'Released'
          : databaseStatus || savedStatus;
    }

    const databaseReadyDateIndex = databaseHeaders.indexOf('Date Left Technical');
    const databasePreviousStatusIndex = databaseHeaders.indexOf('Previous Status');
    if (databaseMatch && currentStatus === 'In Repair' &&
        (databaseReadyDateIndex === -1 || databasePreviousStatusIndex === -1)) {
      throw new Error('The Database sheet is missing the Date Left Technical or Previous Status column.');
    }

    if (!['In Repair', 'Ready for Release'].includes(currentStatus)) {
      throw new Error('Only services In Repair can be marked Ready for Release.');
    }

    const serviceDoneIndex = serviceColumn('Service Done');
    const paymentIndex = serviceColumn('Payment');
    servicesSheet.getRange(rowNumber, serviceDoneIndex + 1).setValue(serviceDone);
    servicesSheet.getRange(rowNumber, paymentIndex + 1)
      .setValue(payment)
      .setNumberFormat('#,##0.00');
    logActivity_(
      spreadsheet,
      context.username,
      'Service completion recorded',
      code,
      String(serviceRow[serviceColumn('Client Name')] || ''),
      'Service Done: ' + serviceDone + '; Payment: ' + payment
    );

    if (databaseMatch && currentStatus === 'In Repair') {
      setUnitStatus_(
        database,
        databaseMatch.rowNumber,
        databaseStatusIndex,
        databasePreviousStatusIndex,
        'Ready for Release',
        context.username
      );
    }

    if (savedStatus !== 'Ready for Release') {
      servicesSheet.getRange(rowNumber, statusIndex + 1).setValue('Ready for Release');
    }
    if (currentStatus !== 'Ready for Release' || savedStatus !== 'Ready for Release') {
      const activityDetails = currentStatus === 'Ready for Release'
        ? 'Service status synchronized to Ready for Release'
        : currentStatus + ' → Ready for Release';
      logActivity_(
        spreadsheet,
        context.username,
        'Service status changed',
        code,
        String(serviceRow[serviceColumn('Client Name')] || ''),
        activityDetails
      );
    }
    invalidateServicesCache_();
    return { ready: true, code: code, unchanged: currentStatus === 'Ready for Release' };
  } finally {
    lock.releaseLock();
  }
}

function releaseService_(payload) {
  const rowNumber = Number(payload && payload.rowNumber);
  const code = String(payload && payload.code || '').trim();
  const technicianUsername = normalizeUsername_(payload && payload.technicianUsername);
  if (!Number.isInteger(rowNumber) || rowNumber < 2 || !code || !technicianUsername) {
    throw new Error('Refresh the service list and try again.');
  }
  if (technicianUsername === WAREHOUSE_TECHNICIAN_USERNAME) {
    throw new Error('Warehouse service records do not receive commissions.');
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Another service is being updated. Please try again.');
  try {
    const context = getServiceAccountContext_(payload && payload.token);

    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sheet = spreadsheet.getSheetByName(SERVICES_SHEET);
    if (!sheet) throw new Error('The Services sheet is missing. Run "Set up dashboard sheets" first.');
    if (rowNumber > sheet.getLastRow()) throw new Error('This service record changed. Refresh and try again.');
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .getDisplayValues()[0].map(value => String(value).trim());
    const column = name => {
      const index = headers.indexOf(name);
      if (index === -1) throw new Error('The Services sheet is missing the "' + name + '" column.');
      return index;
    };
    const row = sheet.getRange(rowNumber, 1, 1, headers.length).getDisplayValues()[0];
    if (String(row[column('Code')] || '').trim().toLowerCase() !== code.toLowerCase() ||
        normalizeUsername_(row[column('Technician Username')]) !== technicianUsername) {
      throw new Error('This service record changed. Refresh and try again.');
    }
    const status = String(row[column('Status')] || '').trim();

    const database = spreadsheet.getSheetByName(DATABASE_SHEET);
    if (!database) throw new Error('The "Database" worksheet was not found.');
    const databaseValues = database.getDataRange().getDisplayValues();
    if (!databaseValues.length) throw new Error('The Database sheet has no header row.');
    const databaseHeaders = databaseValues[0].map(value => String(value).trim());
    const codeIndex = databaseHeaders.indexOf('Code');
    const statusIndex = databaseHeaders.indexOf('Status');
    if (codeIndex === -1 || statusIndex === -1) {
      throw new Error('The Database sheet is missing the Code or Status column.');
    }
    const matches = databaseValues.slice(1).filter(databaseRow =>
      String(databaseRow[codeIndex] || '').trim().toLowerCase() === code.toLowerCase()
    );
    if (matches.length > 1) {
      throw new Error('This code matches multiple Database records. Ask an administrator to resolve the duplicates.');
    }
    let effectiveStatus = status;
    if (matches.length === 1) {
      const releasedAtIndex = databaseHeaders.indexOf('Released At');
      const transferredByIndex = databaseHeaders.indexOf('Transferred to Branch By');
      const releasedByIndex = databaseHeaders.indexOf('Released by');
      const readyDateIndex = databaseHeaders.indexOf('Date Left Technical');
      const storedStatus = String(matches[0][statusIndex] || '').trim();
      const databaseStatus = storedStatus === 'Released' ||
        releasedAtIndex !== -1 && Boolean(matches[0][releasedAtIndex])
        ? 'Released'
        : storedStatus ||
          (transferredByIndex !== -1 && matches[0][transferredByIndex] ||
            releasedByIndex !== -1 && matches[0][releasedByIndex]
            ? 'At Branch'
            : readyDateIndex !== -1 && matches[0][readyDateIndex]
              ? 'Ready for Release'
              : 'In Repair');
      effectiveStatus = ['Pull Out', 'Pulled Out'].includes(databaseStatus)
        ? databaseStatus
        : databaseStatus === 'Released' || status === 'Released'
          ? 'Released'
          : databaseStatus || status;
    }
    if (effectiveStatus === 'Released') {
      return { released: true, alreadyReleased: true, code: code };
    }
    if (effectiveStatus === 'At Branch') {
      throw new Error('Release the unit to the customer in WorkStation first.');
    }
    if (['Pull Out', 'Pulled Out'].includes(effectiveStatus)) {
      throw new Error('A pulled-out unit cannot be marked released for commission.');
    }
    if (effectiveStatus !== 'Ready for Release') {
      throw new Error('Only services marked Ready for Release can be released.');
    }

    const clientName = String(row[column('Client Name')] || '');
    const serviceDone = String(row[column('Service Done')] || '').trim();
    if (!serviceDone) {
      throw new Error('Record Service Done before releasing this service.');
    }
    const paymentValue = sheet.getRange(rowNumber, column('Payment') + 1).getValue();
    if (paymentValue === '' || paymentValue === null) {
      throw new Error('Record Payment before releasing this service.');
    }
    const payment = typeof paymentValue === 'number'
      ? paymentValue
      : Number(String(paymentValue || '').replace(/,/g, ''));
    if (!Number.isFinite(payment) || payment < 0) {
      throw new Error('The service payment is invalid. Correct it in Services and try again.');
    }
    const commissionRate = getCommissionRate_();
    const releasedAt = new Date();
    sheet.getRange(rowNumber, column('Status') + 1).setValue('Released');
    sheet.getRange(rowNumber, column('Released At') + 1)
      .setValue(releasedAt)
      .setNumberFormat('yyyy-mm-dd hh:mm:ss');
    logActivity_(
      spreadsheet,
      context.username,
      'Service released',
      code,
      clientName,
      'Technician: ' + String(row[column('Technician')] || technicianUsername) +
        '; commission credited: ' + calculatePaymentCommission_(payment, commissionRate)
    );
    invalidateServicesCache_();
    return { released: true, code: code };
  } finally {
    lock.releaseLock();
  }
}
