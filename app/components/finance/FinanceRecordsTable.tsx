import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Paper, Group, TextInput, Select, Button, Table, Checkbox, Badge, Text, Pagination, Menu, NumberInput, LoadingOverlay, Stack, ActionIcon, Tooltip, Modal,
} from '@mantine/core';
import { IconSearch, IconFileSpreadsheet, IconColumns, IconArrowUp, IconArrowDown, IconTrash, IconFilterOff } from '@tabler/icons-react';
import { useFinanceManagementService, apiErrorMessage, type FinanceRecordListItem, type PagedResult, type RecordQuery, type RecordType } from '~/services/financeManagementService';
import { formatDay, formatMoney, statusColor, statusLabel, duesLabel } from '~/utils/financeFormat';
import { toast } from '~/utils/toastMessages';
import { useFinanceFilter } from './financeFilterStore';
import { exportFinanceExcel, type ExcelColumn } from './financeExcel';
import type { useFinanceLookups } from './useFinanceLookups';

type Lookups = ReturnType<typeof useFinanceLookups>;
type Row = FinanceRecordListItem;

interface Col { key: string; header: string; sort?: string; align?: 'right'; render: (r: Row) => React.ReactNode; excel: ExcelColumn<Row>; types: RecordType[]; }

/** Gelir, gider ve transfer listeleri için ortak tablo: filtre, sıralama, sütun seçimi, sayfalama, toplamlar ve Excel. */
export function FinanceRecordsTable({ recordType, lookups, refreshKey, onOpen, initialFilters }: {
  recordType: RecordType; lookups: Lookups; refreshKey: number; onOpen: (id: number) => void; initialFilters?: Partial<RecordQuery>;
}) {
  const service = useFinanceManagementService();
  const { from, to } = useFinanceFilter();
  const [filters, setFilters] = useState<RecordQuery>({ status: '', ...initialFilters });
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<{ by: string; dir: 'asc' | 'desc' }>({ by: 'transactionDate', dir: 'desc' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [data, setData] = useState<PagedResult<Row> | null>(null);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Map<number, Row>>(new Map());
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  const projectName = (id?: number | null) => lookups.projects.find((p) => p.value === String(id))?.label;
  const branchName = (id?: number | null) => lookups.branches.find((p) => p.value === String(id))?.label;

  const allColumns: Col[] = useMemo(() => ([
    { key: 'transactionDate', header: 'Tarih', sort: 'transactionDate', render: (r) => formatDay(r.transactionDate), excel: { header: 'Tarih', type: 'date', value: (r) => r.transactionDate }, types: ['income', 'expense', 'transfer'] },
    { key: 'documentNo', header: recordType === 'income' ? 'Makbuz no' : 'Belge no', sort: 'documentNo', render: (r) => r.documentNo || '-', excel: { header: 'Belge no', value: (r) => r.documentNo }, types: ['income', 'expense', 'transfer'] },
    { key: 'categoryName', header: 'Kategori', render: (r) => r.categoryName || '-', excel: { header: 'Kategori', value: (r) => r.categoryName }, types: ['income', 'expense'] },
    { key: 'accountName', header: recordType === 'transfer' ? 'Kaynak hesap' : 'Kasa / banka', render: (r) => r.accountName, excel: { header: recordType === 'transfer' ? 'Kaynak hesap' : 'Kasa / banka', value: (r) => r.accountName }, types: ['income', 'expense', 'transfer'] },
    { key: 'targetAccountName', header: 'Hedef hesap', render: (r) => r.targetAccountName, excel: { header: 'Hedef hesap', value: (r) => r.targetAccountName }, types: ['transfer'] },
    { key: 'partyName', header: recordType === 'income' ? 'Kişi / kurum' : 'Ödenen', render: (r) => r.partyName || '-', excel: { header: 'Cari', value: (r) => r.partyName }, types: ['income', 'expense'] },
    { key: 'referrerName', header: 'Referans', render: (r) => r.referrerName || '-', excel: { header: 'Referans', value: (r) => r.referrerName }, types: ['income'] },
    { key: 'fundName', header: 'Fon / kampanya', render: (r) => r.fundName || '-', excel: { header: 'Fon / kampanya', value: (r) => r.fundName }, types: ['income', 'expense'] },
    { key: 'project', header: 'Proje', render: (r) => projectName(r.projectId) || '-', excel: { header: 'Proje', value: (r) => projectName(r.projectId) }, types: ['income', 'expense'] },
    { key: 'branch', header: 'Şube', render: (r) => branchName(r.branchId) || '-', excel: { header: 'Şube', value: (r) => branchName(r.branchId) }, types: ['income', 'expense', 'transfer'] },
    { key: 'dues', header: 'Aidat dönemi', render: (r) => duesLabel(r.duesYear, r.duesMonth), excel: { header: 'Aidat dönemi', value: (r) => (r.duesYear ? duesLabel(r.duesYear, r.duesMonth) : null) }, types: ['income'] },
    { key: 'amount', header: 'Tutar', sort: 'amount', align: 'right', render: (r) => <Text size="sm" fw={600} td={r.status === 'cancelled' ? 'line-through' : undefined}>{formatMoney(r.amount)}</Text>, excel: { header: 'Tutar', type: 'money', value: (r) => r.amount }, types: ['income', 'expense', 'transfer'] },
    { key: 'description', header: 'Açıklama', render: (r) => <Text size="sm" lineClamp={1} maw={260}>{r.description || '-'}</Text>, excel: { header: 'Açıklama', value: (r) => r.description, width: 40 }, types: ['income', 'expense', 'transfer'] },
    { key: 'status', header: 'Durum', render: (r) => <Badge size="sm" variant="light" color={statusColor[r.status]}>{statusLabel[r.status]}</Badge>, excel: { header: 'Durum', value: (r) => statusLabel[r.status] }, types: ['income', 'expense', 'transfer'] },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ] as Col[]).filter((c) => c.types.includes(recordType)), [recordType, lookups.projects, lookups.branches]);

  const storageKey = `financeCols-${recordType}`;
  const defaultHidden = ['referrerName', 'project', 'branch', 'dues', 'fundName'];
  const [hidden, setHidden] = useState<string[]>(() => {
    if (typeof window === 'undefined') return defaultHidden;
    try { return JSON.parse(localStorage.getItem(storageKey) || 'null') ?? defaultHidden; } catch { return defaultHidden; }
  });
  const columns = allColumns.filter((c) => !hidden.includes(c.key));
  const setHiddenPersist = (h: string[]) => { setHidden(h); localStorage.setItem(storageKey, JSON.stringify(h)); };

  const query = useCallback((override?: Partial<RecordQuery>): RecordQuery => ({
    ...filters, recordType, from, to, search: search.trim() || undefined, page, pageSize, sortBy: sort.by, sortDir: sort.dir, ...override,
  }), [filters, recordType, from, to, search, page, pageSize, sort]);

  const load = useCallback(async () => {
    setLoading(true);
    try { setData(await service.getRecords(query())); } catch (e) { toast.error(apiErrorMessage(e)); } finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  useEffect(() => { load(); }, [load, refreshKey]);
  useEffect(() => { setPage(1); }, [filters, from, to, search, pageSize]);

  const setFilter = <K extends keyof RecordQuery>(k: K, v: RecordQuery[K]) => setFilters((f) => ({ ...f, [k]: v }));
  const toggleSort = (by: string) => setSort((s) => ({ by, dir: s.by === by && s.dir === 'desc' ? 'asc' : 'desc' }));

  const exportRows = async (mode: 'all' | 'selected') => {
    try {
      const rows = mode === 'selected' ? Array.from(selected.values()) : (await service.getRecords(query({ page: 1, pageSize: 0 }))).items;
      if (!rows.length) { toast.info('Aktarılacak kayıt yok.'); return; }
      const name = recordType === 'income' ? 'gelirler' : recordType === 'expense' ? 'giderler' : 'transferler';
      const total = rows.filter((r) => r.status !== 'cancelled').reduce((s, r) => s + r.amount, 0);
      exportFinanceExcel(rows, allColumns.map((c) => c.excel), name, [{ label: 'Toplam (iptaller hariç)', value: total }]);
    } catch (e) { toast.error(apiErrorMessage(e)); }
  };

  const selectedDrafts = Array.from(selected.values()).filter((r) => r.status === 'draft');
  const bulkDelete = async () => {
    let ok = 0; const errors: string[] = [];
    for (const r of selectedDrafts) {
      try { await service.deleteRecord(r.id); ok++; } catch (e) { errors.push(`#${r.id}: ${apiErrorMessage(e)}`); }
    }
    if (ok) toast.success(`${ok} taslak silindi.`);
    if (errors.length) toast.error(errors.join(' '));
    setSelected(new Map()); setBulkDeleteOpen(false); load();
  };

  const rows = data?.items ?? [];
  const allOnPageSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const toggleRow = (r: Row) => setSelected((m) => { const n = new Map(m); if (n.has(r.id)) n.delete(r.id); else n.set(r.id, r); return n; });
  const togglePage = () => setSelected((m) => { const n = new Map(m); rows.forEach((r) => (allOnPageSelected ? n.delete(r.id) : n.set(r.id, r))); return n; });

  return (
    <Stack gap="sm">
      <Paper withBorder p="sm" radius="md">
        <Group gap="sm" align="flex-end" wrap="wrap">
          <TextInput label="Ara" placeholder="Açıklama, belge no, kişi" leftSection={<IconSearch size={16} />} w={230}
            value={search} onChange={(e) => setSearch(e.currentTarget.value)} />
          <Select label="Durum" w={140} data={[{ value: '', label: 'Tümü' }, { value: 'draft', label: 'Taslak' }, { value: 'posted', label: 'Kesinleşmiş' }, { value: 'cancelled', label: 'İptal' }]}
            value={filters.status ?? ''} onChange={(v) => setFilter('status', (v ?? '') as any)} allowDeselect={false} />
          {recordType !== 'transfer' && (
            <Select label="Kategori" w={180} clearable searchable data={lookups.categoryOptions(recordType, filters.categoryId)}
              value={filters.categoryId ? String(filters.categoryId) : null} onChange={(v) => setFilter('categoryId', v ? Number(v) : undefined)} />
          )}
          <Select label="Hesap" w={170} clearable searchable data={lookups.accountOptions(filters.accountId)}
            value={filters.accountId ? String(filters.accountId) : null} onChange={(v) => setFilter('accountId', v ? Number(v) : undefined)} />
          {recordType !== 'transfer' && (
            <Select label="Kişi / kurum" w={180} clearable searchable data={lookups.partyOptions([filters.partyId])}
              value={filters.partyId ? String(filters.partyId) : null} onChange={(v) => setFilter('partyId', v ? Number(v) : undefined)} />
          )}
          {recordType !== 'transfer' && (
            <Select label="Proje" w={160} clearable searchable data={lookups.projects}
              value={filters.projectId ? String(filters.projectId) : null} onChange={(v) => setFilter('projectId', v ? Number(v) : undefined)} />
          )}
          <NumberInput label="En az ₺" w={110} hideControls min={0} value={filters.minAmount ?? ''} onChange={(v) => setFilter('minAmount', v === '' ? undefined : Number(v))} />
          <NumberInput label="En çok ₺" w={110} hideControls min={0} value={filters.maxAmount ?? ''} onChange={(v) => setFilter('maxAmount', v === '' ? undefined : Number(v))} />
          <Tooltip label="Filtreleri temizle">
            <ActionIcon size="lg" variant="default" onClick={() => { setFilters({ status: '' }); setSearch(''); }}><IconFilterOff size={16} /></ActionIcon>
          </Tooltip>
        </Group>
      </Paper>

      <Paper withBorder p="sm" radius="md" pos="relative">
        <LoadingOverlay visible={loading} zIndex={10} />
        <Group justify="space-between" mb="xs">
          <Text size="sm" c="dimmed">{data?.totalCount ?? 0} kayıt{selected.size > 0 ? ` · ${selected.size} seçili` : ''}</Text>
          <Group gap="xs">
            {selectedDrafts.length > 0 && (
              <Button size="xs" color="red" variant="light" leftSection={<IconTrash size={14} />} onClick={() => setBulkDeleteOpen(true)}>
                Seçili taslakları sil ({selectedDrafts.length})
              </Button>
            )}
            <Menu shadow="md">
              <Menu.Target><Button size="xs" variant="default" leftSection={<IconFileSpreadsheet size={14} />}>Excel'e aktar</Button></Menu.Target>
              <Menu.Dropdown>
                <Menu.Item onClick={() => exportRows('all')}>Filtrelenmiş tüm kayıtlar</Menu.Item>
                <Menu.Item disabled={selected.size === 0} onClick={() => exportRows('selected')}>Seçili satırlar ({selected.size})</Menu.Item>
              </Menu.Dropdown>
            </Menu>
            <Menu shadow="md" closeOnItemClick={false}>
              <Menu.Target><ActionIcon variant="default" size="md"><IconColumns size={16} /></ActionIcon></Menu.Target>
              <Menu.Dropdown>
                <Menu.Label>Sütunlar</Menu.Label>
                {allColumns.map((c) => (
                  <Menu.Item key={c.key}>
                    <Checkbox size="xs" label={c.header} checked={!hidden.includes(c.key)}
                      onChange={() => setHiddenPersist(hidden.includes(c.key) ? hidden.filter((h) => h !== c.key) : [...hidden, c.key])} />
                  </Menu.Item>
                ))}
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Group>

        <Table.ScrollContainer minWidth={800} maxHeight={620}>
          <Table striped highlightOnHover stickyHeader verticalSpacing="xs" fz="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th w={36}><Checkbox size="xs" checked={allOnPageSelected} onChange={togglePage} /></Table.Th>
                {columns.map((c) => (
                  <Table.Th key={c.key} ta={c.align} style={c.sort ? { cursor: 'pointer', whiteSpace: 'nowrap' } : { whiteSpace: 'nowrap' }}
                    onClick={c.sort ? () => toggleSort(c.sort!) : undefined}>
                    {c.header}{' '}
                    {c.sort && sort.by === c.sort && (sort.dir === 'desc' ? <IconArrowDown size={12} /> : <IconArrowUp size={12} />)}
                  </Table.Th>
                ))}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows.length === 0 && !loading && (
                <Table.Tr><Table.Td colSpan={columns.length + 1}><Text ta="center" c="dimmed" py="lg">Bu filtrelere uyan kayıt yok.</Text></Table.Td></Table.Tr>
              )}
              {rows.map((r) => (
                <Table.Tr key={r.id} style={{ cursor: 'pointer', opacity: r.status === 'cancelled' ? 0.6 : 1 }} onClick={() => onOpen(r.id)}>
                  <Table.Td onClick={(e) => e.stopPropagation()}><Checkbox size="xs" checked={selected.has(r.id)} onChange={() => toggleRow(r)} /></Table.Td>
                  {columns.map((c) => <Table.Td key={c.key} ta={c.align}>{c.render(r)}</Table.Td>)}
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>

        <Group justify="space-between" mt="sm" wrap="wrap">
          <Group gap="lg">
            <Text size="sm">Sayfa toplamı: <b>{formatMoney(data?.pageTotal)}</b></Text>
            <Text size="sm">Filtreye uyan tüm kayıtlar: <b>{formatMoney(data?.filteredTotal)}</b></Text>
            <Text size="xs" c="dimmed">(iptaller hariç)</Text>
          </Group>
          <Group gap="xs">
            <Select size="xs" w={90} data={['25', '50', '100', '200']} value={String(pageSize)} onChange={(v) => setPageSize(Number(v) || 50)} allowDeselect={false} />
            <Pagination size="sm" total={Math.max(1, Math.ceil((data?.totalCount ?? 0) / pageSize))} value={page} onChange={setPage} />
          </Group>
        </Group>
      </Paper>

      <Modal opened={bulkDeleteOpen} onClose={() => setBulkDeleteOpen(false)} title="Seçili taslakları sil" centered>
        <Stack gap="sm">
          <Text size="sm">{selectedDrafts.length} taslak kalıcı olarak silinecek. Kesinleşmiş kayıtlar silinmez, iptal edilmeleri gerekir.</Text>
          <Stack gap={2}>{selectedDrafts.slice(0, 10).map((r) => <Text key={r.id} size="xs">#{r.id} · {formatDay(r.transactionDate)} · {formatMoney(r.amount)} · {r.description ?? ''}</Text>)}</Stack>
          {selectedDrafts.length > 10 && <Text size="xs" c="dimmed">… ve {selectedDrafts.length - 10} kayıt daha</Text>}
          <Group justify="flex-end"><Button variant="default" onClick={() => setBulkDeleteOpen(false)}>Vazgeç</Button><Button color="red" onClick={bulkDelete}>Sil</Button></Group>
        </Stack>
      </Modal>
    </Stack>
  );
}
