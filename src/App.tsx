import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  BookOpenCheck,
  CalendarRange,
  ClipboardList,
  GraduationCap,
  KeyRound,
  LogOut,
  Menu,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { auth } from './firebase';
import {
  AuthProviderDisabledError,
  bulkCreateStudents,
  changeCurrentUserPassword,
  createAcademicYear,
  createSchoolClass,
  createSemester,
  createStudent,
  createTeacherAccount,
  createViolation,
  deleteAcademicYearCascade,
  deleteClassCascade,
  deleteSemesterCascade,
  deleteStudentCascade,
  deleteTeacherAccount,
  deleteViolation,
  fetchAcademicYears,
  fetchClassData,
  fetchClassesForUser,
  fetchSemesters,
  fetchTeachers,
  loadSessionUserProfile,
  loginWithUsernamePassword,
  logoutCurrentUser,
  updateAcademicYearStatus,
  updateSchoolClass,
  updateSemesterStatus,
  updateStudent,
  updateTeacherAccount,
  updateViolation,
} from './services/firestoreService';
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
} from './types';
import { LoginScreen } from './components/LoginScreen';
import { AdminWorkspace, type AdminSection } from './components/AdminWorkspace';
import { ClassWorkspace, type ClassTab } from './components/ClassWorkspace';
import { ChangePasswordModal } from './components/Modals';

