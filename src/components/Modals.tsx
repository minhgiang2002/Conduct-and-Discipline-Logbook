import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type {
  AcademicYear,
  SchoolClass,
  Semester,
  Student,
  StudentGender,
  TeacherAccount,
  Violation,
  ViolationSeverity,
} from '../types';
import {
  COMMON_VIOLATION_TEMPLATES,
  FIELD_LIMITS,
  getTodayIsoDate,
  parseBulkStudents,
  validateClassInput,
  validateStudentInput,
  validateTeacherAccountInput,
  validateViolationInput,
} from '../utils/violationLogic';

interface ModalFrameProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
}

const ModalFrame: React.FC<ModalFrameProps> = ({
  title,
  subtitle,
  onClose,
  children,
  maxWidthClass = 'max-w-lg',
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className={`w-full ${maxWidthClass} bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden my-auto`}>
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
};

// -----------------------------------------------------------------------------
// Change Password Modal (Admin & Teachers)
// -----------------------------------------------------------------------------
interface ChangePasswordModalProps {
  username: string;
  onClose: () => void;
  onSubmit: (currentPassword: string, newPassword: string) => Promise<void>;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  username,
  onClose,
  onSubmit,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      setError('Vui lòng nhập mật khẩu hiện tại.');
      return;
    }
    if (newPassword.length < FIELD_LIMITS.PASSWORD_MIN || newPassword.length > FIELD_LIMITS.PASSWORD_MAX) {
      setError(`Mật khẩu mới phải từ ${FIELD_LIMITS.PASSWORD_MIN} đến ${FIELD_LIMITS.PASSWORD_MAX} ký tự.`);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Xác nhận mật khẩu mới không trùng khớp.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('Mật khẩu mới phải khác mật khẩu hiện tại.');
      return;
    }

    setError(null);
    setSaving(true);
    try {
      await onSubmit(currentPassword, newPassword);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đổi mật khẩu.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalFrame
      title="Đổi mật khẩu tài khoản"
      subtitle={`Tài khoản đang đăng nhập: ${username}`}
      onClose={onClose}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="cp-current" className="block text-xs font-medium text-slate-700 mb-1.5">
            Mật khẩu hiện tại
          </label>
          <input
            id="cp-current"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
          />
        </div>

        <div>
          <label htmlFor="cp-new" className="block text-xs font-medium text-slate-700 mb-1.5">
            Mật khẩu mới (tối thiểu 6 ký tự)
          </label>
          <input
            id="cp-new"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
          />
        </div>

        <div>
          <label htmlFor="cp-confirm" className="block text-xs font-medium text-slate-700 mb-1.5">
            Nhập lại mật khẩu mới
          </label>
          <input
            id="cp-confirm"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
          />
        </div>

        <div className="pt-2 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Đang lưu...' : 'Cập nhật mật khẩu'}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
};

// -----------------------------------------------------------------------------
// Teacher Account Create / Edit Modal (Admin)
// -----------------------------------------------------------------------------
interface TeacherAccountModalProps {
  editingTeacher: TeacherAccount | null;
  onClose: () => void;
  onSaveCreate: (payload: { username: string; password: string; fullName: string; note: string }) => Promise<void>;
  onSaveUpdate: (
    teacherId: string,
    payload: { fullName: string; note: string; isActive: boolean }
  ) => Promise<void>;
}

export const TeacherAccountModal: React.FC<TeacherAccountModalProps> = ({
  editingTeacher,
  onClose,
  onSaveCreate,
  onSaveUpdate,
}) => {
  const [username, setUsername] = useState(editingTeacher?.username || '');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState(editingTeacher?.fullName || '');
  const [note, setNote] = useState(editingTeacher?.note || '');
  const [isActive, setIsActive] = useState(editingTeacher ? editingTeacher.isActive : true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateTeacherAccountInput({
      username,
      password: editingTeacher ? '' : password,
      fullName,
      note,
      isEdit: Boolean(editingTeacher),
    });
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setError(null);
    setSaving(true);
    try {
      if (editingTeacher) {
        await onSaveUpdate(editingTeacher.id, {
          fullName: fullName.trim(),
          note: note.trim(),
          isActive,
        });
      } else {
        await onSaveCreate({
          username: username.trim().toLowerCase(),
          password,
          fullName: fullName.trim(),
          note: note.trim(),
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu tài khoản giáo viên.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalFrame
      title={editingTeacher ? `Cập nhật tài khoản @${editingTeacher.username}` : 'Tạo tài khoản giáo viên mới'}
      subtitle={
        editingTeacher
          ? 'Chỉnh sửa họ tên, ghi chú hoặc tạm khóa quyền đăng nhập của giáo viên.'
          : 'Tài khoản này sẽ dùng để đăng nhập vào các lớp học được phân công.'
      }
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {error}
          </div>
        )}

        <div className={`grid grid-cols-1 ${editingTeacher ? '' : 'sm:grid-cols-2'} gap-4`}>
          <div>
            <label htmlFor="teacher-username" className="block text-xs font-medium text-slate-700 mb-1.5">
              Tên đăng nhập
            </label>
            <input
              id="teacher-username"
              type="text"
              disabled={Boolean(editingTeacher)}
              maxLength={FIELD_LIMITS.USERNAME_MAX}
              placeholder="VD: gv10a1"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-800"
            />
          </div>
          {!editingTeacher && (
            <div>
              <label htmlFor="teacher-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                Mật khẩu khởi tạo
              </label>
              <input
                id="teacher-password"
                type="password"
                maxLength={FIELD_LIMITS.PASSWORD_MAX}
                placeholder="Tối thiểu 6 ký tự"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
              />
            </div>
          )}
        </div>

        <div>
          <label htmlFor="teacher-fullname" className="block text-xs font-medium text-slate-700 mb-1.5">
            Họ và tên giáo viên
          </label>
          <input
            id="teacher-fullname"
            type="text"
            maxLength={FIELD_LIMITS.DISPLAY_NAME_MAX}
            placeholder="VD: Cô Nguyễn Thị Lan"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
          />
        </div>

        <div>
          <label htmlFor="teacher-note" className="block text-xs font-medium text-slate-700 mb-1.5">
            Ghi chú (tổ bộ môn, SĐT, ghi chú bàn giao...)
          </label>
          <textarea
            id="teacher-note"
            rows={2}
            maxLength={FIELD_LIMITS.TEACHER_NOTE_MAX}
            placeholder="VD: GVCN lớp 10A1 · Tổ Toán · SĐT 0912..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
          />
        </div>

        {editingTeacher && (
          <div className="space-y-3">
            <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-900 focus:ring-blue-800"
              />
              <span>Cho phép tài khoản này đăng nhập hệ thống</span>
            </label>
            <p className="text-xs text-slate-500 leading-relaxed">
              Giáo viên có thể tự đổi mật khẩu sau khi đăng nhập. Nếu giáo viên quên mật khẩu, bạn có thể tạm khóa tài khoản này và tạo tài khoản mới rồi gán lại vào lớp.
            </p>
          </div>
        )}

        <div className="pt-2 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Đang lưu...' : editingTeacher ? 'Lưu thay đổi' : 'Tạo tài khoản'}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
};

// -----------------------------------------------------------------------------
// Class Create / Edit Modal (Admin)
// -----------------------------------------------------------------------------
interface ClassModalProps {
  years: AcademicYear[];
  semesters: Semester[];
  teachers: TeacherAccount[];
  defaultYearId: string;
  defaultSemesterId: string;
  editingClass: SchoolClass | null;
  onClose: () => void;
  onSave: (payload: {
    academicYearId: string;
    semesterId: string;
    name: string;
    grade: string;
    teacherUserId: string;
  }) => Promise<void>;
}

export const ClassModal: React.FC<ClassModalProps> = ({
  years,
  semesters,
  teachers,
  defaultYearId,
  defaultSemesterId,
  editingClass,
  onClose,
  onSave,
}) => {
  const [academicYearId, setAcademicYearId] = useState(editingClass?.academicYearId || defaultYearId || years[0]?.id || '');
  const matchingSemesters = semesters.filter((s) => s.academicYearId === academicYearId);
  const [semesterId, setSemesterId] = useState(
    editingClass?.semesterId ||
      (matchingSemesters.some((s) => s.id === defaultSemesterId) ? defaultSemesterId : matchingSemesters[0]?.id || '')
  );
  const [name, setName] = useState(editingClass?.name || '');
  const [grade, setGrade] = useState(editingClass?.grade || 'Khối 10');
  const [teacherUserId, setTeacherUserId] = useState(editingClass?.teacherUserId || '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleYearChange = (nextYearId: string) => {
    setAcademicYearId(nextYearId);
    const nextSems = semesters.filter((s) => s.academicYearId === nextYearId);
    setSemesterId(nextSems[0]?.id || '');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateClassInput({ academicYearId, semesterId, name, grade });
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setError(null);
    setSaving(true);
    try {
      await onSave({
        academicYearId,
        semesterId,
        name: name.trim(),
        grade: grade.trim(),
        teacherUserId,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu thông tin lớp.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalFrame
      title={editingClass ? `Chỉnh sửa lớp ${editingClass.name}` : 'Thêm lớp học & gán tài khoản giáo viên'}
      subtitle="Chọn tài khoản giáo viên đã tạo để cấp quyền đăng nhập quản lý lớp học này."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="class-year" className="block text-xs font-medium text-slate-700 mb-1.5">
              Năm học
            </label>
            <select
              id="class-year"
              value={academicYearId}
              onChange={(e) => handleYearChange(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-800"
            >
              <option value="">-- Chọn năm học --</option>
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="class-semester" className="block text-xs font-medium text-slate-700 mb-1.5">
              Học kì
            </label>
            <select
              id="class-semester"
              value={semesterId}
              onChange={(e) => setSemesterId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-800"
            >
              <option value="">-- Chọn học kì --</option>
              {matchingSemesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="class-name" className="block text-xs font-medium text-slate-700 mb-1.5">
              Tên lớp
            </label>
            <input
              id="class-name"
              type="text"
              maxLength={FIELD_LIMITS.CLASS_NAME_MAX}
              placeholder="VD: 10A1, 11B2"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
            />
          </div>
          <div>
            <label htmlFor="class-grade" className="block text-xs font-medium text-slate-700 mb-1.5">
              Khối lớp
            </label>
            <input
              id="class-grade"
              type="text"
              maxLength={FIELD_LIMITS.GRADE_MAX}
              placeholder="VD: Khối 10"
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
            />
          </div>
        </div>

        <div>
          <label htmlFor="class-teacher-account" className="block text-xs font-medium text-slate-700 mb-1.5">
            Tài khoản giáo viên phụ trách
          </label>
          <select
            id="class-teacher-account"
            value={teacherUserId}
            onChange={(e) => setTeacherUserId(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-800"
          >
            <option value="">-- Chưa phân công giáo viên --</option>
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.fullName} (@{t.username}){t.isActive ? '' : ' — Đã khóa'}
              </option>
            ))}
          </select>
          {teachers.length === 0 && (
            <p className="mt-1.5 text-xs text-slate-500">
              Bạn có thể tạo tài khoản giáo viên trước trong mục "Tài khoản giáo viên", sau đó gán vào lớp này.
            </p>
          )}
        </div>

        <div className="pt-2 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Đang lưu...' : editingClass ? 'Lưu thay đổi' : 'Tạo lớp học'}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
};

// -----------------------------------------------------------------------------
// Student Add / Edit Modal
// -----------------------------------------------------------------------------
interface StudentModalProps {
  editingStudent: Student | null;
  suggestedCode: string;
  onClose: () => void;
  onSave: (payload: {
    studentCode: string;
    fullName: string;
    gender: StudentGender;
    birthDate: string;
    note: string;
  }) => Promise<void>;
}

export const StudentModal: React.FC<StudentModalProps> = ({
  editingStudent,
  suggestedCode,
  onClose,
  onSave,
}) => {
  const [studentCode, setStudentCode] = useState(editingStudent?.studentCode || suggestedCode);
  const [fullName, setFullName] = useState(editingStudent?.fullName || '');
  const [gender, setGender] = useState<StudentGender>(editingStudent?.gender || 'Nam');
  const [birthDate, setBirthDate] = useState(editingStudent?.birthDate || '');
  const [note, setNote] = useState(editingStudent?.note || '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateStudentInput({ studentCode, fullName, gender, birthDate, note });
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave({
        studentCode: studentCode.trim(),
        fullName: fullName.trim(),
        gender,
        birthDate: birthDate.trim(),
        note: note.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu thông tin học sinh.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalFrame
      title={editingStudent ? `Chỉnh sửa học sinh ${editingStudent.fullName}` : 'Thêm học sinh vào danh sách lớp'}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="student-code" className="block text-xs font-medium text-slate-700 mb-1.5">
              Mã HS / STT
            </label>
            <input
              id="student-code"
              type="text"
              maxLength={FIELD_LIMITS.STUDENT_CODE_MAX}
              placeholder="HS01"
              value={studentCode}
              onChange={(e) => setStudentCode(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="student-fullname" className="block text-xs font-medium text-slate-700 mb-1.5">
              Họ và tên học sinh
            </label>
            <input
              id="student-fullname"
              type="text"
              maxLength={FIELD_LIMITS.STUDENT_NAME_MAX}
              placeholder="VD: Nguyễn Minh Khôi"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="student-gender" className="block text-xs font-medium text-slate-700 mb-1.5">
              Giới tính
            </label>
            <select
              id="student-gender"
              value={gender}
              onChange={(e) => setGender(e.target.value as StudentGender)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-800"
            >
              <option value="Nam">Nam</option>
              <option value="Nữ">Nữ</option>
              <option value="Khác">Khác</option>
            </select>
          </div>
          <div>
            <label htmlFor="student-birthdate" className="block text-xs font-medium text-slate-700 mb-1.5">
              Ngày sinh (tùy chọn)
            </label>
            <input
              id="student-birthdate"
              type="date"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
            />
          </div>
        </div>

        <div>
          <label htmlFor="student-note" className="block text-xs font-medium text-slate-700 mb-1.5">
            Ghi chú (chức vụ, SĐT phụ huynh...)
          </label>
          <textarea
            id="student-note"
            rows={2}
            maxLength={FIELD_LIMITS.STUDENT_NOTE_MAX}
            placeholder="VD: Tổ trưởng tổ 2, PH: 0912..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
          />
        </div>

        <div className="pt-2 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Đang lưu...' : editingStudent ? 'Cập nhật học sinh' : 'Thêm học sinh'}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
};

// -----------------------------------------------------------------------------
// Bulk Paste Students Modal
// -----------------------------------------------------------------------------
interface BulkStudentModalProps {
  existingCount: number;
  onClose: () => void;
  onSaveBulk: (
    students: {
      studentCode: string;
      fullName: string;
      gender: StudentGender;
      birthDate: string;
      note: string;
    }[]
  ) => Promise<void>;
}

export const BulkStudentModal: React.FC<BulkStudentModalProps> = ({
  existingCount,
  onClose,
  onSaveBulk,
}) => {
  const [rawText, setRawText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const preview = parseBulkStudents(rawText, existingCount);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (preview.length === 0) {
      setError('Vui lòng dán ít nhất 1 dòng tên học sinh hợp lệ.');
      return;
    }
    if (preview.length > 60) {
      setError('Mỗi lần nhập nhanh tối đa 60 học sinh.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSaveBulk(preview);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thêm danh sách học sinh.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalFrame
      title="Nhập nhanh danh sách học sinh"
      subtitle="Dán từng dòng từ Excel hoặc văn bản: Họ tên | hoặc Mã HS, Họ tên, Giới tính"
      onClose={onClose}
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="bulk-students-input" className="block text-xs font-medium text-slate-700 mb-1.5">
            Nội dung danh sách (mỗi học sinh 1 dòng)
          </label>
          <textarea
            id="bulk-students-input"
            rows={6}
            placeholder={'VD:\nNguyễn Văn An, Nam\nTrần Thị Bình, Nữ\nHS12, Lê Quốc Cường, Nam'}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
          />
        </div>

        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600 flex items-center justify-between">
            <span>Xem trước kết quả nhận diện</span>
            <span className="font-mono tabular-nums text-slate-900">{preview.length} học sinh</span>
          </div>
          {preview.length === 0 ? (
            <p className="p-4 text-xs text-slate-500">Chưa có dòng dữ liệu hợp lệ để xem trước.</p>
          ) : (
            <div className="max-h-44 overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-white border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-3 py-2 font-medium">Mã HS</th>
                    <th className="px-3 py-2 font-medium">Họ và tên</th>
                    <th className="px-3 py-2 font-medium">Giới tính</th>
                    <th className="px-3 py-2 font-medium">Ghi chú</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {preview.slice(0, 15).map((item, idx) => (
                    <tr key={`${item.studentCode}_${idx}`}>
                      <td className="px-3 py-1.5 font-mono text-slate-700">{item.studentCode}</td>
                      <td className="px-3 py-1.5 font-medium text-slate-900">{item.fullName}</td>
                      <td className="px-3 py-1.5 text-slate-600">{item.gender}</td>
                      <td className="px-3 py-1.5 text-slate-500">{item.note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {preview.length > 15 && (
                <p className="px-3 py-2 text-xs text-slate-500 bg-slate-50 border-t border-slate-100">
                  ...và {preview.length - 15} học sinh khác.
                </p>
              )}
            </div>
          )}
        </div>

        <div className="pt-2 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving || preview.length === 0}
            className="px-4 py-2 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Đang nhập...' : `Thêm ${preview.length} học sinh`}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
};

// -----------------------------------------------------------------------------
// Violation Create / Edit Modal
// -----------------------------------------------------------------------------
interface ViolationModalProps {
  students: Student[];
  defaultStudentId?: string;
  editingViolation: Violation | null;
  onClose: () => void;
  onSave: (payload: {
    studentId: string;
    studentCode: string;
    studentName: string;
    date: string;
    content: string;
    note: string;
    severity: ViolationSeverity;
  }) => Promise<void>;
}

export const ViolationModal: React.FC<ViolationModalProps> = ({
  students,
  defaultStudentId,
  editingViolation,
  onClose,
  onSave,
}) => {
  const [studentId, setStudentId] = useState(editingViolation?.studentId || defaultStudentId || '');
  const [date, setDate] = useState(editingViolation?.date || getTodayIsoDate());
  const [content, setContent] = useState(editingViolation?.content || '');
  const [severity, setSeverity] = useState<ViolationSeverity>(editingViolation?.severity || 'low');
  const [note, setNote] = useState(editingViolation?.note || '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateViolationInput({ studentId, date, content, note, severity });
    if (validationErr) {
      setError(validationErr);
      return;
    }

    const stu = students.find((s) => s.id === studentId);
    if (!stu) {
      setError('Học sinh đã chọn không tồn tại trong danh sách lớp.');
      return;
    }

    setError(null);
    setSaving(true);
    try {
      await onSave({
        studentId: stu.id,
        studentCode: stu.studentCode,
        studentName: stu.fullName,
        date,
        content: content.trim(),
        note: note.trim(),
        severity,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu lượt vi phạm.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalFrame
      title={editingViolation ? 'Chỉnh sửa lượt vi phạm' : 'Ghi nhận vi phạm học sinh'}
      subtitle="Dữ liệu tự động đồng bộ vào cả sổ theo nguyên lớp và hồ sơ riêng từng học sinh."
      onClose={onClose}
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="violation-student" className="block text-xs font-medium text-slate-700 mb-1.5">
              Học sinh vi phạm
            </label>
            <select
              id="violation-student"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-800"
            >
              <option value="">-- Chọn học sinh --</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.studentCode} - {s.fullName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="violation-date" className="block text-xs font-medium text-slate-700 mb-1.5">
              Ngày tháng năm
            </label>
            <input
              id="violation-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
            />
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-700 mb-1.5">Chọn nhanh lỗi thường gặp</span>
          <div className="flex flex-wrap gap-1.5">
            {COMMON_VIOLATION_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => {
                  setContent(tpl.label);
                  setSeverity(tpl.severity);
                }}
                className="px-2.5 py-1 text-xs rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="violation-content" className="block text-xs font-medium text-slate-700 mb-1.5">
            Nội dung vi phạm
          </label>
          <textarea
            id="violation-content"
            rows={2}
            maxLength={FIELD_LIMITS.VIOLATION_CONTENT_MAX}
            placeholder="Mô tả cụ thể nội dung vi phạm..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
          />
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-700 mb-1.5">Mức độ vi phạm</span>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: 'low', label: 'Nhẹ' },
                { value: 'medium', label: 'Trung bình' },
                { value: 'high', label: 'Nặng' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setSeverity(opt.value)}
                className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  severity === opt.value
                    ? 'bg-blue-900 text-white border-blue-900'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="violation-note" className="block text-xs font-medium text-slate-700 mb-1.5">
            Ghi chú / Biện pháp xử lý
          </label>
          <textarea
            id="violation-note"
            rows={2}
            maxLength={FIELD_LIMITS.VIOLATION_NOTE_MAX}
            placeholder="VD: Đã nhắc nhở, gọi điện báo phụ huynh, viết bản kiểm điểm..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
          />
        </div>

        <div className="pt-2 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Đang lưu...' : editingViolation ? 'Lưu cập nhật' : 'Lưu vi phạm'}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
};

// -----------------------------------------------------------------------------
// Confirm Delete Modal
// -----------------------------------------------------------------------------
interface ConfirmDeleteModalProps {
  title: string;
  description: string;
  confirmLabel?: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  title,
  description,
  confirmLabel = 'Xóa dữ liệu',
  onClose,
  onConfirm,
}) => {
  const [deleting, setDeleting] = useState(false);

  const handleConfirm = async () => {
    setDeleting(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <ModalFrame title={title} onClose={onClose} maxWidthClass="max-w-md">
      <p className="text-sm text-slate-600 leading-relaxed">{description}</p>
      <div className="mt-6 flex items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
        >
          Hủy
        </button>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={deleting}
          className="px-4 py-2 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60 cursor-pointer"
        >
          {deleting ? 'Đang xóa...' : confirmLabel}
        </button>
      </div>
    </ModalFrame>
  );
};
