import { createApi } from './api';
import { useAuthStore } from '~/authContext';

// Rapor Yönetimi: görev raporları (backend ReportController → MongoDB "dutyReports").
// Görev atandıkça / bittikçe kayıt sunucuda yazılır: teşkilat atamaları, temsilcilik / üniversite başkan ve görevlileri, toplantı ve proje sorumluları.
export type DutyReportScope = 'branch' | 'university' | 'member' | 'user';
export type DutyStatus = 'active' | 'ended';

export interface DutyReportRow {
  id: string; domain: string; domainLabel: string; source: string;
  unitId?: number | null; orgUnitId?: number | null; unitName: string; unitLevel?: string | null;
  provinceId?: number | null; provinceName?: string | null; districtName?: string | null;
  personType: 'member' | 'user'; personId?: number | null; personName: string; personPhone?: string | null;
  dutyName: string; departmentName?: string | null; periodName?: string | null; isHead: boolean;
  /** Kısmi tarih: "YYYY", "YYYY-MM" veya "YYYY-MM-DD" */
  start?: string | null; end?: string | null;
  status: DutyStatus; statusLabel: string; days?: number | null; note?: string | null; assignedByName?: string | null; updatedAt: string;
}
export interface DutyReportPage { items: DutyReportRow[]; total: number; active: number; ended: number; people: number; page: number; pageSize: number }
export interface DutyReportOption { value: string; label: string }
export interface DutyReportOptions { units: DutyReportOption[]; duties: DutyReportOption[]; provinces: DutyReportOption[]; lastUpdatedAt?: string | null; totalRecords: number }
export interface DutyReportRebuildResult {
  organization: number; legacyBranchHeads: number; legacyBranchOfficers: number; legacyUniversityHeads: number; legacyUniversityOfficers: number;
  meetings: number; projects: number; skippedLinked: number; total: number; warnings: string[];
}
export interface DutyReportFilter {
  scope: DutyReportScope; status?: DutyStatus | null; search?: string; provinceId?: string | null; unitName?: string | null; dutyName?: string | null;
  domain?: string | null; headsOnly?: boolean; from?: string | null; to?: string | null; page?: number; pageSize?: number; sort?: string | null;
}

const clean = (p: Record<string, any>) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false));

export function useDutyReportService() {
  const { getCurrentToken, logout } = useAuthStore();
  const api = createApi(getCurrentToken() ?? undefined, logout);
  const base = '/Report/duties';
  return {
    list: async (f: DutyReportFilter) => (await api.get(base, { params: clean({ ...f }) })).data.data as DutyReportPage,
    options: async (scope: DutyReportScope) => (await api.get(`${base}/options`, { params: { scope } })).data.data as DutyReportOptions,
    exportRows: async (f: DutyReportFilter) => (await api.get(`${base}/export`, { params: clean({ ...f, page: undefined, pageSize: undefined }) })).data.data as DutyReportRow[],
    person: async (personType: string, personId?: number | null, personName?: string | null) =>
      (await api.get(`${base}/person`, { params: clean({ personType, personId, personName }) })).data.data as DutyReportRow[],
    rebuild: async () => (await api.post(`${base}/rebuild`, {})).data.data as DutyReportRebuildResult,
  };
}

export const reportApiError = (e: any): string => {
  const list: unknown = e?.response?.data?.errors ?? e?.response?.data?.Errors ?? e?.errors;
  if (Array.isArray(list) && list.length) return list.map(String).join('\n');
  if (e?.response?.status === 403) return 'Bu rapor için yetkiniz bulunmuyor.';
  if (e?.response?.status === 401) return 'Oturumunuz sona ermiş. Lütfen tekrar giriş yapın.';
  return e?.message || 'Sunucuya ulaşılamadı veya beklenmedik bir hata oluştu.';
};

/** Kısmi tarihi gösterir: 2024 → 2024, 2024-05 → 05.2024, 2024-05-01 → 01.05.2024 */
export const fmtPartial = (v?: string | null) => {
  if (!v) return '';
  const [y, m, d] = v.split('-');
  return d ? `${d}.${m}.${y}` : m ? `${m}.${y}` : y;
};

export const fmtRange = (r: Pick<DutyReportRow, 'start' | 'end' | 'status'>) => {
  const s = fmtPartial(r.start) || '?';
  if (r.status === 'active') return `${s} – devam ediyor`;
  return `${s} – ${fmtPartial(r.end) || '?'}`;
};

export const fmtDays = (d?: number | null) => {
  if (d == null) return '';
  if (d < 31) return `${d} gün`;
  const y = Math.floor(d / 365), m = Math.floor((d % 365) / 30);
  return [y ? `${y} yıl` : '', m ? `${m} ay` : ''].filter(Boolean).join(' ') || `${d} gün`;
};
