import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { SchoolClass, Student, Violation } from '../types';
import {
  buildAllStudentsSummaryRows,
  buildClassExcelRows,
  buildStudentDossiers,
  buildStudentExcelRows,
  computeClassStats,
  filterViolations,
  formatDateVN,
  isValidIsoDate,
  isValidUsernameFormat,
  normalizeUsername,
  parseBulkStudents,
  sanitizeFileName,
  sanitizeSheetName,
  usernameToAuthEmail,
  validateClassInput,
  validateStudentInput,
  validateTeacherAccountInput,
  validateViolationInput,
} from './violationLogic';

const sampleClass: SchoolClass = {
  id: 'cls_10a1',
  academicYearId: 'ay_2526',
  academicYearName: '2025-2026',
  semesterId: 'sem_2',
  semesterName: 'Học kì 2',
  name: '10A1',
  grade: 'Khối 10',
  teacherUserId: 'usr_gv1',
  teacherUsername: 'gv10a1',
  teacherName: 'Nguyễn Thị Lan',
  createdBy: 'usr_admin',
  createdAt: '2026-01-10T08:00:00.000Z',
  updatedAt: '2026-01-10T08:00:00.000Z',
};

const sampleStudents: Student[] = [
  {
    id: 'stu_1',
    classId: 'cls_10a1',
    studentCode: 'HS01',
    fullName: 'Trần Minh Khôi',
    gender: 'Nam',
    birthDate: '2010-03-14',
    note: 'Tổ trưởng tổ 1',
    createdBy: 'usr_gv1',
    createdAt: '2026-01-10T08:05:00.000Z',
    updatedAt: '2026-01-10T08:05:00.000Z',
  },
  {
    id: 'stu_2',
    classId: 'cls_10a1',
    studentCode: 'HS02',
    fullName: 'Lê Ngọc Anh',
    gender: 'Nữ',
    birthDate: '2010-08-22',
    note: '',
    createdBy: 'usr_gv1',
    createdAt: '2026-01-10T08:06:00.000Z',
    updatedAt: '2026-01-10T08:06:00.000Z',
  },
  {
    id: 'stu_3',
    classId: 'cls_10a1',
    studentCode: 'HS03',
    fullName: 'Phạm Hoàng Nam',
    gender: 'Nam',
    birthDate: '2010-11-01',
    note: '',
    createdBy: 'usr_gv1',
    createdAt: '2026-01-10T08:07:00.000Z',
    updatedAt: '2026-01-10T08:07:00.000Z',
  },
];

const sampleViolations: Violation[] = [
  {
    id: 'vio_1',
    classId: 'cls_10a1',
    studentId: 'stu_1',
    studentCode: 'HS01',
    studentName: 'Trần Minh Khôi',
    date: '2026-02-10',
    content: 'Đi học trễ 10 phút',
    note: 'Đã nhắc nhở',
    severity: 'low',
    createdBy: 'usr_gv1',
    createdByUsername: 'gv10a1',
    createdAt: '2026-02-10T07:30:00.000Z',
    updatedAt: '2026-02-10T07:30:00.000Z',
  },
  {
    id: 'vio_2',
    classId: 'cls_10a1',
    studentId: 'stu_1',
    studentCode: 'HS01',
    studentName: 'Trần Minh Khôi',
    date: '2026-02-18',
    content: 'Nghỉ học không phép',
    note: 'Đã gọi điện phụ huynh',
    severity: 'high',
    createdBy: 'usr_gv1',
    createdByUsername: 'gv10a1',
    createdAt: '2026-02-18T08:00:00.000Z',
    updatedAt: '2026-02-18T08:00:00.000Z',
  },
  {
    id: 'vio_3',
    classId: 'cls_10a1',
    studentId: 'stu_3',
    studentCode: 'HS03',
    studentName: 'Phạm Hoàng Nam',
    date: '2026-02-12',
    content: 'Không làm bài tập về nhà',
    note: 'Môn Toán',
    severity: 'medium',
    createdBy: 'usr_gv1',
    createdByUsername: 'gv10a1',
    createdAt: '2026-02-12T09:15:00.000Z',
    updatedAt: '2026-02-12T09:15:00.000Z',
  },
];

