import type {
  SchoolClass,
  Student,
  StudentDossier,
  StudentGender,
  Violation,
  ViolationFilter,
  ViolationSeverity,
} from '../types';

export const FIELD_LIMITS = {
  ID_MAX: 128,
  USERNAME_MIN: 3,
  USERNAME_MAX: 40,
  PASSWORD_MIN: 6,
  PASSWORD_MAX: 128,
  YEAR_NAME_MIN: 4,
  YEAR_NAME_MAX: 50,
  SEMESTER_NAME_MIN: 2,
  SEMESTER_NAME_MAX: 50,
  CLASS_NAME_MIN: 1,
  CLASS_NAME_MAX: 50,
  GRADE_MIN: 1,
  GRADE_MAX: 30,
  DISPLAY_NAME_MIN: 2,
  DISPLAY_NAME_MAX: 100,
  TEACHER_NOTE_MAX: 300,
  STUDENT_CODE_MIN: 1,
  STUDENT_CODE_MAX: 30,
  STUDENT_NAME_MIN: 2,
  STUDENT_NAME_MAX: 100,
  STUDENT_NOTE_MAX: 300,
  VIOLATION_CONTENT_MIN: 2,
  VIOLATION_CONTENT_MAX: 500,
  VIOLATION_NOTE_MAX: 500,
} as const;

export const REGEX_PATTERNS = {
  VALID_ID: /^[a-zA-Z0-9_\-]+$/,
  USERNAME: /^[a-z0-9][a-z0-9._\-]{2,39}$/,
  ISO_DATE: /^\d{4}-\d{2}-\d{2}$/,
  OPTIONAL_ISO_DATE: /^(|\d{4}-\d{2}-\d{2})$/,
} as const;

export const INTERNAL_AUTH_DOMAIN = 'sonenep.app';

export const COMMON_VIOLATION_TEMPLATES: { label: string; severity: ViolationSeverity }[] = [
  { label: 'Đi học trễ', severity: 'low' },
  { label: 'Không mặc đúng đồng phục / thiếu bảng tên', severity: 'low' },
  { label: 'Nói chuyện riêng, mất trật tự trong giờ học', severity: 'low' },
  { label: 'Không làm bài tập về nhà', severity: 'medium' },
  { label: 'Sử dụng điện thoại trong giờ học', severity: 'medium' },
  { label: 'Nghỉ học không phép', severity: 'high' },
  { label: 'Vô lễ với giáo viên / vi phạm nội quy nghiêm trọng', severity: 'high' },
];

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

export function isValidUsernameFormat(username: string): boolean {
  const normalized = normalizeUsername(username);
  return REGEX_PATTERNS.USERNAME.test(normalized) && !normalized.includes('..');
}

export function usernameToAuthEmail(username: string): string {
  return `${normalizeUsername(username)}@${INTERNAL_AUTH_DOMAIN}`;
}

