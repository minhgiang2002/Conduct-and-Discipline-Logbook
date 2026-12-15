import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { hashPassword } from './auth.ts';

export interface DbUserRow {
  id: string;
  username: string;
  password_hash: string;
  full_name: string;
  role: 'admin' | 'teacher';
  note: string;
  is_active: number;
  must_change_password: number;
  token_version: number;
  created_at: string;
  updated_at: string;
}

export function generateServerId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
}

export function createDatabase(customPath?: string): Database.Database {
  const dbPath = customPath || process.env.DATABASE_PATH || path.resolve(process.cwd(), 'data', 'sonenep.db');
  if (dbPath !== ':memory:') {
    const dir = path.dirname(path.resolve(dbPath));
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'teacher')),
      note TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      must_change_password INTEGER NOT NULL DEFAULT 0,
      token_version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS academic_years (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('active', 'archived')),
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS semesters (
      id TEXT PRIMARY KEY,
      academic_year_id TEXT NOT NULL,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL CHECK (status IN ('active', 'closed')),
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (academic_year_id) REFERENCES academic_years(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS classes (
      id TEXT PRIMARY KEY,
      academic_year_id TEXT NOT NULL,
      semester_id TEXT NOT NULL,
      name TEXT NOT NULL,
      grade TEXT NOT NULL,
      teacher_user_id TEXT,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (academic_year_id) REFERENCES academic_years(id) ON DELETE CASCADE,
      FOREIGN KEY (semester_id) REFERENCES semesters(id) ON DELETE CASCADE,
      FOREIGN KEY (teacher_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS students (
      id TEXT PRIMARY KEY,
      class_id TEXT NOT NULL,
      student_code TEXT NOT NULL,
      full_name TEXT NOT NULL,
      gender TEXT NOT NULL CHECK (gender IN ('Nam', 'Nữ', 'Khác')),
      birth_date TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS violations (
      id TEXT PRIMARY KEY,
      class_id TEXT NOT NULL,
      student_id TEXT NOT NULL,
      date TEXT NOT NULL,
      content TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high')),
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_semesters_year ON semesters(academic_year_id);
    CREATE INDEX IF NOT EXISTS idx_classes_teacher ON classes(teacher_user_id);
    CREATE INDEX IF NOT EXISTS idx_classes_year_sem ON classes(academic_year_id, semester_id);
    CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_id);
    CREATE INDEX IF NOT EXISTS idx_violations_class_date ON violations(class_id, date DESC);
    CREATE INDEX IF NOT EXISTS idx_violations_student ON violations(student_id);
  `);

  // Bootstrap default admin account once if no admin exists
  const existingAdmin = db.prepare(`SELECT id FROM users WHERE role = 'admin' LIMIT 1`).get();
  if (!existingAdmin) {
    const now = new Date().toISOString();
    const envInitPass = process.env.ADMIN_INITIAL_PASSWORD?.trim();
    const initialPass = envInitPass && envInitPass.length >= 6 ? envInitPass : '123456';
    const mustChange = envInitPass ? 0 : 1;

    db.prepare(
      `INSERT INTO users (id, username, password_hash, full_name, role, note, is_active, must_change_password, token_version, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'admin', ?, 1, ?, 1, ?, ?)`
    ).run(
      'usr_admin_root',
      'admin',
      hashPassword(initialPass),
      'Quản trị viên nhà trường',
      'Tài khoản quản trị hệ thống',
      mustChange,
      now,
      now
    );
  }

  return db;
}
