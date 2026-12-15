# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants & Relationship Mapping (Master Source of Truth)

1. **Bootstrap & Delegated Admin Authority**:
   - Only verified Google users (`request.auth.token.email_verified == true`) matching the bootstrap admin email (`stonebcannond@gmail.com`) or possessing an entry in `/admins/{emailKey}` have administrator privileges.
   - Non-admin users can never read, list, create, update, or delete `/admins`, `/academicYears`, or `/semesters`.
2. **Class Assignment as Master Gate**:
   - `/classes/{classId}` is the Master Source of Truth for class-level teacher permissions (`teacherEmail`).
   - Only admins may create, reassign, update, or delete `/classes/{classId}`.
   - Teachers may only `get` or `list` `/classes/{classId}` documents where `resource.data.teacherEmail == request.auth.token.email.lower()`.
3. **Subcollection Master Gate (Relational Sync)**:
   - `/classes/{classId}/students/{studentId}` and `/classes/{classId}/violations/{violationId}` strictly fetch the parent `/classes/{classId}` document via `get()`.
   - Access is granted ONLY to `isAdmin()` or the verified teacher whose lowercase email matches `parentClass.teacherEmail`.
   - Reassigning `teacherEmail` on `/classes/{classId}` synchronously revokes the old teacher's access to all students and violations.
4. **Referential & Temporal Integrity**:
   - Creating a `Semester` requires `exists(/academicYears/{academicYearId})`.
   - Creating a `SchoolClass` requires `exists(/academicYears/{academicYearId})` and `exists(/semesters/{semesterId})`.
   - Creating a `Violation` requires `exists(/classes/{classId}/students/{studentId})`.
   - Every `createdAt` must equal `request.time` on create and remain immutable on update. Every `updatedAt` must equal `request.time`.
   - Every `createdBy` must equal `request.auth.uid` on create and remain immutable on update.
5. **PII Isolation**:
   - `admins` documents (containing admin emails) are strictly admin-only.
   - `classes` documents (containing `teacherEmail`) are strictly restricted to `isAdmin()` or the assigned teacher.
   - `students` and `violations` documents are strictly restricted to `isAdmin()` or the class's assigned teacher.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)

1. **Unverified Admin Email Spoof**: User claims `email: "stonebcannond@gmail.com"` with `email_verified: false` attempting to list `/academicYears`.
2. **Teacher Privilege Escalation (Self-Assign Admin)**: Verified teacher attempting to create `/admins/teacher_at_school_dot_edu_dot_vn` with their own email.
3. **Cross-Class Class Read**: Teacher A (`gv1@school.edu.vn`) attempting to `get` or `list` `/classes/class10A2` assigned to Teacher B (`gv2@school.edu.vn`).
4. **Cross-Class Student Injection**: Teacher A attempting to create `/classes/class10A2/students/stu99` inside Teacher B's class.
5. **Shadow Field Injection on Violation Create**: Teacher A creating a valid violation in their own class but adding an extra ghost field `"isApproved": true`.
6. **Value Poisoning on Violation Update**: Teacher A updating `content` with a 600-character string (exceeding `maxLength: 500`) or invalid `severity: "extreme"`.
7. **Orphaned Violation Creation**: Teacher A creating a violation referencing a non-existent `studentId: "ghost_student_999"`.
8. **Immortal Field Tampering**: Teacher A updating a student record while trying to modify `createdBy` or `createdAt` or `classId`.
9. **Client Timestamp Forgery**: Admin creating a class with a backdated `createdAt` instead of `request.time`.
10. **Path Variable ID Poisoning**: Admin attempting to create `/classes/bad.id$with!junk` (failing `^[a-zA-Z0-9_\-]+$`).
11. **Terminal State Violation (Archived Year / Closed Semester)**: Updating an archived `academicYear` or closed `semester` as a non-admin (blocked both by role and terminal-state guard for non-admin).
12. **Teacher Reassigning Own Class**: Verified teacher attempting to `update` `/classes/{classId}` to change `teacherEmail` or `name` (only Admin can modify class configuration).
