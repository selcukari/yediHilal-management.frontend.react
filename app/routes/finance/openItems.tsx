import { useEffect, useState } from 'react';
import { Container, Stack, Paper, Group, Button, Table, Badge, Text, SegmentedControl, Select, TextInput, ActionIcon, Menu, Modal, Textarea, LoadingOverlay, ScrollArea, Anchor, SimpleGrid } from '@mantine/core';
import { IconPlus, IconDots, IconBan, IconCash, IconFileSpreadsheet, IconSearch, IconUser } from '@tabler/icons-react';
import { Link } from 'react-router';
import { FinanceHeader } from '~/components/finance/FinanceHeader';
import { useFinanceFilter } from '~/components/finance/financeFilterStore';
import { useFinanceLookups } from '~/components/finance/useFinanceLookups';
import { MemberSelect } from '~/components/finance/MemberSelect';
import { OpenItemFormModal, SettleModal } from '~/components/finance/OpenItemModals';
import { RecordDetailDrawer } from '~/components/finance/RecordDetailDrawer';
import { exportFinanceExcel } from '~/components/finance/financeExcel';
import { useFinanceManagementService, apiErrorMessage, type OpenItem, type OpenItemDirection } from '~/services/financeManagementService';
import { formatDay, formatMoney, directionLabel, directionColor, itemTypeLabel, itemStatusLabel, itemStatusColor, duesLabel } from '~/utils/financeFormat';
import { toast } from '~/utils/toastMessages';

