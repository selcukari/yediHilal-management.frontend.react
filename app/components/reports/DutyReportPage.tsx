import { useEffect, useMemo, useState } from 'react';
import {
  Stack, Paper, Table, ScrollArea, TextInput, Select, SegmentedControl, Text, Group, Badge, Button, Pagination, Modal, SimpleGrid, Checkbox, Tooltip, Anchor, Alert, List,
} from '@mantine/core';
import { IconSearch, IconFileSpreadsheet, IconRefresh, IconDatabaseImport, IconFilterOff } from '@tabler/icons-react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import { PageHeader, Toolbar, LoadingState, ErrorState, EmptyState } from '~/components/common/pageStates';
import { useAuthStore } from '~/authContext';
import { toast } from '~/utils/toastMessages';
import {
  useDutyReportService, reportApiError, fmtPartial, fmtRange, fmtDays,
  type DutyReportScope, type DutyReportRow, type DutyReportFilter, type DutyStatus, type DutyReportRebuildResult,
} from '~/services/dutyReportService';

interface ScopeConfig {
  title: string; description: string; unitLabel: string; personLabel: string; file: string;
  /** Üye / Kullanıcı raporunda kaynak filtresi (Temsilcilik / Üniversite / Toplantı / Proje) */
  domains?: { value: string; label: string }[];
}

export const SCOPES: Record<DutyReportScope, ScopeConfig> = {
  branch: {
    title: 'Temsilcilik Raporu', unitLabel: 'Temsilcilik', personLabel: 'Kişi', file: 'temsilcilik-gorev-raporu',
    description: 'Temsilciliklerde görev alan başkan ve görevliler: kim, nerede, hangi görevde, hangi tarihler arasında',
  },
  university: {
    title: 'Üniversite Raporu', unitLabel: 'Üniversite / Teşkilat', personLabel: 'Kişi', file: 'universite-gorev-raporu',
    description: 'Üniversite teşkilatlarında görev alan başkan ve görevliler: kim, nerede, hangi görevde, hangi tarihler arasında',
  },
  member: {
    title: 'Üye Raporu', unitLabel: 'Teşkilat', personLabel: 'Üye', file: 'uye-gorev-raporu',
    description: 'Üye kayıtlarına atanan görevler (teşkilat atamaları ve temsilcilik / üniversite görevlileri)',
    domains: [{ value: 'branch', label: 'Temsilcilik' }, { value: 'university', label: 'Üniversite' }],
  },
  user: {
    title: 'Kullanıcı Raporu', unitLabel: 'Birim / Toplantı / Proje', personLabel: 'Kullanıcı', file: 'kullanici-gorev-raporu',
    description: 'Kullanıcı hesaplarına verilen görevler: temsilcilik / üniversite başkanlığı, toplantı ve proje sorumluluğu',
    domains: [{ value: 'branch', label: 'Temsilcilik' }, { value: 'university', label: 'Üniversite' }, { value: 'meeting', label: 'Toplantı' }, { value: 'project', label: 'Proje' }],
  },
};

const PAGE_SIZE = 50;
const empty = { status: 'active' as DutyStatus | 'all', search: '', provinceId: null as string | null, unitName: null as string | null, dutyName: null as string | null,
  domain: null as string | null, headsOnly: false, from: '', to: '', sort: 'start' };
type Filters = typeof empty;

const rangeError = (from: string, to: string) => (from && to && from > to ? 'Başlangıç tarihi bitiş tarihinden sonra olamaz.' : null);
const fmtDateTime = (v?: string | null) => (v ? new Date(v).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }) : '');

