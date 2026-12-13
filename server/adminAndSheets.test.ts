import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSession,
  deleteSession,
  getSession,
  hashPassword,
  verifyPassword,
} from './cryptoAuth';
import {
  buildSpreadsheetRows,
  getSheetsConfigStatus,
  REQUIRED_TABS,
  syncAllToGoogleSheets,
} from './sheetsSync';

test('cryptoAuth creates, verifies, and revokes admin sessions cleanly', () => {
  const hash = hashPassword('1234');
  assert.equal(verifyPassword('1234', hash), true);
  assert.equal(verifyPassword('wrong', hash), false);

  const session = createSession({
    userId: 'admin01',
    roleType: 'admin',
    usernameOrEmail: 'admin01',
    deviceFingerprint: 'web',
    deviceLabel: 'Browser',
  });

  const decoded = getSession(session.token);
  assert.ok(decoded);
  assert.equal(decoded.userId, 'admin01');
  assert.equal(decoded.roleType, 'admin');

  deleteSession(session.token);
  assert.equal(getSession(session.token), null);
});

test('sheetsSync builds all 8 spreadsheet tabs and defaults to 1d5FfXmBj9c9aeH9d8FRK9mejbyQ8cyy-jEZ0aSLQht8', async () => {
  const defaultStatus = getSheetsConfigStatus({
    linkedOwnerEmail: 'mrs68itsarapong.kee@kmpht.ac.th',
  });
  assert.equal(defaultStatus.spreadsheetId, '1d5FfXmBj9c9aeH9d8FRK9mejbyQ8cyy-jEZ0aSLQht8');

  const status = getSheetsConfigStatus({
    spreadsheetId: '1d5FfXmBj9c9aeH9d8FRK9mejbyQ8cyy-jEZ0aSLQht8',
    linkedOwnerEmail: 'mrs68itsarapong.kee@kmpht.ac.th',
  });
  assert.equal(status.spreadsheetId, '1d5FfXmBj9c9aeH9d8FRK9mejbyQ8cyy-jEZ0aSLQht8');
  assert.deepEqual(status.tabs, [...REQUIRED_TABS]);
  assert.equal(REQUIRED_TABS.length, 8);

  const rows = buildSpreadsheetRows({
    members: [],
    requests: [],
    satisfaction: [],
    activityLogs: [],
    lineLogs: [],
    admins: [],
    securityAlerts: [],
  });
  for (const tab of REQUIRED_TABS) {
    assert.ok(Array.isArray(rows[tab]));
    if (tab === 'SummaryOverview') {
      assert.ok(rows[tab].length > 1);
    } else {
      assert.equal(rows[tab].length, 1); // Header row present
    }
  }

  const offlineResult = await syncAllToGoogleSheets({
    members: [],
    requests: [],
    satisfaction: [],
    activityLogs: [],
    lineLogs: [],
    admins: [],
    securityAlerts: [],
  });
  assert.equal(offlineResult.spreadsheetId, '1d5FfXmBj9c9aeH9d8FRK9mejbyQ8cyy-jEZ0aSLQht8');
  assert.equal(offlineResult.mode, 'offline_queued');
  assert.equal(offlineResult.success, false);
});
