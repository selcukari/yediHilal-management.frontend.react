import { useEffect, useState } from 'react';
import {
  Container, Stack, Tabs, Paper, Table, Badge, Button, Group, Text, Modal, TextInput, Select, NumberInput, ActionIcon, Tooltip, LoadingOverlay, SimpleGrid,
} from '@mantine/core';
import { DateInput, DatePickerInput } from '@mantine/dates';
import { IconPlus, IconEdit, IconListDetails, IconFileSpreadsheet } from '@tabler/icons-react';
import { FinanceHeader } from '~/components/finance/FinanceHeader';
import { FinanceRecordsSection } from '~/components/finance/FinanceRecordsPage';
import { useFinanceLookups } from '~/components/finance/useFinanceLookups';
import { useFinanceFilter } from '~/components/finance/financeFilterStore';
import { exportFinanceExcel } from '~/components/finance/financeExcel';
import { useFinanceManagementService, apiErrorMessage, type FinanceAccount, type AccountStatement, type FinanceAccountType } from '~/services/financeManagementService';
import { balanceGroupColor, balanceGroupLabel, formatDay, formatMoney, movementKindLabel, recordTypeLabel, today } from '~/utils/financeFormat';
import { toast } from '~/utils/toastMessages';

export default function FinanceAccountsPage() {
  const lookups = useFinanceLookups();
  const service = useFinanceManagementService();
  const { to } = useFinanceFilter();
  const [tab, setTab] = useState<string | null>('accounts');
  const [accounts, setAccounts] = useState<FinanceAccount[]>([]);
  const [showInactive, setShowInactive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [editAccount, setEditAccount] = useState<FinanceAccount | null | 'new'>(null);
  const [statementFor, setStatementFor] = useState<FinanceAccount | null>(null);

  const load = async () => {
    setLoading(true);
    try { setAccounts(await service.getAccounts(showInactive, to)); } catch (e) { toast.error(apiErrorMessage(e)); } finally { setLoading(false); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [showInactive, to]);

  const [types, setTypes] = useState<FinanceAccountType[]>([]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { service.getAccountTypes(true).then(setTypes).catch(() => setTypes([])); }, []);
  // Türlere göre özet: kullanıcı yeni tür ekledikçe kartlar kendiliğinden oluşur
  const byType = Object.values(accounts.filter((a) => a.isActive).reduce<Record<number, { name: string; group: FinanceAccount['balanceGroup']; total: number; count: number }>>((acc, a) => {
    acc[a.accountTypeId] ??= { name: a.accountTypeName ?? '-', group: a.balanceGroup, total: 0, count: 0 };
    acc[a.accountTypeId].total += a.balance; acc[a.accountTypeId].count += 1; return acc;
  }, {}));

  return (
    <Container size="xl" py="sm">
      <Stack gap="md">
        <FinanceHeader title="Kasalar ve Transferler" subtitle={`Bakiyeler ${formatDay(to)} itibarıyla`} />
        <Tabs value={tab} onChange={setTab}>
          <Tabs.List>
            <Tabs.Tab value="accounts">Kasa ve banka hesapları</Tabs.Tab>
            <Tabs.Tab value="transfers">Kasalar arası transfer</Tabs.Tab>
          </Tabs.List>

          <Tabs.Panel value="accounts" pt="md">
            <Stack gap="md">
              <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }}>
                {byType.map((t) => (
                  <Paper key={t.name} withBorder p="md" radius="md">
                    <Group justify="space-between" gap={4}><Text size="xs" c="dimmed" fw={600} tt="uppercase">{t.name}</Text>
                      <Badge size="xs" variant="light" color={balanceGroupColor[t.group]}>{t.count} hesap</Badge></Group>
                    <Text size="xl" fw={700}>{formatMoney(t.total)}</Text>
                    <Text size="xs" c="dimmed">{balanceGroupLabel[t.group]}</Text>
                  </Paper>
                ))}
              </SimpleGrid>
              <Paper withBorder p="sm" radius="md" pos="relative">
                <LoadingOverlay visible={loading} />
                <Group justify="space-between" mb="sm">
                  <Select size="xs" w={180} data={[{ value: '0', label: 'Sadece aktif hesaplar' }, { value: '1', label: 'Pasifler dahil' }]}
                    value={showInactive ? '1' : '0'} onChange={(v) => setShowInactive(v === '1')} allowDeselect={false} />
                  <Button size="xs" leftSection={<IconPlus size={14} />} onClick={() => setEditAccount('new')}>Yeni hesap</Button>
                </Group>
                <Table striped highlightOnHover fz="sm">
                  <Table.Thead><Table.Tr>
                    <Table.Th>Hesap</Table.Th><Table.Th>Tür</Table.Th><Table.Th>Şube</Table.Th><Table.Th>Açılış</Table.Th>
                    <Table.Th ta="right">Açılış bakiyesi</Table.Th><Table.Th ta="right">Güncel bakiye</Table.Th><Table.Th>Durum</Table.Th><Table.Th />
                  </Table.Tr></Table.Thead>
                  <Table.Tbody>
                    {accounts.map((a) => (
                      <Table.Tr key={a.id} style={{ cursor: 'pointer' }} onClick={() => setStatementFor(a)}>
                        <Table.Td fw={500}>{a.name}{a.iban && <Text size="xs" c="dimmed">{a.iban}</Text>}</Table.Td>
                        <Table.Td><Badge variant="light" size="sm" color={balanceGroupColor[a.balanceGroup]}>{a.accountTypeName}</Badge></Table.Td>
                        <Table.Td>{lookups.branches.find((b) => b.value === String(a.branchId))?.label ?? 'Genel merkez'}</Table.Td>
                        <Table.Td>{formatDay(a.openingDate)}</Table.Td>
                        <Table.Td ta="right">{formatMoney(a.openingBalance)}</Table.Td>
                        <Table.Td ta="right" fw={700} c={a.balance < 0 ? 'red' : undefined}>{formatMoney(a.balance)}</Table.Td>
                        <Table.Td>{a.isActive ? <Badge size="sm" color="green" variant="dot">Aktif</Badge> : <Badge size="sm" color="gray" variant="dot">Pasif</Badge>}</Table.Td>
                        <Table.Td onClick={(e) => e.stopPropagation()}>
                          <Group gap={4} wrap="nowrap">
                            <Tooltip label="Ekstre"><ActionIcon variant="subtle" onClick={() => setStatementFor(a)}><IconListDetails size={16} /></ActionIcon></Tooltip>
                            <Tooltip label="Düzenle"><ActionIcon variant="subtle" onClick={() => setEditAccount(a)}><IconEdit size={16} /></ActionIcon></Tooltip>
                          </Group>
                        </Table.Td>
                      </Table.Tr>
                    ))}
                    {accounts.length === 0 && !loading && <Table.Tr><Table.Td colSpan={8}><Text ta="center" c="dimmed" py="md">Henüz hesap yok.</Text></Table.Td></Table.Tr>}
                  </Table.Tbody>
                </Table>
              </Paper>
            </Stack>
          </Tabs.Panel>

          <Tabs.Panel value="transfers" pt="md">
            <FinanceRecordsSection recordType="transfer" lookups={lookups} embedded onDataChanged={load} />
          </Tabs.Panel>
        </Tabs>
      </Stack>

      <AccountFormModal account={editAccount === 'new' ? null : editAccount} opened={editAccount !== null} branches={lookups.branches} types={types}
        onClose={() => setEditAccount(null)} onSaved={() => { load(); lookups.reload(); }} />
      <StatementModal account={statementFor} onClose={() => setStatementFor(null)} />
    </Container>
  );
}

