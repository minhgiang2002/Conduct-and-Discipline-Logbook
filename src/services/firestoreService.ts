import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, secondaryAuth } from '../firebase';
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
import {
  FIELD_LIMITS,
  normalizeUsername,
  usernameToAuthEmail,
} from '../utils/violationLogic';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export class AuthProviderDisabledError extends Error {
  constructor() {
    super('AUTH_EMAIL_PASSWORD_DISABLED');
    this.name = 'AuthProviderDisabledError';
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function generateId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}

function getFirebaseAuthErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err && typeof (err as { code?: unknown }).code === 'string') {
    return (err as { code: string }).code;
  }
  return '';
}

function mapAuthErrorToVietnamese(err: unknown): Error {
  const code = getFirebaseAuthErrorCode(err);
  if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
    return new AuthProviderDisabledError();
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    code === 'auth/invalid-login-credentials'
  ) {
    return new Error('Tên đăng nhập hoặc mật khẩu không đúng.');
  }
  if (code === 'auth/too-many-requests') {
    return new Error('Bạn đã thử đăng nhập quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.');
  }
  if (code === 'auth/network-request-failed') {
    return new Error('Không thể kết nối máy chủ xác thực. Vui lòng kiểm tra kết nối mạng.');
  }
  if (code === 'auth/email-already-in-use') {
    return new Error('Tên đăng nhập này đã tồn tại trong hệ thống.');
  }
  if (code === 'auth/weak-password') {
    return new Error('Mật khẩu phải có ít nhất 6 ký tự.');
  }
  return err instanceof Error ? err : new Error('Không thể xử lý yêu cầu đăng nhập.');
}