export function isValidIsoDate(dateStr: string): boolean {
  if (!REGEX_PATTERNS.ISO_DATE.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function formatDateVN(isoDate: string): string {
  if (!isoDate || !REGEX_PATTERNS.ISO_DATE.test(isoDate)) return isoDate || '—';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getSeverityLabel(severity: ViolationSeverity): string {
  switch (severity) {
    case 'low':
      return 'Nhẹ';
    case 'medium':
      return 'Trung bình';
    case 'high':
      return 'Nặng';
  }
}

export function validateTeacherAccountInput(input: {
  username: string;
  password: string;
  fullName: string;
  note: string;
  isEdit: boolean;
}): string | null {
  const username = normalizeUsername(input.username);
  const fullName = input.fullName.trim();
  const note = input.note.trim();

  if (!input.isEdit && !isValidUsernameFormat(username)) {
    return 'Tên đăng nhập gồm 3–40 ký tự (chữ không dấu, số, dấu chấm, gạch ngang, gạch dưới).';
  }
  if (!input.isEdit && (input.password.length < FIELD_LIMITS.PASSWORD_MIN || input.password.length > FIELD_LIMITS.PASSWORD_MAX)) {
    return `Mật khẩu phải từ ${FIELD_LIMITS.PASSWORD_MIN} đến ${FIELD_LIMITS.PASSWORD_MAX} ký tự.`;
  }
  if (input.isEdit && input.password.length > 0 && (input.password.length < FIELD_LIMITS.PASSWORD_MIN || input.password.length > FIELD_LIMITS.PASSWORD_MAX)) {
    return `Mật khẩu mới phải từ ${FIELD_LIMITS.PASSWORD_MIN} đến ${FIELD_LIMITS.PASSWORD_MAX} ký tự.`;
  }
  if (fullName.length < FIELD_LIMITS.DISPLAY_NAME_MIN || fullName.length > FIELD_LIMITS.DISPLAY_NAME_MAX) {
    return `Họ tên giáo viên phải từ ${FIELD_LIMITS.DISPLAY_NAME_MIN} đến ${FIELD_LIMITS.DISPLAY_NAME_MAX} ký tự.`;
  }
  if (note.length > FIELD_LIMITS.TEACHER_NOTE_MAX) {
    return `Ghi chú không vượt quá ${FIELD_LIMITS.TEACHER_NOTE_MAX} ký tự.`;
  }
  return null;
}

export function validateStudentInput(input: {
  studentCode: string;
  fullName: string;
  gender: StudentGender;
  birthDate: string;
  note: string;
}): string | null {
  const code = input.studentCode.trim();
  const name = input.fullName.trim();
  const birth = input.birthDate.trim();
  const note = input.note.trim();

  if (code.length < FIELD_LIMITS.STUDENT_CODE_MIN || code.length > FIELD_LIMITS.STUDENT_CODE_MAX) {
    return `Mã học sinh phải từ ${FIELD_LIMITS.STUDENT_CODE_MIN} đến ${FIELD_LIMITS.STUDENT_CODE_MAX} ký tự.`;
  }
  if (name.length < FIELD_LIMITS.STUDENT_NAME_MIN || name.length > FIELD_LIMITS.STUDENT_NAME_MAX) {
    return `Họ và tên phải từ ${FIELD_LIMITS.STUDENT_NAME_MIN} đến ${FIELD_LIMITS.STUDENT_NAME_MAX} ký tự.`;
  }
  if (!['Nam', 'Nữ', 'Khác'].includes(input.gender)) {
    return 'Giới tính không hợp lệ.';
  }
  if (birth && !isValidIsoDate(birth)) {
    return 'Ngày sinh phải đúng định dạng YYYY-MM-DD.';
  }
  if (note.length > FIELD_LIMITS.STUDENT_NOTE_MAX) {
    return `Ghi chú học sinh không vượt quá ${FIELD_LIMITS.STUDENT_NOTE_MAX} ký tự.`;
  }
  return null;
}

export function validateViolationInput(input: {
  studentId: string;
  date: string;
  content: string;
  note: string;
  severity: ViolationSeverity;
}): string | null {
  const content = input.content.trim();
  const note = input.note.trim();

  if (!input.studentId || !REGEX_PATTERNS.VALID_ID.test(input.studentId)) {
    return 'Vui lòng chọn học sinh vi phạm.';
  }
  if (!isValidIsoDate(input.date)) {
    return 'Ngày tháng năm vi phạm không hợp lệ.';
  }
  if (content.length < FIELD_LIMITS.VIOLATION_CONTENT_MIN || content.length > FIELD_LIMITS.VIOLATION_CONTENT_MAX) {
    return `Nội dung vi phạm phải từ ${FIELD_LIMITS.VIOLATION_CONTENT_MIN} đến ${FIELD_LIMITS.VIOLATION_CONTENT_MAX} ký tự.`;
  }
  if (note.length > FIELD_LIMITS.VIOLATION_NOTE_MAX) {
    return `Ghi chú không vượt quá ${FIELD_LIMITS.VIOLATION_NOTE_MAX} ký tự.`;
  }
  if (!['low', 'medium', 'high'].includes(input.severity)) {
    return 'Mức độ vi phạm không hợp lệ.';
  }
  return null;
}

export function validateClassInput(input: {
  academicYearId: string;
  semesterId: string;
  name: string;
  grade: string;
}): string | null {
  const name = input.name.trim();
  const grade = input.grade.trim();

  if (!input.academicYearId) return 'Vui lòng chọn năm học.';
  if (!input.semesterId) return 'Vui lòng chọn học kì.';
  if (name.length < FIELD_LIMITS.CLASS_NAME_MIN || name.length > FIELD_LIMITS.CLASS_NAME_MAX) {
    return `Tên lớp phải từ ${FIELD_LIMITS.CLASS_NAME_MIN} đến ${FIELD_LIMITS.CLASS_NAME_MAX} ký tự.`;
  }
  if (grade.length < FIELD_LIMITS.GRADE_MIN || grade.length > FIELD_LIMITS.GRADE_MAX) {
    return `Khối lớp phải từ ${FIELD_LIMITS.GRADE_MIN} đến ${FIELD_LIMITS.GRADE_MAX} ký tự.`;
  }
  return null;
}

export function filterViolations(violations: Violation[], filter: ViolationFilter): Violation[] {
  const query = filter.search.trim().toLowerCase();
  return violations
    .filter((v) => {
      if (filter.severity !== 'all' && v.severity !== filter.severity) return false;
      if (filter.studentId && filter.studentId !== 'all' && v.studentId !== filter.studentId) return false;
      if (filter.dateFrom && v.date < filter.dateFrom) return false;
      if (filter.dateTo && v.date > filter.dateTo) return false;
      if (query) {
        const haystack = `${v.studentName} ${v.studentCode} ${v.content} ${v.note} ${formatDateVN(v.date)}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
}

export function buildStudentDossiers(
  students: Student[],
  violations: Violation[],
  sortBy: 'violations_desc' | 'name_asc' | 'code_asc' = 'violations_desc'
): StudentDossier[] {
  const byStudent = new Map<string, Violation[]>();
  for (const v of violations) {
    const list = byStudent.get(v.studentId);
    if (list) {
      list.push(v);
    } else {
      byStudent.set(v.studentId, [v]);
    }
  }

  const dossiers: StudentDossier[] = students.map((student) => {
    const studentViolations = (byStudent.get(student.id) || []).slice().sort((a, b) => b.date.localeCompare(a.date));
    let highCount = 0;
    let mediumCount = 0;
    let lowCount = 0;
    for (const v of studentViolations) {
      if (v.severity === 'high') highCount++;
      else if (v.severity === 'medium') mediumCount++;
      else lowCount++;
    }
    return {
      student,
      violations: studentViolations,
      totalCount: studentViolations.length,
      highCount,
      mediumCount,
      lowCount,
      latestDate: studentViolations.length > 0 ? studentViolations[0].date : null,
    };
  });

  dossiers.sort((a, b) => {
    if (sortBy === 'violations_desc') {
      if (b.totalCount !== a.totalCount) return b.totalCount - a.totalCount;
      return a.student.studentCode.localeCompare(b.student.studentCode, 'vi', { numeric: true });
    }
    if (sortBy === 'code_asc') {
      return a.student.studentCode.localeCompare(b.student.studentCode, 'vi', { numeric: true });
    }
    return a.student.fullName.localeCompare(b.student.fullName, 'vi');
  });

  return dossiers;
}

export function computeClassStats(students: Student[], violations: Violation[]) {
  const offendingStudentIds = new Set(violations.map((v) => v.studentId));
  const highSeverityCount = violations.filter((v) => v.severity === 'high').length;
  return {
    totalStudents: students.length,
    totalViolations: violations.length,
    studentsWithViolations: offendingStudentIds.size,
    studentsClean: Math.max(0, students.length - offendingStudentIds.size),
    highSeverityCount,
  };
}

export interface ParsedBulkStudent {
  studentCode: string;
  fullName: string;
  gender: StudentGender;
  birthDate: string;
  note: string;
}

export function parseBulkStudents(rawText: string, existingCount: number): ParsedBulkStudent[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const results: ParsedBulkStudent[] = [];
  let seq = existingCount + 1;

  for (const line of lines) {
    const parts = line.includes('\t')
      ? line.split('\t').map((p) => p.trim())
      : line.includes(',')
      ? line.split(',').map((p) => p.trim())
      : [line.replace(/^\d+[.)\-:\s]+/, '').trim()];

    let studentCode = '';
    let fullName = '';
    let gender: StudentGender = 'Nam';
    let birthDate = '';
    let note = '';

    if (parts.length === 1) {
      fullName = parts[0];
    } else if (parts.length >= 2) {
      const firstLooksLikeCode = /^[A-Za-z0-9_\-]{1,15}$/.test(parts[0]) && !parts[0].includes(' ');
      if (firstLooksLikeCode) {
        studentCode = parts[0];
        fullName = parts[1];
        if (parts[2]) gender = normalizeGender(parts[2]);
        if (parts[3] && isValidIsoDate(parts[3])) birthDate = parts[3];
        if (parts[4]) note = parts[4];
      } else {
        fullName = parts[0];
        if (parts[1]) gender = normalizeGender(parts[1]);
        if (parts[2] && isValidIsoDate(parts[2])) birthDate = parts[2];
        if (parts[3]) note = parts[3];
      }
    }

    fullName = fullName.slice(0, FIELD_LIMITS.STUDENT_NAME_MAX).trim();
    if (fullName.length < FIELD_LIMITS.STUDENT_NAME_MIN) continue;

    if (!studentCode) {
      studentCode = `HS${String(seq).padStart(2, '0')}`;
    } else {
      studentCode = studentCode.slice(0, FIELD_LIMITS.STUDENT_CODE_MAX);
    }

    results.push({
      studentCode,
      fullName,
      gender,
      birthDate,
      note: note.slice(0, FIELD_LIMITS.STUDENT_NOTE_MAX),
    });
    seq++;
  }

  return results;
}

function normalizeGender(val: string): StudentGender {
  const lower = val.trim().toLowerCase();
  if (lower === 'nữ' || lower === 'nu' || lower === 'female' || lower === 'f') return 'Nữ';
  if (lower === 'nam' || lower === 'male' || lower === 'm') return 'Nam';
  return 'Khác';
}

// -----------------------------------------------------------------------------
// Excel Export Row Builders
// -----------------------------------------------------------------------------
export function buildClassExcelRows(schoolClass: SchoolClass, violations: Violation[]): (string | number)[][] {
  const sorted = violations.slice().sort((a, b) => a.date.localeCompare(b.date));
  const teacherInfo = schoolClass.teacherUsername
    ? `${schoolClass.teacherName} (${schoolClass.teacherUsername})`
    : schoolClass.teacherName;
  const headerRows: (string | number)[][] = [
    ['SỔ THEO DÕI VI PHẠM HỌC SINH — THEO NGUYÊN LỚP'],
    [`Năm học: ${schoolClass.academicYearName}`, `Học kì: ${schoolClass.semesterName}`, `Lớp: ${schoolClass.name} (${schoolClass.grade})`],
    [`Giáo viên phụ trách: ${teacherInfo}`, `Tổng lượt vi phạm: ${sorted.length}`],
    [],
    ['STT', 'Ngày tháng năm', 'Mã HS', 'Họ và tên', 'Nội dung vi phạm', 'Mức độ', 'Ghi chú'],
  ];

  const dataRows = sorted.map((v, index) => [
    index + 1,
    formatDateVN(v.date),
    v.studentCode,
    v.studentName,
    v.content,
    getSeverityLabel(v.severity),
    v.note || '',
  ]);

  return [...headerRows, ...dataRows];
}

export function buildAllStudentsSummaryRows(schoolClass: SchoolClass, dossiers: StudentDossier[]): (string | number)[][] {
  const headerRows: (string | number)[][] = [
    ['BẢNG TỔNG HỢP VI PHẠM THEO TỪNG HỌC SINH'],
    [`Năm học: ${schoolClass.academicYearName}`, `Học kì: ${schoolClass.semesterName}`, `Lớp: ${schoolClass.name}`],
    [],
    ['STT', 'Mã HS', 'Họ và tên', 'Giới tính', 'Tổng lượt vi phạm', 'Mức Nặng', 'Mức Trung bình', 'Mức Nhẹ', 'Lần gần nhất'],
  ];

  const dataRows = dossiers.map((d, index) => [
    index + 1,
    d.student.studentCode,
    d.student.fullName,
    d.student.gender,
    d.totalCount,
    d.highCount,
    d.mediumCount,
    d.lowCount,
    d.latestDate ? formatDateVN(d.latestDate) : 'Chưa vi phạm',
  ]);

  return [...headerRows, ...dataRows];
}

export function buildStudentExcelRows(schoolClass: SchoolClass, dossier: StudentDossier): (string | number)[][] {
  const sorted = dossier.violations.slice().sort((a, b) => a.date.localeCompare(b.date));
  const headerRows: (string | number)[][] = [
    ['PHIẾU TRÍCH XUẤT VI PHẠM CÁ NHÂN HỌC SINH'],
    [`Họ và tên: ${dossier.student.fullName}`, `Mã HS: ${dossier.student.studentCode}`, `Giới tính: ${dossier.student.gender}`],
    [`Lớp: ${schoolClass.name}`, `Học kì: ${schoolClass.semesterName}`, `Năm học: ${schoolClass.academicYearName}`],
    [`Giáo viên phụ trách: ${schoolClass.teacherName}`, `Tổng số lượt vi phạm: ${dossier.totalCount}`],
    [],
    ['STT', 'Ngày tháng năm', 'Nội dung vi phạm', 'Mức độ', 'Ghi chú'],
  ];

  const dataRows =
    sorted.length > 0
      ? sorted.map((v, index) => [index + 1, formatDateVN(v.date), v.content, getSeverityLabel(v.severity), v.note || ''])
      : [['—', '—', 'Học sinh chưa ghi nhận vi phạm nào trong học kì này.', '—', '']];

  return [...headerRows, ...dataRows];
}

export function sanitizeSheetName(name: string): string {
  return name.replace(/[\\/?*[\]:]/g, '').trim().slice(0, 31) || 'Sheet';
}

export function sanitizeFileName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}