function AccountFormModal({ opened, account, onClose, onSaved, branches, types }: {
  opened: boolean; account: FinanceAccount | null; onClose: () => void; onSaved: () => void; branches: { value: string; label: string }[]; types: FinanceAccountType[];
}) {
  const service = useFinanceManagementService();
  const empty = { name: '', accountTypeId: 0, branchId: null as number | null, currency: 'TRY', iban: '', openingDate: `${new Date().getFullYear()}-01-01`, openingBalance: 0, isActive: true };
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!opened) return;
    setForm(account ? { name: account.name, accountTypeId: account.accountTypeId, branchId: account.branchId ?? null, currency: account.currency, iban: account.iban ?? '',
      openingDate: account.openingDate.slice(0, 10), openingBalance: account.openingBalance, isActive: account.isActive } : empty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, account?.id]);

  const save = async () => {
    setSaving(true);
    try {
      await service.saveAccount(form as any, account?.id);
      toast.success('Hesap kaydedildi.'); onSaved(); onClose();
    } catch (e) { toast.error(apiErrorMessage(e)); } finally { setSaving(false); }
  };

  return (
    <Modal opened={opened} onClose={onClose} title={account ? 'Hesabı düzenle' : 'Yeni kasa / banka hesabı'} centered>
      <Stack gap="sm">
        <TextInput label="Hesap adı" required placeholder="ör. Zekât Banka Hesabı" value={form.name} onChange={(e) => setForm({ ...form, name: e.currentTarget.value })} />
        <Group grow>
          <Select label="Kasa / hesap türü" required allowDeselect={false} searchable
            description="Türleri Finans Ayarları'ndan ekleyebilirsiniz"
            data={types.filter((t) => t.isActive || t.id === form.accountTypeId).map((t) => ({ value: String(t.id), label: t.name + (t.isActive ? '' : ' (pasif)') }))}
            value={form.accountTypeId ? String(form.accountTypeId) : null} onChange={(v) => setForm({ ...form, accountTypeId: Number(v) || 0 })} />
          <Select label="Şube" clearable placeholder="Genel merkez" data={branches} value={form.branchId ? String(form.branchId) : null}
            onChange={(v) => setForm({ ...form, branchId: v ? Number(v) : null })} />
        </Group>
        <TextInput label="IBAN" value={form.iban} onChange={(e) => setForm({ ...form, iban: e.currentTarget.value })} />
        <Group grow>
          <DateInput label="Açılış tarihi" required valueFormat="DD.MM.YYYY" locale="tr" value={form.openingDate}
            onChange={(v) => setForm({ ...form, openingDate: v ? String(v).slice(0, 10) : today() })} />
          <NumberInput label="Açılış bakiyesi (₺)" decimalScale={2} thousandSeparator="." decimalSeparator="," hideControls
            value={form.openingBalance} onChange={(v) => setForm({ ...form, openingBalance: Number(v) || 0 })} />
        </Group>
        <Text size="xs" c="dimmed">Açılış bakiyesi, açılış tarihinden önceki tüm hareketleri kapsar. Bu tarihten önceye işlem girilemez.</Text>
        <Group grow>
          <TextInput label="Para birimi" value={form.currency} disabled description="İlk sürümde TRY" />
          {account && <Select label="Durum" allowDeselect={false} data={[{ value: '1', label: 'Aktif' }, { value: '0', label: 'Pasif' }]}
            value={form.isActive ? '1' : '0'} onChange={(v) => setForm({ ...form, isActive: v === '1' })} />}
        </Group>
        <Group justify="flex-end"><Button variant="default" onClick={onClose}>Vazgeç</Button><Button loading={saving} onClick={save}>Kaydet</Button></Group>
      </Stack>
    </Modal>
  );
}

