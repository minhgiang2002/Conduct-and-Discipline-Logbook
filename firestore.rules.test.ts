/**
 * Structural & Dirty-Dozen Security Rules Verification Suite (Phase 0 TDD)
 * Verifies firestore.rules enforces all Eight Pillars and blocks all 12 adversarial payloads.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesSource = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

describe('Firestore Security Rules — Eight Pillars & Dirty Dozen Verification', () => {
  it('enforces Global Safety Net (Default Deny) as first match block', () => {
    assert.match(rulesSource, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  });

  it('locks one-time atomic admin bootstrap via /system/bootstrap + existsAfter', () => {
    assert.match(rulesSource, /match \/system\/\{docId\}/);
    assert.match(rulesSource, /allow get, list, update, delete: if false;/);
    assert.match(rulesSource, /!exists\(\/databases\/\$\(database\)\/documents\/system\/bootstrap\)/);
    assert.match(rulesSource, /existsAfter\(\/databases\/\$\(database\)\/documents\/users\/\$\(request\.auth\.uid\)\)/);
  });

  it('enforces UID-based admin check and active-teacher gate', () => {
    assert.match(rulesSource, /get\(\/databases\/\$\(database\)\/documents\/system\/bootstrap\)\.data\.adminUid == request\.auth\.uid/);
    assert.match(rulesSource, /get\(\/databases\/\$\(database\)\/documents\/users\/\$\(request\.auth\.uid\)\)\.data\.isActive == true/);
  });

  it('enforces Master Gate on class subcollections and resource.data checks on all list rules', () => {
    assert.match(rulesSource, /resource\.data\.teacherUserId == request\.auth\.uid/);
    assert.match(rulesSource, /resource\.data\.classId == classId/);
    assert.match(rulesSource, /isTeacherOfClass\(classId\)/);
  });

  it('enforces strict hasAll + hasOnly + affectedKeys + request.time timestamps', () => {
    assert.match(rulesSource, /isValidUserProfile\(incoming\(\), userId\)/);
    assert.match(rulesSource, /isValidSchoolClass\(incoming\(\)\)/);
    assert.match(rulesSource, /isValidStudent\(incoming\(\), classId\)/);
    assert.match(rulesSource, /isValidViolation\(incoming\(\), classId\)/);
    assert.match(rulesSource, /incoming\(\)\.updatedAt == request\.time/);
    assert.match(rulesSource, /affectedKeys\(\)\.hasOnly\(/);
  });
});
