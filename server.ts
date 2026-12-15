import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import {
  checkLoginRateLimit,
  clearFailedLogin,
  hashPassword,
  recordFailedLogin,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './src/server/auth.ts';
import { createDatabase, generateServerId, type DbUserRow } from './src/server/db.ts';

interface AuthUserContext {
  id: string;
  username: string;
  fullName: string;
  role: 'admin' | 'teacher';
  note: string;
  mustChangePassword: boolean;
  tokenVersion: number;
}

interface AuthedRequest extends Request {
  user?: AuthUserContext;
}

const USERNAME_REGEX = /^[a-zA-Z0-9._\-]{3,40}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDateServer(dateStr: string): boolean {
  if (!ISO_DATE_REGEX.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function serializeUser(row: DbUserRow) {
  return {
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    role: row.role,
    note: row.note,
    isActive: row.is_active === 1,
    mustChangePassword: row.must_change_password === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createApiApp(db: Database.Database) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Auth Middleware
  const requireAuth = (req: AuthedRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
      return;
    }
    const token = authHeader.slice(7).trim();
    const payload = verifySessionToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
      return;
    }

    const row = db
      .prepare(`SELECT * FROM users WHERE id = ? AND is_active = 1 LIMIT 1`)
      .get(payload.uid) as DbUserRow | undefined;

    if (!row || row.token_version !== payload.tv) {
      res.status(401).json({ error: 'Phiên đăng nhập đã hết hiệu lực. Vui lòng đăng nhập lại.' });
      return;
    }

    req.user = {
      id: row.id,
      username: row.username,
      fullName: row.full_name,
      role: row.role,
      note: row.note,
      mustChangePassword: row.must_change_password === 1,
      tokenVersion: row.token_version,
    };
    next();
  };

  const requireAdmin = (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user || req.user.role !== 'admin') {
      res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác quản trị này.' });
      return;
    }
    next();
  };

  const verifyClassAccess = (req: AuthedRequest, res: Response): { id: string; teacher_user_id: string | null } | null => {
    const classId = String(req.params.classId || '');
    const cls = db.prepare(`SELECT id, teacher_user_id FROM classes WHERE id = ? LIMIT 1`).get(classId) as
      | { id: string; teacher_user_id: string | null }
      | undefined;
    if (!cls) {
      res.status(404).json({ error: 'Không tìm thấy lớp học.' });
      return null;
    }
    if (req.user?.role !== 'admin' && cls.teacher_user_id !== req.user?.id) {
      res.status(403).json({ error: 'Bạn không có quyền truy cập lớp học này.' });
      return null;
    }
    return cls;
  };

  // Health Check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Authentication & Self-Service Password Change
  // ---------------------------------------------------------------------------
  app.post('/api/auth/login', (req, res) => {
    const usernameRaw = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!usernameRaw || !password) {
      res.status(400).json({ error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.' });
      return;
    }

    const rateKey = `${req.ip || 'unknown'}:${usernameRaw}`;
    if (!checkLoginRateLimit(rateKey)) {
      res.status(429).json({ error: 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.' });
      return;
    }

    const userRow = db
      .prepare(`SELECT * FROM users WHERE username = ? LIMIT 1`)
      .get(usernameRaw) as DbUserRow | undefined;

    if (!userRow || !verifyPassword(password, userRow.password_hash)) {
      recordFailedLogin(rateKey);
      res.status(401).json({ error: 'Tên đăng nhập hoặc mật khẩu không đúng.' });
      return;
    }

    if (userRow.is_active !== 1) {
      res.status(403).json({ error: 'Tài khoản này đang bị tạm khóa. Vui lòng liên hệ quản trị viên.' });
      return;
    }

    clearFailedLogin(rateKey);
    const token = signSessionToken({
      uid: userRow.id,
      username: userRow.username,
      role: userRow.role,
      tv: userRow.token_version,
    });

    res.json({
      token,
      user: serializeUser(userRow),
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const row = db.prepare(`SELECT * FROM users WHERE id = ? LIMIT 1`).get(req.user!.id) as DbUserRow | undefined;
    if (!row) {
      res.status(401).json({ error: 'Tài khoản không tồn tại.' });
      return;
    }
    res.json({ user: serializeUser(row) });
  });

  app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res) => {
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!currentPassword || !newPassword) {
      res.status(400).json({ error: 'Vui lòng nhập mật khẩu hiện tại và mật khẩu mới.' });
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'Mật khẩu mới phải có từ 6 đến 128 ký tự.' });
      return;
    }
    if (newPassword === currentPassword) {
      res.status(400).json({ error: 'Mật khẩu mới phải khác mật khẩu hiện tại.' });
      return;
    }

    const row = db.prepare(`SELECT * FROM users WHERE id = ? LIMIT 1`).get(req.user!.id) as DbUserRow | undefined;
    if (!row || !verifyPassword(currentPassword, row.password_hash)) {
      res.status(400).json({ error: 'Mật khẩu hiện tại không chính xác.' });
      return;
    }

    const now = new Date().toISOString();
    const nextVersion = row.token_version + 1;
    db.prepare(
      `UPDATE users SET password_hash = ?, must_change_password = 0, token_version = ?, updated_at = ? WHERE id = ?`
    ).run(hashPassword(newPassword), nextVersion, now, row.id);

    const updated = db.prepare(`SELECT * FROM users WHERE id = ? LIMIT 1`).get(row.id) as DbUserRow;
    const token = signSessionToken({
      uid: updated.id,
      username: updated.username,
      role: updated.role,
      tv: updated.token_version,
    });

    res.json({ token, user: serializeUser(updated) });
  });

  // ---------------------------------------------------------------------------
  // Admin: Teacher Accounts Management
  // ---------------------------------------------------------------------------
  app.get('/api/teachers', requireAuth, requireAdmin, (_req, res) => {
    const rows = db
      .prepare(
        `SELECT u.id, u.username, u.full_name, u.role, u.note, u.is_active, u.must_change_password, u.created_at, u.updated_at,
                (SELECT COUNT(*) FROM classes c WHERE c.teacher_user_id = u.id) AS assigned_class_count
         FROM users u
         WHERE u.role = 'teacher'
         ORDER BY u.created_at DESC`
      )
      .all() as (Omit<DbUserRow, 'password_hash' | 'token_version'> & { assigned_class_count: number })[];

    res.json({
      teachers: rows.map((r) => ({
        id: r.id,
        username: r.username,
        fullName: r.full_name,
        note: r.note,
        isActive: r.is_active === 1,
        assignedClassCount: Number(r.assigned_class_count || 0),
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  });

  app.post('/api/teachers', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';

    if (!USERNAME_REGEX.test(username)) {
      res.status(400).json({ error: 'Tên đăng nhập gồm 3–40 ký tự (chữ không dấu, số, dấu chấm, gạch ngang, gạch dưới).' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Mật khẩu tài khoản giáo viên phải từ 6 đến 128 ký tự.' });
      return;
    }
    if (fullName.length < 2 || fullName.length > 100) {
      res.status(400).json({ error: 'Họ tên giáo viên phải từ 2 đến 100 ký tự.' });
      return;
    }
    if (note.length > 300) {
      res.status(400).json({ error: 'Ghi chú tối đa 300 ký tự.' });
      return;
    }

    const exists = db.prepare(`SELECT id FROM users WHERE username = ? LIMIT 1`).get(username);
    if (exists) {
      res.status(409).json({ error: `Tên đăng nhập "${username}" đã tồn tại.` });
      return;
    }

    const id = generateServerId('usr');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO users (id, username, password_hash, full_name, role, note, is_active, must_change_password, token_version, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'teacher', ?, 1, 0, 1, ?, ?)`
    ).run(id, username, hashPassword(password), fullName, note, now, now);

    res.status(201).json({
      teacher: {
        id,
        username,
        fullName,
        note,
        isActive: true,
        assignedClassCount: 0,
        createdAt: now,
        updatedAt: now,
      },
    });
  });

  app.put('/api/teachers/:teacherId', requireAuth, requireAdmin, (req, res) => {
    const teacherId = String(req.params.teacherId || '');
    const existing = db
      .prepare(`SELECT * FROM users WHERE id = ? AND role = 'teacher' LIMIT 1`)
      .get(teacherId) as DbUserRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Không tìm thấy tài khoản giáo viên.' });
      return;
    }

    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : existing.full_name;
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : existing.note;
    const isActive = typeof req.body?.isActive === 'boolean' ? (req.body.isActive ? 1 : 0) : existing.is_active;
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (fullName.length < 2 || fullName.length > 100) {
      res.status(400).json({ error: 'Họ tên giáo viên phải từ 2 đến 100 ký tự.' });
      return;
    }
    if (note.length > 300) {
      res.status(400).json({ error: 'Ghi chú tối đa 300 ký tự.' });
      return;
    }
    if (newPassword && (newPassword.length < 6 || newPassword.length > 128)) {
      res.status(400).json({ error: 'Mật khẩu mới phải từ 6 đến 128 ký tự.' });
      return;
    }

    const now = new Date().toISOString();
    const shouldInvalidateToken = Boolean(newPassword) || isActive === 0;
    const nextTokenVersion = shouldInvalidateToken ? existing.token_version + 1 : existing.token_version;
    const nextHash = newPassword ? hashPassword(newPassword) : existing.password_hash;

    db.prepare(
      `UPDATE users SET full_name = ?, note = ?, is_active = ?, password_hash = ?, token_version = ?, updated_at = ? WHERE id = ?`
    ).run(fullName, note, isActive, nextHash, nextTokenVersion, now, teacherId);

    res.json({ ok: true });
  });

  app.delete('/api/teachers/:teacherId', requireAuth, requireAdmin, (req, res) => {
    const teacherId = String(req.params.teacherId || '');
    const result = db.prepare(`DELETE FROM users WHERE id = ? AND role = 'teacher'`).run(teacherId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Không tìm thấy tài khoản giáo viên.' });
      return;
    }
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Admin: Academic Years & Semesters
  // ---------------------------------------------------------------------------
  app.get('/api/academic-years', requireAuth, requireAdmin, (_req, res) => {
    const rows = db.prepare(`SELECT * FROM academic_years ORDER BY name DESC`).all() as {
      id: string;
      name: string;
      status: 'active' | 'archived';
      created_by: string;
      created_at: string;
      updated_at: string;
    }[];
    res.json({
      academicYears: rows.map((r) => ({
        id: r.id,
        name: r.name,
        status: r.status,
        createdBy: r.created_by,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  });

  app.post('/api/academic-years', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const status = req.body?.status === 'archived' ? 'archived' : 'active';
    if (name.length < 4 || name.length > 50) {
      res.status(400).json({ error: 'Tên năm học phải từ 4 đến 50 ký tự.' });
      return;
    }
    const id = generateServerId('ay');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO academic_years (id, name, status, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, name, status, req.user!.id, now, now);

    res.status(201).json({
      academicYear: { id, name, status, createdBy: req.user!.id, createdAt: now, updatedAt: now },
    });
  });

  app.put('/api/academic-years/:yearId', requireAuth, requireAdmin, (req, res) => {
    const yearId = String(req.params.yearId || '');
    const status = req.body?.status === 'archived' ? 'archived' : 'active';
    const now = new Date().toISOString();
    const result = db
      .prepare(`UPDATE academic_years SET status = ?, updated_at = ? WHERE id = ?`)
      .run(status, now, yearId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Không tìm thấy năm học.' });
      return;
    }
    res.json({ ok: true });
  });

  app.delete('/api/academic-years/:yearId', requireAuth, requireAdmin, (req, res) => {
    const yearId = String(req.params.yearId || '');
    const result = db.prepare(`DELETE FROM academic_years WHERE id = ?`).run(yearId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Không tìm thấy năm học.' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/semesters', requireAuth, requireAdmin, (_req, res) => {
    const rows = db.prepare(`SELECT * FROM semesters ORDER BY sort_order ASC, name ASC`).all() as {
      id: string;
      academic_year_id: string;
      name: string;
      sort_order: number;
      status: 'active' | 'closed';
      created_by: string;
      created_at: string;
      updated_at: string;
    }[];
    res.json({
      semesters: rows.map((r) => ({
        id: r.id,
        academicYearId: r.academic_year_id,
        name: r.name,
        order: r.sort_order,
        status: r.status,
        createdBy: r.created_by,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  });

  app.post('/api/semesters', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const academicYearId = typeof req.body?.academicYearId === 'string' ? req.body.academicYearId.trim() : '';
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const order = Number(req.body?.order || 1);
    const status = req.body?.status === 'closed' ? 'closed' : 'active';

    const yearExists = db.prepare(`SELECT id FROM academic_years WHERE id = ? LIMIT 1`).get(academicYearId);
    if (!yearExists) {
      res.status(400).json({ error: 'Năm học đã chọn không tồn tại.' });
      return;
    }
    if (name.length < 2 || name.length > 50) {
      res.status(400).json({ error: 'Tên học kì phải từ 2 đến 50 ký tự.' });
      return;
    }
    if (!Number.isInteger(order) || order < 1 || order > 4) {
      res.status(400).json({ error: 'Thứ tự học kì phải từ 1 đến 4.' });
      return;
    }

    const id = generateServerId('sem');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO semesters (id, academic_year_id, name, sort_order, status, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, academicYearId, name, order, status, req.user!.id, now, now);

    res.status(201).json({
      semester: { id, academicYearId, name, order, status, createdBy: req.user!.id, createdAt: now, updatedAt: now },
    });
  });

  app.put('/api/semesters/:semesterId', requireAuth, requireAdmin, (req, res) => {
    const semesterId = String(req.params.semesterId || '');
    const status = req.body?.status === 'closed' ? 'closed' : 'active';
    const now = new Date().toISOString();
    const result = db
      .prepare(`UPDATE semesters SET status = ?, updated_at = ? WHERE id = ?`)
      .run(status, now, semesterId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Không tìm thấy học kì.' });
      return;
    }
    res.json({ ok: true });
  });

  app.delete('/api/semesters/:semesterId', requireAuth, requireAdmin, (req, res) => {
    const semesterId = String(req.params.semesterId || '');
    const result = db.prepare(`DELETE FROM semesters WHERE id = ?`).run(semesterId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Không tìm thấy học kì.' });
      return;
    }
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Classes (Admin lists all & CRUD; Teacher lists ONLY assigned classes)
  // ---------------------------------------------------------------------------
  app.get('/api/classes', requireAuth, (req: AuthedRequest, res) => {
    const baseQuery = `
      SELECT c.id, c.academic_year_id, ay.name AS academic_year_name,
             c.semester_id, s.name AS semester_name,
             c.name, c.grade, c.teacher_user_id,
             COALESCE(u.username, '') AS teacher_username,
             COALESCE(u.full_name, 'Chưa phân công') AS teacher_name,
             c.created_by, c.created_at, c.updated_at
      FROM classes c
      JOIN academic_years ay ON ay.id = c.academic_year_id
      JOIN semesters s ON s.id = c.semester_id
      LEFT JOIN users u ON u.id = c.teacher_user_id
    `;

    const rows = (
      req.user!.role === 'admin'
        ? db.prepare(`${baseQuery} ORDER BY ay.name DESC, s.sort_order DESC, c.name ASC`).all()
        : db
            .prepare(`${baseQuery} WHERE c.teacher_user_id = ? ORDER BY ay.name DESC, s.sort_order DESC, c.name ASC`)
            .all(req.user!.id)
    ) as {
      id: string;
      academic_year_id: string;
      academic_year_name: string;
      semester_id: string;
      semester_name: string;
      name: string;
      grade: string;
      teacher_user_id: string | null;
      teacher_username: string;
      teacher_name: string;
      created_by: string;
      created_at: string;
      updated_at: string;
    }[];

    res.json({
      classes: rows.map((r) => ({
        id: r.id,
        academicYearId: r.academic_year_id,
        academicYearName: r.academic_year_name,
        semesterId: r.semester_id,
        semesterName: r.semester_name,
        name: r.name,
        grade: r.grade,
        teacherUserId: r.teacher_user_id || '',
        teacherUsername: r.teacher_username,
        teacherName: r.teacher_name,
        createdBy: r.created_by,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  });

  app.post('/api/classes', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const academicYearId = typeof req.body?.academicYearId === 'string' ? req.body.academicYearId.trim() : '';
    const semesterId = typeof req.body?.semesterId === 'string' ? req.body.semesterId.trim() : '';
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const grade = typeof req.body?.grade === 'string' ? req.body.grade.trim() : '';
    const teacherUserId = typeof req.body?.teacherUserId === 'string' ? req.body.teacherUserId.trim() : '';

    if (name.length < 1 || name.length > 50) {
      res.status(400).json({ error: 'Tên lớp phải từ 1 đến 50 ký tự.' });
      return;
    }
    if (grade.length < 1 || grade.length > 30) {
      res.status(400).json({ error: 'Khối lớp phải từ 1 đến 30 ký tự.' });
      return;
    }
    const yearRow = db.prepare(`SELECT id FROM academic_years WHERE id = ? LIMIT 1`).get(academicYearId);
    const semRow = db
      .prepare(`SELECT id FROM semesters WHERE id = ? AND academic_year_id = ? LIMIT 1`)
      .get(semesterId, academicYearId);
    if (!yearRow || !semRow) {
      res.status(400).json({ error: 'Năm học hoặc học kì không hợp lệ.' });
      return;
    }
    if (teacherUserId) {
      const teacherRow = db
        .prepare(`SELECT id FROM users WHERE id = ? AND role = 'teacher' LIMIT 1`)
        .get(teacherUserId);
      if (!teacherRow) {
        res.status(400).json({ error: 'Tài khoản giáo viên được chọn không tồn tại.' });
        return;
      }
    }

    const id = generateServerId('cls');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO classes (id, academic_year_id, semester_id, name, grade, teacher_user_id, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, academicYearId, semesterId, name, grade, teacherUserId || null, req.user!.id, now, now);

    res.status(201).json({ id });
  });

  app.put('/api/classes/:classId', requireAuth, requireAdmin, (req, res) => {
    const classId = String(req.params.classId || '');
    const academicYearId = typeof req.body?.academicYearId === 'string' ? req.body.academicYearId.trim() : '';
    const semesterId = typeof req.body?.semesterId === 'string' ? req.body.semesterId.trim() : '';
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const grade = typeof req.body?.grade === 'string' ? req.body.grade.trim() : '';
    const teacherUserId = typeof req.body?.teacherUserId === 'string' ? req.body.teacherUserId.trim() : '';

    if (name.length < 1 || name.length > 50 || grade.length < 1 || grade.length > 30) {
      res.status(400).json({ error: 'Thông tin tên lớp hoặc khối lớp không hợp lệ.' });
      return;
    }
    const semRow = db
      .prepare(`SELECT id FROM semesters WHERE id = ? AND academic_year_id = ? LIMIT 1`)
      .get(semesterId, academicYearId);
    if (!semRow) {
      res.status(400).json({ error: 'Năm học hoặc học kì không khớp.' });
      return;
    }
    if (teacherUserId) {
      const teacherRow = db
        .prepare(`SELECT id FROM users WHERE id = ? AND role = 'teacher' LIMIT 1`)
        .get(teacherUserId);
      if (!teacherRow) {
        res.status(400).json({ error: 'Tài khoản giáo viên không tồn tại.' });
        return;
      }
    }

    const now = new Date().toISOString();
    const result = db
      .prepare(
        `UPDATE classes
         SET academic_year_id = ?, semester_id = ?, name = ?, grade = ?, teacher_user_id = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(academicYearId, semesterId, name, grade, teacherUserId || null, now, classId);

    if (result.changes === 0) {
      res.status(404).json({ error: 'Không tìm thấy lớp học.' });
      return;
    }
    res.json({ ok: true });
  });

  app.delete('/api/classes/:classId', requireAuth, requireAdmin, (req, res) => {
    const classId = String(req.params.classId || '');
    const result = db.prepare(`DELETE FROM classes WHERE id = ?`).run(classId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Không tìm thấy lớp học.' });
      return;
    }
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Class Students & Violations (Admin or Assigned Teacher)
  // ---------------------------------------------------------------------------
  app.get('/api/classes/:classId/data', requireAuth, (req: AuthedRequest, res) => {
    const cls = verifyClassAccess(req, res);
    if (!cls) return;

    const studentRows = db
      .prepare(`SELECT * FROM students WHERE class_id = ? ORDER BY student_code ASC, full_name ASC`)
      .all(cls.id) as {
      id: string;
      class_id: string;
      student_code: string;
      full_name: string;
      gender: 'Nam' | 'Nữ' | 'Khác';
      birth_date: string;
      note: string;
      created_by: string;
      created_at: string;
      updated_at: string;
    }[];

    const violationRows = db
      .prepare(
        `SELECT v.id, v.class_id, v.student_id, s.student_code, s.full_name AS student_name,
                v.date, v.content, v.note, v.severity, v.created_by,
                COALESCE(u.username, '') AS created_by_username,
                v.created_at, v.updated_at
         FROM violations v
         JOIN students s ON s.id = v.student_id
         LEFT JOIN users u ON u.id = v.created_by
         WHERE v.class_id = ?
         ORDER BY v.date DESC, v.created_at DESC`
      )
      .all(cls.id) as {
      id: string;
      class_id: string;
      student_id: string;
      student_code: string;
      student_name: string;
      date: string;
      content: string;
      note: string;
      severity: 'low' | 'medium' | 'high';
      created_by: string;
      created_by_username: string;
      created_at: string;
      updated_at: string;
    }[];

    res.json({
      students: studentRows.map((s) => ({
        id: s.id,
        classId: s.class_id,
        studentCode: s.student_code,
        fullName: s.full_name,
        gender: s.gender,
        birthDate: s.birth_date,
        note: s.note,
        createdBy: s.created_by,
        createdAt: s.created_at,
        updatedAt: s.updated_at,
      })),
      violations: violationRows.map((v) => ({
        id: v.id,
        classId: v.class_id,
        studentId: v.student_id,
        studentCode: v.student_code,
        studentName: v.student_name,
        date: v.date,
        content: v.content,
        note: v.note,
        severity: v.severity,
        createdBy: v.created_by,
        createdByUsername: v.created_by_username,
        createdAt: v.created_at,
        updatedAt: v.updated_at,
      })),
    });
  });

  app.post('/api/classes/:classId/students', requireAuth, (req: AuthedRequest, res) => {
    const cls = verifyClassAccess(req, res);
    if (!cls) return;

    const studentCode = typeof req.body?.studentCode === 'string' ? req.body.studentCode.trim() : '';
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const gender = req.body?.gender;
    const birthDate = typeof req.body?.birthDate === 'string' ? req.body.birthDate.trim() : '';
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';

    if (studentCode.length < 1 || studentCode.length > 30) {
      res.status(400).json({ error: 'Mã học sinh phải từ 1 đến 30 ký tự.' });
      return;
    }
    if (fullName.length < 2 || fullName.length > 100) {
      res.status(400).json({ error: 'Họ và tên phải từ 2 đến 100 ký tự.' });
      return;
    }
    if (!['Nam', 'Nữ', 'Khác'].includes(gender)) {
      res.status(400).json({ error: 'Giới tính không hợp lệ.' });
      return;
    }
    if (birthDate && !isValidIsoDateServer(birthDate)) {
      res.status(400).json({ error: 'Ngày sinh không hợp lệ.' });
      return;
    }
    if (note.length > 300) {
      res.status(400).json({ error: 'Ghi chú học sinh tối đa 300 ký tự.' });
      return;
    }

    const id = generateServerId('stu');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO students (id, class_id, student_code, full_name, gender, birth_date, note, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, cls.id, studentCode, fullName, gender, birthDate, note, req.user!.id, now, now);

    res.status(201).json({ id });
  });

  app.post('/api/classes/:classId/students/bulk', requireAuth, (req: AuthedRequest, res) => {
    const cls = verifyClassAccess(req, res);
    if (!cls) return;

    const list = Array.isArray(req.body?.students) ? req.body.students : [];
    if (list.length === 0 || list.length > 60) {
      res.status(400).json({ error: 'Danh sách nhập nhanh phải từ 1 đến 60 học sinh.' });
      return;
    }

    const now = new Date().toISOString();
    const insertStmt = db.prepare(
      `INSERT INTO students (id, class_id, student_code, full_name, gender, birth_date, note, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const runBatch = db.transaction(() => {
      for (const raw of list) {
        const studentCode = typeof raw?.studentCode === 'string' ? raw.studentCode.trim().slice(0, 30) : '';
        const fullName = typeof raw?.fullName === 'string' ? raw.fullName.trim().slice(0, 100) : '';
        const gender = ['Nam', 'Nữ', 'Khác'].includes(raw?.gender) ? raw.gender : 'Nam';
        const birthDate = typeof raw?.birthDate === 'string' && isValidIsoDateServer(raw.birthDate.trim()) ? raw.birthDate.trim() : '';
        const note = typeof raw?.note === 'string' ? raw.note.trim().slice(0, 300) : '';

        if (!studentCode || fullName.length < 2) {
          throw new Error('Dữ liệu học sinh trong danh sách không hợp lệ.');
        }
        insertStmt.run(generateServerId('stu'), cls.id, studentCode, fullName, gender, birthDate, note, req.user!.id, now, now);
      }
    });

    try {
      runBatch();
      res.status(201).json({ count: list.length });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể nhập danh sách.' });
    }
  });

  app.put('/api/classes/:classId/students/:studentId', requireAuth, (req: AuthedRequest, res) => {
    const cls = verifyClassAccess(req, res);
    if (!cls) return;

    const studentId = String(req.params.studentId || '');
    const studentCode = typeof req.body?.studentCode === 'string' ? req.body.studentCode.trim() : '';
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const gender = req.body?.gender;
    const birthDate = typeof req.body?.birthDate === 'string' ? req.body.birthDate.trim() : '';
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';

    if (studentCode.length < 1 || studentCode.length > 30 || fullName.length < 2 || fullName.length > 100) {
      res.status(400).json({ error: 'Mã học sinh hoặc họ tên không hợp lệ.' });
      return;
    }
    if (!['Nam', 'Nữ', 'Khác'].includes(gender) || (birthDate && !isValidIsoDateServer(birthDate)) || note.length > 300) {
      res.status(400).json({ error: 'Thông tin học sinh không hợp lệ.' });
      return;
    }

    const now = new Date().toISOString();
    const result = db
      .prepare(
        `UPDATE students SET student_code = ?, full_name = ?, gender = ?, birth_date = ?, note = ?, updated_at = ?
         WHERE id = ? AND class_id = ?`
      )
      .run(studentCode, fullName, gender, birthDate, note, now, studentId, cls.id);

    if (result.changes === 0) {
      res.status(404).json({ error: 'Không tìm thấy học sinh trong lớp này.' });
      return;
    }
    res.json({ ok: true });
  });

  app.delete('/api/classes/:classId/students/:studentId', requireAuth, (req: AuthedRequest, res) => {
    const cls = verifyClassAccess(req, res);
    if (!cls) return;

    const studentId = String(req.params.studentId || '');
    const result = db.prepare(`DELETE FROM students WHERE id = ? AND class_id = ?`).run(studentId, cls.id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Không tìm thấy học sinh.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/classes/:classId/violations', requireAuth, (req: AuthedRequest, res) => {
    const cls = verifyClassAccess(req, res);
    if (!cls) return;

    const studentId = typeof req.body?.studentId === 'string' ? req.body.studentId.trim() : '';
    const date = typeof req.body?.date === 'string' ? req.body.date.trim() : '';
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
    const severity = req.body?.severity;

    const stuRow = db
      .prepare(`SELECT id FROM students WHERE id = ? AND class_id = ? LIMIT 1`)
      .get(studentId, cls.id);
    if (!stuRow) {
      res.status(400).json({ error: 'Học sinh được chọn không thuộc lớp này.' });
      return;
    }
    if (!isValidIsoDateServer(date)) {
      res.status(400).json({ error: 'Ngày tháng năm vi phạm không hợp lệ.' });
      return;
    }
    if (content.length < 2 || content.length > 500 || note.length > 500) {
      res.status(400).json({ error: 'Nội dung vi phạm (2–500 ký tự) hoặc ghi chú (tối đa 500 ký tự) không hợp lệ.' });
      return;
    }
    if (!['low', 'medium', 'high'].includes(severity)) {
      res.status(400).json({ error: 'Mức độ vi phạm không hợp lệ.' });
      return;
    }

    const id = generateServerId('vio');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO violations (id, class_id, student_id, date, content, note, severity, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, cls.id, studentId, date, content, note, severity, req.user!.id, now, now);

    res.status(201).json({ id });
  });

  app.put('/api/classes/:classId/violations/:violationId', requireAuth, (req: AuthedRequest, res) => {
    const cls = verifyClassAccess(req, res);
    if (!cls) return;

    const violationId = String(req.params.violationId || '');
    const studentId = typeof req.body?.studentId === 'string' ? req.body.studentId.trim() : '';
    const date = typeof req.body?.date === 'string' ? req.body.date.trim() : '';
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
    const severity = req.body?.severity;

    const stuRow = db
      .prepare(`SELECT id FROM students WHERE id = ? AND class_id = ? LIMIT 1`)
      .get(studentId, cls.id);
    if (!stuRow || !isValidIsoDateServer(date) || content.length < 2 || content.length > 500 || note.length > 500 || !['low', 'medium', 'high'].includes(severity)) {
      res.status(400).json({ error: 'Thông tin cập nhật vi phạm không hợp lệ.' });
      return;
    }

    const now = new Date().toISOString();
    const result = db
      .prepare(
        `UPDATE violations SET student_id = ?, date = ?, content = ?, note = ?, severity = ?, updated_at = ?
         WHERE id = ? AND class_id = ?`
      )
      .run(studentId, date, content, note, severity, now, violationId, cls.id);

    if (result.changes === 0) {
      res.status(404).json({ error: 'Không tìm thấy lượt vi phạm.' });
      return;
    }
    res.json({ ok: true });
  });

  app.delete('/api/classes/:classId/violations/:violationId', requireAuth, (req: AuthedRequest, res) => {
    const cls = verifyClassAccess(req, res);
    if (!cls) return;

    const violationId = String(req.params.violationId || '');
    const result = db.prepare(`DELETE FROM violations WHERE id = ? AND class_id = ?`).run(violationId, cls.id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Không tìm thấy lượt vi phạm.' });
      return;
    }
    res.json({ ok: true });
  });

  // Fallback for unknown API routes
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint không tồn tại.' });
  });

  return app;
}

async function startServer() {
  const db = createDatabase();
  const app = createApiApp(db);
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Sổ Nề Nếp server running on http://0.0.0.0:${port}`);
  });
}

// Only start listening when executed directly (allows importing createApiApp in tests)
const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);
if (isMainModule) {
  void startServer();
}
