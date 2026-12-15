import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesText = fs.readFileSync(rulesPath, 'utf-8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf-8'));

test('firestore.rules enforces default-deny safety net and rules_version 2', () => {
  assert.match(rulesText, /rules_version = '2';/);
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('firestore.rules covers every collection declared in firebase-blueprint.json', () => {
  const expectedMatches = [
    'match /admins/{adminKey}',
    'match /academicYears/{yearId}',
    'match /semesters/{semesterId}',
    'match /classes/{classId}',
    'match /students/{studentId}',
    'match /violations/{violationId}',
  ];
  for (const matcher of expectedMatches) {
    assert.ok(rulesText.includes(matcher), `Missing match block: ${matcher}`);
  }
  assert.equal(Object.keys(blueprint.firestore).length, 6);
});

test('Dirty Dozen #1 & #2: enforces email_verified == true and blocks self-assigned admin escalation', () => {
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  const adminsBlock = rulesText.slice(rulesText.indexOf('match /admins/{adminKey}'), rulesText.indexOf('match /academicYears/{yearId}'));
  assert.match(adminsBlock, /allow create:[\s\S]*isAdmin\(\)/);
  assert.match(adminsBlock, /allow list:[\s\S]*isAdmin\(\)/);
});

test('Dirty Dozen #3, #4 & #12: classes Master Gate restricts teacher reads and blocks teacher class edits', () => {
  const classesBlock = rulesText.slice(rulesText.indexOf('match /classes/{classId}'), rulesText.indexOf('match /students/{studentId}'));
  assert.match(classesBlock, /allow list:[\s\S]*resource\.data\.teacherEmail == userEmailLower\(\)/);
  assert.match(classesBlock, /allow update:[\s\S]*isAdmin\(\)/);
  assert.doesNotMatch(classesBlock, /allow update:[\s\S]*isTeacherOfClass/);
});

test('Dirty Dozen #5, #6, #7, #8: strict hasOnly keys, max length bounds, student existence, and immutable fields', () => {
  assert.match(rulesText, /data\.content\.size\(\) <= 500/);
  assert.match(rulesText, /data\.note\.size\(\) <= 500/);
  assert.match(rulesText, /data\.severity in \['low', 'medium', 'high'\]/);
  assert.match(rulesText, /exists\(\/databases\/\$\(database\)\/documents\/classes\/\$\(classId\)\/students\/\$\(incoming\(\)\.studentId\)\)/);
  assert.match(rulesText, /incoming\(\)\.createdBy == existing\(\)\.createdBy/);
  assert.match(rulesText, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
});

test('Dirty Dozen #9, #10, #11: server timestamps, ID regex guard, and terminal state checks', () => {
  assert.match(rulesText, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesText, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rulesText, /id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);
  assert.match(rulesText, /existing\(\)\.status != 'archived'/);
  assert.match(rulesText, /existing\(\)\.status != 'closed'/);
});
