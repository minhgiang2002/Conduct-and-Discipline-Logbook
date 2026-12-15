export type AcademicYearStatus = 'active' | 'archived';
export type SemesterStatus = 'active' | 'closed';
export type StudentGender = 'Nam' | 'Nữ' | 'Khác';
export type ViolationSeverity = 'low' | 'medium' | 'high';
export type UserRole = 'admin' | 'teacher';

export interface SessionUser {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  note: string;
  isActive: boolean;
  mustChangePassword: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface TeacherAccount {
  id: string;
  username: string;
  fullName: string;
  note: string;
  isActive: boolean;
  assignedClassCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface AcademicYear {
  id: string;
  name: string;
  status: AcademicYearStatus;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Semester {
  id: string;
  academicYearId: string;
  name: string;
  order: number;
  status: SemesterStatus;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SchoolClass {
  id: string;
  academicYearId: string;
  academicYearName: string;
  semesterId: string;
  semesterName: string;
  name: string;
  grade: string;
  teacherUserId: string;
  teacherUsername: string;
  teacherName: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Student {
  id: string;
  classId: string;
  studentCode: string;
  fullName: string;
  gender: StudentGender;
  birthDate: string;
  note: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Violation {
  id: string;
  classId: string;
  studentId: string;
  studentCode: string;
  studentName: string;
  date: string; // YYYY-MM-DD
  content: string;
  note: string;
  severity: ViolationSeverity;
  createdBy: string;
  createdByUsername: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface StudentDossier {
  student: Student;
  violations: Violation[];
  totalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  latestDate: string | null;
}

export interface ViolationFilter {
  search: string;
  severity: 'all' | ViolationSeverity;
  dateFrom: string;
  dateTo: string;
  studentId: string;
}
