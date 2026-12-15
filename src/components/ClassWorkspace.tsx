import React, { useEffect, useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  UserPlus,
  Download,
} from 'lucide-react';
import type {
  SchoolClass,
  Student,
  StudentGender,
  Violation,
  ViolationFilter,
  ViolationSeverity,
} from '../types';
import {
  buildStudentDossiers,
  computeClassStats,
  filterViolations,
  formatDateVN,
  getSeverityLabel,
} from '../utils/violationLogic';
import {
  exportAllStudentsMultiSheetExcel,
  exportClassViolationsExcel,
  exportSingleStudentExcel,
} from '../utils/excelExport';
import { BulkStudentModal, ConfirmDeleteModal, StudentModal, ViolationModal } from './Modals';

export type ClassTab = 'class_ledger' | 'by_student' | 'roster';

interface ClassWorkspaceProps {
  schoolClass: SchoolClass;
  activeTab: ClassTab;
  onChangeTab: (tab: ClassTab) => void;
  students: Student[];
  violations: Violation[];
  loading: boolean;
  onCreateStudent: (payload: {
    studentCode: string;
    fullName: string;
    gender: StudentGender;
    birthDate: string;
    note: string;
  }) => Promise<void>;
  onBulkCreateStudents: (
    students: {
      studentCode: string;
      fullName: string;
      gender: StudentGender;
      birthDate: string;
      note: string;
    }[]
  ) => Promise<void>;
  onUpdateStudent: (
    studentId: string,
    payload: {
      studentCode: string;
      fullName: string;
      gender: StudentGender;
      birthDate: string;
      note: string;
    }
  ) => Promise<void>;
  onDeleteStudent: (studentId: string) => Promise<void>;
  onCreateViolation: (payload: {
    studentId: string;
    studentCode: string;
    studentName: string;
    date: string;
    content: string;
    note: string;
    severity: ViolationSeverity;
  }) => Promise<void>;
  onUpdateViolation: (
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
  ) => Promise<void>;
  onDeleteViolation: (violationId: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

function severityTextClass(severity: ViolationSeverity): string {
  switch (severity) {
    case 'high':
      return 'text-red-700 font-semibold';
    case 'medium':
      return 'text-amber-700 font-medium';
    case 'low':
      return 'text-slate-600';
  }
}

export const ClassWorkspace: React.FC<ClassWorkspaceProps> = ({
  schoolClass,
  activeTab,
  onChangeTab,
  students,
  violations,
  loading,
  onCreateStudent,
  onBulkCreateStudents,
  onUpdateStudent,
  onDeleteStudent,
  onCreateViolation,
  onUpdateViolation,
  onDeleteViolation,
  onNotify,
}) => {
  const [filter, setFilter] = useState<ViolationFilter>({
    search: '',
    severity: 'all',
    dateFrom: '',
    dateTo: '',
    studentId: 'all',
  });
  const [studentSearch, setStudentSearch] = useState('');
  const [rosterSearch, setRosterSearch] = useState('');
  const [dossierSort, setDossierSort] = useState<'violations_desc' | 'code_asc' | 'name_asc'>('violations_desc');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');

  // Modal states
  const [violationModalOpen, setViolationModalOpen] = useState(false);
  const [violationPresetStudentId, setViolationPresetStudentId] = useState<string | undefined>(undefined);
  const [editingViolation, setEditingViolation] = useState<Violation | null>(null);
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [deletingTarget, setDeletingTarget] = useState<{
    title: string;
    description: string;
    action: () => Promise<void>;
  } | null>(null);

  const stats = useMemo(() => computeClassStats(students, violations), [students, violations]);
  const filteredViolations = useMemo(() => filterViolations(violations, filter), [violations, filter]);
  const dossiers = useMemo(() => buildStudentDossiers(students, violations, dossierSort), [students, violations, dossierSort]);

  const filteredDossiers = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return dossiers;
    return dossiers.filter(
      (d) => d.student.fullName.toLowerCase().includes(q) || d.student.studentCode.toLowerCase().includes(q)
    );
  }, [dossiers, studentSearch]);

  useEffect(() => {
    if (dossiers.length === 0) {
      setSelectedStudentId('');
      return;
    }
    if (!selectedStudentId || !dossiers.some((d) => d.student.id === selectedStudentId)) {
      setSelectedStudentId(dossiers[0].student.id);
    }
  }, [dossiers, selectedStudentId]);

  const selectedDossier = useMemo(
    () => dossiers.find((d) => d.student.id === selectedStudentId) || null,
    [dossiers, selectedStudentId]
  );

