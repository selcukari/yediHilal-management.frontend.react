import { Badge, Text, TextInput, Group, Anchor, Tooltip, type TextInputProps } from '@mantine/core';
import { Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import dayjs from 'dayjs';
import { useAuthStore } from '~/authContext';
import { useOrganizationService, type OrgDomain, type OrgOptions, type OrgUnit, type Title } from '~/services/organizationService';

/** Kısmi tarih gösterimi: 2025-08-14 → 14.08.2025, 2025-08 → 08.2025, 2025 → 2025. */
export function formatPartial(v?: string | null): string {
  if (!v) return '';
  if (v.length === 4) return v;
  if (v.length === 7) return `${v.slice(5, 7)}.${v.slice(0, 4)}`;
  return `${v.slice(8, 10)}.${v.slice(5, 7)}.${v.slice(0, 4)}`;
}

/** Kısmi tarih girişi: GG.AA.YYYY, AA.YYYY veya YYYY. Sunucu biçimi doğrular; eksik gün/ay üretilmez. */
export function toPartialIso(v?: string | null): string | undefined {
  if (!v) return undefined;
  const s = v.trim();
  if (!s) return undefined;
  let m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})\.(\d{4})$/);
  if (m) return `${m[2]}-${m[1].padStart(2, '0')}`;
  return s;
}

export const todayTr = () => dayjs().format('DD.MM.YYYY');

export function PartialDateInput({ requireDay, ...props }: TextInputProps & { requireDay?: boolean }) {
  return (
    <TextInput
      placeholder={requireDay ? 'GG.AA.YYYY' : 'GG.AA.YYYY, AA.YYYY veya YYYY'}
      description={requireDay ? undefined : 'Yalnızca yıl veya ay biliniyorsa o kadarını yazın'}
      inputMode="numeric"
      {...props}
    />
  );
}

export const levelColor: Record<string, string> = { uni_hq: 'grape', uni_province: 'blue', uni_university: 'teal', branch: 'orange' };

export function StatusBadge({ status, uncertain }: { status: string; uncertain?: boolean }) {
  return (
    <Group gap={4} wrap="nowrap">
      <Badge size="sm" variant="light" color={status === 'active' ? 'green' : 'gray'}>{status === 'active' ? 'Devam ediyor' : 'Sona erdi'}</Badge>
      {uncertain && <Tooltip label="Kesin gün bilinmiyor; kayıt bilinen ayrıntıda tutulur"><Badge size="sm" variant="outline" color="gray">tarih kesin değil</Badge></Tooltip>}
    </Group>
  );
}

export function OfficialBadge({ official, label }: { official: boolean; label: string }) {
  return <Badge size="sm" variant={official ? 'light' : 'outline'} color={official ? 'blue' : 'gray'}>{label}</Badge>;
}

/** Ortak kişi kartına (Üye Yönetimi) bağlantı; kapsam dışındaysa düz metin. */
export function PersonLink({ id, name, canOpen = true, tab }: { id: number; name: string; canOpen?: boolean; tab?: string }) {
  if (!canOpen) return <Text span size="sm">{name}</Text>;
  return <Anchor component={Link} to={`/members/${id}${tab ? `?tab=${tab}` : ''}`} size="sm" fw={500}>{name}</Anchor>;
}

export function useOrgOptions(domain: OrgDomain) {
  const { isLoggedIn } = useAuthStore();
  const svc = useOrganizationService(domain);
  return useQuery<OrgOptions, any>({ queryKey: ['orgOptions', domain], queryFn: () => svc.options(), enabled: isLoggedIn, staleTime: 60000 });
}

export function useOrgInvalidate() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['orgOptions'] });
    qc.invalidateQueries({ queryKey: ['orgCadre'] });
    qc.invalidateQueries({ queryKey: ['orgPeople'] });
    qc.invalidateQueries({ queryKey: ['orgProfile'] });
    qc.invalidateQueries({ queryKey: ['orgAlumni'] });
    qc.invalidateQueries({ queryKey: ['orgUnitDepartments'] });
    qc.invalidateQueries({ queryKey: ['orgSummaries'] });
    qc.invalidateQueries({ queryKey: ['orgAudit'] });
    qc.invalidateQueries({ queryKey: ['branchOverview'] });
    qc.invalidateQueries({ queryKey: ['memberCard'] });
  };
}

/** Bir teşkilat düzeyinde kullanılabilen unvanlar (birim seçimine göre). */
export function titlesFor(titles: Title[], unit?: OrgUnit | null, departmentId?: number | null, includeInactive = false) {
  if (!unit) return [];
  return titles.filter((t) => (includeInactive || t.isActive) && t.levels.includes(unit.level) && (
    departmentId ? t.scope !== 'org' && (!t.departmentId || t.departmentId === departmentId) : t.scope !== 'department'
  ));
}

export const unitOptions = (units: OrgUnit[], filter?: (u: OrgUnit) => boolean) =>
  units.filter((u) => u.inScope && (!filter || filter(u))).map((u) => ({ value: String(u.id), label: u.displayName, group: u.levelLabel }));

export function groupedUnitOptions(units: OrgUnit[], filter?: (u: OrgUnit) => boolean) {
  const opts = unitOptions(units, filter);
  const groups: Record<string, { value: string; label: string }[]> = {};
  opts.forEach((o) => { (groups[o.group] ??= []).push({ value: o.value, label: o.label }); });
  return Object.entries(groups).map(([group, items]) => ({ group, items }));
}

export interface XlsColumn<T> { header: string; value: (r: T) => string | number | null | undefined; width?: number }
export function exportXlsx<T>(rows: T[], columns: XlsColumn<T>[], fileName: string) {
  const aoa: any[][] = [columns.map((c) => c.header), ...rows.map((r) => columns.map((c) => c.value(r) ?? ''))];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = columns.map((c) => ({ wch: c.width ?? 22 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Liste');
  XLSX.writeFile(wb, `${fileName}-${dayjs().format('YYYYMMDD-HHmm')}.xlsx`);
}
