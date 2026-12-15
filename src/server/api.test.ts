import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import type Database from 'better-sqlite3';
import { createDatabase } from './db.ts';
import { createApiApp } from '../../server.ts';

let db: Database.Database;
let server: Server;
let baseUrl: string;

async function api(path: string, options: { method?: string; token?: string; body?: unknown } = {}) {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

before(async () => {
  db = createDatabase(':memory:');
  const app = createApiApp(db);
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  db.close();
});

describe('Self-Contained Express + SQLite API & RBAC', () => {
  let adminToken = '';
  let teacher1Token = '';
  let teacher2Token = '';
  let yearId = '';
  let semesterId = '';
  let teacher1Id = '';
  let teacher2Id = '';
  let class1Id = '';
  let class2Id = '';
  let studentId = '';
  let violationId = '';

  it('bootstraps default admin/123456 account and rejects wrong password', async () => {
    const bad = await api('/api/auth/login', {
      method: 'POST',
      body: { username: 'admin', password: 'wrongpassword' },
    });
    assert.equal(bad.status, 401);

    const ok = await api('/api/auth/login', {
      method: 'POST',
      body: { username: 'admin', password: '123456' },
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.user.username, 'admin');
    assert.equal(ok.data.user.role, 'admin');
    assert.equal(ok.data.user.mustChangePassword, true);
    assert.ok(typeof ok.data.token === 'string' && ok.data.token.length > 20);
    adminToken = ok.data.token;
  });

  it('allows admin to change own password and immediately invalidates old token', async () => {
    const oldToken = adminToken;
    const changed = await api('/api/auth/change-password', {
      method: 'POST',
      token: oldToken,
      body: { currentPassword: '123456', newPassword: 'adminNewPassword99' },
    });
    assert.equal(changed.status, 200);
    assert.equal(changed.data.user.mustChangePassword, false);
    adminToken = changed.data.token;

    // Old token must now fail with 401 due to token_version bump
    const oldCheck = await api('/api/auth/me', { token: oldToken });
    assert.equal(oldCheck.status, 401);

    // Old password fails, new password succeeds
    const oldLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { username: 'admin', password: '123456' },
    });
    assert.equal(oldLogin.status, 401);

    const newLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { username: 'admin', password: 'adminNewPassword99' },
    });
    assert.equal(newLogin.status, 200);
    adminToken = newLogin.data.token;
  });

  it('allows admin to create academic year, semester, teachers (with notes), and classes', async () => {
    const yRes = await api('/api/academic-years', {
      method: 'POST',
      token: adminToken,
      body: { name: '2025-2026', status: 'active' },
    });
    assert.equal(yRes.status, 201);
    yearId = yRes.data.academicYear.id;

    const sRes = await api('/api/semesters', {
      method: 'POST',
      token: adminToken,
      body: { academicYearId: yearId, name: 'Học kì 2', order: 2, status: 'active' },
    });
    assert.equal(sRes.status, 201);
    semesterId = sRes.data.semester.id;

    const t1 = await api('/api/teachers', {
      method: 'POST',
      token: adminToken,
      body: {
        username: 'gv10a1',
        password: 'teacher1pass',
        fullName: 'Nguyễn Thị Lan',
        note: 'GVCN 10A1 - Tổ Toán',
      },
    });
    assert.equal(t1.status, 201);
    assert.equal(t1.data.teacher.note, 'GVCN 10A1 - Tổ Toán');
    teacher1Id = t1.data.teacher.id;

    const t2 = await api('/api/teachers', {
      method: 'POST',
      token: adminToken,
      body: {
        username: 'gv10a2',
        password: 'teacher2pass',
        fullName: 'Trần Văn Hùng',
        note: 'GVCN 10A2 - Tổ Lý',
      },
    });
    assert.equal(t2.status, 201);
    teacher2Id = t2.data.teacher.id;

    const c1 = await api('/api/classes', {
      method: 'POST',
      token: adminToken,
      body: {
        academicYearId: yearId,
        semesterId,
        name: '10A1',
        grade: 'Khối 10',
        teacherUserId: teacher1Id,
      },
    });
    assert.equal(c1.status, 201);
    class1Id = c1.data.id;

    const c2 = await api('/api/classes', {
      method: 'POST',
      token: adminToken,
      body: {
        academicYearId: yearId,
        semesterId,
        name: '10A2',
        grade: 'Khối 10',
        teacherUserId: teacher2Id,
      },
    });
    assert.equal(c2.status, 201);
    class2Id = c2.data.id;
  });

  it('enforces strict teacher RBAC: can manage own class, blocked (403) from admin routes & other classes', async () => {
    const login1 = await api('/api/auth/login', {
      method: 'POST',
      body: { username: 'gv10a1', password: 'teacher1pass' },
    });
    assert.equal(login1.status, 200);
    teacher1Token = login1.data.token;

    const login2 = await api('/api/auth/login', {
      method: 'POST',
      body: { username: 'gv10a2', password: 'teacher2pass' },
    });
    assert.equal(login2.status, 200);
    teacher2Token = login2.data.token;

    // Teacher 1 lists only assigned class 10A1
    const classesRes = await api('/api/classes', { token: teacher1Token });
    assert.equal(classesRes.status, 200);
    assert.equal(classesRes.data.classes.length, 1);
    assert.equal(classesRes.data.classes[0].name, '10A1');

    // Teacher 1 CANNOT access admin endpoints
    assert.equal((await api('/api/teachers', { token: teacher1Token })).status, 403);
    assert.equal((await api('/api/academic-years', { token: teacher1Token })).status, 403);

    // Teacher 1 CANNOT read or mutate class 10A2
    assert.equal((await api(`/api/classes/${class2Id}/data`, { token: teacher1Token })).status, 403);
    assert.equal(
      (
        await api(`/api/classes/${class2Id}/students`, {
          method: 'POST',
          token: teacher1Token,
          body: { studentCode: 'HS99', fullName: 'Intruder Student', gender: 'Nam', birthDate: '', note: '' },
        })
      ).status,
      403
    );

    // Teacher 1 CAN add students & log violations in 10A1
    const addStu = await api(`/api/classes/${class1Id}/students`, {
      method: 'POST',
      token: teacher1Token,
      body: { studentCode: 'HS01', fullName: 'Trần Minh Khôi', gender: 'Nam', birthDate: '2010-03-14', note: '' },
    });
    assert.equal(addStu.status, 201);
    studentId = addStu.data.id;

    const addVio = await api(`/api/classes/${class1Id}/violations`, {
      method: 'POST',
      token: teacher1Token,
      body: {
        studentId,
        date: '2026-03-01',
        content: 'Đi học trễ 10 phút',
        note: 'Đã nhắc nhở',
        severity: 'low',
      },
    });
    assert.equal(addVio.status, 201);
    violationId = addVio.data.id;

    // Verify class data returns student & violation
    const data1 = await api(`/api/classes/${class1Id}/data`, { token: teacher1Token });
    assert.equal(data1.status, 200);
    assert.equal(data1.data.students.length, 1);
    assert.equal(data1.data.violations.length, 1);
    assert.equal(data1.data.violations[0].id, violationId);
    assert.equal(data1.data.violations[0].studentName, 'Trần Minh Khôi');

    // Teacher 2 cannot delete Teacher 1's violation
    assert.equal(
      (await api(`/api/classes/${class1Id}/violations/${violationId}`, { method: 'DELETE', token: teacher2Token }))
        .status,
      403
    );
  });

  it('allows teacher to change own password and allows admin to lock a teacher account', async () => {
    const chg = await api('/api/auth/change-password', {
      method: 'POST',
      token: teacher1Token,
      body: { currentPassword: 'teacher1pass', newPassword: 'teacher1NewPass' },
    });
    assert.equal(chg.status, 200);
    const updatedToken = chg.data.token;

    // Admin locks teacher1
    const lock = await api(`/api/teachers/${teacher1Id}`, {
      method: 'PUT',
      token: adminToken,
      body: { fullName: 'Nguyễn Thị Lan', note: 'Tạm nghỉ phép', isActive: false },
    });
    assert.equal(lock.status, 200);

    // Locked teacher token immediately stops working (401) and cannot log in (403)
    assert.equal((await api('/api/classes', { token: updatedToken })).status, 401);
    const lockedLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { username: 'gv10a1', password: 'teacher1NewPass' },
    });
    assert.equal(lockedLogin.status, 403);
  });
});
