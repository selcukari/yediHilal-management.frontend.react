import { useState } from 'react';
import { Stack, Paper, Table, Text, ScrollArea, TextInput, Select, Alert, Button, Anchor } from '@mantine/core';
import { IconFileSpreadsheet } from '@tabler/icons-react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useStockService, stockApiError, fmtQty } from '~/services/stockManagementService';
import { PageHeader, Toolbar, LoadingState, EmptyState, ErrorState } from '~/components/common/pageStates';
import { useStockOptions, useStockItems } from '~/components/inventory/useStockOptions';
import { useDocLauncher } from '~/components/inventory/DocLauncher';
import { exportExcel } from '~/components/inventory/stockExcel';
import { rangeError } from '~/components/inventory/stockValidation';

export function meta() { return [{ title: 'Sarf Raporları' }]; }

const groups = [{ value: 'item', label: 'Ürün' }, { value: 'warehouse', label: 'Depo' }, { value: 'unit', label: 'Birim / Şube' }, { value: 'activity', label: 'Faaliyet' }, { value: 'detail', label: 'Ayrıntılı' }];

/** Sarf raporu: çıkan, iade edilen ve net sarf miktarları (ters kayıtla düzeltilen fişler hariç). */
export default function Consumption() {
  const service = useStockService();
  const opts = useStockOptions();
  const { items } = useStockItems();
  const [f, setF] = useState({ groupBy: 'item', from: '', to: '', itemId: null as string | null, warehouseId: null as string | null, unitKey: null as string | null, activity: '' });
  const set = (p: Partial<typeof f>) => setF((o) => ({ ...o, ...p }));
  const rangeErr = rangeError(f.from, f.to);
  const q = useQuery({
    queryKey: ['stockReports', 'consumption', f], enabled: !rangeErr,
    queryFn: () => service.getConsumption({ groupBy: f.groupBy, from: f.from || null, to: f.to || null, itemId: f.itemId ? Number(f.itemId) : null, warehouseId: f.warehouseId ? Number(f.warehouseId) : null, unitKey: f.unitKey, activity: f.activity || undefined }),
  });
  const launcher = useDocLauncher(undefined, () => q.refetch());
  if (opts.error) return <Alert m="md" color="red" title="Yetkiniz yok">{opts.error}</Alert>;
  const rows = q.data;
  const g = f.groupBy;
  const showItem = g === 'item' || g === 'detail';
  const showWh = g === 'warehouse' || g === 'detail';
  const showUnit = g === 'unit' || g === 'detail';
  const showAct = g === 'activity' || g === 'detail';
  const total = (k: 'issued' | 'returned' | 'net') => (rows ?? []).reduce((s, r) => s + r[k], 0);
  return (
    <Stack gap="sm" p={{ base: 'xs', sm: 'md' }}>
      <PageHeader title="Sarf Raporları" description="Net sarf = sarf çıkışı − sarf iadesi"
        actions={opts.can('operate') ? <Button variant="default" onClick={() => launcher.openReturn()}>Sarf İadesi Al</Button> : undefined} />
      <Toolbar>
        <Select label="Gruplama" data={groups} value={f.groupBy} onChange={(v) => set({ groupBy: v ?? 'item' })} allowDeselect={false} w={{ base: '100%', xs: 150 }} />
        <TextInput type="date" label="Başlangıç" value={f.from} onChange={(e) => set({ from: e.currentTarget.value })} w={{ base: '48%', xs: 145 }} />
        <TextInput type="date" label="Bitiş" value={f.to} min={f.from || undefined} error={rangeErr} onChange={(e) => set({ to: e.currentTarget.value })} w={{ base: '48%', xs: 145 }} />
        <Select label="Ürün" searchable clearable placeholder="Tümü" data={items.filter((i) => i.trackingType === 'consumable').map((i) => ({ value: String(i.id), label: `${i.name} (${i.code})` }))} value={f.itemId} onChange={(v) => set({ itemId: v })} w={{ base: '100%', xs: 190 }} />
        <Select label="Depo" data={opts.warehouseOptions('view', false)} value={f.warehouseId} onChange={(v) => set({ warehouseId: v })} clearable placeholder="Tümü" w={{ base: '100%', xs: 170 }} />
        <Select label="Birim / Şube" data={opts.orgUnits} value={f.unitKey} onChange={(v) => set({ unitKey: v })} clearable searchable placeholder="Tümü" w={{ base: '100%', xs: 170 }} />
        <TextInput label="Faaliyet" value={f.activity} onChange={(e) => set({ activity: e.currentTarget.value })} w={{ base: '100%', xs: 150 }} />
        <Button variant="default" leftSection={<IconFileSpreadsheet size={16} />} disabled={!rows?.length}
          onClick={() => exportExcel('sarf-raporu', 'Sarf', [
            ...(showItem ? [{ header: 'Ürün Kodu', value: (r: any) => r.itemCode }, { header: 'Ürün', value: (r: any) => r.itemName, width: 28 }, { header: 'Birim', value: (r: any) => r.unit }] : []),
            ...(showWh ? [{ header: 'Depo', value: (r: any) => r.warehouseName, width: 22 }] : []),
            ...(showUnit ? [{ header: 'Birim/Şube', value: (r: any) => r.unitName, width: 22 }] : []),
            ...(showAct ? [{ header: 'Faaliyet', value: (r: any) => r.activity, width: 22 }] : []),
            { header: 'Çıkan', value: (r: any) => r.issued }, { header: 'İade', value: (r: any) => r.returned }, { header: 'Net Sarf', value: (r: any) => r.net },
          ], rows ?? [])}>Excel</Button>
      </Toolbar>
      {q.error && <ErrorState message={stockApiError(q.error)} onRetry={() => q.refetch()} />}
      <Paper withBorder radius="md">
        {rangeErr ? <EmptyState title="Tarih aralığını düzeltin" description={rangeErr} /> : !rows ? <LoadingState /> : rows.length === 0 ? <EmptyState title="Sarf kaydı yok" /> : (
          <ScrollArea type="auto">
            <Table striped verticalSpacing="xs" miw={640}>
              <Table.Thead><Table.Tr>{showItem && <Table.Th>Ürün</Table.Th>}{showWh && <Table.Th>Depo</Table.Th>}{showUnit && <Table.Th>Birim / Şube</Table.Th>}{showAct && <Table.Th>Faaliyet</Table.Th>}
                <Table.Th ta="right">Çıkan</Table.Th><Table.Th ta="right">İade</Table.Th><Table.Th ta="right">Net Sarf</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {rows.map((r, i) => (
                  <Table.Tr key={i}>
                    {showItem && <Table.Td>{r.itemId ? <Anchor component={Link} to={`/stock-items/${r.itemId}`} size="sm">{r.itemName}</Anchor> : '-'}<Text size="xs" c="dimmed">{r.itemCode}</Text></Table.Td>}
                    {showWh && <Table.Td>{r.warehouseName ?? '-'}</Table.Td>}{showUnit && <Table.Td>{r.unitName ?? '-'}</Table.Td>}{showAct && <Table.Td>{r.activity ?? '-'}</Table.Td>}
                    <Table.Td ta="right">{fmtQty(r.issued)}{showItem && r.unit ? ` ${r.unit}` : ''}</Table.Td><Table.Td ta="right">{fmtQty(r.returned)}</Table.Td><Table.Td ta="right" fw={700}>{fmtQty(r.net)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
              {!showItem && <Table.Tfoot><Table.Tr><Table.Th colSpan={[showWh, showUnit, showAct].filter(Boolean).length}>Toplam</Table.Th>
                <Table.Th ta="right">{fmtQty(total('issued'))}</Table.Th><Table.Th ta="right">{fmtQty(total('returned'))}</Table.Th><Table.Th ta="right">{fmtQty(total('net'))}</Table.Th></Table.Tr></Table.Tfoot>}
            </Table>
          </ScrollArea>
        )}
      </Paper>
      {launcher.modals}
    </Stack>
  );
}
