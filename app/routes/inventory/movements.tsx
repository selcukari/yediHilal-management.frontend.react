import { useState } from 'react';
import { Stack, Paper, Table, Badge, Text, ScrollArea, TextInput, Select, Alert, Anchor, Tabs, Button, Checkbox } from '@mantine/core';
import { IconSearch, IconFileSpreadsheet } from '@tabler/icons-react';
import { Link, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useStockService, stockApiError, docStatusColor } from '~/services/stockManagementService';
import { PageHeader, Toolbar, LoadingState, EmptyState, ErrorState } from '~/components/common/pageStates';
import { useStockOptions, useStockItems } from '~/components/inventory/useStockOptions';
import { DocLauncherButtons } from '~/components/inventory/DocLauncher';
import { MovementTable, fmtDate } from '~/components/inventory/StockTables';
import { exportExcel } from '~/components/inventory/stockExcel';
import { rangeError } from '~/components/inventory/stockValidation';

export function meta() { return [{ title: 'Stok Hareketleri' }]; }

const docTypes = [
  { value: 'receipt', label: 'Stok Girişi' }, { value: 'issue', label: 'Teslim / Sarf' }, { value: 'return', label: 'İade' }, { value: 'transfer', label: 'Transfer' },
  { value: 'adjustment', label: 'Düzeltme' }, { value: 'opening', label: 'Açılış' }, { value: 'reversal', label: 'Ters Kayıt' },
];