export default function App() {
  // Firebase Authentication readiness & session user
  const [authReady, setAuthReady] = useState(false);
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authProviderDisabled, setAuthProviderDisabled] = useState(false);

  // Firestore data state
  const [teachers, setTeachers] = useState<TeacherAccount[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [violations, setViolations] = useState<Violation[]>([]);
  const [classDataLoading, setClassDataLoading] = useState(false);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);

  // Navigation & UI state
  const [adminSection, setAdminSection] = useState<AdminSection>('classes');
  const [selectedYearId, setSelectedYearId] = useState<string>('');
  const [selectedSemesterId, setSelectedSemesterId] = useState<string>('');
  const [activeClassId, setActiveClassId] = useState<string | null>(null);
  const [classTab, setClassTab] = useState<ClassTab>('class_ledger');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [changePassModalOpen, setChangePassModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const isAdmin = sessionUser?.role === 'admin';

  const notify = (msg: string) => {
    setToastMessage(msg);
  };

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const handleDataError = useCallback((err: unknown) => {
    const raw = err instanceof Error ? err.message : 'Đã xảy ra lỗi khi đồng bộ dữ liệu.';
    if (raw.includes('Missing or insufficient permissions')) {
      setRuntimeError('Tài khoản không đủ quyền hoặc đã bị tạm khóa. Vui lòng kiểm tra lại với quản trị viên.');
      return;
    }
    if (raw.includes('Quota exceeded')) {
      setRuntimeError('Hệ thống tạm thời vượt hạn mức truy vấn Firestore trong ngày. Vui lòng thử lại sau.');
      return;
    }
    setRuntimeError(raw);
  }, []);

  // Auth Readiness Gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setSessionUser(null);
        setAuthReady(true);
        return;
      }
      try {
        const profile = await loadSessionUserProfile(fbUser.uid);
        if (!profile || !profile.isActive) {
          await logoutCurrentUser();
          setSessionUser(null);
          if (profile && !profile.isActive) {
            setAuthError('Tài khoản này đang bị tạm khóa. Vui lòng liên hệ quản trị viên.');
          }
        } else {
          setSessionUser(profile);
        }
      } catch (err) {
        handleDataError(err);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsubscribe();
  }, [handleDataError]);

  const refreshWorkspace = useCallback(
    async (user: SessionUser) => {
      try {
        if (user.role === 'admin') {
          const [yearsRes, semRes, clsRes] = await Promise.all([
            fetchAcademicYears(),
            fetchSemesters(),
            fetchClassesForUser(user),
          ]);
          const teacherRes = await fetchTeachers(clsRes);
          setYears(yearsRes);
          setSemesters(semRes);
          setClasses(clsRes);
          setTeachers(teacherRes);
        } else {
          const clsRes = await fetchClassesForUser(user);
          setClasses(clsRes);
        }
        setRuntimeError(null);
      } catch (err) {
        handleDataError(err);
      }
    },
    [handleDataError]
  );

  const refreshClassData = useCallback(
    async (classId: string) => {
      setClassDataLoading(true);
      try {
        const res = await fetchClassData(classId);
        setStudents(res.students);
        setViolations(res.violations);
        setRuntimeError(null);
      } catch (err) {
        handleDataError(err);
      } finally {
        setClassDataLoading(false);
      }
    },
    [handleDataError]
  );

  useEffect(() => {
    if (!authReady || !sessionUser) return;
    void refreshWorkspace(sessionUser);
  }, [authReady, sessionUser, refreshWorkspace]);

  useEffect(() => {
    if (!authReady || !sessionUser || !activeClassId) {
      setStudents([]);
      setViolations([]);
      return;
    }
    void refreshClassData(activeClassId);
  }, [authReady, sessionUser, activeClassId, refreshClassData]);

  const activeClass = useMemo(
    () => classes.find((c) => c.id === activeClassId) || null,
    [classes, activeClassId]
  );

  useEffect(() => {
    if (years.length > 0 && !selectedYearId) {
      const activeY = years.find((y) => y.status === 'active') || years[0];
      setSelectedYearId(activeY.id);
    }
  }, [years, selectedYearId]);

  useEffect(() => {
    if (!sessionUser || isAdmin) return;
    if (classes.length > 0 && !activeClass) {
      setActiveClassId(classes[0].id);
      setClassTab('class_ledger');
    }
  }, [sessionUser, isAdmin, classes, activeClass]);

  const handleLogin = async (username: string, password: string) => {
    setAuthError(null);
    setAuthProviderDisabled(false);
    setAuthLoading(true);
    try {
      const profile = await loginWithUsernamePassword(username, password);
      setSessionUser(profile);
      setActiveClassId(null);
      setAdminSection('classes');
      setSelectedYearId('');
      setSelectedSemesterId('');
    } catch (err) {
      if (err instanceof AuthProviderDisabledError) {
        setAuthProviderDisabled(true);
      } else {
        setAuthError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await logoutCurrentUser();
    setSessionUser(null);
    setActiveClassId(null);
    setClasses([]);
    setYears([]);
    setSemesters([]);
    setTeachers([]);
    setStudents([]);
    setViolations([]);
    setRuntimeError(null);
    setMobileMenuOpen(false);
  };

  const handleChangePassword = async (currentPassword: string, newPassword: string) => {
    if (!sessionUser) return;
    await changeCurrentUserPassword(currentPassword, newPassword, sessionUser.mustChangePassword);
    setSessionUser((prev) => (prev ? { ...prev, mustChangePassword: false } : null));
    notify('Đã đổi mật khẩu thành công.');
  };

  // ===========================================================================
  // Admin CRUD Handlers
  // ===========================================================================
  const handleCreateYear = async (name: string, status: AcademicYearStatus) => {
    if (!sessionUser) return;
    await createAcademicYear(name, status);
    await refreshWorkspace(sessionUser);
    notify(`Đã thêm năm học ${name}.`);
  };

  const handleToggleYearStatus = async (year: AcademicYear) => {
    if (!sessionUser) return;
    const nextStatus: AcademicYearStatus = year.status === 'active' ? 'archived' : 'active';
    await updateAcademicYearStatus(year.id, nextStatus);
    await refreshWorkspace(sessionUser);
    notify(`Đã cập nhật trạng thái năm học ${year.name}.`);
  };

  const handleDeleteYear = async (id: string) => {
    if (!sessionUser) return;
    await deleteAcademicYearCascade(id, semesters, classes);
    if (selectedYearId === id) setSelectedYearId('');
    await refreshWorkspace(sessionUser);
    notify('Đã xóa năm học.');
  };

  const handleCreateSemester = async (academicYearId: string, name: string, order: number, status: SemesterStatus) => {
    if (!sessionUser) return;
    await createSemester(academicYearId, name, order, status);
    await refreshWorkspace(sessionUser);
    notify(`Đã thêm ${name}.`);
  };

  const handleToggleSemesterStatus = async (sem: Semester) => {
    if (!sessionUser) return;
    const nextStatus: SemesterStatus = sem.status === 'active' ? 'closed' : 'active';
    await updateSemesterStatus(sem.id, nextStatus);
    await refreshWorkspace(sessionUser);
    notify(`Đã cập nhật trạng thái ${sem.name}.`);
  };

  const handleDeleteSemester = async (id: string) => {
    if (!sessionUser) return;
    await deleteSemesterCascade(id, classes);
    if (selectedSemesterId === id) setSelectedSemesterId('');
    await refreshWorkspace(sessionUser);
    notify('Đã xóa học kì.');
  };

  const handleCreateClass = async (payload: {
    academicYearId: string;
    semesterId: string;
    name: string;
    grade: string;
    teacherUserId: string;
  }) => {
    if (!sessionUser) return;
    const yearObj = years.find((y) => y.id === payload.academicYearId);
    const semObj = semesters.find((s) => s.id === payload.semesterId);
    const teacherObj = teachers.find((t) => t.id === payload.teacherUserId);
    if (!yearObj || !semObj) throw new Error('Năm học hoặc học kì không hợp lệ.');

    await createSchoolClass({
      academicYearId: yearObj.id,
      academicYearName: yearObj.name,
      semesterId: semObj.id,
      semesterName: semObj.name,
      name: payload.name,
      grade: payload.grade,
      teacherUserId: teacherObj?.id || '',
      teacherUsername: teacherObj?.username || '',
      teacherName: teacherObj?.fullName || 'Chưa phân công',
    });
    await refreshWorkspace(sessionUser);
    notify(`Đã tạo lớp ${payload.name}.`);
  };

  const handleUpdateClass = async (
    id: string,
    payload: {
      academicYearId: string;
      semesterId: string;
      name: string;
      grade: string;
      teacherUserId: string;
    }
  ) => {
    if (!sessionUser) return;
    const yearObj = years.find((y) => y.id === payload.academicYearId);
    const semObj = semesters.find((s) => s.id === payload.semesterId);
    const teacherObj = teachers.find((t) => t.id === payload.teacherUserId);
    if (!yearObj || !semObj) throw new Error('Năm học hoặc học kì không hợp lệ.');

    await updateSchoolClass(id, {
      academicYearId: yearObj.id,
      academicYearName: yearObj.name,
      semesterId: semObj.id,
      semesterName: semObj.name,
      name: payload.name,
      grade: payload.grade,
      teacherUserId: teacherObj?.id || '',
      teacherUsername: teacherObj?.username || '',
      teacherName: teacherObj?.fullName || 'Chưa phân công',
    });
    await refreshWorkspace(sessionUser);
    notify(`Đã cập nhật lớp ${payload.name}.`);
  };

  const handleDeleteClass = async (id: string) => {
    if (!sessionUser) return;
    await deleteClassCascade(id);
    if (activeClassId === id) setActiveClassId(null);
    await refreshWorkspace(sessionUser);
    notify('Đã xóa lớp học.');
  };

  const handleCreateTeacher = async (payload: {
    username: string;
    password: string;
    fullName: string;
    note: string;
  }) => {
    if (!sessionUser) return;
    await createTeacherAccount(payload);
    await refreshWorkspace(sessionUser);
    notify(`Đã tạo tài khoản giáo viên @${payload.username}.`);
  };

  const handleUpdateTeacher = async (
    teacherId: string,
    payload: { fullName: string; note: string; isActive: boolean }
  ) => {
    if (!sessionUser) return;
    await updateTeacherAccount(teacherId, payload);
    await refreshWorkspace(sessionUser);
    notify('Đã cập nhật tài khoản giáo viên.');
  };

  const handleDeleteTeacher = async (teacherId: string) => {
    if (!sessionUser) return;
    await deleteTeacherAccount(teacherId, classes);
    await refreshWorkspace(sessionUser);
    notify('Đã xóa tài khoản giáo viên.');
  };

  // ===========================================================================
  // Class Roster & Violation CRUD Handlers
  // ===========================================================================
  const handleCreateStudent = async (payload: {
    studentCode: string;
    fullName: string;
    gender: StudentGender;
    birthDate: string;
    note: string;
  }) => {
    if (!activeClassId) return;
    await createStudent(activeClassId, payload);
    await refreshClassData(activeClassId);
  };

  const handleBulkCreateStudents = async (
    list: {
      studentCode: string;
      fullName: string;
      gender: StudentGender;
      birthDate: string;
      note: string;
    }[]
  ) => {
    if (!activeClassId) return;
    await bulkCreateStudents(activeClassId, list);
    await refreshClassData(activeClassId);
  };

  const handleUpdateStudent = async (
    studentId: string,
    payload: {
      studentCode: string;
      fullName: string;
      gender: StudentGender;
      birthDate: string;
      note: string;
    }
  ) => {
    if (!activeClassId) return;
    await updateStudent(activeClassId, studentId, payload);
    await refreshClassData(activeClassId);
  };

  const handleDeleteStudent = async (studentId: string) => {
    if (!activeClassId) return;
    await deleteStudentCascade(activeClassId, studentId, violations);
    await refreshClassData(activeClassId);
    notify('Đã xóa học sinh khỏi danh sách lớp.');
  };

  const handleCreateViolation = async (payload: {
    studentId: string;
    studentCode: string;
    studentName: string;
    date: string;
    content: string;
    note: string;
    severity: ViolationSeverity;
  }) => {
    if (!activeClassId || !sessionUser) return;
    await createViolation(activeClassId, sessionUser.username, payload);
    await refreshClassData(activeClassId);
  };

  const handleUpdateViolation = async (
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
  ) => {
    if (!activeClassId) return;
    await updateViolation(activeClassId, violationId, payload);
    await refreshClassData(activeClassId);
  };

  const handleDeleteViolation = async (violationId: string) => {
    if (!activeClassId) return;
    await deleteViolation(activeClassId, violationId);
    await refreshClassData(activeClassId);
    notify('Đã xóa lượt vi phạm.');
  };

  // ===========================================================================
  // Render Gate
  // ===========================================================================
  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm font-medium text-slate-500">Đang khởi tạo hệ thống...</div>
      </div>
    );
  }

  if (!sessionUser) {
    return (
      <LoginScreen
        loading={authLoading}
        errorMessage={authError}
        authProviderDisabled={authProviderDisabled}
        onLogin={handleLogin}
      />
    );
  }

  const breadcrumb = activeClass
    ? `Năm học ${activeClass.academicYearName} / ${activeClass.semesterName} / Lớp ${activeClass.name}`
    : adminSection === 'classes'
    ? 'Quản trị hệ thống / Lớp học & Phân công'
    : adminSection === 'structure'
    ? 'Quản trị hệ thống / Năm học & Học kì'
    : 'Quản trị hệ thống / Tài khoản giáo viên';

  const SidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      {/* Brand Wordmark */}
      <div className="h-14 px-5 border-b border-slate-200 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-blue-900 flex items-center justify-center shrink-0">
            <BookOpenCheck className="w-4 h-4 text-white" aria-hidden="true" />
          </div>
          <span
            className="font-bold text-base text-slate-900 tracking-tight whitespace-nowrap truncate"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Sổ Nề Nếp
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Đóng thanh điều hướng"
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Sections */}
      <nav aria-label="Điều hướng chính" className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {isAdmin && (
          <div>
            <p className="px-3 text-xs font-semibold text-slate-400">Quản trị toàn trường</p>
            <div className="mt-2 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setActiveClassId(null);
                  setAdminSection('classes');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  !activeClass && adminSection === 'classes'
                    ? 'bg-blue-50 text-blue-900 font-semibold'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <GraduationCap className="w-4 h-4 shrink-0" />
                <span>Lớp & Phân công</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveClassId(null);
                  setAdminSection('structure');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  !activeClass && adminSection === 'structure'
                    ? 'bg-blue-50 text-blue-900 font-semibold'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <CalendarRange className="w-4 h-4 shrink-0" />
                <span>Năm học & Học kì</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveClassId(null);
                  setAdminSection('teachers');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  !activeClass && adminSection === 'teachers'
                    ? 'bg-blue-50 text-blue-900 font-semibold'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <UserCog className="w-4 h-4 shrink-0" />
                <span>Tài khoản giáo viên</span>
              </button>
            </div>
          </div>
        )}

        {/* Classes List */}
        <div>
          <p className="px-3 text-xs font-semibold text-slate-400">
            {isAdmin ? 'Truy cập nhanh sổ lớp' : 'Lớp học được phân công'}
          </p>
          <div className="mt-2 space-y-1">
            {classes.length === 0 ? (
              <p className="px-3 py-2 text-xs text-slate-500">Chưa có lớp nào.</p>
            ) : (
              classes.map((cls) => {
                const isSelected = activeClass?.id === cls.id;
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => {
                      setActiveClassId(cls.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg transition-colors cursor-pointer ${
                      isSelected ? 'bg-blue-50 text-blue-900' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className={`text-sm truncate ${isSelected ? 'font-semibold' : 'font-medium'}`}>
                      Lớp {cls.name}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {cls.semesterName} · {cls.academicYearName}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Active Class Quick Views */}
        {activeClass && (
          <div>
            <p className="px-3 text-xs font-semibold text-slate-400">Nghiệp vụ lớp {activeClass.name}</p>
            <div className="mt-2 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setClassTab('class_ledger');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  classTab === 'class_ledger' ? 'bg-slate-100 text-slate-900 font-semibold' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <ClipboardList className="w-4 h-4 shrink-0" />
                <span>Sổ theo nguyên lớp</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setClassTab('by_student');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  classTab === 'by_student' ? 'bg-slate-100 text-slate-900 font-semibold' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Users className="w-4 h-4 shrink-0" />
                <span>Theo từng học sinh</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setClassTab('roster');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  classTab === 'roster' ? 'bg-slate-100 text-slate-900 font-semibold' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <GraduationCap className="w-4 h-4 shrink-0" />
                <span>Danh sách lớp</span>
              </button>
            </div>
          </div>
        )}
      </nav>

      {/* Account Footer */}
      <div className="p-4 border-t border-slate-200 space-y-2.5 shrink-0">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-900 truncate">{sessionUser.fullName}</div>
          <div className="text-xs font-mono text-slate-500 truncate">@{sessionUser.username}</div>
          <div className="mt-0.5 text-xs text-slate-500">
            Vai trò: <span className="font-medium text-slate-700">{isAdmin ? 'Quản trị viên' : 'Giáo viên'}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setChangePassModalOpen(true);
            setMobileMenuOpen(false);
          }}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          <KeyRound className="w-3.5 h-3.5" />
          <span>Đổi mật khẩu</span>
        </button>

        <button
          type="button"
          onClick={handleSignOut}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Đăng xuất</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Fixed Sidebar (260px) */}
      <aside className="hidden lg:block w-[260px] shrink-0 sticky top-0 h-screen">{SidebarContent}</aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" aria-hidden="true" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-50 w-[270px] max-w-[85vw] h-full">{SidebarContent}</aside>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract */}
        <header className="h-14 sticky top-0 z-20 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở thanh điều hướng"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs sm:text-sm font-medium text-slate-600 truncate">{breadcrumb}</div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && activeClass && (
              <button
                type="button"
                onClick={() => setActiveClassId(null)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                Về trang quản trị
              </button>
            )}
          </div>
        </header>

        {/* Initial Password Security Reminder */}
        {sessionUser.mustChangePassword && (
          <div className="mx-4 sm:mx-6 mt-4 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>
              Tài khoản đang sử dụng mật khẩu khởi tạo mặc định. Để đảm bảo an toàn khi đưa lên hosting, bạn nên đổi mật khẩu mới ngay.
            </span>
            <button
              type="button"
              onClick={() => setChangePassModalOpen(true)}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-md whitespace-nowrap self-start sm:self-auto cursor-pointer"
            >
              Đổi mật khẩu ngay
            </button>
          </div>
        )}

        {/* Runtime API Error Alert */}
        {runtimeError && (
          <div
            role="alert"
            className="mx-4 sm:mx-6 mt-4 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-center justify-between gap-3"
          >
            <span>{runtimeError}</span>
            <button
              type="button"
              onClick={() => setRuntimeError(null)}
              className="font-semibold underline whitespace-nowrap cursor-pointer"
            >
              Đóng
            </button>
          </div>
        )}

        {/* Toast Notification */}
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:bottom-5 z-50 sm:max-w-md bg-slate-900 text-white text-xs font-medium px-4 py-3 rounded-lg shadow-lg flex items-center justify-between gap-3"
          >
            <span>{toastMessage}</span>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              aria-label="Đóng thông báo"
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Workspace Main Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1320px] w-full mx-auto">
          {activeClass ? (
            <ClassWorkspace
              schoolClass={activeClass}
              activeTab={classTab}
              onChangeTab={setClassTab}
              students={students}
              violations={violations}
              loading={classDataLoading}
              onCreateStudent={handleCreateStudent}
              onBulkCreateStudents={handleBulkCreateStudents}
              onUpdateStudent={handleUpdateStudent}
              onDeleteStudent={handleDeleteStudent}
              onCreateViolation={handleCreateViolation}
              onUpdateViolation={handleUpdateViolation}
              onDeleteViolation={handleDeleteViolation}
              onNotify={notify}
            />
          ) : isAdmin ? (
            <AdminWorkspace
              section={adminSection}
              years={years}
              semesters={semesters}
              classes={classes}
              teachers={teachers}
              selectedYearId={selectedYearId}
              selectedSemesterId={selectedSemesterId}
              onSelectYear={(id) => {
                setSelectedYearId(id);
                setSelectedSemesterId('');
              }}
              onSelectSemester={setSelectedSemesterId}
              onChangeSection={setAdminSection}
              onOpenClass={(cls) => {
                setActiveClassId(cls.id);
                setClassTab('class_ledger');
              }}
              onCreateYear={handleCreateYear}
              onToggleYearStatus={handleToggleYearStatus}
              onDeleteYear={handleDeleteYear}
              onCreateSemester={handleCreateSemester}
              onToggleSemesterStatus={handleToggleSemesterStatus}
              onDeleteSemester={handleDeleteSemester}
              onCreateClass={handleCreateClass}
              onUpdateClass={handleUpdateClass}
              onDeleteClass={handleDeleteClass}
              onCreateTeacher={handleCreateTeacher}
              onUpdateTeacher={handleUpdateTeacher}
              onDeleteTeacher={handleDeleteTeacher}
            />
          ) : (
            <div className="max-w-lg mx-auto my-12 bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
              <h1 className="text-lg font-bold text-slate-900">Tài khoản chưa được phân công lớp</h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Tài khoản <span className="font-mono font-semibold text-slate-900">@{sessionUser.username}</span> hiện chưa được quản trị viên gán vào lớp học nào.
                Vui lòng báo với Admin nhà trường để phân quyền lớp phụ trách.
              </p>
              <div className="pt-2 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setChangePassModalOpen(true)}
                  className="px-4 py-2 text-xs font-semibold text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer"
                >
                  Đổi mật khẩu
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Đăng xuất
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      {changePassModalOpen && (
        <ChangePasswordModal
          username={sessionUser.username}
          onClose={() => setChangePassModalOpen(false)}
          onSubmit={handleChangePassword}
        />
      )}
    </div>
  );
}
