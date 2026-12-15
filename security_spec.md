# Security Specification — Sổ Nề Nếp (Vercel + Firebase Auth & Firestore)

## 1. Data Invariants
1. **Atomic One-Time Admin Bootstrap**: `/system/bootstrap` can only be created once when it does not yet exist, atomically alongside `/users/{request.auth.uid}` with `role == 'admin'` and `username == 'admin'`. Once created, `/system/bootstrap` is permanently unreadable, immutable, and undeletable.
2. **UID-Based RBAC & Active Account Gate**: Every admin check verifies `get(/databases/$(database)/documents/system/bootstrap).data.adminUid == request.auth.uid`. Every teacher check verifies `/users/{request.auth.uid}` exists with `role == 'teacher'` and `isActive == true`. Locking a teacher (`isActive = false`) immediately revokes all Firestore access synchronously.
3. **Class Isolation (Master Gate)**: A teacher can only read/write `/classes/{classId}` and its subcollections (`/students`, `/violations`) when `/classes/{classId}.teacherUserId == request.auth.uid` and the teacher account is active.
4. **Strict Payload & Timestamp Integrity**: Every write validates exact required/allowed keys (`hasAll` + `hasOnly`), string `.size()` bounds, regex patterns, immutable ownership fields, parent `exists()` checks, and `request.time` server timestamps.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Any unauthenticated client attempting to read `/classes` or `/users`.
2. **Second Bootstrap Hijack**: A teacher attempting to overwrite `/system/bootstrap` or create a second `/users/{uid}` with `role: 'admin'` after bootstrap exists.
3. **Privilege Escalation via Self-Update**: A teacher updating their own `/users/{uid}` with `role: 'admin'` or `isActive: true`.
4. **Locked Teacher Mutation**: A teacher whose `/users/{uid}.isActive == false` attempting to read or write students/violations in their previously assigned class.
5. **Cross-Class Student Snooping**: Teacher A attempting to `get` or `list` `/classes/{classB}/students` or `/classes/{classB}/violations`.
6. **Unscoped List Query**: Teacher A attempting to `list` `/classes` without matching `teacherUserId == request.auth.uid`, or attempting to `list` `/users`.
7. **Shadow Field Injection**: Admin or teacher adding an undocumented field (e.g., `isSuperAdmin: true`) to a `Student`, `Violation`, or `SchoolClass` document.
8. **ID Poisoning**: Creating a document with an invalid ID containing spaces, slashes, or exceeding 128 characters.
9. **Orphan Violation**: Creating a violation referencing a `studentId` that does not exist under `/classes/{classId}/students/{studentId}`.
10. **Cross-Class `classId` Spoofing**: Creating a student under `/classes/clsA/students/s1` with payload `classId: 'clsB'`.
11. **Timestamp Forgery**: Creating or updating any document with a client-fabricated `createdAt` or `updatedAt` instead of `serverTimestamp()` (`request.time`).
12. **Terminal State Violation**: Updating an archived `AcademicYear` name or a closed `Semester` name without reopening its `status` first.
