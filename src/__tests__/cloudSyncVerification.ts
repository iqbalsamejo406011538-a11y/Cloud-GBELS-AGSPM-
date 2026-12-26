import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ADMIN_FULL_PERMISSIONS,
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_TEACHER_PERMISSIONS,
  DEFAULT_TEACHER_SLOT_PRESETS,
  getRoleDisplayLabel,
  isAdminRole,
  isTeacherRole,
  resolveEffectivePermissions,
} from '../lib/cloudRbac';
import { clampStr, stripUndefinedDeep, toFirestoreSafeId } from '../lib/cloudMedia';

import {
  buildAuthoritativeOverwriteDocPayload,
  buildLegacyDocRepairPayload,
  hasLegacyDocAnomalies,
} from '../lib/firestoreSync';

function runAllChecks() {
  console.log('Running GBELS SMS Cloud Sync, RBAC & Security Rules Verification...');

  // 1. Verify Bootstrapped Admin & Role Helpers
  assert.equal(BOOTSTRAPPED_ADMIN_EMAIL, 'iqbalahmedsamejo2540@gmail.com');
  assert.equal(isAdminRole('admin'), true);
  assert.equal(isAdminRole('teacher_1'), false);
  assert.equal(isAdminRole('teacher_2'), false);
  assert.equal(isAdminRole('teacher_3'), false);

  assert.equal(isTeacherRole('teacher_1'), true);
  assert.equal(isTeacherRole('teacher_2'), true);
  assert.equal(isTeacherRole('teacher_3'), true);
  assert.equal(isTeacherRole('teacher'), true);
  assert.equal(isTeacherRole('admin'), false);

  assert.equal(getRoleDisplayLabel('admin'), 'Admin (School Head / Principal)');
  assert.equal(getRoleDisplayLabel('teacher_1'), 'Teacher 1');
  assert.equal(getRoleDisplayLabel('teacher_2'), 'Teacher 2');
  assert.equal(getRoleDisplayLabel('teacher_3'), 'Teacher 3');

  // 2. Verify Three Teacher Slot Presets Exist
  assert.equal(DEFAULT_TEACHER_SLOT_PRESETS.length, 3);
  assert.deepEqual(
    DEFAULT_TEACHER_SLOT_PRESETS.map((s) => s.role),
    ['teacher_1', 'teacher_2', 'teacher_3']
  );

  // 3. Verify RBAC Permission Isolation (Admin vs Teacher 1/2/3 vs Explicit Grant)
  const adminPerms = resolveEffectivePermissions('admin', { canDeleteRecords: false });
  assert.deepEqual(adminPerms, ADMIN_FULL_PERMISSIONS);

  const teacher1Default = resolveEffectivePermissions('teacher_1');
  assert.deepEqual(teacher1Default, DEFAULT_TEACHER_PERMISSIONS);
  assert.equal(teacher1Default.canDeleteRecords, false);
  assert.equal(teacher1Default.canEditSettings, false);
  assert.equal(teacher1Default.canGenerateCertificates, false);
  assert.equal(teacher1Default.canUploadArchive, false);
  assert.equal(teacher1Default.canMarkAttendance, true);
  assert.equal(teacher1Default.canEnterMarks, true);

  const teacher2Custom = resolveEffectivePermissions('teacher_2', {
    canGenerateCertificates: true,
    canUploadArchive: true,
  });
  assert.equal(teacher2Custom.canGenerateCertificates, true);
  assert.equal(teacher2Custom.canUploadArchive, true);
  assert.equal(teacher2Custom.canDeleteRecords, false);
  assert.equal(teacher2Custom.canEditSettings, false);

  // 4. Verify Firestore-safe ID & Payload Normalization (No Duplicates / No Undefined)
  const idA = toFirestoreSafeId('GR/2026-001#A');
  const idB = toFirestoreSafeId('GR/2026-001#A');
  assert.equal(idA, idB, 'Deterministic IDs prevent duplicates across devices');
  assert.match(idA, /^[a-zA-Z0-9_-]{1,128}$/);

  const longId = toFirestoreSafeId('x'.repeat(200));
  assert.ok(longId.length <= 128);
  assert.match(longId, /^[a-zA-Z0-9_-]{1,128}$/);

  const cleaned = stripUndefinedDeep({
    name: 'Ali',
    missing: undefined,
    badNum: Number.NaN,
    nested: { a: 1, b: undefined, arr: [1, undefined, 2] },
  });
  assert.deepEqual(cleaned, {
    name: 'Ali',
    badNum: 0,
    nested: { a: 1, arr: [1, 2] },
  });
  assert.equal(clampStr('abcdef', 3), 'abc');

  // 5. Verify Legacy Document Anomaly Detection & Self-Healing Repair Payload
  const DELETE_MARKER = '__DELETE__';
  const TIME_MARKER = '__SERVER_TIME__';
  const fakeTimestamp = { seconds: 1790233357, nanoseconds: 0, toMillis: () => 1790233357000 };
  const cleanStudentPayload = {
    id: 'std-1790233357103',
    grNo: '1045',
    rollNo: 12,
    name: 'Muhammad Ali',
    fatherName: 'Ahmed Khan',
    currentClass: 'Class 5',
    section: 'A',
    status: 'Active',
    updatedByUid: 'admin-uid-1',
  };

  assert.equal(
    hasLegacyDocAnomalies('std-1790233357103', cleanStudentPayload, {
      ...cleanStudentPayload,
      createdAt: fakeTimestamp,
      updatedAt: fakeTimestamp,
    }),
    false
  );

  const legacyExistingDoc = {
    id: 'std-1790233357103',
    grNo: '1045',
    rollNo: 12,
    name: 'Muhammad Ali',
    fatherName: 'Ahmed Khan',
    currentClass: 'Class 5',
    section: 'A',
    status: 'Active',
    motherName: null,
    photoUrl: null,
    legacyExtraField: 'old_schema',
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: fakeTimestamp,
  };
  assert.equal(hasLegacyDocAnomalies('std-1790233357103', cleanStudentPayload, legacyExistingDoc), true);

  const repair1 = buildLegacyDocRepairPayload(
    'std-1790233357103',
    cleanStudentPayload,
    legacyExistingDoc,
    { deleteSentinel: DELETE_MARKER, timestampSentinel: TIME_MARKER }
  );
  assert.equal('id' in repair1, false, 'Valid existing id should stay untouched');
  assert.equal(repair1.createdAt, TIME_MARKER, 'Non-timestamp createdAt should be repaired');
  assert.equal(repair1.motherName, DELETE_MARKER, 'Null optional field should be deleted');
  assert.equal(repair1.photoUrl, DELETE_MARKER, 'Null optional field should be deleted');
  assert.equal(repair1.legacyExtraField, DELETE_MARKER, 'Unknown legacy key should be deleted');
  assert.equal(repair1.updatedAt, TIME_MARKER);

  const validExistingWithExtra = {
    ...cleanStudentPayload,
    createdByUid: 'old-uid',
    createdAt: fakeTimestamp,
    updatedAt: fakeTimestamp,
  };
  const repair2 = buildLegacyDocRepairPayload(
    'std-1790233357103',
    cleanStudentPayload,
    validExistingWithExtra,
    { deleteSentinel: DELETE_MARKER, timestampSentinel: TIME_MARKER }
  );
  assert.equal('createdAt' in repair2, false, 'Valid Timestamp createdAt must remain immutable');
  assert.equal(repair2.createdByUid, DELETE_MARKER, 'Extra non-schema key should be cleaned');

  // 5b. Verify Authoritative Full-Doc Overwrite Recovery (dotted keys, null fields, compacted media preservation)
  const legacyDottedDoc = {
    ...cleanStudentPayload,
    'father.name': 'Legacy Dotted Key',
    photoUrl: 'data:image/jpeg;base64,VALID_SERVER_PHOTO',
    parentCnicUrl: null,
    createdAt: fakeTimestamp,
    updatedAt: fakeTimestamp,
  };
  const overwritePreserved = buildAuthoritativeOverwriteDocPayload(
    'std-1790233357103',
    cleanStudentPayload,
    legacyDottedDoc,
    { timestampSentinel: TIME_MARKER, preserveIfMissingKeys: ['photoUrl'] }
  );
  assert.equal('father.name' in overwritePreserved, false, 'Dotted legacy keys must be removed cleanly');
  assert.equal('parentCnicUrl' in overwritePreserved, false, 'Null legacy fields must be removed cleanly');
  assert.equal(overwritePreserved.createdAt, fakeTimestamp, 'Valid Timestamp createdAt must be preserved on overwrite');
  assert.equal(overwritePreserved.photoUrl, 'data:image/jpeg;base64,VALID_SERVER_PHOTO', 'Compacted local photo must not wipe valid cloud photo');
  assert.equal(overwritePreserved.updatedAt, TIME_MARKER);

  const overwriteBadCreatedAt = buildAuthoritativeOverwriteDocPayload(
    'std-1790233357103',
    cleanStudentPayload,
    { ...cleanStudentPayload, createdAt: '2026-12-20T00:00:00.000Z' },
    { timestampSentinel: TIME_MARKER }
  );
  assert.equal(overwriteBadCreatedAt.createdAt, TIME_MARKER, 'Non-timestamp createdAt must be repaired on overwrite');
  assert.equal(overwriteBadCreatedAt.id, 'std-1790233357103');

  // 6. Audit firebase-applet-config.json & firestore.rules Security Postures
  const rootDir = path.resolve(process.cwd());
  const configJson = JSON.parse(
    fs.readFileSync(path.join(rootDir, 'firebase-applet-config.json'), 'utf8')
  );
  assert.ok(configJson.firestoreDatabaseId && configJson.firestoreDatabaseId.length > 0);
  assert.equal(configJson.projectId, 'directed-blueprint-wlcf1');

  const rules = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
  assert.equal(rules.includes('allow read: if true'), false);
  assert.equal(rules.includes('allow write: if true'), false);
  assert.ok(rules.includes('match /{document=**}'));
  assert.ok(rules.includes('allow read, write: if false;'));
  assert.ok(rules.includes('hasVerifiedEmail()'));
  assert.ok(rules.includes("['teacher_1', 'teacher_2', 'teacher_3', 'teacher']"));
  assert.ok(rules.includes('mcq_marksheet'));
  assert.ok(rules.includes('exam_slips'));
  assert.ok(rules.includes('grand_test_subjects'));
  assert.ok(rules.includes('preservesOrRepairsId('));
  assert.ok(rules.includes('preservesOrRepairsCreatedAt()'));
  assert.ok(rules.includes('allowedUpdateDiff('));

  console.log('ALL CLOUD SYNC, RBAC & SECURITY RULES VERIFICATIONS PASSED!');
}

runAllChecks();