async function ensureAdminBootstrapProfile(uid: string): Promise<SessionUser> {
  const userPath = `users/${uid}`;
  try {
    const existingSnap = await getDoc(doc(db, 'users', uid));
    if (existingSnap.exists()) {
      const data = existingSnap.data();
      return {
        id: uid,
        username: String(data.username || 'admin'),
        fullName: String(data.fullName || 'Quản trị viên nhà trường'),
        role: data.role === 'admin' ? 'admin' : 'teacher',
        note: String(data.note || ''),
        isActive: data.isActive !== false,
        mustChangePassword: data.mustChangePassword === true,
      };
    }

    const batch = writeBatch(db);
    batch.set(doc(db, 'system', 'bootstrap'), {
      adminUid: uid,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid), {
      uid,
      username: 'admin',
      fullName: 'Quản trị viên nhà trường',
      role: 'admin',
      note: '',
      isActive: true,
      mustChangePassword: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      id: uid,
      username: 'admin',
      fullName: 'Quản trị viên nhà trường',
      role: 'admin',
      note: '',
      isActive: true,
      mustChangePassword: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function loadSessionUserProfile(uid: string): Promise<SessionUser | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) {
      if (auth.currentUser?.email === usernameToAuthEmail('admin')) {
        return await ensureAdminBootstrapProfile(uid);
      }
      return null;
    }
    const data = snap.data();
    return {
      id: uid,
      username: String(data.username || ''),
      fullName: String(data.fullName || ''),
      role: data.role === 'admin' ? 'admin' : 'teacher',
      note: String(data.note || ''),
      isActive: data.isActive !== false,
      mustChangePassword: data.mustChangePassword === true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function loginWithUsernamePassword(usernameInput: string, password: string): Promise<SessionUser> {
  const username = normalizeUsername(usernameInput);
  if (!username || !password) {
    throw new Error('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
  }
  const email = usernameToAuthEmail(username);

  let uid = '';
  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    uid = cred.user.uid;
  } catch (err) {
    const code = getFirebaseAuthErrorCode(err);
    if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
      throw new AuthProviderDisabledError();
    }

    // One-time auto-bootstrap for initial default admin/123456
    if (
      username === 'admin' &&
      password === '123456' &&
      (code === 'auth/user-not-found' || code === 'auth/invalid-credential' || code === 'auth/invalid-login-credentials')
    ) {
      try {
        const created = await createUserWithEmailAndPassword(auth, email, '123456');
        uid = created.user.uid;
      } catch (createErr) {
        const createCode = getFirebaseAuthErrorCode(createErr);
        if (createCode === 'auth/email-already-in-use') {
          throw new Error('Tên đăng nhập hoặc mật khẩu không đúng.');
        }
        throw mapAuthErrorToVietnamese(createErr);
      }
    } else {
      throw mapAuthErrorToVietnamese(err);
    }
  }

  const profile =
    username === 'admin' ? await ensureAdminBootstrapProfile(uid) : await loadSessionUserProfile(uid);

  if (!profile) {
    await signOut(auth);
    throw new Error('Tài khoản này chưa được kích hoạt hoặc đã bị quản trị viên xóa.');
  }
  if (!profile.isActive) {
    await signOut(auth);
    throw new Error('Tài khoản này đang bị tạm khóa. Vui lòng liên hệ quản trị viên.');
  }
  return profile;
}

export async function logoutCurrentUser(): Promise<void> {
  await signOut(auth);
}

export async function changeCurrentUserPassword(
  currentPassword: string,
  newPassword: string,
  mustClearFlag: boolean
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
  }
  if (newPassword.length < FIELD_LIMITS.PASSWORD_MIN || newPassword.length > FIELD_LIMITS.PASSWORD_MAX) {
    throw new Error(`Mật khẩu mới phải từ ${FIELD_LIMITS.PASSWORD_MIN} đến ${FIELD_LIMITS.PASSWORD_MAX} ký tự.`);
  }
  if (newPassword === currentPassword) {
    throw new Error('Mật khẩu mới phải khác mật khẩu hiện tại.');
  }

  try {
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, newPassword);
  } catch (err) {
    const code = getFirebaseAuthErrorCode(err);
    if (
      code === 'auth/wrong-password' ||
      code === 'auth/invalid-credential' ||
      code === 'auth/invalid-login-credentials'
    ) {
      throw new Error('Mật khẩu hiện tại không chính xác.');
    }
    throw mapAuthErrorToVietnamese(err);
  }

  if (mustClearFlag) {
    const path = `users/${user.uid}`;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        mustChangePassword: false,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

// -----------------------------------------------------------------------------
// Admin: Teacher Accounts
// -----------------------------------------------------------------------------
export async function fetchTeachers(classesList: SchoolClass[]): Promise<TeacherAccount[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), where('role', '==', 'teacher'), limit(200));
    const snap = await getDocs(q);
    const classCounts = new Map<string, number>();
    for (const c of classesList) {
      if (c.teacherUserId) {
        classCounts.set(c.teacherUserId, (classCounts.get(c.teacherUserId) || 0) + 1);
      }
    }

    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          username: String(data.username || ''),
          fullName: String(data.fullName || ''),
          note: String(data.note || ''),
          isActive: data.isActive !== false,
          assignedClassCount: classCounts.get(d.id) || 0,
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createTeacherAccount(payload: {
  username: string;
  password: string;
  fullName: string;
  note: string;
}): Promise<TeacherAccount> {
  const username = normalizeUsername(payload.username);
  const fullName = payload.fullName.trim().slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX);
  const note = payload.note.trim().slice(0, FIELD_LIMITS.TEACHER_NOTE_MAX);
  const email = usernameToAuthEmail(username);

  let teacherUid = '';
  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, email, payload.password);
    teacherUid = cred.user.uid;
    await signOut(secondaryAuth);
  } catch (err) {
    const code = getFirebaseAuthErrorCode(err);
    if (code === 'auth/email-already-in-use') {
      throw new Error(`Tên đăng nhập "@${username}" đã tồn tại. Vui lòng chọn tên đăng nhập khác.`);
    }
    throw mapAuthErrorToVietnamese(err);
  }

  const path = `users/${teacherUid}`;
  try {
    await setDoc(doc(db, 'users', teacherUid), {
      uid: teacherUid,
      username,
      fullName,
      role: 'teacher',
      note,
      isActive: true,
      mustChangePassword: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return {
      id: teacherUid,
      username,
      fullName,
      note,
      isActive: true,
      assignedClassCount: 0,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTeacherAccount(
  teacherId: string,
  payload: { fullName: string; note: string; isActive: boolean }
): Promise<void> {
  const path = `users/${teacherId}`;
  const fullName = payload.fullName.trim().slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX);
  const note = payload.note.trim().slice(0, FIELD_LIMITS.TEACHER_NOTE_MAX);
  try {
    await updateDoc(doc(db, 'users', teacherId), {
      fullName,
      note,
      isActive: payload.isActive,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTeacherAccount(teacherId: string, classesList: SchoolClass[]): Promise<void> {
  const path = `users/${teacherId}`;
  try {
    const assigned = classesList.filter((c) => c.teacherUserId === teacherId);
    for (const cls of assigned) {
      await updateDoc(doc(db, 'classes', cls.id), {
        teacherUserId: '',
        teacherUsername: '',
        teacherName: 'Chưa phân công',
        updatedAt: serverTimestamp(),
      });
    }
    await deleteDoc(doc(db, 'users', teacherId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// Admin: Academic Years & Semesters
// -----------------------------------------------------------------------------
export async function fetchAcademicYears(): Promise<AcademicYear[]> {
  const path = 'academicYears';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name || ''),
          status: (data.status === 'archived' ? 'archived' : 'active') as AcademicYearStatus,
          createdBy: String(data.createdBy || ''),
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt),
        };
      })
      .sort((a, b) => b.name.localeCompare(a.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAcademicYear(name: string, status: AcademicYearStatus): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Vui lòng đăng nhập.');
  const id = generateId('ay');
  const path = `academicYears/${id}`;
  try {
    await setDoc(doc(db, 'academicYears', id), {
      name: name.trim().slice(0, FIELD_LIMITS.YEAR_NAME_MAX),
      status,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAcademicYearStatus(yearId: string, status: AcademicYearStatus): Promise<void> {
  const path = `academicYears/${yearId}`;
  try {
    await updateDoc(doc(db, 'academicYears', yearId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAcademicYearCascade(
  yearId: string,
  semesters: Semester[],
  classesList: SchoolClass[]
): Promise<void> {
  const path = `academicYears/${yearId}`;
  try {
    const targetClasses = classesList.filter((c) => c.academicYearId === yearId);
    for (const cls of targetClasses) {
      await deleteClassCascade(cls.id);
    }
    const targetSems = semesters.filter((s) => s.academicYearId === yearId);
    for (const sem of targetSems) {
      await deleteDoc(doc(db, 'semesters', sem.id));
    }
    await deleteDoc(doc(db, 'academicYears', yearId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchSemesters(): Promise<Semester[]> {
  const path = 'semesters';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          academicYearId: String(data.academicYearId || ''),
          name: String(data.name || ''),
          order: Number(data.order || 1),
          status: (data.status === 'closed' ? 'closed' : 'active') as SemesterStatus,
          createdBy: String(data.createdBy || ''),
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt),
        };
      })
      .sort((a, b) => (a.order !== b.order ? a.order - b.order : a.name.localeCompare(b.name)));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSemester(
  academicYearId: string,
  name: string,
  order: number,
  status: SemesterStatus
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Vui lòng đăng nhập.');
  const id = generateId('sem');
  const path = `semesters/${id}`;
  try {
    await setDoc(doc(db, 'semesters', id), {
      academicYearId,
      name: name.trim().slice(0, FIELD_LIMITS.SEMESTER_NAME_MAX),
      order: Math.max(1, Math.min(4, Math.round(order))),
      status,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSemesterStatus(semesterId: string, status: SemesterStatus): Promise<void> {
  const path = `semesters/${semesterId}`;
  try {
    await updateDoc(doc(db, 'semesters', semesterId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSemesterCascade(semesterId: string, classesList: SchoolClass[]): Promise<void> {
  const path = `semesters/${semesterId}`;
  try {
    const targetClasses = classesList.filter((c) => c.semesterId === semesterId);
    for (const cls of targetClasses) {
      await deleteClassCascade(cls.id);
    }
    await deleteDoc(doc(db, 'semesters', semesterId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// Classes
// -----------------------------------------------------------------------------
export async function fetchClassesForUser(user: SessionUser): Promise<SchoolClass[]> {
  const path = 'classes';
  try {
    const q =
      user.role === 'admin'
        ? query(collection(db, path), limit(300))
        : query(collection(db, path), where('teacherUserId', '==', user.id), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          academicYearId: String(data.academicYearId || ''),
          academicYearName: String(data.academicYearName || ''),
          semesterId: String(data.semesterId || ''),
          semesterName: String(data.semesterName || ''),
          name: String(data.name || ''),
          grade: String(data.grade || ''),
          teacherUserId: String(data.teacherUserId || ''),
          teacherUsername: String(data.teacherUsername || ''),
          teacherName: String(data.teacherName || 'Chưa phân công'),
          createdBy: String(data.createdBy || ''),
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt),
        };
      })
      .sort((a, b) => {
        if (b.academicYearName !== a.academicYearName) return b.academicYearName.localeCompare(a.academicYearName);
        if (b.semesterName !== a.semesterName) return b.semesterName.localeCompare(a.semesterName);
        return a.name.localeCompare(b.name, 'vi', { numeric: true });
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSchoolClass(payload: {
  academicYearId: string;
  academicYearName: string;
  semesterId: string;
  semesterName: string;
  name: string;
  grade: string;
  teacherUserId: string;
  teacherUsername: string;
  teacherName: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Vui lòng đăng nhập.');
  const id = generateId('cls');
  const path = `classes/${id}`;
  try {
    await setDoc(doc(db, 'classes', id), {
      academicYearId: payload.academicYearId,
      academicYearName: payload.academicYearName.trim().slice(0, FIELD_LIMITS.YEAR_NAME_MAX),
      semesterId: payload.semesterId,
      semesterName: payload.semesterName.trim().slice(0, FIELD_LIMITS.SEMESTER_NAME_MAX),
      name: payload.name.trim().slice(0, FIELD_LIMITS.CLASS_NAME_MAX),
      grade: payload.grade.trim().slice(0, FIELD_LIMITS.GRADE_MAX),
      teacherUserId: payload.teacherUserId || '',
      teacherUsername: payload.teacherUsername ? normalizeUsername(payload.teacherUsername) : '',
      teacherName: (payload.teacherName || 'Chưa phân công').trim().slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX),
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSchoolClass(
  classId: string,
  payload: {
    academicYearId: string;
    academicYearName: string;
    semesterId: string;
    semesterName: string;
    name: string;
    grade: string;
    teacherUserId: string;
    teacherUsername: string;
    teacherName: string;
  }
): Promise<void> {
  const path = `classes/${classId}`;
  try {
    await updateDoc(doc(db, 'classes', classId), {
      academicYearId: payload.academicYearId,
      academicYearName: payload.academicYearName.trim().slice(0, FIELD_LIMITS.YEAR_NAME_MAX),
      semesterId: payload.semesterId,
      semesterName: payload.semesterName.trim().slice(0, FIELD_LIMITS.SEMESTER_NAME_MAX),
      name: payload.name.trim().slice(0, FIELD_LIMITS.CLASS_NAME_MAX),
      grade: payload.grade.trim().slice(0, FIELD_LIMITS.GRADE_MAX),
      teacherUserId: payload.teacherUserId || '',
      teacherUsername: payload.teacherUsername ? normalizeUsername(payload.teacherUsername) : '',
      teacherName: (payload.teacherName || 'Chưa phân công').trim().slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteClassCascade(classId: string): Promise<void> {
  const path = `classes/${classId}`;
  try {
    const vioSnap = await getDocs(
      query(collection(db, `classes/${classId}/violations`), where('classId', '==', classId), limit(500))
    );
    for (const d of vioSnap.docs) {
      await deleteDoc(d.ref);
    }
    const stuSnap = await getDocs(
      query(collection(db, `classes/${classId}/students`), where('classId', '==', classId), limit(500))
    );
    for (const d of stuSnap.docs) {
      await deleteDoc(d.ref);
    }
    await deleteDoc(doc(db, 'classes', classId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// Class Students & Violations
// -----------------------------------------------------------------------------
export async function fetchClassData(classId: string): Promise<{ students: Student[]; violations: Violation[] }> {
  const studentsPath = `classes/${classId}/students`;
  const violationsPath = `classes/${classId}/violations`;
  let students: Student[] = [];
  let violations: Violation[] = [];

  try {
    const stuSnap = await getDocs(
      query(collection(db, studentsPath), where('classId', '==', classId), limit(300))
    );
    students = stuSnap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          classId: String(data.classId || classId),
          studentCode: String(data.studentCode || ''),
          fullName: String(data.fullName || ''),
          gender: (['Nam', 'Nữ', 'Khác'].includes(data.gender) ? data.gender : 'Nam') as StudentGender,
          birthDate: String(data.birthDate || ''),
          note: String(data.note || ''),
          createdBy: String(data.createdBy || ''),
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt),
        };
      })
      .sort((a, b) => a.studentCode.localeCompare(b.studentCode, 'vi', { numeric: true }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, studentsPath);
  }

  try {
    const vioSnap = await getDocs(
      query(collection(db, violationsPath), where('classId', '==', classId), limit(500))
    );
    violations = vioSnap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          classId: String(data.classId || classId),
          studentId: String(data.studentId || ''),
          studentCode: String(data.studentCode || ''),
          studentName: String(data.studentName || ''),
          date: String(data.date || ''),
          content: String(data.content || ''),
          note: String(data.note || ''),
          severity: (['low', 'medium', 'high'].includes(data.severity) ? data.severity : 'low') as ViolationSeverity,
          createdBy: String(data.createdBy || ''),
          createdByUsername: String(data.createdByUsername || ''),
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt),
        };
      })
      .sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt)));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, violationsPath);
  }

  return { students, violations };
}

export async function createStudent(
  classId: string,
  payload: { studentCode: string; fullName: string; gender: StudentGender; birthDate: string; note: string }
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Vui lòng đăng nhập.');
  const id = generateId('stu');
  const path = `classes/${classId}/students/${id}`;
  try {
    await setDoc(doc(db, `classes/${classId}/students`, id), {
      classId,
      studentCode: payload.studentCode.trim().slice(0, FIELD_LIMITS.STUDENT_CODE_MAX),
      fullName: payload.fullName.trim().slice(0, FIELD_LIMITS.STUDENT_NAME_MAX),
      gender: payload.gender,
      birthDate: payload.birthDate.trim(),
      note: payload.note.trim().slice(0, FIELD_LIMITS.STUDENT_NOTE_MAX),
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function bulkCreateStudents(
  classId: string,
  list: { studentCode: string; fullName: string; gender: StudentGender; birthDate: string; note: string }[]
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Vui lòng đăng nhập.');
  const path = `classes/${classId}/students`;
  try {
    const batch = writeBatch(db);
    for (const item of list.slice(0, 60)) {
      const id = generateId('stu');
      batch.set(doc(db, `classes/${classId}/students`, id), {
        classId,
        studentCode: item.studentCode.trim().slice(0, FIELD_LIMITS.STUDENT_CODE_MAX),
        fullName: item.fullName.trim().slice(0, FIELD_LIMITS.STUDENT_NAME_MAX),
        gender: item.gender,
        birthDate: item.birthDate.trim(),
        note: item.note.trim().slice(0, FIELD_LIMITS.STUDENT_NOTE_MAX),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateStudent(
  classId: string,
  studentId: string,
  payload: { studentCode: string; fullName: string; gender: StudentGender; birthDate: string; note: string }
): Promise<void> {
  const path = `classes/${classId}/students/${studentId}`;
  try {
    await updateDoc(doc(db, `classes/${classId}/students`, studentId), {
      studentCode: payload.studentCode.trim().slice(0, FIELD_LIMITS.STUDENT_CODE_MAX),
      fullName: payload.fullName.trim().slice(0, FIELD_LIMITS.STUDENT_NAME_MAX),
      gender: payload.gender,
      birthDate: payload.birthDate.trim(),
      note: payload.note.trim().slice(0, FIELD_LIMITS.STUDENT_NOTE_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStudentCascade(
  classId: string,
  studentId: string,
  violations: Violation[]
): Promise<void> {
  const path = `classes/${classId}/students/${studentId}`;
  try {
    const related = violations.filter((v) => v.studentId === studentId);
    for (const v of related) {
      await deleteDoc(doc(db, `classes/${classId}/violations`, v.id));
    }
    await deleteDoc(doc(db, `classes/${classId}/students`, studentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createViolation(
  classId: string,
  createdByUsername: string,
  payload: {
    studentId: string;
    studentCode: string;
    studentName: string;
    date: string;
    content: string;
    note: string;
    severity: ViolationSeverity;
  }
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Vui lòng đăng nhập.');
  const id = generateId('vio');
  const path = `classes/${classId}/violations/${id}`;
  try {
    await setDoc(doc(db, `classes/${classId}/violations`, id), {
      classId,
      studentId: payload.studentId,
      studentCode: payload.studentCode.trim().slice(0, FIELD_LIMITS.STUDENT_CODE_MAX),
      studentName: payload.studentName.trim().slice(0, FIELD_LIMITS.STUDENT_NAME_MAX),
      date: payload.date.trim(),
      content: payload.content.trim().slice(0, FIELD_LIMITS.VIOLATION_CONTENT_MAX),
      note: payload.note.trim().slice(0, FIELD_LIMITS.VIOLATION_NOTE_MAX),
      severity: payload.severity,
      createdBy: uid,
      createdByUsername: normalizeUsername(createdByUsername),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateViolation(
  classId: string,
  violationId: string,
  payload: {
    studentId: string;
    studentCode: string;
    studentName: string;
    date: string;
    content: string;
    note: string;
    severity: ViolationSeverity;
  }
): Promise<void> {
  const path = `classes/${classId}/violations/${violationId}`;
  try {
    await updateDoc(doc(db, `classes/${classId}/violations`, violationId), {
      studentId: payload.studentId,
      studentCode: payload.studentCode.trim().slice(0, FIELD_LIMITS.STUDENT_CODE_MAX),
      studentName: payload.studentName.trim().slice(0, FIELD_LIMITS.STUDENT_NAME_MAX),
      date: payload.date.trim(),
      content: payload.content.trim().slice(0, FIELD_LIMITS.VIOLATION_CONTENT_MAX),
      note: payload.note.trim().slice(0, FIELD_LIMITS.VIOLATION_NOTE_MAX),
      severity: payload.severity,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteViolation(classId: string, violationId: string): Promise<void> {
  const path = `classes/${classId}/violations/${violationId}`;
  try {
    await deleteDoc(doc(db, `classes/${classId}/violations`, violationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
