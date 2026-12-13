import * as XLSX from 'xlsx';
import dayjs from 'dayjs';

export interface ExcelColumn<T> { header: string; value: (row: T) => string | number | Date | null | undefined; type?: 'money' | 'date' | 'text'; width?: number; }

/** Tutarları sayı, tarihleri tarih hücresi olarak yazar (Türkçe Excel'de doğru toplanır ve sıralanır). */
export function exportFinanceExcel<T>(rows: T[], columns: ExcelColumn<T>[], fileName: string, totals?: { label: string; value: number }[]) {
  const aoa: any[][] = [columns.map((c) => c.header)];
  rows.forEach((r) => aoa.push(columns.map((c) => {
    const v = c.value(r);
    if (v == null || v === '') return null;
    if (c.type === 'date') return typeof v === 'string' ? dayjs(v).toDate() : v;
    if (c.type === 'money') return Number(v);
    return v;
  })));
  if (totals?.length) {
    aoa.push([]);
    totals.forEach((t) => aoa.push([t.label, t.value]));
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true });
  const range = XLSX.utils.decode_range(ws['!ref'] ?? 'A1');
  for (let R = 1; R <= range.e.r; R++) {
    columns.forEach((c, C) => {
      const cell = ws[XLSX.utils.encode_cell({ r: R, c: C })];
      if (!cell) return;
      if (cell.t === 'n' && (c.type === 'money' || (totals && C === 1))) cell.z = '#,##0.00';
      if (cell.t === 'd' && c.type === 'date') cell.z = 'dd.mm.yyyy';
    });
  }
  ws['!cols'] = columns.map((c) => ({ wch: c.width ?? (c.type === 'money' ? 14 : c.type === 'date' ? 12 : 22) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Kayıtlar');
  XLSX.writeFile(wb, `${fileName}-${dayjs().format('YYYYMMDD-HHmm')}.xlsx`);
}
