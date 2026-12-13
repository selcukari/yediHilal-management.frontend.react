import { useEffect, useMemo, useState } from 'react';
import { Stack, Group, Paper, Text, Tabs, Table, Badge, Button, Select, SimpleGrid, LoadingOverlay, Alert, Title, ScrollArea, Anchor } from '@mantine/core';
import { DatePickerInput } from '@mantine/dates';
import { IconArrowDown, IconArrowUp, IconCash, IconFileSpreadsheet, IconInfoCircle, IconHeartHandshake } from '@tabler/icons-react';
import { Link } from 'react-router';
import { useAuthStore } from '~/authContext';
import { useFinanceManagementService, apiErrorMessage, type MemberFinance, type OpenItemDirection } from '~/services/financeManagementService';
import {
  formatDay, formatMoney, monthOptions, duesStatusLabel, duesStatusColor, itemStatusLabel, itemStatusColor, itemTypeLabel,
  statementLineLabel, duesLabel, canUseFinance,
} from '~/utils/financeFormat';
import { exportFinanceExcel } from './financeExcel';
import { useFinanceLookups } from './useFinanceLookups';
import { OpenItemFormModal, SettleModal } from './OpenItemModals';
import { RecordFormModal } from './RecordFormModal';
import { RecordDetailDrawer } from './RecordDetailDrawer';
import { memberLabel } from './MemberSelect';

/**
 * Üye kartı > Finans. Üye kalıcı üye no (id) ile bağlıdır; burada yapılan her işlem Finans ekranlarında
 * aynı kayıt numarasıyla görünür. Bakiye yönü: pozitif = üye derneğe borçlu.
 */