describe('Username, Date & Input Validation', () => {
  it('normalizes, validates, and maps teacher usernames to internal Firebase auth emails', () => {
    assert.equal(normalizeUsername('  GV.10A1  '), 'gv.10a1');
    assert.equal(isValidUsernameFormat('gv_10a1'), true);
    assert.equal(isValidUsernameFormat('gv.nguyen-an'), true);
    assert.equal(isValidUsernameFormat('gv..10a1'), false);
    assert.equal(isValidUsernameFormat('.gv10a1'), false);
    assert.equal(isValidUsernameFormat('ab'), false);
    assert.equal(isValidUsernameFormat('gv 10a1'), false);
    assert.equal(isValidUsernameFormat('giáo viên'), false);
    assert.equal(usernameToAuthEmail('Admin'), 'admin@sonenep.app');
    assert.equal(usernameToAuthEmail(' GV10A1 '), 'gv10a1@sonenep.app');
  });

  it('validates ISO dates and formats Vietnamese DD/MM/YYYY', () => {
    assert.equal(isValidIsoDate('2026-02-28'), true);
    assert.equal(isValidIsoDate('2026-02-30'), false);
    assert.equal(isValidIsoDate('18/02/2026'), false);
    assert.equal(formatDateVN('2026-02-18'), '18/02/2026');
  });

  it('validates teacher account creation and edit inputs', () => {
    assert.equal(
      validateTeacherAccountInput({
        username: 'gv10a1',
        password: 'secret123',
        fullName: 'Nguyễn Thị Lan',
        note: 'GVCN 10A1',
        isEdit: false,
      }),
      null
    );
    assert.ok(
      validateTeacherAccountInput({
        username: 'gv10a1',
        password: '123',
        fullName: 'Nguyễn Thị Lan',
        note: '',
        isEdit: false,
      })
    );
    // Optional password when editing
    assert.equal(
      validateTeacherAccountInput({
        username: 'gv10a1',
        password: '',
        fullName: 'Nguyễn Thị Lan',
        note: 'Ghi chú mới',
        isEdit: true,
      }),
      null
    );
  });

  it('validates class, student, and violation inputs', () => {
    assert.equal(
      validateClassInput({
        academicYearId: 'ay_1',
        semesterId: 'sem_1',
        name: '10A1',
        grade: 'Khối 10',
      }),
      null
    );
    assert.ok(validateClassInput({ academicYearId: '', semesterId: 'sem_1', name: '10A1', grade: 'Khối 10' }));

    assert.equal(
      validateStudentInput({
        studentCode: 'HS01',
        fullName: 'Trần Minh Khôi',
        gender: 'Nam',
        birthDate: '2010-03-14',
        note: '',
      }),
      null
    );
    assert.ok(
      validateStudentInput({
        studentCode: '',
        fullName: 'A',
        gender: 'Nam',
        birthDate: 'invalid',
        note: '',
      })
    );

    assert.equal(
      validateViolationInput({
        studentId: 'stu_1',
        date: '2026-02-18',
        content: 'Đi học trễ',
        note: '',
        severity: 'low',
      }),
      null
    );
    assert.ok(
      validateViolationInput({
        studentId: '',
        date: '2026-02-18',
        content: 'Đi học trễ',
        note: '',
        severity: 'low',
      })
    );
  });
});