function useDebounced<T>(value: T, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/**
 * Rapor Yönetimi görev raporu ekranı (Temsilcilik / Üniversite / Üye / Kullanıcı). Veriler MongoDB "dutyReports" koleksiyonundan gelir;
 * görev atandıkça ve bittikçe sunucu kaydı günceller. Filtre, sayfalama, Excel ve kişi görev geçmişi içerir.
 */
export function DutyReportPage({ scope }: { scope: DutyReportScope }) {
  const cfg = SCOPES[scope];
  const service = useDutyReportService();
  const qc = useQueryClient();
  const { currentUser } = useAuthStore();
  const isAdmin = currentUser?.roleId === 1;
  const [f, setF] = useState<Filters>(empty);
  const [page, setPage] = useState(1);
  const [person, setPerson] = useState<DutyReportRow | null>(null);
  const [rebuildOpen, setRebuildOpen] = useState(false);
  const [rebuildResult, setRebuildResult] = useState<DutyReportRebuildResult | null>(null);
  const [exporting, setExporting] = useState(false);
  const set = (p: Partial<Filters>) => { setF((o) => ({ ...o, ...p })); setPage(1); };
  const search = useDebounced(f.search.trim());
  const rangeErr = rangeError(f.from, f.to);
  const searchErr = search.length > 100 ? 'Arama metni en fazla 100 karakter olabilir.' : null;

  // Sayfa değişince (Temsilcilik → Üye vb.) filtreler sıfırlanır
  useEffect(() => { setF(empty); setPage(1); }, [scope]);

  const filter: DutyReportFilter = useMemo(() => ({
    scope, status: f.status === 'all' ? null : f.status, search: search || undefined, provinceId: f.provinceId, unitName: f.unitName, dutyName: f.dutyName,
    domain: f.domain, headsOnly: f.headsOnly, from: f.from || null, to: f.to || null, sort: f.sort, page, pageSize: PAGE_SIZE,
  }), [scope, f, search, page]);

  const options = useQuery({ queryKey: ['dutyReport', 'options', scope], queryFn: () => service.options(scope), staleTime: 60_000 });
  const q = useQuery({
    queryKey: ['dutyReport', 'list', filter], queryFn: () => service.list(filter), enabled: !rangeErr && !searchErr, placeholderData: keepPreviousData,
  });

  const rebuild = useMutation({
    mutationFn: () => service.rebuild(),
    onSuccess: (r) => {
      setRebuildResult(r);
      qc.invalidateQueries({ queryKey: ['dutyReport'] });
      toast.success(`Rapor yeniden oluşturuldu: ${r.total} kayıt.`);
    },
    onError: (e) => toast.error(reportApiError(e)),
  });

  const exportExcel = async () => {
    if (rangeErr || searchErr) return;
    setExporting(true);
    try {
      const rows = await service.exportRows(filter);
      if (!rows.length) { toast.warning('Aktarılacak kayıt yok.'); return; }
      const header = [cfg.personLabel, 'Telefon', 'Görev', 'Birim / Bölüm', cfg.unitLabel, 'Kademe', 'İl', 'İlçe', 'Kaynak', 'Başlangıç', 'Bitiş', 'Durum', 'Süre', 'Dönem', 'Not'];
      const data = rows.map((r) => [r.personName, r.personPhone ?? '', r.dutyName, r.departmentName ?? '', r.unitName, r.unitLevel ?? '', r.provinceName ?? '', r.districtName ?? '',
        r.domainLabel, fmtPartial(r.start), r.status === 'active' ? 'Devam ediyor' : fmtPartial(r.end), r.statusLabel, fmtDays(r.days), r.periodName ?? '', r.note ?? '']);
      const ws = XLSX.utils.aoa_to_sheet([header, ...data]);
      ws['!cols'] = [24, 14, 22, 18, 30, 16, 12, 12, 12, 12, 12, 12, 10, 14, 30].map((wch) => ({ wch }));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, cfg.title.slice(0, 31));
      XLSX.writeFile(wb, `${cfg.file}-${new Date().toISOString().slice(0, 10)}.xlsx`);
      if (rows.length >= 20000) toast.warning('İlk 20.000 kayıt aktarıldı; filtreyi daraltın.');
    } catch (e) {
      toast.error(reportApiError(e));
    } finally { setExporting(false); }
  };

  const d = q.data;
  const opt = options.data;
  const filtered = JSON.stringify({ ...f, sort: 'start' }) !== JSON.stringify(empty);
  const totalPages = d ? Math.max(1, Math.ceil(d.total / PAGE_SIZE)) : 1;

  return (
    <Stack gap="sm" p={{ base: 'xs', sm: 'md' }}>
      <PageHeader title={cfg.title} description={cfg.description} actions={
        <Group gap="xs">
          <Button variant="default" leftSection={<IconRefresh size={16} />} onClick={() => qc.invalidateQueries({ queryKey: ['dutyReport'] })} loading={q.isFetching && !!d}>Yenile</Button>
          <Button variant="light" color="green" leftSection={<IconFileSpreadsheet size={16} />} onClick={exportExcel} loading={exporting} disabled={!d?.total || !!rangeErr}>Excel</Button>
          {isAdmin && <Tooltip label="Raporu tüm kaynaklardan baştan oluşturur (ilk kurulum / veri düzeltme)">
            <Button variant="light" color="orange" leftSection={<IconDatabaseImport size={16} />} onClick={() => { setRebuildResult(null); setRebuildOpen(true); }}>Yeniden oluştur</Button>
          </Tooltip>}
        </Group>
      } />

      <Group gap="sm" wrap="wrap">
        <SegmentedControl value={f.status} onChange={(v) => set({ status: v as Filters['status'] })} data={[
          { value: 'active', label: `Görevde${d && f.status !== 'ended' ? ` (${d.active})` : ''}` },
          { value: 'ended', label: `Görevi biten${d && f.status !== 'active' ? ` (${d.ended})` : ''}` },
          { value: 'all', label: 'Tümü' },
        ]} />
        {d && <Text size="sm" c="dimmed">{d.total} görev kaydı · {d.people} kişi</Text>}
        {opt?.lastUpdatedAt && <Text size="xs" c="dimmed">Son güncelleme: {fmtDateTime(opt.lastUpdatedAt)}</Text>}
      </Group>

      <Toolbar>
        <TextInput label="Ara" placeholder={`${cfg.personLabel}, telefon, görev, ${cfg.unitLabel.toLocaleLowerCase('tr-TR')}`} leftSection={<IconSearch size={14} />}
          value={f.search} maxLength={100} error={searchErr} onChange={(e) => set({ search: e.currentTarget.value })} w={{ base: '100%', xs: 260 }} />
        <Select label={cfg.unitLabel} data={opt?.units ?? []} value={f.unitName} onChange={(v) => set({ unitName: v })} searchable clearable placeholder="Tümü"
          nothingFoundMessage="Bulunamadı" w={{ base: '100%', xs: 220 }} />
        <Select label="Görev" data={opt?.duties ?? []} value={f.dutyName} onChange={(v) => set({ dutyName: v })} searchable clearable placeholder="Tümü"
          nothingFoundMessage="Bulunamadı" w={{ base: '100%', xs: 190 }} />
        <Select label="İl" data={opt?.provinces ?? []} value={f.provinceId} onChange={(v) => set({ provinceId: v })} searchable clearable placeholder="Tümü"
          nothingFoundMessage="Bulunamadı" w={{ base: '100%', xs: 150 }} />
        {cfg.domains && <Select label="Kaynak" data={cfg.domains} value={f.domain} onChange={(v) => set({ domain: v })} clearable placeholder="Tümü" w={{ base: '100%', xs: 150 }} />}
        <TextInput type="date" label="Görevde olduğu tarih (başlangıç)" value={f.from} onChange={(e) => set({ from: e.currentTarget.value })} w={{ base: '48%', xs: 200 }} />
        <TextInput type="date" label="Bitiş" value={f.to} min={f.from || undefined} error={rangeErr} onChange={(e) => set({ to: e.currentTarget.value })} w={{ base: '48%', xs: 150 }} />
        <Select label="Sıralama" value={f.sort} onChange={(v) => set({ sort: v ?? 'start' })} allowDeselect={false} w={{ base: '100%', xs: 170 }} data={[
          { value: 'start', label: 'Başlangıç (yeni → eski)' }, { value: 'person', label: `${cfg.personLabel} (A → Z)` }, { value: 'unit', label: `${cfg.unitLabel} (A → Z)` }, { value: 'duty', label: 'Görev (A → Z)' },
        ]} />
        <Checkbox label="Yalnızca başkanlar / sorumlular" checked={f.headsOnly} onChange={(e) => set({ headsOnly: e.currentTarget.checked })} mt={{ base: 0, xs: 26 }} />
        {filtered && <Button variant="subtle" color="gray" leftSection={<IconFilterOff size={16} />} onClick={() => set(empty)} mt={{ base: 0, xs: 22 }}>Temizle</Button>}
      </Toolbar>

      {q.error && <ErrorState message={reportApiError(q.error)} onRetry={() => q.refetch()} />}
      <Paper withBorder radius="md">
        {rangeErr || searchErr ? <EmptyState title="Filtreyi düzeltin" description={rangeErr ?? searchErr} />
          : !d ? (q.error ? null : <LoadingState />)
          : d.items.length === 0 ? (
            <EmptyState title="Kayıt bulunamadı" description={opt?.totalRecords === 0
              ? (isAdmin ? 'Rapor henüz oluşturulmamış. "Yeniden oluştur" ile mevcut görevleri rapora aktarın.' : 'Rapor henüz oluşturulmamış. Yöneticinize başvurun.')
              : filtered ? 'Filtreye uyan görev kaydı yok.' : undefined} />
          ) : (
            <ScrollArea>
              <Table striped highlightOnHover miw={1050} verticalSpacing={8}>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>{cfg.personLabel}</Table.Th><Table.Th>Görev</Table.Th><Table.Th>{cfg.unitLabel}</Table.Th><Table.Th>İl / İlçe</Table.Th>
                    <Table.Th>Tarih</Table.Th><Table.Th>Süre</Table.Th><Table.Th>Durum</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {d.items.map((r) => (
                    <Table.Tr key={r.id}>
                      <Table.Td>
                        <Anchor component="button" type="button" fw={500} size="sm" onClick={() => setPerson(r)}>{r.personName}</Anchor>
                        {r.personPhone && <Text size="xs" c="dimmed">{r.personPhone}</Text>}
                      </Table.Td>
                      <Table.Td>
                        <Group gap={6} wrap="nowrap"><Text size="sm">{r.dutyName}</Text>{r.isHead && <Badge size="xs" variant="light">Başkan</Badge>}</Group>
                        {r.departmentName && <Text size="xs" c="dimmed">{r.departmentName}</Text>}
                      </Table.Td>
                      <Table.Td>
                        <Text size="sm">{r.unitName}</Text>
                        <Text size="xs" c="dimmed">{[r.unitLevel, scope === 'member' || scope === 'user' ? r.domainLabel : null].filter(Boolean).join(' · ')}</Text>
                      </Table.Td>
                      <Table.Td><Text size="sm">{r.provinceName}</Text>{r.districtName && <Text size="xs" c="dimmed">{r.districtName}</Text>}</Table.Td>
                      <Table.Td><Text size="sm">{fmtRange(r)}</Text>{r.periodName && <Text size="xs" c="dimmed">{r.periodName}</Text>}</Table.Td>
                      <Table.Td><Text size="sm">{fmtDays(r.days)}</Text></Table.Td>
                      <Table.Td><Badge color={r.status === 'active' ? 'green' : 'gray'} variant="light">{r.statusLabel}</Badge></Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </ScrollArea>
          )}
      </Paper>
      {d && totalPages > 1 && <Group justify="center"><Pagination total={totalPages} value={page} onChange={setPage} /></Group>}

      <PersonHistoryModal row={person} onClose={() => setPerson(null)} />

      <Modal opened={rebuildOpen} onClose={() => !rebuild.isPending && setRebuildOpen(false)} title="Raporu yeniden oluştur" centered>
        {rebuildResult ? (
          <Stack gap="xs">
            <Text size="sm">Rapor yeniden oluşturuldu: <b>{rebuildResult.total}</b> görev kaydı.</Text>
            <SimpleGrid cols={2} spacing={4}>
              <Text size="sm">Teşkilat atamaları</Text><Text size="sm" ta="right">{rebuildResult.organization}</Text>
              <Text size="sm">Temsilcilik başkanları</Text><Text size="sm" ta="right">{rebuildResult.legacyBranchHeads}</Text>
              <Text size="sm">Temsilcilik görevlileri</Text><Text size="sm" ta="right">{rebuildResult.legacyBranchOfficers}</Text>
              <Text size="sm">Üniversite başkanları</Text><Text size="sm" ta="right">{rebuildResult.legacyUniversityHeads}</Text>
              <Text size="sm">Üniversite görevlileri</Text><Text size="sm" ta="right">{rebuildResult.legacyUniversityOfficers}</Text>
              <Text size="sm">Toplantı sorumluları</Text><Text size="sm" ta="right">{rebuildResult.meetings}</Text>
              <Text size="sm">Proje sorumluları</Text><Text size="sm" ta="right">{rebuildResult.projects}</Text>
              <Text size="sm" c="dimmed">Teşkilata bağlandığı için atlanan</Text><Text size="sm" c="dimmed" ta="right">{rebuildResult.skippedLinked}</Text>
            </SimpleGrid>
            {rebuildResult.warnings.length > 0 && <Alert color="yellow"><List size="sm">{rebuildResult.warnings.map((w) => <List.Item key={w}>{w}</List.Item>)}</List></Alert>}
            <Group justify="flex-end"><Button onClick={() => setRebuildOpen(false)}>Kapat</Button></Group>
          </Stack>
        ) : (
          <Stack gap="sm">
            <Text size="sm">Mevcut rapor kayıtları silinir ve tüm kaynaklardan yeniden oluşturulur: teşkilat atamaları, temsilcilik ve üniversite başkan / görevlileri
              (eski başkan geçmişi tabloları varsa onlardan), toplantı ve proje sorumluları.</Text>
            <Text size="sm" c="dimmed">İlk kurulumda bir kez çalıştırın. Sonrasında görevler atandıkça rapor kendiliğinden güncellenir.</Text>
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setRebuildOpen(false)} disabled={rebuild.isPending}>Vazgeç</Button>
              <Button color="orange" onClick={() => rebuild.mutate()} loading={rebuild.isPending}>Yeniden oluştur</Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </Stack>
  );
}

/** Kişinin tüm görev geçmişi (tüm raporlardaki kayıtları). */
function PersonHistoryModal({ row, onClose }: { row: DutyReportRow | null; onClose: () => void }) {
  const service = useDutyReportService();
  const q = useQuery({
    queryKey: ['dutyReport', 'person', row?.personType, row?.personId, row?.personName], enabled: !!row,
    queryFn: () => service.person(row!.personType, row!.personId, row!.personId ? null : row!.personName),
  });
  const items = q.data ?? [];
  const active = items.filter((x) => x.status === 'active').length;
  return (
    <Modal opened={!!row} onClose={onClose} size="xl" centered title={row ? `${row.personName} · görev geçmişi` : ''}>
      {q.error ? <ErrorState message={reportApiError(q.error)} onRetry={() => q.refetch()} />
        : q.isLoading ? <LoadingState />
        : items.length === 0 ? <EmptyState title="Görev kaydı yok" />
        : (
          <Stack gap="xs">
            <Text size="sm" c="dimmed">{items.length} görev · {active} devam ediyor{row?.personPhone ? ` · ${row.personPhone}` : ''}</Text>
            <ScrollArea.Autosize mah="60vh">
              <Table striped verticalSpacing={6} miw={640}>
                <Table.Thead><Table.Tr><Table.Th>Görev</Table.Th><Table.Th>Birim</Table.Th><Table.Th>Tarih</Table.Th><Table.Th>Durum</Table.Th></Table.Tr></Table.Thead>
                <Table.Tbody>
                  {items.map((r) => (
                    <Table.Tr key={r.id}>
                      <Table.Td><Text size="sm">{r.dutyName}</Text>{r.departmentName && <Text size="xs" c="dimmed">{r.departmentName}</Text>}</Table.Td>
                      <Table.Td><Text size="sm">{r.unitName}</Text><Text size="xs" c="dimmed">{[r.domainLabel, r.provinceName].filter(Boolean).join(' · ')}</Text></Table.Td>
                      <Table.Td><Text size="sm">{fmtRange(r)}</Text>{r.days != null && <Text size="xs" c="dimmed">{fmtDays(r.days)}</Text>}</Table.Td>
                      <Table.Td><Badge color={r.status === 'active' ? 'green' : 'gray'} variant="light">{r.statusLabel}</Badge></Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </ScrollArea.Autosize>
          </Stack>
        )}
    </Modal>
  );
}