/** Borç / Alacak: aidat tahakkukları, üye ve tedarikçi borçları; kısmi tahsilat ve ödeme ile kapanır. */
export default function FinanceOpenItemsPage() {
  const service = useFinanceManagementService();
  const lookups = useFinanceLookups();
  const { from, to } = useFinanceFilter();
  const [direction, setDirection] = useState<'' | OpenItemDirection>('receivable');
  const [status, setStatus] = useState<string | null>('open');
  const [memberId, setMemberId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<OpenItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [newItem, setNewItem] = useState<OpenItemDirection | null>(null);
  const [settle, setSettle] = useState<OpenItem | null>(null);
  const [cancel, setCancel] = useState<OpenItem | null>(null);
  const [reason, setReason] = useState('');
  const [recordId, setRecordId] = useState<number | null>(null);
  const [useDates, setUseDates] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      setItems(await service.getOpenItems({
        direction: direction || undefined, status: status ?? undefined, memberId: memberId ?? undefined, search: search.trim() || undefined,
        from: useDates ? from : undefined, to: useDates ? to : undefined,
      }));
    } catch (e) { toast.error(apiErrorMessage(e)); } finally { setLoading(false); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [direction, status, memberId, useDates, from, to]);

  const sum = (f: (i: OpenItem) => number) => items.reduce((s, i) => s + f(i), 0);
  const exportExcel = () => exportFinanceExcel(items, [
    { header: 'No', value: (i) => i.id, width: 7 },
    { header: 'Yön', value: (i) => directionLabel[i.direction] },
    { header: 'Tür', value: (i) => (i.itemType === 'dues' ? `Aidat ${duesLabel(i.duesYear, i.duesMonth)}` : itemTypeLabel[i.itemType]) },
    { header: 'Taraf', value: (i) => i.partyName, width: 28 },
    { header: 'Üye No', value: (i) => i.memberId ?? '', width: 8 },
    { header: 'Hesap', value: (i) => i.categoryName, width: 26 },
    { header: 'Kayıt tarihi', value: (i) => i.recordDate, type: 'date' },
    { header: 'Vade', value: (i) => i.dueDate, type: 'date' },
    { header: 'Tutar', value: (i) => i.amount, type: 'money' },
    { header: 'Kapanan', value: (i) => i.settledAmount, type: 'money' },
    { header: 'Kalan', value: (i) => i.remaining, type: 'money' },
    { header: 'Durum', value: (i) => itemStatusLabel[i.status] },
    { header: 'Açıklama', value: (i) => i.description, width: 30 },
  ], 'borc-alacak', [{ label: 'Toplam kalan', value: sum((i) => i.remaining) }]);

  return (
    <Container size="xl" py="sm" pos="relative">
      <LoadingOverlay visible={loading} />
      <Stack gap="md">
        <FinanceHeader title="Borç / Alacak" subtitle="Alacak: bize borçlu olunan (ör. üyenin aidatı). Borç: derneğin ödemesi gereken. Kayıt kasa bakiyesini değiştirmez; tahsilat/ödeme değiştirir."
          actions={<Group gap="xs">
            <Button color="teal" leftSection={<IconPlus size={16} />} onClick={() => setNewItem('receivable')}>Borçlandır (alacak)</Button>
            <Button color="orange" variant="light" leftSection={<IconPlus size={16} />} onClick={() => setNewItem('payable')}>Borç Kaydet</Button>
            <Button variant="default" leftSection={<IconFileSpreadsheet size={16} />} onClick={exportExcel} disabled={!items.length}>Excel</Button>
          </Group>} />

        <Paper withBorder p="sm" radius="md">
          <Group align="flex-end" gap="sm" wrap="wrap">
            <SegmentedControl value={direction} onChange={(v) => setDirection(v as any)}
              data={[{ value: 'receivable', label: 'Alacaklar (bize borçlu)' }, { value: 'payable', label: 'Borçlar (biz borçluyuz)' }, { value: '', label: 'Tümü' }]} />
            <Select label="Durum" w={150} clearable data={[{ value: 'open', label: 'Açık (kısmi dahil)' }, { value: 'overdue', label: 'Vadesi geçmiş' }, { value: 'closed', label: 'Kapandı' }, { value: 'cancelled', label: 'İptal' }]}
              value={status} onChange={setStatus} />
            <div style={{ width: 280 }}><MemberSelect label="Üye" value={memberId} onChange={(id) => setMemberId(id)} /></div>
            <TextInput label="Ara" placeholder="Ad, belge no, açıklama" leftSection={<IconSearch size={14} />} value={search}
              onChange={(e) => setSearch(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') load(); }} />
            <SegmentedControl size="xs" value={useDates ? 'range' : 'all'} onChange={(v) => setUseDates(v === 'range')}
              data={[{ value: 'all', label: 'Tüm tarihler' }, { value: 'range', label: 'Seçili tarih aralığı' }]} />
          </Group>
        </Paper>

        <SimpleGrid cols={{ base: 1, sm: 3 }}>
          <Paper withBorder p="sm" radius="md"><Text size="xs" c="dimmed">Toplam tutar</Text><Text fw={700}>{formatMoney(sum((i) => i.amount))}</Text></Paper>
          <Paper withBorder p="sm" radius="md"><Text size="xs" c="dimmed">Kapanan</Text><Text fw={700} c="green">{formatMoney(sum((i) => i.settledAmount))}</Text></Paper>
          <Paper withBorder p="sm" radius="md"><Text size="xs" c="dimmed">Kalan</Text><Text fw={700} c="red">{formatMoney(sum((i) => i.remaining))}</Text>
            <Text size="xs" c="dimmed">Vadesi geçen: {formatMoney(items.filter((i) => i.isOverdue).reduce((s, i) => s + i.remaining, 0))}</Text></Paper>
        </SimpleGrid>

        <Paper withBorder radius="md">
          <ScrollArea>
            <Table striped highlightOnHover fz="sm" miw={1100}>
              <Table.Thead><Table.Tr>
                <Table.Th>No</Table.Th><Table.Th>Yön</Table.Th><Table.Th>Tür / dönem</Table.Th><Table.Th>Taraf</Table.Th><Table.Th>Hesap</Table.Th>
                <Table.Th>Tarih</Table.Th><Table.Th>Vade</Table.Th><Table.Th ta="right">Tutar</Table.Th><Table.Th ta="right">Kapanan</Table.Th>
                <Table.Th ta="right">Kalan</Table.Th><Table.Th>Durum</Table.Th><Table.Th />
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {items.length === 0 && <Table.Tr><Table.Td colSpan={12}><Text size="sm" c="dimmed" ta="center" py="md">Kayıt yok.</Text></Table.Td></Table.Tr>}
                {items.map((i) => (
                  <Table.Tr key={i.id}>
                    <Table.Td>{i.id}</Table.Td>
                    <Table.Td><Badge size="sm" variant="light" color={directionColor[i.direction]}>{i.direction === 'receivable' ? 'Alacak' : 'Borç'}</Badge></Table.Td>
                    <Table.Td>{i.itemType === 'dues' ? `Aidat · ${duesLabel(i.duesYear, i.duesMonth)}` : itemTypeLabel[i.itemType] ?? i.itemType}</Table.Td>
                    <Table.Td>
                      {i.memberId
                        ? <Anchor component={Link} to={`/member-finance?memberId=${i.memberId}`} size="sm">{i.partyName} <Text span size="xs" c="dimmed">No {i.memberId}</Text></Anchor>
                        : i.partyName}
                    </Table.Td>
                    <Table.Td>{i.categoryName}</Table.Td>
                    <Table.Td>{formatDay(i.recordDate)}</Table.Td>
                    <Table.Td c={i.isOverdue ? 'red' : undefined}>{formatDay(i.dueDate)}</Table.Td>
                    <Table.Td ta="right">{formatMoney(i.amount)}</Table.Td>
                    <Table.Td ta="right">{formatMoney(i.settledAmount)}</Table.Td>
                    <Table.Td ta="right" fw={600}>{formatMoney(i.remaining)}</Table.Td>
                    <Table.Td><Badge size="sm" color={itemStatusColor[i.status]}>{itemStatusLabel[i.status]}</Badge></Table.Td>
                    <Table.Td>
                      <Menu position="bottom-end" withinPortal>
                        <Menu.Target><ActionIcon variant="subtle"><IconDots size={16} /></ActionIcon></Menu.Target>
                        <Menu.Dropdown>
                          {(i.status === 'open' || i.status === 'partial') && (
                            <Menu.Item leftSection={<IconCash size={14} />} onClick={() => setSettle(i)}>{i.direction === 'receivable' ? 'Tahsilat Al' : 'Ödeme Yap'}</Menu.Item>
                          )}
                          {i.memberId && <Menu.Item leftSection={<IconUser size={14} />} component={Link} to={`/member-finance?memberId=${i.memberId}`}>Üye Kartını Aç</Menu.Item>}
                          {i.allocations.filter((a) => !a.isCancelled).map((a) => (
                            <Menu.Item key={a.id} onClick={() => setRecordId(a.recordId)}>Tahsilat/ödeme #{a.recordId} · {formatMoney(a.amount)}</Menu.Item>
                          ))}
                          {i.status !== 'cancelled' && (
                            <Menu.Item color="red" leftSection={<IconBan size={14} />} disabled={i.allocations.some((a) => !a.isCancelled)}
                              onClick={() => { setReason(''); setCancel(i); }}>
                              {i.allocations.some((a) => !a.isCancelled) ? 'İptal (önce tahsilatı iptal edin)' : 'İptal Et'}
                            </Menu.Item>
                          )}
                        </Menu.Dropdown>
                      </Menu>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </ScrollArea>
        </Paper>
      </Stack>

      <OpenItemFormModal opened={!!newItem} direction={newItem ?? 'receivable'} lookups={lookups} onClose={() => setNewItem(null)} onSaved={() => load()} />
      <SettleModal opened={!!settle} onClose={() => setSettle(null)} direction={settle?.direction ?? 'receivable'} lookups={lookups}
        memberId={settle?.memberId} partyId={settle?.memberId ? null : settle?.partyId} preselectId={settle?.id}
        onSaved={() => load()} />
      <RecordDetailDrawer recordId={recordId} onClose={() => setRecordId(null)} onChanged={() => load()} onEdit={() => {}} onOpenRecord={setRecordId} />

      <Modal opened={!!cancel} onClose={() => setCancel(null)} title="Kalemi iptal et" centered>
        <Stack gap="sm">
          <Text size="sm">#{cancel?.id} · {cancel?.partyName} · {formatMoney(cancel?.amount)} iptal edilecek. Kasa hareketi yoktur, sadece kalem kapanır.</Text>
          <Textarea label="Gerekçe" required value={reason} onChange={(e) => setReason(e.currentTarget.value)} />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setCancel(null)}>Vazgeç</Button>
            <Button color="red" disabled={!reason.trim()} onClick={async () => {
              try { await service.cancelOpenItem(cancel!.id, reason.trim()); toast.success('Kalem iptal edildi.'); setCancel(null); load(); }
              catch (e) { toast.error(apiErrorMessage(e)); }
            }}>İptal Et</Button>
          </Group>
        </Stack>
      </Modal>
    </Container>
  );
}
