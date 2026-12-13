import { useState } from 'react';
import { Stack, Paper, Table, ScrollArea, Button, SegmentedControl, Modal, Group, Text, Alert } from '@mantine/core';
import { IconPlus, IconEdit, IconX } from '@tabler/icons-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { stockApiError } from '~/services/stockManagementService';
import { useStockRequestService, type StockRequest } from '~/services/stockRequestService';
import { PageHeader, LoadingState, ErrorState, EmptyState } from '~/components/common/pageStates';
import { RequestFormModal } from '~/components/inventory/RequestFormModal';
import { RequestInfo, RequestLinesTable, RequestStatusBadge } from '~/components/inventory/RequestViews';
import { fmtDate } from '~/components/inventory/StockTables';
import { FormErrors } from '~/components/inventory/FormErrors';
import { toast } from '~/utils/toastMessages';

export function meta() { return [{ title: 'Ürün Taleplerim' }]; }

/**
 * Ürün Taleplerim (temsilcilik ve üniversite paneli). Talep oluşturulur, stok birimi onaylar / reddeder / günceller;
 * kullanıcı durumunu, onaylanan miktarları ve stok biriminin notunu burada görür. Onay bekleyen talep düzenlenebilir veya iptal edilebilir.
 */
export default function MyRequests() {
  const service = useStockRequestService();
  const qc = useQueryClient();
  const [status, setStatus] = useState('all');
  const [form, setForm] = useState<{ edit?: StockRequest | null } | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['myStockRequests', status], queryFn: () => service.getMine(status === 'all' ? null : status) });
  const dq = useQuery({ queryKey: ['myStockRequest', detailId], queryFn: () => service.get(detailId!), enabled: !!detailId });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['myStockRequests'] }); qc.invalidateQueries({ queryKey: ['myStockRequest'] }); };
  const rows = q.data;
  const d = dq.data;

  const cancel = async () => {
    if (!d || !window.confirm(`${d.requestNo} numaralı talep iptal edilsin mi?`)) return;
    setCancelling(true); setError(null);
    try { await service.cancel(d.id); toast.success('Talep iptal edildi.'); refresh(); }
    catch (e) { setError(stockApiError(e)); } finally { setCancelling(false); }
  };

  return (
    <Stack gap="sm" p={{ base: 'xs', sm: 'md' }}>
      <PageHeader title="Ürün Taleplerim" description="İhtiyaç duyduğunuz malzemeleri talep edin; onay ve teslim durumunu buradan takip edin"
        actions={<Button leftSection={<IconPlus size={16} />} onClick={() => setForm({})}>Yeni Talep</Button>} />
      <SegmentedControl value={status} onChange={setStatus} style={{ alignSelf: 'flex-start', maxWidth: '100%', overflowX: 'auto' }} data={[
        { value: 'all', label: 'Tümü' }, { value: 'pending', label: 'Onay bekliyor' }, { value: 'approved', label: 'Onaylandı' },
        { value: 'delivered', label: 'Teslim edildi' }, { value: 'rejected', label: 'Reddedildi' }, { value: 'cancelled', label: 'İptal' },
      ]} />
      {q.error && <ErrorState message={stockApiError(q.error)} onRetry={() => q.refetch()} />}
      <Paper withBorder radius="md">
        {!rows ? (q.error ? null : <LoadingState />) : rows.length === 0 ? (
          <EmptyState title="Talep bulunamadı" description="Yeni Talep düğmesiyle ihtiyacınızı iletebilirsiniz." action={<Button size="xs" onClick={() => setForm({})}>Yeni Talep</Button>} />
        ) : (
          <ScrollArea>
            <Table striped highlightOnHover miw={720} verticalSpacing={8}>
              <Table.Thead><Table.Tr>
                <Table.Th>Talep No</Table.Th><Table.Th>Tarih</Table.Th><Table.Th>Ürünler</Table.Th><Table.Th>Faaliyet / Amaç</Table.Th><Table.Th>İhtiyaç</Table.Th><Table.Th>Durum</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {rows.map((r) => (
                  <Table.Tr key={r.id} style={{ cursor: 'pointer' }} onClick={() => { setError(null); setDetailId(r.id); }}>
                    <Table.Td fw={600}>{r.requestNo}</Table.Td>
                    <Table.Td>{fmtDate(r.createdAt)}</Table.Td>
                    <Table.Td><Text size="sm" lineClamp={2}>{r.itemSummary}</Text></Table.Td>
                    <Table.Td><Text size="sm" lineClamp={1}>{r.activity ?? r.purpose}</Text></Table.Td>
                    <Table.Td>{r.neededBy ? fmtDate(r.neededBy) : '-'}</Table.Td>
                    <Table.Td><RequestStatusBadge r={r} />{r.issueDocNo && <Text size="xs" c="dimmed">{r.issueDocNo}</Text>}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </ScrollArea>
        )}
      </Paper>

      <Modal opened={!!detailId} onClose={() => setDetailId(null)} title={d ? `Talep · ${d.requestNo}` : 'Talep'} size="60rem">
        {dq.error ? <ErrorState message={stockApiError(dq.error)} /> : !d ? <LoadingState /> : (
          <Stack gap="sm">
            <RequestInfo r={d} />
            {d.status === 'approved' && <Alert variant="light" color="blue" py={6}>Talebiniz onaylandı. Malzemeler teslim edildiğinde durum “Teslim edildi” olur.</Alert>}
            <RequestLinesTable r={d} />
            <FormErrors errors={error} />
            {d.canEdit && (
              <Group justify="flex-end" gap="xs">
                <Button variant="default" color="red" leftSection={<IconX size={14} />} loading={cancelling} onClick={cancel}>Talebi iptal et</Button>
                <Button leftSection={<IconEdit size={14} />} onClick={() => { setForm({ edit: d }); setDetailId(null); }}>Düzenle</Button>
              </Group>
            )}
          </Stack>
        )}
      </Modal>

      <RequestFormModal opened={!!form} edit={form?.edit} onClose={() => setForm(null)} onSaved={() => refresh()} />
    </Stack>
  );
}