describe('Dual-Mode Storage Aggregation & Filtering', () => {
  it('filters violations by search, severity, and date range sorted newest first', () => {
    const all = filterViolations(sampleViolations, {
      search: '',
      severity: 'all',
      dateFrom: '',
      dateTo: '',
      studentId: 'all',
    });
    assert.deepEqual(
      all.map((v) => v.id),
      ['vio_2', 'vio_3', 'vio_1']
    );

    const highOnly = filterViolations(sampleViolations, {
      search: 'khôi',
      severity: 'high',
      dateFrom: '2026-02-15',
      dateTo: '2026-02-28',
      studentId: 'all',
    });
    assert.equal(highOnly.length, 1);
    assert.equal(highOnly[0].id, 'vio_2');
  });

  it('builds per-student dossiers and computes class stats accurately', () => {
    const dossiers = buildStudentDossiers(sampleStudents, sampleViolations, 'violations_desc');
    assert.equal(dossiers.length, 3);
    assert.equal(dossiers[0].student.id, 'stu_1');
    assert.equal(dossiers[0].totalCount, 2);
    assert.equal(dossiers[0].highCount, 1);
    assert.equal(dossiers[0].lowCount, 1);
    assert.equal(dossiers[0].latestDate, '2026-02-18');

    const cleanStudent = dossiers.find((d) => d.student.id === 'stu_2');
    assert.ok(cleanStudent);
    assert.equal(cleanStudent.totalCount, 0);
    assert.equal(cleanStudent.latestDate, null);

    const stats = computeClassStats(sampleStudents, sampleViolations);
    assert.deepEqual(stats, {
      totalStudents: 3,
      totalViolations: 3,
      studentsWithViolations: 2,
      studentsClean: 1,
      highSeverityCount: 1,
    });
  });

  it('parses bulk student paste with auto-codes, CSV, and numbered lines', () => {
    const parsed = parseBulkStudents(
      `1. Nguyễn Văn A
       HS10, Trần Thị B, Nữ, 2010-05-20, Lớp phó
       Lê Minh C\tNam\t2010-01-11\tTổ 2`,
      3
    );
    assert.equal(parsed.length, 3);
    assert.equal(parsed[0].studentCode, 'HS04');
    assert.equal(parsed[0].fullName, 'Nguyễn Văn A');
    assert.equal(parsed[1].studentCode, 'HS10');
    assert.equal(parsed[1].gender, 'Nữ');
    assert.equal(parsed[1].birthDate, '2010-05-20');
    assert.equal(parsed[2].fullName, 'Lê Minh C');
    assert.equal(parsed[2].note, 'Tổ 2');
  });
});

describe('Excel Export Builders & Sanitizers', () => {
  it('builds whole-class, all-students summary, and single-student Excel rows', () => {
    const classRows = buildClassExcelRows(sampleClass, sampleViolations);
    assert.equal(classRows[0][0], 'SỔ THEO DÕI VI PHẠM HỌC SINH — THEO NGUYÊN LỚP');
    assert.equal(classRows[2][0], 'Giáo viên phụ trách: Nguyễn Thị Lan (gv10a1)');
    assert.equal(classRows[4][1], 'Ngày tháng năm');
    // 5 header rows + 3 violations
    assert.equal(classRows.length, 8);
    // Chronological ascending inside Excel export
    assert.equal(classRows[5][1], '10/02/2026');
    assert.equal(classRows[7][1], '18/02/2026');

    const dossiers = buildStudentDossiers(sampleStudents, sampleViolations, 'code_asc');
    const summaryRows = buildAllStudentsSummaryRows(sampleClass, dossiers);
    assert.equal(summaryRows.length, 4 + 3);

    const singleWithViolations = buildStudentExcelRows(sampleClass, dossiers[0]);
    assert.equal(singleWithViolations.length, 6 + 2);

    const singleClean = buildStudentExcelRows(sampleClass, dossiers[1]);
    assert.equal(singleClean.length, 7);
    assert.match(String(singleClean[6][2]), /chưa ghi nhận vi phạm/);
  });

  it('sanitizes Excel sheet names and Vietnamese file names', () => {
    assert.equal(sanitizeSheetName('HS01: Nguyễn / Văn * A [10A1] ??'), 'HS01 Nguyễn  Văn  A 10A1');
    assert.equal(sanitizeFileName('Sổ Vi Phạm Lớp 10A1 - Đỗ Tiến'), 'So_Vi_Pham_Lop_10A1_-_Do_Tien');
  });
});
