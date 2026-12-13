import * as XLSX from 'xlsx';
import type { LedgerImportRow } from '../../services/financeManagementService';

/** Excel sütunları: B/C/D hesap kodu (seviyeye göre), E tip, F ad, G cins, H aidat, I önceki yıl, J devir hesabı. */
export function parseLedgerSheet(data: ArrayBuffer): LedgerImportRow[] {
  const wb = XLSX.read(data, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const aoa = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, blankrows: true, defval: null, raw: false });
  const cell = (r: any[], i: number) => { const v = r[i]; return v == null || String(v).trim() === '' ? null : String(v).trim(); };
  const out: LedgerImportRow[] = [];
  aoa.forEach((r, idx) => {
    if (idx === 0) return; // başlık satırı
    const row: LedgerImportRow = {
      rowNo: idx + 1, codeB: cell(r, 1), codeC: cell(r, 2), codeD: cell(r, 3), accountType: cell(r, 4), name: cell(r, 5),
      nature: cell(r, 6), duesTracking: cell(r, 7), fromPreviousYear: cell(r, 8), carryOverCode: cell(r, 9),
    };
    if (Object.entries(row).every(([k, v]) => k === 'rowNo' || v == null)) return;
    out.push(row);
  });
  return out;
}