function StatementModal({ account, onClose }: { account: FinanceAccount | null; onClose: () => void }) {
  const service = useFinanceManagementService();
  const filter = useFinanceFilter();
  const [range, setRange] = useState<[string, string]>([filter.from, filter.to]);
  const [data, setData] = useState<AccountStatement | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => { if (account) setRange([filter.from, filter.to]); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [account?.id]);
  useEffect(() => {
    if (!account) { setData(null); return; }
    setLoading(true);
    service.getStatement(account.id, range[0], range[1]).then(setData).catch((e) => toast.error(apiErrorMessage(e))).finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.id, range[0], range[1]]);

  const exportExcel = () => {
    if (!data) return;
    exportFinanceExcel(data.lines, [
      { header: 'Tarih', type: 'date', value: (l) => l.date },
      { header: 'İşlem', value: (l) => (l.recordType === 'opening' ? 'Açılış' : `${recordTypeLabel[l.recordType as 'income'] ?? l.recordType} #${l.recordId}`) },
      { header: 'Hareket', value: (l) => movementKindLabel[l.movementKind] ?? l.movementKind },
      { header: 'Belge no', value: (l) => l.documentNo },
      { header: 'Kategori', value: (l) => l.categoryName },
      { header: 'Cari', value: (l) => l.partyName },
      { header: 'Açıklama', value: (l) => l.description, width: 40 },
      { header: 'Giriş', type: 'money', value: (l) => l.amountIn },
      { header: 'Çıkış', type: 'money', value: (l) => l.amountOut },
      { header: 'Bakiye', type: 'money', value: (l) => l.runningBalance },
    ], `ekstre-${data.account.name}`, [
      { label: 'Dönem başı bakiye', value: data.openingBalance }, { label: 'Toplam giriş', value: data.totalIn },
      { label: 'Toplam çıkış', value: data.totalOut }, { label: 'Dönem sonu bakiye', value: data.closingBalance },
    ]);
  };

  return (
    <Modal opened={!!account} onClose={onClose} size="90%" title={<Text fw={600}>{account?.name} · Hesap ekstresi</Text>}>
      <Stack gap="sm" pos="relative">
        <LoadingOverlay visible={loading} />
        <Group justify="space-between" align="flex-end">
          <DatePickerInput type="range" label="Tarih aralığı" w={260} valueFormat="DD.MM.YYYY" locale="tr" value={range}
            onChange={([f, t]) => { if (f && t) setRange([String(f).slice(0, 10), String(t).slice(0, 10)]); }} />
          <Button size="xs" variant="default" leftSection={<IconFileSpreadsheet size={14} />} onClick={exportExcel} disabled={!data}>Excel'e aktar</Button>
        </Group>
        {data && <>
          <SimpleGrid cols={4}>
            <div><Text size="xs" c="dimmed">Dönem başı</Text><Text fw={600}>{formatMoney(data.openingBalance)}</Text></div>
            <div><Text size="xs" c="dimmed">Girişler</Text><Text fw={600} c="teal">{formatMoney(data.totalIn)}</Text></div>
            <div><Text size="xs" c="dimmed">Çıkışlar</Text><Text fw={600} c="red">{formatMoney(data.totalOut)}</Text></div>
            <div><Text size="xs" c="dimmed">Dönem sonu</Text><Text fw={700}>{formatMoney(data.closingBalance)}</Text></div>
          </SimpleGrid>
          <Table.ScrollContainer minWidth={800} maxHeight={520}>
            <Table striped stickyHeader fz="sm">
              <Table.Thead><Table.Tr>
                <Table.Th>Tarih</Table.Th><Table.Th>İşlem</Table.Th><Table.Th>Hareket</Table.Th><Table.Th>Kategori / cari</Table.Th><Table.Th>Açıklama</Table.Th>
                <Table.Th ta="right">Giriş</Table.Th><Table.Th ta="right">Çıkış</Table.Th><Table.Th ta="right">Bakiye</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {data.lines.map((l, i) => (
                  <Table.Tr key={`${l.movementId}-${i}`}>
                    <Table.Td>{formatDay(l.date)}</Table.Td>
                    <Table.Td>{l.recordType === 'opening' ? 'Açılış' : `${recordTypeLabel[l.recordType as 'income'] ?? l.recordType} #${l.recordId}`}</Table.Td>
                    <Table.Td>{movementKindLabel[l.movementKind] ?? l.movementKind}</Table.Td>
                    <Table.Td>{[l.categoryName, l.partyName].filter(Boolean).join(' · ') || '-'}</Table.Td>
                    <Table.Td><Text size="sm" lineClamp={1} maw={280}>{l.description || '-'}</Text></Table.Td>
                    <Table.Td ta="right" c="teal">{l.amountIn ? formatMoney(l.amountIn) : ''}</Table.Td>
                    <Table.Td ta="right" c="red">{l.amountOut ? formatMoney(l.amountOut) : ''}</Table.Td>
                    <Table.Td ta="right" fw={600}>{formatMoney(l.runningBalance)}</Table.Td>
                  </Table.Tr>
                ))}
                {data.lines.length === 0 && <Table.Tr><Table.Td colSpan={8}><Text ta="center" c="dimmed" py="md">Bu aralıkta hareket yok.</Text></Table.Td></Table.Tr>}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        </>}
      </Stack>
    </Modal>
  );
}
