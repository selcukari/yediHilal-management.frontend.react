import { useState } from 'react';
import { Stack, Paper, TextInput, Select, Alert, Button, SegmentedControl, Group, Text } from '@mantine/core';
import { IconSearch, IconFileSpreadsheet } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useStockService, stockApiError } from '~/services/stockManagementService';
import { PageHeader, Toolbar, LoadingState, ErrorState, EmptyState } from '~/components/common/pageStates';
import { useStockOptions, useStockItems } from '~/components/inventory/useStockOptions';
import { useDocLauncher } from '~/components/inventory/DocLauncher';
import { LoanTable, fmtDate } from '~/components/inventory/StockTables';
import { exportExcel } from '~/components/inventory/stockExcel';
import { rangeError } from '~/components/inventory/stockValidation';

export function meta() { return [{ title: 'Emanet ve Zimmetler' }]; }

/** Emanet ve zimmetler: açık, kısmi, gecikmiş, kapanmış; satırdan iade. */
export default function Loans() {
  const service = useStockService();
  const opts = useStockOptions();
  const { items } = useStockItems();
  const [f, setF] = useState({ status: 'active', search: '', unitKey: null as string | null, activity: '', issueFrom: '', issueTo: '', dueFrom: '', dueTo: '', warehouseId: null as string | null, itemId: null as string | null, loanKind: null as string | null });
  const set = (p: Partial<typeof f>) => setF((o) => ({ ...o, ...p }));
  const issueErr = rangeError(f.issueFrom, f.issueTo);
  const dueErr = rangeError(f.dueFrom, f.dueTo);
  const q = useQuery({
    queryKey: ['stockLoans', f], enabled: !issueErr && !dueErr,
    queryFn: () => service.getLoans({ status: f.status, search: f.search || undefined, unitKey: f.unitKey, activity: f.activity || undefined, issueFrom: f.issueFrom || null, issueTo: f.issueTo || null,
      dueFrom: f.dueFrom || null, dueTo: f.dueTo || null, warehouseId: f.warehouseId ? Number(f.warehouseId) : null, itemId: f.itemId ? Number(f.itemId) : null, loanKind: f.loanKind }),
  });
  const launcher = useDocLauncher(undefined, () => q.refetch());
  if (opts.error) return <Alert m="md" color="red" title="Yetkiniz yok">{opts.error}</Alert>;
  const rows = q.data;
  return (
    <Stack gap="sm" p={{ base: 'xs', sm: 'md' }}>
      <PageHeader title="Emanet ve Zimmetler" description="Kime, ne zaman, hangi depodan verildi; ne kadarı iade edildi"
        actions={opts.can('operate') ? <><Button onClick={() => launcher.open('issue')}>Teslim Et</Button><Button variant="default" onClick={() => launcher.openReturn()}>İade Al</Button></> : undefined} />
      <SegmentedControl value={f.status} onChange={(v) => set({ status: v })} data={[
        { value: 'active', label: 'Açık (tümü)' }, { value: 'open', label: 'Açık' }, { value: 'partial', label: 'Kısmi iade' }, { value: 'overdue', label: 'Gecikmiş' }, { value: 'closed', label: 'Kapanmış' }, { value: 'all', label: 'Hepsi' },
      ]} style={{ alignSelf: 'flex-start', maxWidth: '100%', overflowX: 'auto' }} />
      <Toolbar>
        <TextInput label="Ara" placeholder="Kişi, kurum, ürün, seri no, belge" leftSection={<IconSearch size={14} />} value={f.search} onChange={(e) => set({ search: e.currentTarget.value })} w={{ base: '100%', xs: 230 }} />
        <Select label="Birim / Şube" data={opts.orgUnits} value={f.unitKey} onChange={(v) => set({ unitKey: v })} clearable searchable placeholder="Tümü" w={{ base: '100%', xs: 180 }} />
        <TextInput label="Faaliyet" value={f.activity} onChange={(e) => set({ activity: e.currentTarget.value })} w={{ base: '100%', xs: 160 }} />
        <Select label="Ürün" searchable clearable placeholder="Tümü" data={items.filter((i) => i.trackingType !== 'consumable').map((i) => ({ value: String(i.id), label: `${i.name} (${i.code})` }))} value={f.itemId} onChange={(v) => set({ itemId: v })} w={{ base: '100%', xs: 190 }} />
        <Select label="Depo" data={opts.warehouseOptions('view', false)} value={f.warehouseId} onChange={(v) => set({ warehouseId: v })} clearable placeholder="Tümü" w={{ base: '100%', xs: 170 }} />
        <Select label="Tür" data={[{ value: 'temporary', label: 'Emanet' }, { value: 'assignment', label: 'Zimmet' }]} value={f.loanKind} onChange={(v) => set({ loanKind: v })} clearable placeholder="Tümü" w={{ base: '100%', xs: 120 }} />
        <Group gap={6} align="end" wrap="nowrap"><TextInput type="date" label="Teslim tarihi" value={f.issueFrom} onChange={(e) => set({ issueFrom: e.currentTarget.value })} w={140} /><Text pb={8}>–</Text>
          <TextInput type="date" label=" " aria-label="Teslim tarihi bitiş" value={f.issueTo} min={f.issueFrom || undefined} error={issueErr} onChange={(e) => set({ issueTo: e.currentTarget.value })} w={140} /></Group>
        <Group gap={6} align="end" wrap="nowrap"><TextInput type="date" label="İade tarihi" value={f.dueFrom} onChange={(e) => set({ dueFrom: e.currentTarget.value })} w={140} /><Text pb={8}>–</Text>
          <TextInput type="date" label=" " aria-label="İade tarihi bitiş" value={f.dueTo} min={f.dueFrom || undefined} error={dueErr} onChange={(e) => set({ dueTo: e.currentTarget.value })} w={140} /></Group>
        <Button variant="default" leftSection={<IconFileSpreadsheet size={16} />} disabled={!rows?.length}
          onClick={() => exportExcel('emanet-ve-zimmetler', 'Emanetler', [
            { header: 'Ürün Kodu', value: (r) => r.itemCode }, { header: 'Ürün', value: (r) => r.itemName, width: 26 }, { header: 'Seri No', value: (r) => r.serialNo }, { header: 'Tür', value: (r) => r.loanKindLabel },
            { header: 'Teslim Alan', value: (r) => r.recipientName, width: 24 }, { header: 'Kurum', value: (r) => r.recipientOrg }, { header: 'Birim/Şube', value: (r) => r.unitName }, { header: 'Faaliyet', value: (r) => r.activity },
            { header: 'Depo', value: (r) => r.sourceWarehouseName }, { header: 'Konum', value: (r) => r.sourceLocationPath }, { header: 'Belge No', value: (r) => r.issueDocNo }, { header: 'Teslim Tarihi', value: (r) => fmtDate(r.issueDate) },
            { header: 'İade Tarihi', value: (r) => fmtDate(r.dueDate) }, { header: 'Verilen', value: (r) => r.quantity }, { header: 'İade', value: (r) => r.returnedQuantity }, { header: 'Kayıp', value: (r) => r.lostQuantity },
            { header: 'Açık', value: (r) => r.remaining }, { header: 'Birim', value: (r) => r.unit }, { header: 'Durum', value: (r) => r.statusLabel },
          ], rows ?? [])}>Excel</Button>
      </Toolbar>
      {q.error && <ErrorState message={stockApiError(q.error)} onRetry={() => q.refetch()} />}
      <Paper withBorder radius="md">
        {issueErr || dueErr ? <EmptyState title="Tarih aralığını düzeltin" description={issueErr ?? dueErr} /> : !rows ? <LoadingState /> : <LoanTable rows={rows} onReturn={opts.can('operate') ? (l) => launcher.openReturn({ loanId: l.id, memberId: l.recipientMemberId, search: l.recipientMemberId ? undefined : l.recipientName }) : undefined} />}
      </Paper>
      {launcher.modals}
    </Stack>
  );
}
