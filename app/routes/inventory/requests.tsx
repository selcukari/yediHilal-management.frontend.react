import { useState } from 'react';
import { Stack, Paper, Table, ScrollArea, TextInput, Select, SegmentedControl, Text, Alert, Group, Badge, Anchor } from '@mantine/core';
import { IconSearch } from '@tabler/icons-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { useStockService, stockApiError } from '~/services/stockManagementService';
import { PageHeader, Toolbar, LoadingState, ErrorState, EmptyState } from '~/components/common/pageStates';
import { useStockOptions } from '~/components/inventory/useStockOptions';
import { useDocLauncher } from '~/components/inventory/DocLauncher';
import { RequestReviewModal } from '~/components/inventory/RequestReviewModal';
import { RequestStatusBadge } from '~/components/inventory/RequestViews';
import { fmtDate } from '~/components/inventory/StockTables';
import { rangeError } from '~/components/inventory/stockValidation';

export function meta() { return [{ title: 'Gelen Talepler' }]; }

/**
 * Gelen Talepler (İdari Yönetim → Stok ve Depo Yönetimi). Temsilcilik ve üniversite panellerinden gelen ürün talepleri:
 * güncelle, onayla / reddet, onaylı talepten teslim fişi oluştur. Talep eden sonucu "Ürün Taleplerim" ekranında görür.
 */
export default function StockRequests() {
  const service = useStockService();
  const opts = useStockOptions();
  const qc = useQueryClient();
  const [f, setF] = useState({ status: 'pending', channel: null as string | null, search: '', from: '', to: '' });
  const set = (p: Partial<typeof f>) => setF((o) => ({ ...o, ...p }));
  const [openId, setOpenId] = useState<number | null>(null);
  const rangeErr = rangeError(f.from, f.to);
  const q = useQuery({
    queryKey: ['stockRequests', f], enabled: !rangeErr,
    queryFn: () => service.getRequests({ status: f.status === 'all' ? null : f.status, channel: f.channel, search: f.search.trim() || undefined, from: f.from || null, to: f.to || null }),
  });
  const counts = useQuery({ queryKey: ['stockRequests', 'counts'], queryFn: () => service.getRequestCounts() });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['stockRequests'] }); qc.invalidateQueries({ queryKey: ['stockRequest'] }); };
  const launcher = useDocLauncher(undefined, refresh);
  if (opts.error) return <Alert m="md" color="red" title="Yetkiniz yok">{opts.error}</Alert>;
  const c = counts.data;
  const label = (t: string, n?: number) => (n ? `${t} (${n})` : t);
  const rows = q.data;
  return (
    <Stack gap="sm" p={{ base: 'xs', sm: 'md' }}>
      <PageHeader title="Gelen Talepler" description="Temsilcilik ve üniversite birimlerinden gelen ürün talepleri: değerlendirin, onaylayın, teslim edin" />
      <SegmentedControl value={f.status} onChange={(v) => set({ status: v })} style={{ alignSelf: 'flex-start', maxWidth: '100%', overflowX: 'auto' }} data={[
        { value: 'pending', label: label('Onay bekleyen', c?.pending) }, { value: 'approved', label: label('Onaylanan', c?.approved) },
        { value: 'delivered', label: 'Teslim edilen' }, { value: 'rejected', label: 'Reddedilen' }, { value: 'cancelled', label: 'İptal' }, { value: 'all', label: 'Tümü' },
      ]} />
      <Toolbar>
        <TextInput label="Ara" placeholder="Talep no, kişi, il, faaliyet, ürün" leftSection={<IconSearch size={14} />} value={f.search} onChange={(e) => set({ search: e.currentTarget.value })} w={{ base: '100%', xs: 260 }} />
        <Select label="Panel" data={[{ value: 'branch', label: 'Temsilcilik' }, { value: 'university', label: 'Üniversite Birimi' }, { value: 'user', label: 'Yönetim' }]}
          value={f.channel} onChange={(v) => set({ channel: v })} clearable placeholder="Tümü" w={{ base: '100%', xs: 170 }} />
        <TextInput type="date" label="Başlangıç" value={f.from} onChange={(e) => set({ from: e.currentTarget.value })} w={{ base: '48%', xs: 145 }} />
        <TextInput type="date" label="Bitiş" value={f.to} min={f.from || undefined} error={rangeErr} onChange={(e) => set({ to: e.currentTarget.value })} w={{ base: '48%', xs: 145 }} />
      </Toolbar>
      {q.error && <ErrorState message={stockApiError(q.error)} onRetry={() => q.refetch()} />}
      <Paper withBorder radius="md">
        {rangeErr ? <EmptyState title="Tarih aralığını düzeltin" description={rangeErr} /> : !rows ? (q.error ? null : <LoadingState />) : rows.length === 0 ? (
          <EmptyState title={f.status === 'pending' ? 'Onay bekleyen talep yok' : 'Talep bulunamadı'} />
        ) : (
          <ScrollArea>
            <Table striped highlightOnHover miw={900} verticalSpacing={8}>
              <Table.Thead><Table.Tr>
                <Table.Th>Talep No</Table.Th><Table.Th>Tarih</Table.Th><Table.Th>Talep eden</Table.Th><Table.Th>Ürünler</Table.Th><Table.Th>Faaliyet / Amaç</Table.Th>
                <Table.Th>İhtiyaç</Table.Th><Table.Th>Durum</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {rows.map((r) => (
                  <Table.Tr key={r.id} style={{ cursor: 'pointer' }} onClick={() => setOpenId(r.id)}>
                    <Table.Td fw={600}>{r.requestNo}</Table.Td>
                    <Table.Td>{fmtDate(r.createdAt)}</Table.Td>
                    <Table.Td>
                      <Text size="sm" fw={500}>{r.requesterName}</Text>
                      <Group gap={4}><Badge size="xs" variant="outline" tt="none">{r.channelLabel}</Badge>{r.provinceName && <Text size="xs" c="dimmed">{r.provinceName}</Text>}</Group>
                    </Table.Td>
                    <Table.Td><Text size="sm" lineClamp={2}>{r.itemSummary}</Text>
                      {r.lines.some((l) => !l.itemId) && <Text size="xs" c="orange">Katalogda olmayan ürün var</Text>}</Table.Td>
                    <Table.Td><Text size="sm" lineClamp={1}>{r.activity ?? r.purpose}</Text></Table.Td>
                    <Table.Td>{r.neededBy ? fmtDate(r.neededBy) : '-'}</Table.Td>
                    <Table.Td>
                      <RequestStatusBadge r={r} />
                      {r.issueDocumentId && <Anchor component={Link} to={`/stock-documents/${r.issueDocumentId}`} size="xs" display="block" onClick={(e) => e.stopPropagation()}>{r.issueDocNo}</Anchor>}
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </ScrollArea>
        )}
      </Paper>
      <RequestReviewModal requestId={openId} onClose={() => setOpenId(null)} onChanged={refresh}
        onDeliver={(d) => { setOpenId(null); launcher.open('issue', d); }} />
      {launcher.modals}
    </Stack>
  );
}
