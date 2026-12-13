import { useState } from 'react';
import { Stack, Paper, Table, Badge, Button, Text, ScrollArea, Group, SimpleGrid, Anchor, Alert, Breadcrumbs, Modal, Textarea } from '@mantine/core';
import { IconCheck, IconTrash, IconArrowBackUp, IconTruckDelivery, IconListDetails } from '@tabler/icons-react';
import { Link, useNavigate, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useStockService, stockApiError, fmtQty, docStatusColor, type StockDocument } from '~/services/stockManagementService';
import { PageHeader, LoadingState, ErrorState } from '~/components/common/pageStates';
import { useStockInvalidate } from '~/components/inventory/useStockOptions';
import { ReportActions } from '~/components/inventory/ReportActions';
import { fmtDate, fmtDateTime } from '~/components/inventory/StockTables';
import { reasonError, LIMITS } from '~/components/inventory/stockValidation';
import { toast } from '~/utils/toastMessages';

export function meta() { return [{ title: 'Stok Fişi' }]; }

const Info = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div><Text size="xs" c="dimmed">{label}</Text><Text size="sm" fw={500}>{children || '-'}</Text></div>
);

/** Fiş detayı: başlık, satırlar, tutanak (önizle / PDF / yazdır), kesinleştirme, transfer teslim alma ve gerekçeli ters kayıt. */
export default function DocumentDetail() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const service = useStockService();
  const invalidate = useStockInvalidate();
  const [busy, setBusy] = useState<string | null>(null);
  const [rev, setRev] = useState(false);
  const [reason, setReason] = useState('');
  const q = useQuery({ queryKey: ['stockDocs', 'detail', id], queryFn: () => service.getDocument(id), enabled: id > 0 });
  if (q.error) return <Stack p="md"><ErrorState message={stockApiError(q.error)} onRetry={() => q.refetch()} /></Stack>;
  const d = q.data;
  if (!d) return <LoadingState />;
  const act = async (k: string, f: () => Promise<StockDocument | boolean>, ok: string) => {
    setBusy(k);
    try { const r = await f(); toast.success(ok); invalidate(); if (typeof r === 'object' && r.id !== id) navigate(`/stock-documents/${r.id}`); else q.refetch(); return true; }
    catch (e) { toast.error(stockApiError(e)); return false; } finally { setBusy(null); }
  };
  const recipient = [d.recipientName, d.recipientOrg, d.recipientTitle].filter(Boolean).join(' · ');
  const showSource = d.lines.some((l) => l.sourceText);
  const showTarget = d.lines.some((l) => l.targetText);
  return (
    <Stack gap="sm" p={{ base: 'xs', sm: 'md' }}>
      <Breadcrumbs><Anchor component={Link} to="/stock-movements?tab=fis" size="sm">Stok Hareketleri</Anchor><Text size="sm">{d.docNo ?? `Taslak #${d.id}`}</Text></Breadcrumbs>
      <PageHeader
        title={<Group gap="xs">{d.docTypeLabel} {d.docNo ?? 'Taslak'}<Badge variant="light" color={docStatusColor[d.status]}>{d.statusLabel}</Badge>
          {d.transferStatus === 'inTransit' && <Badge variant="light" color="grape">Yolda</Badge>}{d.transferStatus === 'received' && <Badge variant="light" color="green">Teslim alındı</Badge>}</Group>}
        description={`${fmtDate(d.docDate)} · Kaydeden: ${d.createdByName ?? '-'}${d.postedAt ? ` · Kesinleşme: ${fmtDateTime(d.postedAt)} (${d.postedByName ?? ''})` : ''}`}
        actions={<>
          {d.reportId && <ReportActions reportId={d.reportId} />}
          <Button variant="default" leftSection={<IconListDetails size={16} />} component={Link} to={`/stock-movements?documentId=${d.id}`}>Hareketler</Button>
          {d.status === 'draft' && d.canEdit && <>
            <Button leftSection={<IconCheck size={16} />} loading={busy === 'post'} onClick={() => act('post', () => service.postDocument(id), 'Fiş kesinleşti.')}>Kesinleştir</Button>
            <Button variant="subtle" color="red" leftSection={<IconTrash size={16} />} loading={busy === 'del'}
              onClick={async () => { if (await act('del', () => service.deleteDraft(id), 'Taslak silindi.')) navigate('/stock-movements?tab=fis'); }}>Taslağı Sil</Button>
          </>}
          {d.canReceive && <Button color="grape" leftSection={<IconTruckDelivery size={16} />} loading={busy === 'rcv'} onClick={() => act('rcv', () => service.receiveTransfer(id), 'Transfer teslim alındı.')}>Teslim Al</Button>}
          {d.canReverse && <Button variant="light" color="orange" leftSection={<IconArrowBackUp size={16} />} onClick={() => { setReason(''); setRev(true); }}>Ters Kayıt</Button>}
        </>} />
      {d.reversedBy && <Alert color="orange" variant="light">Bu fiş <Anchor component={Link} to={`/stock-documents/${d.reversedBy.id}`}>{d.reversedBy.docNo}</Anchor> ters kaydıyla düzeltildi. Tutanağı kesinleştiği hâliyle saklanır.</Alert>}
      {d.reversalOf && <Alert color="orange" variant="light"><Anchor component={Link} to={`/stock-documents/${d.reversalOf.id}`}>{d.reversalOf.docNo}</Anchor> fişinin ters kaydıdır. Gerekçe: {d.reason}</Alert>}
      {d.status === 'draft' && <Alert variant="light">Taslak fişler stoğu etkilemez. Kesinleştirildiğinde stok güncellenir ve tutanak oluşur.</Alert>}
      <Paper withBorder radius="md" p="md">
        <SimpleGrid cols={{ base: 1, xs: 2, md: 4 }} spacing="sm">
          <Info label="Depo">{d.warehouseName}{d.targetWarehouseName ? ` → ${d.targetWarehouseName}` : ''}</Info>
          {recipient && <Info label={d.docType === 'return' ? 'İade eden' : 'Teslim alan'}>{d.recipientMemberId ? <Anchor component={Link} to={`/members/${d.recipientMemberId}`}>{recipient}</Anchor> : recipient}</Info>}
          {d.actualReceiverName && <Info label="Fiilen teslim alan">{d.actualReceiverName}</Info>}
          {d.recipientPhone && <Info label="Telefon">{d.recipientPhone}</Info>}
          <Info label="Birim / Şube">{d.unitName}</Info>
          <Info label="Faaliyet">{d.activity}</Info>
          {d.purpose && <Info label="Amaç">{d.purpose}</Info>}
          <Info label={d.docType === 'return' ? 'Teslim alan görevli' : 'Teslim eden'}>{[d.deliveredByName, d.deliveredByTitle].filter(Boolean).join(' · ')}</Info>
          {d.reportNo && <Info label="Tutanak">{d.reportNo}</Info>}
          {d.stockRequestNo && <Info label="Ürün talebi"><Anchor component={Link} to="/stock-requests">{d.stockRequestNo}</Anchor></Info>}
          {d.note && <Info label="Not">{d.note}</Info>}
          {d.reason && !d.reversalOf && <Info label="Gerekçe">{d.reason}</Info>}
        </SimpleGrid>
      </Paper>
      <Paper withBorder radius="md">
        <ScrollArea type="auto">
          <Table striped verticalSpacing="xs" miw={860}>
            <Table.Thead><Table.Tr><Table.Th>#</Table.Th><Table.Th>Malzeme</Table.Th><Table.Th>İşlem</Table.Th><Table.Th ta="right">Miktar</Table.Th>
              {showSource && <Table.Th>Kaynak</Table.Th>}{showTarget && <Table.Th>Hedef</Table.Th>}<Table.Th>Açıklama</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>{d.lines.map((l) => (
              <Table.Tr key={l.id}>
                <Table.Td>{l.lineNo}</Table.Td>
                <Table.Td><Anchor component={Link} to={`/stock-items/${l.itemId}`} size="sm" fw={600}>{l.itemName}</Anchor><Text size="xs" c="dimmed">{l.itemCode}{l.serialNo ? ` · SN ${l.serialNo}` : ''}</Text></Table.Td>
                <Table.Td><Text size="sm">{l.lineTypeLabel}</Text>
                  {l.dueDate && <Text size="xs" c="dimmed">İade tarihi: {fmtDate(l.dueDate)}</Text>}
                  {l.relatedDocNo && <Text size="xs">Bağlı: <Anchor component={Link} to={`/stock-documents/${l.relatedDocumentId}`} size="xs">{l.relatedDocNo}</Anchor></Text>}
                  {l.loanRemaining != null && l.loanRemaining > 0 && <Badge size="xs" variant="light" color="blue">Açık: {fmtQty(l.loanRemaining)}</Badge>}</Table.Td>
                <Table.Td ta="right" fw={600}>{fmtQty(l.quantity)} {l.unit}</Table.Td>
                {showSource && <Table.Td><Text size="sm">{l.sourceText ?? '-'}</Text></Table.Td>}
                {showTarget && <Table.Td><Text size="sm">{l.targetText ?? '-'}</Text></Table.Td>}
                <Table.Td><Text size="sm">{[l.returnCondition === 'damaged' ? 'Hasarlı (bakıma)' : null, l.condition, l.accessories, l.reason, l.note].filter(Boolean).join(' · ') || '-'}</Text></Table.Td>
              </Table.Tr>
            ))}</Table.Tbody>
          </Table>
        </ScrollArea>
      </Paper>
      <Modal opened={rev} onClose={() => setRev(false)} title={`${d.docNo} için ters kayıt`}>
        <Stack gap="sm">
          <Text size="sm">Fişin tüm hareketleri ters yönde kaydedilir, emanetler ve seri durumları geri alınır. Orijinal fiş ve tutanağı silinmez, ters kayda bağlanır.</Text>
          <Textarea label="Gerekçe" required minRows={2} value={reason} maxLength={LIMITS.reason} description={`${reason.trim().length}/${LIMITS.reason} · en az 3 karakter`}
            error={reason && reasonError(reason) ? reasonError(reason) : undefined} onChange={(e) => setReason(e.currentTarget.value)} />
          <Group justify="flex-end"><Button variant="default" onClick={() => setRev(false)}>Vazgeç</Button>
            <Button color="orange" disabled={!!reasonError(reason)} loading={busy === 'rev'}
              onClick={async () => { if (await act('rev', () => service.reverseDocument(id, reason.trim()), 'Ters kayıt oluşturuldu.')) setRev(false); }}>Ters Kaydı Oluştur</Button></Group>
        </Stack>
      </Modal>
    </Stack>
  );
}