  const filteredRoster = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    const list = students.slice().sort((a, b) => a.studentCode.localeCompare(b.studentCode, 'vi', { numeric: true }));
    if (!q) return list;
    return list.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q) ||
        s.note.toLowerCase().includes(q)
    );
  }, [students, rosterSearch]);

  const violationCountByStudent = useMemo(() => {
    const map = new Map<string, number>();
    for (const v of violations) {
      map.set(v.studentId, (map.get(v.studentId) || 0) + 1);
    }
    return map;
  }, [violations]);

  const suggestedStudentCode = `HS${String(students.length + 1).padStart(2, '0')}`;

  const handleExportClassExcel = () => {
    const fileName = exportClassViolationsExcel(schoolClass, filteredViolations, dossiers);
    onNotify(`Đã tải xuống tệp Excel nguyên lớp: ${fileName}`);
  };

  const handleExportSingleStudent = () => {
    if (!selectedDossier) return;
    const fileName = exportSingleStudentExcel(schoolClass, selectedDossier);
    onNotify(`Đã trích xuất Excel học sinh ${selectedDossier.student.fullName}: ${fileName}`);
  };

  const handleExportAllStudentsMultiSheet = () => {
    const fileName = exportAllStudentsMultiSheetExcel(schoolClass, dossiers);
    onNotify(`Đã tải xuống sổ trích xuất từng học sinh: ${fileName}`);
  };

  const openNewViolation = (presetStudentId?: string) => {
    setEditingViolation(null);
    setViolationPresetStudentId(presetStudentId);
    setViolationModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Class Context & Primary Actions */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>Năm học {schoolClass.academicYearName}</span>
            <span aria-hidden="true">·</span>
            <span>{schoolClass.semesterName}</span>
            <span aria-hidden="true">·</span>
            <span>{schoolClass.grade}</span>
            <span aria-hidden="true">·</span>
            <span>GV phụ trách: {schoolClass.teacherName}</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Lớp {schoolClass.name}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportClassExcel}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            <span>Tải Excel nguyên lớp</span>
          </button>
          <button
            type="button"
            onClick={() => openNewViolation(activeTab === 'by_student' ? selectedStudentId : undefined)}
            disabled={students.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Ghi vi phạm</span>
          </button>
        </div>
      </div>

      {/* Tabular Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Sĩ số lớp</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 font-mono tabular-nums">{stats.totalStudents}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Tổng lượt vi phạm</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 font-mono tabular-nums">{stats.totalViolations}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">HS có vi phạm</p>
          <p className="mt-1 text-2xl font-bold text-amber-700 font-mono tabular-nums">{stats.studentsWithViolations}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Mức nặng cần lưu ý</p>
          <p className="mt-1 text-2xl font-bold text-red-700 font-mono tabular-nums">{stats.highSeverityCount}</p>
        </div>
      </div>

      {/* Dual Storage Mode & Roster Navigation Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="w-full sm:w-auto overflow-x-auto max-w-full">
          <div role="tablist" aria-label="Chế độ xem sổ lớp" className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg min-w-max">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'class_ledger'}
              onClick={() => onChangeTab('class_ledger')}
              className={`px-2.5 sm:px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'class_ledger'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Theo nguyên lớp ({violations.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'by_student'}
              onClick={() => onChangeTab('by_student')}
              className={`px-2.5 sm:px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'by_student'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Từng học sinh ({students.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'roster'}
              onClick={() => onChangeTab('roster')}
              className={`px-2.5 sm:px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'roster'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Danh sách lớp ({students.length})
            </button>
          </div>
        </div>

        {activeTab === 'by_student' && students.length > 0 && (
          <button
            type="button"
            onClick={handleExportAllStudentsMultiSheet}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Tải Excel tất cả HS (nhiều sheet)</span>
          </button>
        )}
      </div>

      {/* ===================================================================== */}
      {/* VIEW 1: CLASS-WIDE VIOLATION LEDGER (THEO NGUYÊN LỚP)                  */}
      {/* ===================================================================== */}
      {activeTab === 'class_ledger' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-col lg:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                aria-label="Tìm kiếm vi phạm trong lớp"
                placeholder="Tìm theo tên học sinh, mã HS, nội dung vi phạm hoặc ghi chú..."
                value={filter.search}
                onChange={(e) => setFilter((f) => ({ ...f, search: e.target.value }))}
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Lọc mức độ vi phạm"
                value={filter.severity}
                onChange={(e) => setFilter((f) => ({ ...f, severity: e.target.value as ViolationFilter['severity'] }))}
                className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
              >
                <option value="all">Tất cả mức độ</option>
                <option value="low">Mức Nhẹ</option>
                <option value="medium">Mức Trung bình</option>
                <option value="high">Mức Nặng</option>
              </select>

              <input
                type="date"
                aria-label="Từ ngày"
                value={filter.dateFrom}
                onChange={(e) => setFilter((f) => ({ ...f, dateFrom: e.target.value }))}
                className="px-2.5 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
              />
              <span className="text-xs text-slate-400" aria-hidden="true">→</span>
              <input
                type="date"
                aria-label="Đến ngày"
                value={filter.dateTo}
                onChange={(e) => setFilter((f) => ({ ...f, dateTo: e.target.value }))}
                className="px-2.5 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
              />

              {(filter.search || filter.severity !== 'all' || filter.dateFrom || filter.dateTo) && (
                <button
                  type="button"
                  onClick={() =>
                    setFilter({ search: '', severity: 'all', dateFrom: '', dateTo: '', studentId: 'all' })
                  }
                  className="px-2.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Xóa lọc
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <div className="p-8 space-y-3">
              <div className="h-9 bg-slate-100 rounded animate-pulse" />
              <div className="h-9 bg-slate-100 rounded animate-pulse" />
              <div className="h-9 bg-slate-100 rounded animate-pulse" />
            </div>
          ) : students.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-sm font-semibold text-slate-900">Lớp {schoolClass.name} chưa có danh sách học sinh</p>
              <p className="mt-1 text-xs text-slate-500">
                Vui lòng thêm danh sách học sinh trước để bắt đầu ghi nhận vi phạm.
              </p>
              <button
                type="button"
                onClick={() => onChangeTab('roster')}
                className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 cursor-pointer"
              >
                Chuyển đến Danh sách lớp
              </button>
            </div>
          ) : filteredViolations.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-sm font-semibold text-slate-900">Chưa có lượt vi phạm nào được ghi nhận</p>
              <p className="mt-1 text-xs text-slate-500">
                Nhấn "Ghi vi phạm" để lưu mới vào sổ lớp và tự động cập nhật hồ sơ từng học sinh.
              </p>
              <button
                type="button"
                onClick={() => openNewViolation()}
                className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 cursor-pointer"
              >
                Ghi vi phạm đầu tiên
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left" data-testid="class-violations-table">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold w-12">STT</th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">Ngày tháng năm</th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">Học sinh</th>
                    <th className="px-4 py-3 font-semibold">Nội dung vi phạm</th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">Mức độ</th>
                    <th className="px-4 py-3 font-semibold">Ghi chú</th>
                    <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredViolations.map((v, idx) => (
                    <tr key={v.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">{idx + 1}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                        {formatDateVN(v.date)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedStudentId(v.studentId);
                            onChangeTab('by_student');
                          }}
                          className="text-left group cursor-pointer"
                        >
                          <div className="font-medium text-slate-900 group-hover:text-blue-900 group-hover:underline">
                            {v.studentName}
                          </div>
                          <div className="text-xs font-mono text-slate-500">{v.studentCode}</div>
                        </button>
                      </td>
                      <td className="px-4 py-3 text-slate-900 max-w-xs">{v.content}</td>
                      <td className={`px-4 py-3 text-xs whitespace-nowrap ${severityTextClass(v.severity)}`}>
                        {getSeverityLabel(v.severity)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 max-w-xs">{v.note || '—'}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingViolation(v);
                              setViolationModalOpen(true);
                            }}
                            aria-label={`Sửa vi phạm của ${v.studentName} ngày ${formatDateVN(v.date)}`}
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeletingTarget({
                                title: 'Xóa lượt vi phạm này?',
                                description: `Xóa ghi nhận ngày ${formatDateVN(v.date)} của học sinh ${v.studentName}: "${v.content}".`,
                                action: () => onDeleteViolation(v.id),
                              })
                            }
                            aria-label={`Xóa vi phạm của ${v.studentName} ngày ${formatDateVN(v.date)}`}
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

      {/* ===================================================================== */}
      {/* VIEW 2: PER-STUDENT DOSSIER & EXTRACTION (THEO TỪNG HỌC SINH)          */}
      {/* ===================================================================== */}
      {activeTab === 'by_student' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Student Selector List */}
          <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Tìm học sinh để trích xuất"
                  placeholder="Tìm tên hoặc mã học sinh..."
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                />
              </div>
              <select
                aria-label="Sắp xếp danh sách học sinh"
                value={dossierSort}
                onChange={(e) => setDossierSort(e.target.value as 'violations_desc' | 'code_asc' | 'name_asc')}
                className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
              >
                <option value="violations_desc">Sắp xếp: Nhiều vi phạm nhất</option>
                <option value="code_asc">Sắp xếp: Theo mã học sinh</option>
                <option value="name_asc">Sắp xếp: Theo tên A-Z</option>
              </select>
            </div>

            {filteredDossiers.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">Không tìm thấy học sinh nào.</p>
            ) : (
              <ul className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                {filteredDossiers.map((d) => {
                  const isActive = d.student.id === selectedStudentId;
                  return (
                    <li key={d.student.id}>
                      <button
                        type="button"
                        aria-current={isActive ? 'true' : undefined}
                        onClick={() => setSelectedStudentId(d.student.id)}
                        className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 cursor-pointer ${
                          isActive
                            ? 'bg-blue-50 text-blue-950 ring-1 ring-inset ring-blue-200'
                            : 'hover:bg-slate-50 text-slate-900'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">{d.student.fullName}</div>
                          <div className="text-xs text-slate-500 font-mono">
                            {d.student.studentCode} · {d.student.gender}
                          </div>
                        </div>
                        <div
                          className={`text-xs font-mono tabular-nums whitespace-nowrap shrink-0 ${
                            d.totalCount > 0 ? 'font-semibold text-red-700' : 'text-slate-400'
                          }`}
                        >
                          {d.totalCount} lượt
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>

          {/* Individual Student Extracted Ledger */}
          <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            {!selectedDossier ? (
              <div className="p-12 text-center text-sm text-slate-500">
                Chọn một học sinh ở danh sách bên trái để xem hồ sơ vi phạm và trích xuất Excel.
              </div>
            ) : (
              <>
                <div className="px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <div className="text-xs text-slate-500 font-mono">
                      Mã HS: {selectedDossier.student.studentCode} · {selectedDossier.student.gender}
                      {selectedDossier.student.birthDate ? ` · Sinh ngày ${formatDateVN(selectedDossier.student.birthDate)}` : ''}
                    </div>
                    <h2 className="mt-1 text-xl font-bold text-slate-900">{selectedDossier.student.fullName}</h2>
                    {selectedDossier.student.note && (
                      <p className="mt-1 text-xs text-slate-600">Ghi chú HS: {selectedDossier.student.note}</p>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-600 tabular-nums">
                      <span>
                        Tổng cộng: <strong className="text-slate-900 font-mono">{selectedDossier.totalCount}</strong> lượt
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Nặng: <strong className="text-red-700 font-mono">{selectedDossier.highCount}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Trung bình: <strong className="text-amber-700 font-mono">{selectedDossier.mediumCount}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Nhẹ: <strong className="text-slate-800 font-mono">{selectedDossier.lowCount}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleExportSingleStudent}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                      <span>Tải Excel học sinh này</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openNewViolation(selectedDossier.student.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Ghi vi phạm HS này</span>
                    </button>
                  </div>
                </div>

                {selectedDossier.violations.length === 0 ? (
                  <div className="p-10 text-center">
                    <p className="text-sm font-medium text-slate-900">Học sinh chưa có lượt vi phạm nào</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Bạn vẫn có thể tải phiếu Excel xác nhận rèn luyện tốt cho học sinh này.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left" data-testid="student-dossier-table">
                      <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                        <tr>
                          <th className="px-4 py-3 font-semibold w-12">STT</th>
                          <th className="px-4 py-3 font-semibold whitespace-nowrap">Ngày tháng năm</th>
                          <th className="px-4 py-3 font-semibold">Nội dung vi phạm</th>
                          <th className="px-4 py-3 font-semibold whitespace-nowrap">Mức độ</th>
                          <th className="px-4 py-3 font-semibold">Ghi chú</th>
                          <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {selectedDossier.violations.map((v, idx) => (
                          <tr key={v.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">{idx + 1}</td>
                            <td className="px-4 py-3 font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                              {formatDateVN(v.date)}
                            </td>
                            <td className="px-4 py-3 text-slate-900">{v.content}</td>
                            <td className={`px-4 py-3 text-xs whitespace-nowrap ${severityTextClass(v.severity)}`}>
                              {getSeverityLabel(v.severity)}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600">{v.note || '—'}</td>
                            <td className="px-4 py-3">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingViolation(v);
                                    setViolationModalOpen(true);
                                  }}
                                  aria-label={`Sửa vi phạm ngày ${formatDateVN(v.date)}`}
                                  className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeletingTarget({
                                      title: 'Xóa lượt vi phạm này?',
                                      description: `Xóa vi phạm ngày ${formatDateVN(v.date)}: "${v.content}".`,
                                      action: () => onDeleteViolation(v.id),
                                    })
                                  }
                                  aria-label={`Xóa vi phạm ngày ${formatDateVN(v.date)}`}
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
              </>
            )}
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 3: STUDENT ROSTER MANAGEMENT (DANH SÁCH LỚP)                      */}
      {/* ===================================================================== */}
      {activeTab === 'roster' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                aria-label="Tìm kiếm trong danh sách lớp"
                placeholder="Tìm theo mã HS, họ tên hoặc ghi chú..."
                value={rosterSearch}
                onChange={(e) => setRosterSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setBulkModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Nhập nhanh danh sách</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingStudent(null);
                  setStudentModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 whitespace-nowrap cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>Thêm học sinh</span>
              </button>
            </div>
          </div>

          {filteredRoster.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-sm font-semibold text-slate-900">Chưa có học sinh nào trong danh sách</p>
              <p className="mt-1 text-xs text-slate-500">
                Thêm từng học sinh hoặc dán nhanh cả danh sách lớp từ Excel.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left" data-testid="student-roster-table">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold w-12">STT</th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">Mã HS</th>
                    <th className="px-4 py-3 font-semibold">Họ và tên</th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">Giới tính</th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">Ngày sinh</th>
                    <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Vi phạm</th>
                    <th className="px-4 py-3 font-semibold">Ghi chú</th>
                    <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredRoster.map((st, idx) => {
                    const count = violationCountByStudent.get(st.id) || 0;
                    return (
                      <tr key={st.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">{idx + 1}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700">{st.studentCode}</td>
                        <td className="px-4 py-3 font-medium text-slate-900">{st.fullName}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">{st.gender}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                          {st.birthDate ? formatDateVN(st.birthDate) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedStudentId(st.id);
                              onChangeTab('by_student');
                            }}
                            className={`hover:underline cursor-pointer ${
                              count > 0 ? 'font-semibold text-red-700' : 'text-slate-500'
                            }`}
                          >
                            {count} lượt
                          </button>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 max-w-xs">{st.note || '—'}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingStudent(st);
                                setStudentModalOpen(true);
                              }}
                              aria-label={`Sửa học sinh ${st.fullName}`}
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeletingTarget({
                                  title: `Xóa học sinh ${st.fullName}?`,
                                  description: `Xóa học sinh ${st.fullName} (${st.studentCode}) sẽ đồng thời xóa ${count} lượt vi phạm liên quan trong lớp ${schoolClass.name}.`,
                                  action: () => onDeleteStudent(st.id),
                                })
                              }
                              aria-label={`Xóa học sinh ${st.fullName}`}
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Modals */}
      {violationModalOpen && (
        <ViolationModal
          students={students}
          defaultStudentId={violationPresetStudentId}
          editingViolation={editingViolation}
          onClose={() => {
            setViolationModalOpen(false);
            setEditingViolation(null);
            setViolationPresetStudentId(undefined);
          }}
          onSave={async (payload) => {
            if (editingViolation) {
              await onUpdateViolation(editingViolation.id, payload);
              onNotify('Đã cập nhật lượt vi phạm.');
            } else {
              await onCreateViolation(payload);
              onNotify(`Đã ghi nhận vi phạm cho học sinh ${payload.studentName}.`);
            }
          }}
        />
      )}

      {studentModalOpen && (
        <StudentModal
          editingStudent={editingStudent}
          suggestedCode={suggestedStudentCode}
          onClose={() => {
            setStudentModalOpen(false);
            setEditingStudent(null);
          }}
          onSave={async (payload) => {
            if (editingStudent) {
              await onUpdateStudent(editingStudent.id, payload);
              onNotify(`Đã cập nhật thông tin học sinh ${payload.fullName}.`);
            } else {
              await onCreateStudent(payload);
              onNotify(`Đã thêm học sinh ${payload.fullName} vào lớp ${schoolClass.name}.`);
            }
          }}
        />
      )}

      {bulkModalOpen && (
        <BulkStudentModal
          existingCount={students.length}
          onClose={() => setBulkModalOpen(false)}
          onSaveBulk={async (list) => {
            await onBulkCreateStudents(list);
            onNotify(`Đã thêm nhanh ${list.length} học sinh vào danh sách lớp.`);
          }}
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
