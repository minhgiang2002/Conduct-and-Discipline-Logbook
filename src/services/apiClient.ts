import type {
  AcademicYear,
  AcademicYearStatus,
  SchoolClass,
  Semester,
  SemesterStatus,
  SessionUser,
  Student,
  StudentGender,
  TeacherAccount,
  Violation,
  ViolationSeverity,
} from '../types';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const response = await fetch(path, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  let data: Record<string, unknown> = {};
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    // Non-JSON response fallback
  }

  if (!response.ok) {
    const errMsg = typeof data.error === 'string' ? data.error : `Lỗi kết nối máy chủ (${response.status}).`;
    throw new ApiError(errMsg, response.status);
  }

  return data as T;
}

export const api = {
  login(username: string, password: string) {
    return apiRequest<{ token: string; user: SessionUser }>('/api/auth/login', {
      method: 'POST',
      body: { username, password },
    });
  },

  changePassword(token: string, currentPassword: string, newPassword: string) {
    return apiRequest<{ token: string; user: SessionUser }>('/api/auth/change-password', {
      method: 'POST',
      token,
      body: { currentPassword, newPassword },
    });
  },

  // Admin: Teachers
  getTeachers(token: string) {
    return apiRequest<{ teachers: TeacherAccount[] }>('/api/teachers', { token });
  },

  createTeacher(
    token: string,
    payload: { username: string; password: string; fullName: string; note: string }
  ) {
    return apiRequest<{ teacher: TeacherAccount }>('/api/teachers', {
      method: 'POST',
      token,
      body: payload,
    });
  },

  updateTeacher(
    token: string,
    teacherId: string,
    payload: { fullName: string; note: string; isActive: boolean; newPassword?: string }
  ) {
    return apiRequest<{ ok: boolean }>(`/api/teachers/${encodeURIComponent(teacherId)}`, {
      method: 'PUT',
      token,
      body: payload,
    });
  },

  deleteTeacher(token: string, teacherId: string) {
    return apiRequest<{ ok: boolean }>(`/api/teachers/${encodeURIComponent(teacherId)}`, {
      method: 'DELETE',
      token,
    });
  },

  // Admin: Academic Years & Semesters
  getAcademicYears(token: string) {
    return apiRequest<{ academicYears: AcademicYear[] }>('/api/academic-years', { token });
  },

  createAcademicYear(token: string, name: string, status: AcademicYearStatus) {
    return apiRequest<{ academicYear: AcademicYear }>('/api/academic-years', {
      method: 'POST',
      token,
      body: { name, status },
    });
  },

  updateAcademicYearStatus(token: string, yearId: string, status: AcademicYearStatus) {
    return apiRequest<{ ok: boolean }>(`/api/academic-years/${encodeURIComponent(yearId)}`, {
      method: 'PUT',
      token,
      body: { status },
    });
  },

  deleteAcademicYear(token: string, yearId: string) {
    return apiRequest<{ ok: boolean }>(`/api/academic-years/${encodeURIComponent(yearId)}`, {
      method: 'DELETE',
      token,
    });
  },

  getSemesters(token: string) {
    return apiRequest<{ semesters: Semester[] }>('/api/semesters', { token });
  },

  createSemester(token: string, academicYearId: string, name: string, order: number, status: SemesterStatus) {
    return apiRequest<{ semester: Semester }>('/api/semesters', {
      method: 'POST',
      token,
      body: { academicYearId, name, order, status },
    });
  },

  updateSemesterStatus(token: string, semesterId: string, status: SemesterStatus) {
    return apiRequest<{ ok: boolean }>(`/api/semesters/${encodeURIComponent(semesterId)}`, {
      method: 'PUT',
      token,
      body: { status },
    });
  },

  deleteSemester(token: string, semesterId: string) {
    return apiRequest<{ ok: boolean }>(`/api/semesters/${encodeURIComponent(semesterId)}`, {
      method: 'DELETE',
      token,
    });
  },

  // Classes
  getClasses(token: string) {
    return apiRequest<{ classes: SchoolClass[] }>('/api/classes', { token });
  },

  createClass(
    token: string,
    payload: { academicYearId: string; semesterId: string; name: string; grade: string; teacherUserId: string }
  ) {
    return apiRequest<{ id: string }>('/api/classes', {
      method: 'POST',
      token,
      body: payload,
    });
  },

  updateClass(
    token: string,
    classId: string,
    payload: { academicYearId: string; semesterId: string; name: string; grade: string; teacherUserId: string }
  ) {
    return apiRequest<{ ok: boolean }>(`/api/classes/${encodeURIComponent(classId)}`, {
      method: 'PUT',
      token,
      body: payload,
    });
  },

  deleteClass(token: string, classId: string) {
    return apiRequest<{ ok: boolean }>(`/api/classes/${encodeURIComponent(classId)}`, {
      method: 'DELETE',
      token,
    });
  },

  // Class Roster & Violations
  getClassData(token: string, classId: string) {
    return apiRequest<{ students: Student[]; violations: Violation[] }>(
      `/api/classes/${encodeURIComponent(classId)}/data`,
      { token }
    );
  },

  createStudent(
    token: string,
    classId: string,
    payload: { studentCode: string; fullName: string; gender: StudentGender; birthDate: string; note: string }
  ) {
    return apiRequest<{ id: string }>(`/api/classes/${encodeURIComponent(classId)}/students`, {
      method: 'POST',
      token,
      body: payload,
    });
  },

  bulkCreateStudents(
    token: string,
    classId: string,
    students: { studentCode: string; fullName: string; gender: StudentGender; birthDate: string; note: string }[]
  ) {
    return apiRequest<{ count: number }>(`/api/classes/${encodeURIComponent(classId)}/students/bulk`, {
      method: 'POST',
      token,
      body: { students },
    });
  },

  updateStudent(
    token: string,
    classId: string,
    studentId: string,
    payload: { studentCode: string; fullName: string; gender: StudentGender; birthDate: string; note: string }
  ) {
    return apiRequest<{ ok: boolean }>(
      `/api/classes/${encodeURIComponent(classId)}/students/${encodeURIComponent(studentId)}`,
      { method: 'PUT', token, body: payload }
    );
  },

  deleteStudent(token: string, classId: string, studentId: string) {
    return apiRequest<{ ok: boolean }>(
      `/api/classes/${encodeURIComponent(classId)}/students/${encodeURIComponent(studentId)}`,
      { method: 'DELETE', token }
    );
  },

  createViolation(
    token: string,
    classId: string,
    payload: { studentId: string; date: string; content: string; note: string; severity: ViolationSeverity }
  ) {
    return apiRequest<{ id: string }>(`/api/classes/${encodeURIComponent(classId)}/violations`, {
      method: 'POST',
      token,
      body: payload,
    });
  },

  updateViolation(
    token: string,
    classId: string,
    violationId: string,
    payload: { studentId: string; date: string; content: string; note: string; severity: ViolationSeverity }
  ) {
    return apiRequest<{ ok: boolean }>(
      `/api/classes/${encodeURIComponent(classId)}/violations/${encodeURIComponent(violationId)}`,
      { method: 'PUT', token, body: payload }
    );
  },

  deleteViolation(token: string, classId: string, violationId: string) {
    return apiRequest<{ ok: boolean }>(
      `/api/classes/${encodeURIComponent(classId)}/violations/${encodeURIComponent(violationId)}`,
      { method: 'DELETE', token }
    );
  },
};