export function MemberFinancePanel({ memberId }: { memberId: number }) {
  const service = useFinanceManagementService();
  const { currentUser } = useAuthStore();
  const allowed = canUseFinance(currentUser);
  const lookups = useFinanceLookups();
  const [data, setData] = useState<MemberFinance | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState<[string | null, string | null]>([null, null]);
  const [lineType, setLineType] = useState<string | null>(null);
  const [duesYear, setDuesYear] = useState<string | null>(null);
  const [newItem, setNewItem] = useState<OpenItemDirection | null>(null);
  const [settle, setSettle] = useState<OpenItemDirection | null>(null);
  const [donation, setDonation] = useState(false);
  const [recordId, setRecordId] = useState<number | null>(null);

  const load = async () => {
    setLoading(true); setError(null);
    try { setData(await service.getMemberFinance(memberId, range[0] ?? undefined, range[1] ?? undefined, lineType ?? undefined)); }
    catch (e) { setError(apiErrorMessage(e)); } finally { setLoading(false); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (allowed && memberId) load(); }, [memberId, range[0], range[1], lineType, allowed]);

  const years = useMemo(() => Array.from(new Set((data?.dues ?? []).map((d) => d.year))).sort((a, b) => b - a), [data]);
  const shownDues = (data?.dues ?? []).filter((d) => !duesYear || String(d.year) === duesYear);

  if (!allowed) {
    return <Alert color="yellow" icon={<IconInfoCircle size={16} />}>Finans bilgilerini görmek için Finans modülü yetkisi gerekir. Üye kartı yetkisi bunu kapsamaz.</Alert>;
  }

  const downloadStatement = () => {
    if (!data) return;
    exportFinanceExcel(data.statement, [
      { header: 'Tarih', value: (l) => l.date, type: 'date' },
      { header: 'İşlem', value: (l) => statementLineLabel[l.lineType] ?? l.lineType, width: 22 },
      { header: 'Hesap', value: (l) => l.categoryName, width: 24 },
      { header: 'Açıklama', value: (l) => l.description, width: 30 },
      { header: 'Belge no', value: (l) => l.documentNo },
      { header: 'Kayıt no', value: (l) => (l.recordId ? `İşlem #${l.recordId}` : l.openItemId ? `Kalem #${l.openItemId}` : '') },
      { header: 'Borç (üyenin borcu artar)', value: (l) => l.debit || null, type: 'money', width: 16 },
      { header: 'Alacak (üyenin borcu azalır)', value: (l) => l.credit || null, type: 'money', width: 16 },
      { header: 'Bilgi (bağış vb.)', value: (l) => l.info || null, type: 'money' },
      { header: 'Bakiye (+ üye borçlu)', value: (l) => l.balance, type: 'money', width: 16 },
    ], `uye-${memberId}-ekstre`, [{ label: 'Üyenin borcu', value: data.memberOwes }, { label: 'Derneğin üyeye borcu', value: data.associationOwes }]);
  };

  const stat = (label: string, value: React.ReactNode, color?: string, hint?: string) => (
    <Paper withBorder p="sm" radius="md">
      <Text size="xs" c="dimmed" fw={600}>{label}</Text>
      <Text fw={700} size="lg" c={color}>{value}</Text>
      {hint && <Text size="xs" c="dimmed">{hint}</Text>}
    </Paper>
  );

  return (
    <Stack gap="sm" pos="relative">
      <LoadingOverlay visible={loading} />
      {data && (
        <Group justify="space-between" align="flex-start">
          <div>
            <Title order={4}>{data.member.fullName}</Title>
            <Text size="sm" c="dimmed">{memberLabel(data.member)}</Text>
          </div>
          <Group gap="xs">
            <Button size="xs" color="teal" leftSection={<IconArrowDown size={14} />} onClick={() => setNewItem('receivable')}>Üyeyi Borçlandır</Button>
            <Button size="xs" color="teal" variant="light" leftSection={<IconCash size={14} />} onClick={() => setSettle('receivable')} disabled={!data.memberOwes}>Tahsilat Al</Button>
            <Button size="xs" color="orange" variant="light" leftSection={<IconArrowUp size={14} />} onClick={() => setNewItem('payable')}>Üyeye Borç Kaydet</Button>
            <Button size="xs" color="orange" variant="light" leftSection={<IconCash size={14} />} onClick={() => setSettle('payable')} disabled={!data.associationOwes}>Ödeme Yap</Button>
            <Button size="xs" variant="light" leftSection={<IconHeartHandshake size={14} />} onClick={() => setDonation(true)}>Bağış Kaydet</Button>
            <Button size="xs" variant="default" leftSection={<IconFileSpreadsheet size={14} />} onClick={downloadStatement}>Ekstreyi İndir</Button>
          </Group>
        </Group>
      )}
      {error && <Alert color="red">{error}</Alert>}

      {data && (
        <Tabs defaultValue="summary" keepMounted={false}>
          <Tabs.List>
            <Tabs.Tab value="summary">Özet</Tabs.Tab>
            <Tabs.Tab value="dues">Aidatlar</Tabs.Tab>
            <Tabs.Tab value="donations">Bağışlar ve diğer tahsilatlar ({data.donations.length})</Tabs.Tab>
            <Tabs.Tab value="items">Borç ve alacaklar ({data.openItems.filter((i) => i.status !== 'cancelled').length})</Tabs.Tab>
            <Tabs.Tab value="statement">Ekstre</Tabs.Tab>
          </Tabs.List>

          <Tabs.Panel value="summary" pt="sm">
            <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }}>
              {stat('Üyenin derneğe borcu', formatMoney(data.memberOwes), data.memberOwes ? 'red' : 'green', 'Açık aidat ve diğer alacaklar')}
              {stat('Derneğin üyeye borcu', formatMoney(data.associationOwes), data.associationOwes ? 'orange' : undefined, 'Üyeye ödenecek tutarlar')}
              {stat('Vadesi geçen', formatMoney(data.overdue), data.overdue ? 'red' : undefined)}
              {stat('Son tahsilat', data.lastCollectionAmount ? formatMoney(data.lastCollectionAmount) : '-', undefined, data.lastCollectionDate ? formatDay(data.lastCollectionDate) : 'Tahsilat yok')}
            </SimpleGrid>
          </Tabs.Panel>

          <Tabs.Panel value="dues" pt="sm">
            <Group mb="xs"><Select size="xs" w={140} placeholder="Tüm yıllar" clearable data={years.map(String)} value={duesYear} onChange={setDuesYear} /></Group>
            <Table striped fz="sm" withTableBorder>
              <Table.Thead><Table.Tr><Table.Th>Dönem</Table.Th><Table.Th ta="right">Tahakkuk</Table.Th><Table.Th ta="right">Tahsil edilen</Table.Th>
                <Table.Th ta="right">Kalan</Table.Th><Table.Th>Durum</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {shownDues.length === 0 && <Table.Tr><Table.Td colSpan={5}><Text size="sm" c="dimmed">Aidat kaydı yok.</Text></Table.Td></Table.Tr>}
                {shownDues.map((d) => (
                  <Table.Tr key={`${d.year}-${d.month}`}>
                    <Table.Td>{monthOptions[d.month - 1]?.label} {d.year}</Table.Td>
                    <Table.Td ta="right">{formatMoney(d.accrued)}</Table.Td>
                    <Table.Td ta="right">{formatMoney(d.collected)}</Table.Td>
                    <Table.Td ta="right" fw={600}>{formatMoney(d.remaining)}</Table.Td>
                    <Table.Td><Badge size="sm" color={duesStatusColor[d.status]}>{duesStatusLabel[d.status]}</Badge></Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Tabs.Panel>

          <Tabs.Panel value="donations" pt="sm">
            <Table striped fz="sm" withTableBorder>
              <Table.Thead><Table.Tr><Table.Th>No</Table.Th><Table.Th>Tarih</Table.Th><Table.Th>Hesap</Table.Th><Table.Th>Kasa</Table.Th><Table.Th>Açıklama</Table.Th><Table.Th ta="right">Tutar</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {data.donations.length === 0 && <Table.Tr><Table.Td colSpan={6}><Text size="sm" c="dimmed">Kayıt yok.</Text></Table.Td></Table.Tr>}
                {data.donations.map((r) => (
                  <Table.Tr key={r.id} style={{ cursor: 'pointer' }} onClick={() => setRecordId(r.id)}>
                    <Table.Td>#{r.id}</Table.Td><Table.Td>{formatDay(r.transactionDate)}</Table.Td><Table.Td>{r.categoryName}</Table.Td>
                    <Table.Td>{r.accountName}</Table.Td><Table.Td>{r.description}</Table.Td><Table.Td ta="right" c="teal">{formatMoney(r.amount)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Tabs.Panel>

          <Tabs.Panel value="items" pt="sm">
            <ScrollArea>
              <Table fz="sm" withTableBorder miw={800}>
                <Table.Thead><Table.Tr><Table.Th>No</Table.Th><Table.Th>Yön</Table.Th><Table.Th>Tür</Table.Th><Table.Th>Hesap</Table.Th><Table.Th>Vade</Table.Th>
                  <Table.Th ta="right">Tutar</Table.Th><Table.Th ta="right">Kalan</Table.Th><Table.Th>Durum</Table.Th><Table.Th>Kapatan işlemler</Table.Th></Table.Tr></Table.Thead>
                <Table.Tbody>
                  {data.openItems.length === 0 && <Table.Tr><Table.Td colSpan={9}><Text size="sm" c="dimmed">Kayıt yok.</Text></Table.Td></Table.Tr>}
                  {data.openItems.map((i) => (
                    <Table.Tr key={i.id} style={{ opacity: i.status === 'cancelled' ? 0.5 : 1 }}>
                      <Table.Td>#{i.id}</Table.Td>
                      <Table.Td>{i.direction === 'receivable' ? <Badge size="sm" color="teal" variant="light">Üye borçlu</Badge> : <Badge size="sm" color="orange" variant="light">Dernek borçlu</Badge>}</Table.Td>
                      <Table.Td>{i.itemType === 'dues' ? `Aidat ${duesLabel(i.duesYear, i.duesMonth)}` : itemTypeLabel[i.itemType] ?? i.itemType}</Table.Td>
                      <Table.Td>{i.categoryName}</Table.Td>
                      <Table.Td c={i.isOverdue ? 'red' : undefined}>{formatDay(i.dueDate)}</Table.Td>
                      <Table.Td ta="right">{formatMoney(i.amount)}</Table.Td>
                      <Table.Td ta="right" fw={600}>{formatMoney(i.remaining)}</Table.Td>
                      <Table.Td><Badge size="sm" color={itemStatusColor[i.status]}>{itemStatusLabel[i.status]}</Badge></Table.Td>
                      <Table.Td>
                        <Group gap={4}>
                          {i.allocations.map((a) => (
                            <Anchor key={a.id} size="xs" onClick={() => setRecordId(a.recordId)} td={a.isCancelled ? 'line-through' : undefined}>
                              #{a.recordId} {formatMoney(a.amount)}{a.isCancelled ? ' (iptal)' : ''}
                            </Anchor>
                          ))}
                        </Group>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </ScrollArea>
          </Tabs.Panel>

          <Tabs.Panel value="statement" pt="sm">
            <Group mb="xs" align="flex-end">
              <DatePickerInput type="range" size="xs" label="Tarih aralığı" w={240} clearable valueFormat="DD.MM.YYYY" locale="tr"
                value={range} onChange={([f, t]) => { if ((f && t) || (!f && !t)) setRange([f ? String(f).slice(0, 10) : null, t ? String(t).slice(0, 10) : null]); }} />
              <Select size="xs" label="İşlem türü" clearable w={200} value={lineType} onChange={setLineType}
                data={Object.entries(statementLineLabel).map(([value, label]) => ({ value, label }))} />
              <Text size="xs" c="dimmed">Bakiye: pozitif = üye derneğe borçlu, negatif = dernek üyeye borçlu.</Text>
            </Group>
            <ScrollArea>
              <Table striped fz="sm" withTableBorder miw={900}>
                <Table.Thead><Table.Tr><Table.Th>Tarih</Table.Th><Table.Th>İşlem</Table.Th><Table.Th>Hesap</Table.Th><Table.Th>Açıklama</Table.Th><Table.Th>Kayıt</Table.Th>
                  <Table.Th ta="right">Borç</Table.Th><Table.Th ta="right">Alacak</Table.Th><Table.Th ta="right">Bilgi</Table.Th><Table.Th ta="right">Bakiye</Table.Th></Table.Tr></Table.Thead>
                <Table.Tbody>
                  {data.statement.length === 0 && <Table.Tr><Table.Td colSpan={9}><Text size="sm" c="dimmed">Hareket yok.</Text></Table.Td></Table.Tr>}
                  {data.statement.map((l, idx) => (
                    <Table.Tr key={idx}>
                      <Table.Td>{formatDay(l.date)}</Table.Td><Table.Td>{statementLineLabel[l.lineType] ?? l.lineType}</Table.Td>
                      <Table.Td>{l.categoryName}</Table.Td><Table.Td>{l.description}</Table.Td>
                      <Table.Td>{l.recordId ? <Anchor size="xs" onClick={() => setRecordId(l.recordId!)}>İşlem #{l.recordId}</Anchor> : l.openItemId ? <Text size="xs">Kalem #{l.openItemId}</Text> : null}</Table.Td>
                      <Table.Td ta="right">{l.debit ? formatMoney(l.debit) : ''}</Table.Td>
                      <Table.Td ta="right">{l.credit ? formatMoney(l.credit) : ''}</Table.Td>
                      <Table.Td ta="right" c="dimmed">{l.info ? formatMoney(l.info) : ''}</Table.Td>
                      <Table.Td ta="right" fw={600} c={l.balance > 0 ? 'red' : l.balance < 0 ? 'orange' : undefined}>{formatMoney(l.balance)}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </ScrollArea>
          </Tabs.Panel>
        </Tabs>
      )}
      <Text size="xs" c="dimmed">Tüm hareketler <Anchor component={Link} size="xs" to="/finance-openitems">Borç / Alacak</Anchor> ve gelir/gider ekranlarında aynı kayıt numarasıyla görünür.</Text>

      <OpenItemFormModal opened={!!newItem} direction={newItem ?? 'receivable'} lookups={lookups} presetMemberId={memberId}
        onClose={() => setNewItem(null)} onSaved={() => load()} />
      <SettleModal opened={!!settle} direction={settle ?? 'receivable'} lookups={lookups} memberId={memberId}
        onClose={() => setSettle(null)} onSaved={() => load()} />
      <RecordFormModal opened={donation} recordType="income" lookups={lookups} presetMemberId={memberId}
        onClose={() => setDonation(false)} onSaved={() => load()} />
      <RecordDetailDrawer recordId={recordId} onClose={() => setRecordId(null)} onChanged={() => load()} onEdit={() => {}} onOpenRecord={setRecordId} />
    </Stack>
  );
}
