import React, { useMemo, useState } from 'react';
import { ArrowRight, Pencil, Plus, Search, Trash2, UserPlus } from 'lucide-react';
import type {
  AcademicYear,
  AcademicYearStatus,
  SchoolClass,
  Semester,
  SemesterStatus,
  TeacherAccount,
} from '../types';
import { FIELD_LIMITS } from '../utils/violationLogic';
import { ClassModal, ConfirmDeleteModal, TeacherAccountModal } from './Modals';

export type AdminSection = 'classes' | 'structure' | 'teachers';

interface AdminWorkspaceProps {
  section: AdminSection;
  years: AcademicYear[];
  semesters: Semester[];
  classes: SchoolClass[];
  teachers: TeacherAccount[];
  selectedYearId: string;
  selectedSemesterId: string;
  onSelectYear: (id: string) => void;
  onSelectSemester: (id: string) => void;
  onChangeSection: (section: AdminSection) => void;
  onOpenClass: (schoolClass: SchoolClass) => void;
  onCreateYear: (name: string, status: AcademicYearStatus) => Promise<void>;
  onToggleYearStatus: (year: AcademicYear) => Promise<void>;
  onDeleteYear: (id: string) => Promise<void>;
  onCreateSemester: (academicYearId: string, name: string, order: number, status: SemesterStatus) => Promise<void>;
  onToggleSemesterStatus: (semester: Semester) => Promise<void>;
  onDeleteSemester: (id: string) => Promise<void>;
  onCreateClass: (payload: {
    academicYearId: string;
    semesterId: string;
    name: string;
    grade: string;
    teacherUserId: string;
  }) => Promise<void>;
  onUpdateClass: (
    id: string,
    payload: {
      academicYearId: string;
      semesterId: string;
      name: string;
      grade: string;
      teacherUserId: string;
    }
  ) => Promise<void>;
  onDeleteClass: (id: string) => Promise<void>;
  onCreateTeacher: (payload: {
    username: string;
    password: string;
    fullName: string;
    note: string;
  }) => Promise<void>;
  onUpdateTeacher: (
    teacherId: string,
    payload: { fullName: string; note: string; isActive: boolean; newPassword?: string }
  ) => Promise<void>;
  onDeleteTeacher: (teacherId: string) => Promise<void>;
}

