import * as XLSX from 'xlsx';
import type { SchoolClass, StudentDossier, Violation } from '../types';
import {
  buildAllStudentsSummaryRows,
  buildClassExcelRows,
  buildStudentExcelRows,
  sanitizeFileName,
  sanitizeSheetName,
} from './violationLogic';

function autoSizeColumns(ws: XLSX.WorkSheet, rows: (string | number)[][], widths: number[]) {
  ws['!cols'] = widths.map((wch) => ({ wch }));
  if (rows.length > 0) {
    ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: Math.max(widths.length - 1, 1) } }];
  }
}

export function exportClassViolationsExcel(
  schoolClass: SchoolClass,
  violations: Violation[],
  dossiers: StudentDossier[]
): string {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Full Class Ledger
  const classRows = buildClassExcelRows(schoolClass, violations);
  const wsClass = XLSX.utils.aoa_to_sheet(classRows);
  autoSizeColumns(wsClass, classRows, [6, 16, 12, 26, 42, 14, 34]);
  XLSX.utils.book_append_sheet(wb, wsClass, 'ViPham_NguyenLop');

  // Sheet 2: Per-Student Summary
  const summaryRows = buildAllStudentsSummaryRows(schoolClass, dossiers);
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  autoSizeColumns(wsSummary, summaryRows, [6, 12, 26, 12, 18, 12, 16, 12, 18]);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'TongHop_HocSinh');

  const fileName = `ViPham_Lop_${sanitizeFileName(schoolClass.name)}_${sanitizeFileName(schoolClass.semesterName)}_${sanitizeFileName(schoolClass.academicYearName)}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}

export function exportSingleStudentExcel(schoolClass: SchoolClass, dossier: StudentDossier): string {
  const wb = XLSX.utils.book_new();
  const rows = buildStudentExcelRows(schoolClass, dossier);
  const ws = XLSX.utils.aoa_to_sheet(rows);
  autoSizeColumns(ws, rows, [6, 16, 44, 14, 36]);
  XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetName(`${dossier.student.studentCode}_${dossier.student.fullName}`));

  const fileName = `ViPham_HS_${sanitizeFileName(dossier.student.studentCode)}_${sanitizeFileName(dossier.student.fullName)}_${sanitizeFileName(schoolClass.name)}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}

export function exportAllStudentsMultiSheetExcel(schoolClass: SchoolClass, dossiers: StudentDossier[]): string {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Summary
  const summaryRows = buildAllStudentsSummaryRows(schoolClass, dossiers);
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  autoSizeColumns(wsSummary, summaryRows, [6, 12, 26, 12, 18, 12, 16, 12, 18]);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'TongHop_CaLop');

  const usedNames = new Set<string>(['TongHop_CaLop']);
  for (const dossier of dossiers) {
    const rows = buildStudentExcelRows(schoolClass, dossier);
    const ws = XLSX.utils.aoa_to_sheet(rows);
    autoSizeColumns(ws, rows, [6, 16, 44, 14, 36]);

    let sheetName = sanitizeSheetName(`${dossier.student.studentCode}_${dossier.student.fullName}`);
    let counter = 2;
    while (usedNames.has(sheetName)) {
      sheetName = sanitizeSheetName(`${dossier.student.studentCode}_${counter}`);
      counter++;
    }
    usedNames.add(sheetName);
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  }

  const fileName = `TrichXuat_TungHocSinh_Lop_${sanitizeFileName(schoolClass.name)}_${sanitizeFileName(schoolClass.semesterName)}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}
