import { useEffect, useState } from 'react';
import { Drawer, Stack, Group, Badge, Text, Button, Table, Timeline, Textarea, Modal, Alert, LoadingOverlay, SimpleGrid, Divider, Anchor } from '@mantine/core';
import { Link } from 'react-router';
import { IconCopy, IconEdit, IconCheck, IconTrash, IconBan, IconAlertTriangle, IconUser } from '@tabler/icons-react';
import { useFinanceManagementService, apiErrorMessage, type FinanceRecordDetail } from '~/services/financeManagementService';
import { formatDay, formatMoney, recordTypeLabel, statusColor, statusLabel, movementKindLabel, historyActionLabel, duesLabel } from '~/utils/financeFormat';
import { toast } from '~/utils/toastMessages';
import dayjs from 'dayjs';

/** Sağdan açılan işlem detayı: alanlar, kasa hareketleri, geçmiş ve duruma göre eylemler. */
export function RecordDetailDrawer({ recordId, onClose, onChanged, onEdit, onOpenRecord, projectName, branchName }: {
  recordId: number | null; onClose: () => void; onChanged: () => void; onEdit: (r: FinanceRecordDetail) => void;
  onOpenRecord: (id: number) => void; projectName?: (id?: number | null) => string | undefined; branchName?: (id?: number | null) => string | undefined;
}) {
  const service = useFinanceManagementService();
  const [record, setRecord] = useState<FinanceRecordDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [reason, setReason] = useState('');

  const load = async (id: number) => {
    setLoading(true);
    try { setRecord(await service.getRecord(id)); } catch (e) { toast.error(apiErrorMessage(e)); onClose(); } finally { setLoading(false); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (recordId) load(recordId); else setRecord(null); }, [recordId]);

  const act = async (name: string, fn: () => Promise<FinanceRecordDetail | boolean>, msg: string) => {
    setBusy(name);
    try {
      const res = await fn();
      toast.success(msg);
      onChanged();
      if (typeof res === 'object') {
        if (res.id !== record?.id) onOpenRecord(res.id); else setRecord(res);
      } else onClose();
    } catch (e) { toast.error(apiErrorMessage(e)); } finally { setBusy(null); }
  };

  const r = record;
  const field = (label: string, value?: React.ReactNode) => (
    <div><Text size="xs" c="dimmed">{label}</Text><Text size="sm" component="div">{value || '-'}</Text></div>
  );

  return (
    <Drawer opened={!!recordId} onClose={onClose} position="right" size="lg" title={r ? <Text fw={700} size="lg">{recordTypeLabel[r.recordType]} #{r.id}</Text> : 'Kayıt'}>
      <LoadingOverlay visible={loading} />
      {r && (
        <Stack gap="md">
          <Group justify="space-between">
            <Badge size="lg" color={statusColor[r.status]}>{statusLabel[r.status]}</Badge>
            <Text fw={700} size="xl" c={r.recordType === 'expense' ? 'red' : r.recordType === 'income' ? 'teal' : undefined}>
              {formatMoney(r.amount)}
            </Text>
          </Group>

          <Group gap="xs">
            {r.status === 'draft' && <>
              <Button size="xs" leftSection={<IconCheck size={14} />} loading={busy === 'post'} onClick={() => act('post', () => service.postRecord(r.id), 'Kayıt kesinleşti.')}>Kesinleştir</Button>
              <Button size="xs" variant="light" leftSection={<IconEdit size={14} />} onClick={() => onEdit(r)}>Düzenle</Button>
              <Button size="xs" variant="light" color="red" leftSection={<IconTrash size={14} />} onClick={() => setDeleteOpen(true)}>Sil</Button>
            </>}
            {r.status === 'posted' && (
              <Button size="xs" variant="light" color="red" leftSection={<IconBan size={14} />} onClick={() => { setReason(''); setCancelOpen(true); }}>İptal Et</Button>
            )}
            <Button size="xs" variant="default" leftSection={<IconCopy size={14} />} loading={busy === 'copy'}
              onClick={() => act('copy', () => service.copyRecord(r.id), 'Kopya taslak oluşturuldu.')}>Kopyala</Button>
          </Group>

          {r.status === 'cancelled' && (
            <Alert color="red" icon={<IconAlertTriangle size={16} />} title="İptal edildi">
              {r.cancelReason} {r.cancelledAt ? `(${dayjs(r.cancelledAt).format('DD.MM.YYYY HH:mm')})` : ''}
            </Alert>
          )}

          <SimpleGrid cols={2} spacing="sm">
            {field('İşlem tarihi', formatDay(r.transactionDate))}
            {field('Belge tarihi', formatDay(r.documentDate))}
            {r.recordType === 'transfer'
              ? <>{field('Kaynak hesap', r.accountName)}{field('Hedef hesap', r.targetAccountName)}</>
              : <>{field('Hesap (kategori)', (r.categoryCode ? r.categoryCode + ' · ' : '') + (r.categoryName ?? ''))}{field('Kasa / banka', r.accountName)}</>}
            {r.recordType !== 'transfer' && field(r.recordType === 'income' ? 'Ödeyen (parayı veren)' : 'Ödenen (parayı alan)',
              r.memberId ? <>{r.partyName} <Badge size="xs" variant="light">Üye No {r.memberId}</Badge></> : r.partyName)}
            {r.recordType === 'income' && field('Referans (ödeyen değil)', r.referrerName)}
            {field('Belge no', r.documentNo)}
            {field('Şube', branchName?.(r.branchId))}
            {field('Proje', projectName?.(r.projectId))}
            {field('Fon / kampanya', r.fundName)}
            {r.duesYear && field('Aidat dönemi', duesLabel(r.duesYear, r.duesMonth))}
            {r.onlinePaymentCode && field('Online ödeme kodu', r.onlinePaymentCode)}
            {r.tag && field('Etiket', r.tag)}
          </SimpleGrid>
          {field('Açıklama', r.description)}
          {r.memberId && (
            <Anchor component={Link} to={`/member-finance?memberId=${r.memberId}`} size="sm">
              <Group gap={4}><IconUser size={14} />Üye Kartını Aç (Finans)</Group>
            </Anchor>
          )}
          {!!r.allocations?.length && (
            <>
              <Divider label="Kapattığı borç / alacak kalemleri" labelPosition="left" />
              <Table striped withTableBorder fz="sm">
                <Table.Thead><Table.Tr><Table.Th>Kalem</Table.Th><Table.Th ta="right">Dağıtılan</Table.Th><Table.Th>Durum</Table.Th></Table.Tr></Table.Thead>
                <Table.Tbody>
                  {r.allocations.map((a) => (
                    <Table.Tr key={a.id}>
                      <Table.Td>#{a.openItemId}</Table.Td>
                      <Table.Td ta="right">{formatMoney(a.amount)}</Table.Td>
                      <Table.Td>{a.isCancelled ? <Badge size="xs" color="gray">iptal edildi</Badge> : <Badge size="xs" color="green">geçerli</Badge>}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </>
          )}
          {r.copiedFromRecordId && (
            <Text size="xs">Kopyalandığı kayıt: <Text span c="blue" style={{ cursor: 'pointer' }} onClick={() => onOpenRecord(r.copiedFromRecordId!)}>#{r.copiedFromRecordId}</Text></Text>
          )}

          <Divider label="Kasa hareketleri" labelPosition="left" />
          {r.movements.length === 0
            ? <Text size="sm" c="dimmed">{r.status === 'draft' ? 'Taslak kayıt kasa hareketi oluşturmaz.' : 'Hareket yok.'}</Text>
            : (
              <Table striped withTableBorder fz="sm">
                <Table.Thead><Table.Tr><Table.Th>Tarih</Table.Th><Table.Th>Hesap</Table.Th><Table.Th>Tür</Table.Th><Table.Th ta="right">Tutar</Table.Th></Table.Tr></Table.Thead>
                <Table.Tbody>
                  {r.movements.map((m) => (
                    <Table.Tr key={m.id}>
                      <Table.Td>{formatDay(m.movementDate)}</Table.Td><Table.Td>{m.accountName}</Table.Td>
                      <Table.Td>{movementKindLabel[m.movementKind] ?? m.movementKind}</Table.Td>
                      <Table.Td ta="right" c={m.amount < 0 ? 'red' : 'teal'}>{formatMoney(m.amount)}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            )}

          <Divider label="Değişiklik geçmişi" labelPosition="left" />
          <Timeline bulletSize={14} lineWidth={2}>
            {r.history.map((h, i) => (
              <Timeline.Item key={i} title={<Text size="sm" fw={500}>{historyActionLabel[h.action] ?? h.action}</Text>}>
                <Text size="xs" c="dimmed">{dayjs(h.createdAt).format('DD.MM.YYYY HH:mm')} · Kullanıcı #{h.userId}</Text>
                {h.reason && <Text size="xs">Gerekçe: {h.reason}</Text>}
                {h.changes && <ChangeList json={h.changes} />}
              </Timeline.Item>
            ))}
          </Timeline>
        </Stack>
      )}

      <Modal opened={cancelOpen} onClose={() => setCancelOpen(false)} title="Kaydı iptal et" centered>
        {r && (
          <Stack gap="sm">
            <Text size="sm">Aşağıdaki kasa hareketlerinin tersi aynı tarihle işlenecek:</Text>
            {r.movements.filter((m) => !m.reversesMovementId).map((m) => (
              <Group key={m.id} justify="space-between"><Text size="sm">{m.accountName}</Text>
                <Text size="sm" c={m.amount > 0 ? 'red' : 'teal'}>{formatMoney(-m.amount)}</Text></Group>
            ))}
            <Textarea label="İptal gerekçesi" required value={reason} onChange={(e) => setReason(e.currentTarget.value)} />
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setCancelOpen(false)}>Vazgeç</Button>
              <Button color="red" disabled={!reason.trim()} loading={busy === 'cancel'}
                onClick={async () => { await act('cancel', () => service.cancelRecord(r.id, reason.trim()), 'Kayıt iptal edildi.'); setCancelOpen(false); }}>İptal Et</Button>
            </Group>
          </Stack>
        )}
      </Modal>

      <Modal opened={deleteOpen} onClose={() => setDeleteOpen(false)} title="Taslağı sil" centered>
        <Stack gap="sm">
          <Text size="sm">Bu taslak kalıcı olarak silinecek. Emin misiniz?</Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setDeleteOpen(false)}>Vazgeç</Button>
            <Button color="red" loading={busy === 'delete'}
              onClick={async () => { if (r) await act('delete', () => service.deleteRecord(r.id), 'Taslak silindi.'); setDeleteOpen(false); }}>Sil</Button>
          </Group>
        </Stack>
      </Modal>
    </Drawer>
  );
}

const fieldNames: Record<string, string> = {
  transactionDate: 'İşlem tarihi', documentDate: 'Belge tarihi', documentNo: 'Belge no', categoryId: 'Kategori', accountId: 'Hesap',
  targetAccountId: 'Hedef hesap', partyId: 'Cari', referrerPartyId: 'Referans', branchId: 'Şube', projectId: 'Proje', fundName: 'Fon',
  tag: 'Etiket', amount: 'Tutar', description: 'Açıklama', duesYear: 'Aidat yılı', duesMonth: 'Aidat ayı', onlinePaymentCode: 'Online ödeme kodu',
};

function ChangeList({ json }: { json: string }) {
  let parsed: Record<string, { old: string | null; new: string | null }> = {};
  try { parsed = JSON.parse(json); } catch { return null; }
  return (
    <Stack gap={0}>
      {Object.entries(parsed).map(([k, v]) => v && typeof v === 'object' && 'old' in v
        ? <Text key={k} size="xs">{fieldNames[k] ?? k}: {v.old ?? '-'} → {v.new ?? '-'}</Text> : null)}
    </Stack>
  );
}