/** Stok hareketleri (kesinleşmiş satırlar) ve fişler (taslaklar, yoldaki transferler dahil). */
export default function Movements() {
  const service = useStockService();
  const opts = useStockOptions();
  const { items } = useStockItems();
  const [sp, setSp] = useSearchParams();
  const documentId = sp.get('documentId') ? Number(sp.get('documentId')) : undefined;
  const [tab, setTab] = useState<string | null>(sp.get('tab') ?? 'hareket');
  const [f, setF] = useState({ search: '', itemId: sp.get('itemId'), warehouseId: sp.get('warehouseId'), docType: null as string | null, from: '', to: '', status: null as string | null, inTransit: false });
  const set = (p: Partial<typeof f>) => setF((o) => ({ ...o, ...p }));
  const common = { search: f.search || undefined, itemId: f.itemId ? Number(f.itemId) : null, warehouseId: f.warehouseId ? Number(f.warehouseId) : null, docType: f.docType, from: f.from || null, to: f.to || null };
  const rangeErr = rangeError(f.from, f.to);
  const mq = useQuery({ queryKey: ['stockMovements', common, documentId], queryFn: () => service.getMovements({ ...common, documentId, take: 1000 }), enabled: tab === 'hareket' && !rangeErr });
  const dq = useQuery({ queryKey: ['stockDocs', common, f.status, f.inTransit], queryFn: () => service.getDocuments({ ...common, status: f.status, inTransitOnly: f.inTransit }), enabled: tab === 'fis' && !rangeErr });
  if (opts.error) return <Alert m="md" color="red" title="Yetkiniz yok">{opts.error}</Alert>;
  return (
    <Stack gap="sm" p={{ base: 'xs', sm: 'md' }}>
      <PageHeader title="Stok Hareketleri" description="Giriş, teslim, iade, sarf, transfer ve düzeltme kayıtları" actions={<DocLauncherButtons compact />} />
      {documentId && <Alert variant="light">Yalnızca tek fişin hareketleri gösteriliyor. <Anchor onClick={() => { sp.delete('documentId'); setSp(sp); }}>Filtreyi kaldır</Anchor></Alert>}
      <Toolbar>
        <TextInput label="Ara" placeholder="Belge no, kişi, faaliyet" leftSection={<IconSearch size={14} />} value={f.search} onChange={(e) => set({ search: e.currentTarget.value })} w={{ base: '100%', xs: 210 }} />
        <Select label="Ürün" searchable clearable placeholder="Tümü" data={items.map((i) => ({ value: String(i.id), label: `${i.name} (${i.code})` }))} value={f.itemId} onChange={(v) => set({ itemId: v })} w={{ base: '100%', xs: 200 }} />
        <Select label="Depo" data={opts.warehouseOptions('view', false)} value={f.warehouseId} onChange={(v) => set({ warehouseId: v })} clearable placeholder="Tümü" w={{ base: '100%', xs: 180 }} />
        <Select label="Fiş türü" data={docTypes} value={f.docType} onChange={(v) => set({ docType: v })} clearable placeholder="Tümü" w={{ base: '100%', xs: 150 }} />
        <TextInput type="date" label="Başlangıç" value={f.from} onChange={(e) => set({ from: e.currentTarget.value })} w={{ base: '48%', xs: 150 }} />
        <TextInput type="date" label="Bitiş" value={f.to} min={f.from || undefined} error={rangeErr} onChange={(e) => set({ to: e.currentTarget.value })} w={{ base: '48%', xs: 150 }} />
        {tab === 'fis' && <Select label="Durum" data={[{ value: 'draft', label: 'Taslak' }, { value: 'posted', label: 'Kesinleşti' }, { value: 'reversed', label: 'Ters kayıtla düzeltildi' }]} value={f.status} onChange={(v) => set({ status: v })} clearable placeholder="Tümü" w={{ base: '100%', xs: 170 }} />}
        {tab === 'fis' && <Checkbox label="Yalnızca yoldakiler" checked={f.inTransit} onChange={(e) => set({ inTransit: e.currentTarget.checked })} mb={8} />}
        {tab === 'hareket' && <Button variant="default" leftSection={<IconFileSpreadsheet size={16} />} disabled={!mq.data?.length}
          onClick={() => exportExcel('stok-hareketleri', 'Hareketler', [
            { header: 'Tarih', value: (r) => fmtDate(r.docDate) }, { header: 'Belge No', value: (r) => r.docNo }, { header: 'Fiş Türü', value: (r) => r.docTypeLabel }, { header: 'İşlem', value: (r) => r.lineTypeLabel },
            { header: 'Ürün Kodu', value: (r) => r.itemCode }, { header: 'Ürün', value: (r) => r.itemName, width: 28 }, { header: 'Seri No', value: (r) => r.serialNo }, { header: 'Miktar', value: (r) => r.quantity },
            { header: 'Birim', value: (r) => r.unit }, { header: 'Nereden', value: (r) => r.fromText, width: 30 }, { header: 'Nereye', value: (r) => r.toText, width: 30 }, { header: 'Karşı Taraf', value: (r) => r.counterparty, width: 24 },
            { header: 'Birim/Şube', value: (r) => r.unitName }, { header: 'Faaliyet', value: (r) => r.activity }, { header: 'Kullanıcı', value: (r) => r.userName }, { header: 'Gerekçe', value: (r) => r.reason },
          ], mq.data ?? [])}>Excel</Button>}
      </Toolbar>
      <Tabs value={tab} onChange={setTab} keepMounted={false}>
        <Tabs.List><Tabs.Tab value="hareket">Hareketler</Tabs.Tab><Tabs.Tab value="fis">Fişler (taslak ve yoldakiler dahil)</Tabs.Tab></Tabs.List>
        <Tabs.Panel value="hareket" pt="sm">
          {mq.error && <ErrorState message={stockApiError(mq.error)} onRetry={() => mq.refetch()} />}
          <Paper withBorder radius="md">{rangeErr ? <EmptyState title="Tarih aralığını düzeltin" description={rangeErr} /> : !mq.data ? <LoadingState /> : <MovementTable rows={mq.data} />}</Paper>
        </Tabs.Panel>
        <Tabs.Panel value="fis" pt="sm">
          {dq.error && <ErrorState message={stockApiError(dq.error)} onRetry={() => dq.refetch()} />}
          <Paper withBorder radius="md">
            {rangeErr ? <EmptyState title="Tarih aralığını düzeltin" description={rangeErr} /> : !dq.data ? <LoadingState /> : dq.data.length === 0 ? <EmptyState title="Fiş bulunamadı" /> : (
              <ScrollArea type="auto">
                <Table striped highlightOnHover verticalSpacing="xs" miw={860}>
                  <Table.Thead><Table.Tr><Table.Th>Belge</Table.Th><Table.Th>Tarih</Table.Th><Table.Th>Depo</Table.Th><Table.Th>Karşı taraf / Faaliyet</Table.Th><Table.Th>Malzemeler</Table.Th><Table.Th>Durum</Table.Th></Table.Tr></Table.Thead>
                  <Table.Tbody>{dq.data.map((d) => (
                    <Table.Tr key={d.id}>
                      <Table.Td><Anchor component={Link} to={`/stock-documents/${d.id}`} fw={600} size="sm">{d.docNo ?? `Taslak #${d.id}`}</Anchor><Text size="xs" c="dimmed">{d.docTypeLabel}</Text></Table.Td>
                      <Table.Td>{fmtDate(d.docDate)}</Table.Td>
                      <Table.Td><Text size="sm">{d.warehouseName ?? '-'}</Text>{d.targetWarehouseName && <Text size="xs" c="dimmed">→ {d.targetWarehouseName}</Text>}</Table.Td>
                      <Table.Td><Text size="sm">{d.counterparty ?? '-'}</Text><Text size="xs" c="dimmed">{d.activity ?? ''}</Text></Table.Td>
                      <Table.Td><Text size="sm" lineClamp={2}>{d.itemSummary}</Text><Text size="xs" c="dimmed">{d.lineCount} satır</Text></Table.Td>
                      <Table.Td><Badge variant="light" color={docStatusColor[d.status] ?? 'gray'}>{d.statusLabel}</Badge>{d.transferStatus === 'inTransit' && <Badge ml={4} variant="light" color="grape">Yolda</Badge>}</Table.Td>
                    </Table.Tr>
                  ))}</Table.Tbody>
                </Table>
              </ScrollArea>
            )}
          </Paper>
        </Tabs.Panel>
      </Tabs>
    </Stack>
  );
}
