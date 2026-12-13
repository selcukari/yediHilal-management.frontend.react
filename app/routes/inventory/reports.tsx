import { useState } from 'react';
import { Stack, Paper, Table, Badge, Text, ScrollArea, TextInput, Select, Alert, Anchor } from '@mantine/core';
import { IconSearch } from '@tabler/icons-react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useStockService, stockApiError } from '~/services/stockManagementService';
import { PageHeader, Toolbar, LoadingState, EmptyState, ErrorState } from '~/components/common/pageStates';
import { useStockOptions, useStockItems } from '~/components/inventory/useStockOptions';
import { ReportActions } from '~/components/inventory/ReportActions';
import { fmtDate } from '~/components/inventory/StockTables';
import { rangeError } from '~/components/inventory/stockValidation';

export function meta() { return [{ title: 'Teslim Tutanakları' }]; }

/** Teslim ve iade tutanakları: kesinleşme anındaki hâliyle saklanır; önizle, PDF indir, yazdır. */
export default function Reports() {
  const service = useStockService();
  const opts = useStockOptions();
  const { items } = useStockItems();
  const [f, setF] = useState({ search: '', deliveredBy: '', recipient: '', itemId: null as string | null, warehouseId: null as string | null, from: '', to: '', reportType: null as string | null });
  const set = (p: Partial<typeof f>) => setF((o) => ({ ...o, ...p }));
  const rangeErr = rangeError(f.from, f.to);
  const q = useQuery({
    queryKey: ['stockReports', f], enabled: !rangeErr,
    queryFn: () => service.getReports({ search: f.search || undefined, deliveredBy: f.deliveredBy || undefined, recipient: f.recipient || undefined, itemId: f.itemId ? Number(f.itemId) : null,
      warehouseId: f.warehouseId ? Number(f.warehouseId) : null, from: f.from || null, to: f.to || null, reportType: f.reportType }),
  });
  if (opts.error) return <Alert m="md" color="red" title="Yetkiniz yok">{opts.error}</Alert>;
  const rows = q.data;
  return (
    <Stack gap="sm" p={{ base: 'xs', sm: 'md' }}>
      <PageHeader title="Teslim Tutanakları" description="Teslim ve iade fişleri kesinleşince otomatik oluşur" />
      <Toolbar>
        <TextInput label="Belge no" placeholder="TT-2026-…" leftSection={<IconSearch size={14} />} value={f.search} onChange={(e) => set({ search: e.currentTarget.value })} w={{ base: '100%', xs: 170 }} />
        <TextInput label="Teslim eden" value={f.deliveredBy} onChange={(e) => set({ deliveredBy: e.currentTarget.value })} w={{ base: '100%', xs: 160 }} />
        <TextInput label="Teslim alan" value={f.recipient} onChange={(e) => set({ recipient: e.currentTarget.value })} w={{ base: '100%', xs: 160 }} />
        <Select label="Ürün" searchable clearable placeholder="Tümü" data={items.map((i) => ({ value: String(i.id), label: `${i.name} (${i.code})` }))} value={f.itemId} onChange={(v) => set({ itemId: v })} w={{ base: '100%', xs: 190 }} />
        <Select label="Depo" data={opts.warehouseOptions('view', false)} value={f.warehouseId} onChange={(v) => set({ warehouseId: v })} clearable placeholder="Tümü" w={{ base: '100%', xs: 170 }} />
        <Select label="Tür" data={[{ value: 'delivery', label: 'Teslim tutanağı' }, { value: 'return', label: 'İade tutanağı' }]} value={f.reportType} onChange={(v) => set({ reportType: v })} clearable placeholder="Tümü" w={{ base: '100%', xs: 150 }} />
        <TextInput type="date" label="Başlangıç" value={f.from} onChange={(e) => set({ from: e.currentTarget.value })} w={{ base: '48%', xs: 145 }} />
        <TextInput type="date" label="Bitiş" value={f.to} min={f.from || undefined} error={rangeErr} onChange={(e) => set({ to: e.currentTarget.value })} w={{ base: '48%', xs: 145 }} />
      </Toolbar>
      {q.error && <ErrorState message={stockApiError(q.error)} onRetry={() => q.refetch()} />}
      <Paper withBorder radius="md">
        {rangeErr ? <EmptyState title="Tarih aralığını düzeltin" description={rangeErr} /> : !rows ? <LoadingState /> : rows.length === 0 ? <EmptyState title="Tutanak bulunamadı" /> : (
          <ScrollArea type="auto">
            <Table striped verticalSpacing="xs" miw={980}>
              <Table.Thead><Table.Tr><Table.Th>Tutanak</Table.Th><Table.Th>Tarih</Table.Th><Table.Th>Teslim eden</Table.Th><Table.Th>Teslim alan</Table.Th><Table.Th>Depo</Table.Th><Table.Th>Malzemeler</Table.Th><Table.Th /></Table.Tr></Table.Thead>
              <Table.Tbody>{rows.map((r) => (
                <Table.Tr key={r.id}>
                  <Table.Td><Anchor component={Link} to={`/stock-documents/${r.documentId}`} fw={600} size="sm">{r.reportNo}</Anchor>
                    <Text size="xs" c="dimmed">{r.title}</Text>{r.isCancelled && <Badge size="xs" color="orange" variant="light">{r.cancelledByDocNo} ile düzeltildi</Badge>}</Table.Td>
                  <Table.Td>{fmtDate(r.reportDate)}</Table.Td><Table.Td>{r.deliveredByName ?? '-'}</Table.Td><Table.Td>{r.recipientName ?? '-'}</Table.Td><Table.Td>{r.warehouseName ?? '-'}</Table.Td>
                  <Table.Td><Text size="sm" lineClamp={2}>{r.itemSummary}</Text><Anchor component={Link} to={`/stock-movements?documentId=${r.documentId}`} size="xs">Hareketler</Anchor></Table.Td>
                  <Table.Td><ReportActions reportId={r.id} size="xs" compact /></Table.Td>
                </Table.Tr>
              ))}</Table.Tbody>
            </Table>
          </ScrollArea>
        )}
      </Paper>
    </Stack>
  );
}