export const AdminWorkspace: React.FC<AdminWorkspaceProps> = ({
  section,
  years,
  semesters,
  classes,
  teachers,
  selectedYearId,
  selectedSemesterId,
  onSelectYear,
  onSelectSemester,
  onChangeSection,
  onOpenClass,
  onCreateYear,
  onToggleYearStatus,
  onDeleteYear,
  onCreateSemester,
  onToggleSemesterStatus,
  onDeleteSemester,
  onCreateClass,
  onUpdateClass,
  onDeleteClass,
  onCreateTeacher,
  onUpdateTeacher,
  onDeleteTeacher,
}) => {
  const [search, setSearch] = useState('');
  const [teacherSearch, setTeacherSearch] = useState('');
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<SchoolClass | null>(null);
  const [teacherModalOpen, setTeacherModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<TeacherAccount | null>(null);
  const [deletingTarget, setDeletingTarget] = useState<{
    title: string;
    description: string;
    action: () => Promise<void>;
  } | null>(null);

  // Academic year & semester form states
  const [newYearName, setNewYearName] = useState('');
  const [yearError, setYearError] = useState<string | null>(null);
  const [newSemName, setNewSemName] = useState('');
  const [newSemOrder, setNewSemOrder] = useState(1);
  const [semError, setSemError] = useState<string | null>(null);

  const filteredSemesters = useMemo(
    () => (selectedYearId ? semesters.filter((s) => s.academicYearId === selectedYearId) : semesters),
    [semesters, selectedYearId]
  );

  const filteredClasses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return classes.filter((c) => {
      if (selectedYearId && c.academicYearId !== selectedYearId) return false;
      if (selectedSemesterId && c.semesterId !== selectedSemesterId) return false;
      if (q) {
        const hay = `${c.name} ${c.grade} ${c.teacherName} ${c.teacherUsername}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [classes, selectedYearId, selectedSemesterId, search]);

  const filteredTeachers = useMemo(() => {
    const q = teacherSearch.trim().toLowerCase();
    if (!q) return teachers;
    return teachers.filter((t) => `${t.username} ${t.fullName} ${t.note}`.toLowerCase().includes(q));
  }, [teachers, teacherSearch]);

  const handleAddYear = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newYearName.trim();
    if (trimmed.length < FIELD_LIMITS.YEAR_NAME_MIN || trimmed.length > FIELD_LIMITS.YEAR_NAME_MAX) {
      setYearError('Tên năm học phải từ 4 đến 50 ký tự (VD: 2025-2026).');
      return;
    }
    setYearError(null);
    await onCreateYear(trimmed, 'active');
    setNewYearName('');
  };

  const handleAddSemester = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetYear = selectedYearId || years[0]?.id;
    if (!targetYear) {
      setSemError('Vui lòng tạo hoặc chọn một năm học trước.');
      return;
    }
    const trimmed = newSemName.trim();
    if (trimmed.length < FIELD_LIMITS.SEMESTER_NAME_MIN || trimmed.length > FIELD_LIMITS.SEMESTER_NAME_MAX) {
      setSemError('Tên học kì phải từ 2 đến 50 ký tự (VD: Học kì 1).');
      return;
    }
    setSemError(null);
    await onCreateSemester(targetYear, trimmed, newSemOrder, 'active');
    setNewSemName('');
    setNewSemOrder((prev) => Math.min(4, prev + 1));
  };

  return (
    <div className="space-y-6">
      {/* KPI Overview Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Năm học</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 font-mono tabular-nums">{years.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Học kì</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 font-mono tabular-nums">{semesters.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Tổng số lớp học</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 font-mono tabular-nums">{classes.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Tài khoản giáo viên</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 font-mono tabular-nums">{teachers.length}</p>
        </div>
      </div>

      {/* SECTION 1: CLASSES & TEACHER ASSIGNMENT */}
      {section === 'classes' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Danh sách lớp học & phân công giáo viên</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tạo lớp theo năm học, học kì và gán tài khoản giáo viên phụ trách cho từng lớp.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingClass(null);
                setClassModalOpen(true);
              }}
              disabled={years.length === 0 || semesters.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm lớp học</span>
            </button>
          </div>

          {/* Filters */}
          <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                aria-label="Tìm kiếm lớp học hoặc giáo viên"
                placeholder="Tìm theo tên lớp, khối, tên hoặc tài khoản giáo viên..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
              />
            </div>
            <select
              aria-label="Lọc theo năm học"
              value={selectedYearId}
              onChange={(e) => onSelectYear(e.target.value)}
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
            >
              <option value="">Tất cả năm học</option>
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  Năm học {y.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Lọc theo học kì"
              value={selectedSemesterId}
              onChange={(e) => onSelectSemester(e.target.value)}
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
            >
              <option value="">Tất cả học kì</option>
              {filteredSemesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {filteredClasses.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <p className="text-sm font-medium text-slate-900">
                {years.length === 0 || semesters.length === 0
                  ? 'Chưa có Năm học hoặc Học kì để tạo lớp'
                  : 'Chưa có lớp học nào'}
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {years.length === 0 || semesters.length === 0
                  ? 'Bước 1: Tạo Năm học và Học kì. Bước 2: Tạo tài khoản giáo viên. Bước 3: Thêm lớp và phân công.'
                  : 'Nhấn "Thêm lớp học" để tạo lớp mới và gán tài khoản giáo viên đăng nhập.'}
              </p>
              {(years.length === 0 || semesters.length === 0) && (
                <button
                  type="button"
                  onClick={() => onChangeSection('structure')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 cursor-pointer"
                >
                  <span>Thiết lập Năm học & Học kì</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left" data-testid="admin-classes-table">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="px-6 py-3 font-semibold">Lớp</th>
                    <th className="px-4 py-3 font-semibold">Năm học / Học kì</th>
                    <th className="px-4 py-3 font-semibold">Giáo viên phụ trách</th>
                    <th className="px-4 py-3 font-semibold">Tài khoản đăng nhập</th>
                    <th className="px-6 py-3 font-semibold text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredClasses.map((cls) => (
                    <tr key={cls.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-6 py-3.5">
                        <div className="font-semibold text-slate-900">{cls.name}</div>
                        <div className="text-xs text-slate-500">{cls.grade}</div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">
                        <span className="font-mono tabular-nums">{cls.academicYearName}</span>
                        <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                        <span>{cls.semesterName}</span>
                      </td>
                      <td className="px-4 py-3.5 font-medium text-slate-900">{cls.teacherName}</td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-600">
                        {cls.teacherUsername ? `@${cls.teacherUsername}` : 'Chưa gán'}
                      </td>
                      <td className="px-6 py-3.5">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenClass(cls)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-md whitespace-nowrap cursor-pointer"
                          >
                            <span>Mở sổ lớp</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingClass(cls);
                              setClassModalOpen(true);
                            }}
                            aria-label={`Chỉnh sửa lớp ${cls.name}`}
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeletingTarget({
                                title: `Xóa lớp ${cls.name}?`,
                                description: `Toàn bộ danh sách học sinh và lịch sử vi phạm của lớp ${cls.name} (${cls.semesterName} · ${cls.academicYearName}) sẽ bị xóa vĩnh viễn.`,
                                action: () => onDeleteClass(cls.id),
                              })
                            }
                            aria-label={`Xóa lớp ${cls.name}`}
                            className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* SECTION 2: ACADEMIC YEARS & SEMESTERS */}
      {section === 'structure' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Academic Years */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">Quản lý Năm học</h2>
              <p className="text-xs text-slate-500 mt-0.5">Tạo năm học mới và chọn năm học để quản lý học kì tương ứng.</p>
            </div>
            <form onSubmit={handleAddYear} className="px-6 py-4 bg-slate-50 border-b border-slate-200 space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label="Tên năm học mới"
                  placeholder="VD: 2025-2026"
                  value={newYearName}
                  onChange={(e) => setNewYearName(e.target.value)}
                  maxLength={FIELD_LIMITS.YEAR_NAME_MAX}
                  className="flex-1 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                />
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 whitespace-nowrap cursor-pointer"
                >
                  Thêm năm học
                </button>
              </div>
              {yearError && <p className="text-xs text-red-700">{yearError}</p>}
            </form>

            <div className="divide-y divide-slate-200">
              {years.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">Chưa có năm học nào.</p>
              ) : (
                years.map((y) => {
                  const isSelected = y.id === selectedYearId;
                  return (
                    <div
                      key={y.id}
                      className={`px-6 py-3.5 flex items-center justify-between gap-3 ${isSelected ? 'bg-blue-50/50' : ''}`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectYear(y.id)}
                        className="text-left flex-1 cursor-pointer"
                      >
                        <div className="text-sm font-semibold text-slate-900 font-mono tabular-nums">{y.name}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {y.status === 'active' ? 'Đang hoạt động' : 'Đã lưu trữ'}
                        </div>
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onToggleYearStatus(y)}
                          className="px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                        >
                          {y.status === 'active' ? 'Lưu trữ' : 'Mở lại'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeletingTarget({
                              title: `Xóa năm học ${y.name}?`,
                              description: 'Thao tác này sẽ xóa toàn bộ học kì, lớp học và dữ liệu vi phạm thuộc năm học này.',
                              action: () => onDeleteYear(y.id),
                            })
                          }
                          aria-label={`Xóa năm học ${y.name}`}
                          className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Semesters */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">
                Quản lý Học kì
                {selectedYearId && years.find((y) => y.id === selectedYearId)
                  ? ` · ${years.find((y) => y.id === selectedYearId)?.name}`
                  : ''}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Thiết lập Học kì 1, Học kì 2 cho năm học đang chọn.
              </p>
            </div>
            <form onSubmit={handleAddSemester} className="px-6 py-4 bg-slate-50 border-b border-slate-200 space-y-2">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  aria-label="Tên học kì mới"
                  placeholder="VD: Học kì 1"
                  value={newSemName}
                  onChange={(e) => setNewSemName(e.target.value)}
                  maxLength={FIELD_LIMITS.SEMESTER_NAME_MAX}
                  className="flex-1 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                />
                <select
                  aria-label="Thứ tự học kì"
                  value={newSemOrder}
                  onChange={(e) => setNewSemOrder(Number(e.target.value))}
                  className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                >
                  <option value={1}>Kì 1</option>
                  <option value={2}>Kì 2</option>
                  <option value={3}>Kì 3</option>
                  <option value={4}>Kì 4</option>
                </select>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 whitespace-nowrap cursor-pointer"
                >
                  Thêm học kì
                </button>
              </div>
              {semError && <p className="text-xs text-red-700">{semError}</p>}
            </form>

            <div className="divide-y divide-slate-200">
              {filteredSemesters.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">Chưa có học kì nào cho năm học này.</p>
              ) : (
                filteredSemesters.map((s) => {
                  const parentYear = years.find((y) => y.id === s.academicYearId);
                  return (
                    <div key={s.id} className="px-6 py-3.5 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold text-slate-900">{s.name}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          <span>{parentYear?.name || '—'}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{s.status === 'active' ? 'Đang mở' : 'Đã khóa'}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onToggleSemesterStatus(s)}
                          className="px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                        >
                          {s.status === 'active' ? 'Khóa kì' : 'Mở lại'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeletingTarget({
                              title: `Xóa ${s.name}?`,
                              description: 'Thao tác này sẽ xóa toàn bộ lớp và vi phạm thuộc học kì này.',
                              action: () => onDeleteSemester(s.id),
                            })
                          }
                          aria-label={`Xóa ${s.name}`}
                          className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}

      {/* SECTION 3: TEACHER ACCOUNTS MANAGEMENT */}
      {section === 'teachers' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Quản lý tài khoản Giáo viên</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tạo tài khoản đăng nhập (tên đăng nhập, mật khẩu, ghi chú) cho từng giáo viên và đặt lại mật khẩu khi cần.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingTeacher(null);
                setTeacherModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Tạo tài khoản giáo viên</span>
            </button>
          </div>

          <div className="px-6 py-3 bg-slate-50 border-b border-slate-200">
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                aria-label="Tìm kiếm tài khoản giáo viên"
                placeholder="Tìm theo tên đăng nhập, họ tên hoặc ghi chú..."
                value={teacherSearch}
                onChange={(e) => setTeacherSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
              />
            </div>
          </div>

          {filteredTeachers.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-sm font-medium text-slate-900">Chưa có tài khoản giáo viên nào</p>
              <p className="mt-1 text-xs text-slate-500">
                Nhấn "Tạo tài khoản giáo viên" để cấp tên đăng nhập và mật khẩu cho giáo viên chủ nhiệm.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left" data-testid="admin-teachers-table">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="px-6 py-3 font-semibold">Tên đăng nhập</th>
                    <th className="px-4 py-3 font-semibold">Họ và tên</th>
                    <th className="px-4 py-3 font-semibold">Ghi chú</th>
                    <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Số lớp gán</th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">Trạng thái</th>
                    <th className="px-6 py-3 font-semibold text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredTeachers.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-6 py-3.5 font-mono text-xs font-semibold text-slate-900">@{t.username}</td>
                      <td className="px-4 py-3.5 font-medium text-slate-900">{t.fullName}</td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 max-w-xs">{t.note || '—'}</td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700">
                        {t.assignedClassCount}
                      </td>
                      <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                        <span className={t.isActive ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
                          {t.isActive ? 'Đang hoạt động' : 'Đã khóa'}
                        </span>
                      </td>
                      <td className="px-6 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTeacher(t);
                              setTeacherModalOpen(true);
                            }}
                            aria-label={`Sửa tài khoản ${t.username}`}
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeletingTarget({
                                title: `Xóa tài khoản @${t.username}?`,
                                description: `Tài khoản giáo viên ${t.fullName} sẽ bị xóa vĩnh viễn. Các lớp đang gán cho giáo viên này sẽ chuyển về trạng thái chưa phân công (dữ liệu học sinh và vi phạm vẫn giữ nguyên).`,
                                action: () => onDeleteTeacher(t.id),
                              })
                            }
                            aria-label={`Xóa tài khoản ${t.username}`}
                            className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {classModalOpen && (
        <ClassModal
          years={years}
          semesters={semesters}
          teachers={teachers}
          defaultYearId={selectedYearId}
          defaultSemesterId={selectedSemesterId}
          editingClass={editingClass}
          onClose={() => {
            setClassModalOpen(false);
            setEditingClass(null);
          }}
          onSave={async (payload) => {
            if (editingClass) {
              await onUpdateClass(editingClass.id, payload);
            } else {
              await onCreateClass(payload);
            }
          }}
        />
      )}

      {teacherModalOpen && (
        <TeacherAccountModal
          editingTeacher={editingTeacher}
          onClose={() => {
            setTeacherModalOpen(false);
            setEditingTeacher(null);
          }}
          onSaveCreate={onCreateTeacher}
          onSaveUpdate={onUpdateTeacher}
        />
      )}

      {deletingTarget && (
        <ConfirmDeleteModal
          title={deletingTarget.title}
          description={deletingTarget.description}
          onClose={() => setDeletingTarget(null)}
          onConfirm={deletingTarget.action}
        />
      )}
    </div>
  );
};
