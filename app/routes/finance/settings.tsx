import { useEffect, useState } from 'react';
import { Container, Stack, Tabs, Paper, Table, Badge, Button, Group, Text, Modal, TextInput, Select, NumberInput, ActionIcon, Tooltip, Textarea, SegmentedControl } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { IconPlus, IconEdit, IconLock, IconLockOpen, IconSearch, IconTrash } from '@tabler/icons-react';
import { FinanceHeader } from '~/components/finance/FinanceHeader';
import { PartyFormModal } from '~/components/finance/PartyQuickAdd';
import {
  useFinanceManagementService, apiErrorMessage, type FinanceCategory, type FinanceParty, type FinancePeriod, type FinanceAccountType,
} from '~/services/financeManagementService';
import { formatDay, partyRoleOptions, balanceGroupColor, balanceGroupLabel, balanceGroupOptions } from '~/utils/financeFormat';
import { toast } from '~/utils/toastMessages';

export default function FinanceSettingsPage() {
  const [tab, setTab] = useState<string | null>('categories');
  return (
    <Container size="xl" py="sm">
      <Stack gap="md">
        <FinanceHeader title="Finans Ayarları" subtitle="Hesap kategorileri, kasa/hesap türleri, cari kartlar ve mali dönemler" />
        <Tabs value={tab} onChange={setTab} keepMounted={false}>
          <Tabs.List>
            <Tabs.Tab value="categories">Hesap kategorileri</Tabs.Tab>
            <Tabs.Tab value="accountTypes">Kasa / hesap türleri</Tabs.Tab>
            <Tabs.Tab value="parties">Cari kartlar</Tabs.Tab>
            <Tabs.Tab value="periods">Mali dönemler</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="categories" pt="md"><CategoriesTab /></Tabs.Panel>
          <Tabs.Panel value="accountTypes" pt="md"><AccountTypesTab /></Tabs.Panel>
          <Tabs.Panel value="parties" pt="md"><PartiesTab /></Tabs.Panel>
          <Tabs.Panel value="periods" pt="md"><PeriodsTab /></Tabs.Panel>
        </Tabs>
      </Stack>
    </Container>
  );
}

// ---------------------------------------------------------------- Kategoriler
function CategoriesTab() {
  const service = useFinanceManagementService();
  const [kind, setKind] = useState<'income' | 'expense'>('income');
  const [list, setList] = useState<FinanceCategory[]>([]);
  const [edit, setEdit] = useState<FinanceCategory | 'new' | null>(null);
  const [del, setDel] = useState<FinanceCategory | null>(null);
  const load = () => service.getCategories(undefined, true).then(setList).catch((e) => toast.error(apiErrorMessage(e)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, []);
  const rows = list.filter((c) => c.kind === kind);

  return (
    <Paper withBorder p="sm" radius="md">
      <Group justify="space-between" mb="sm">
        <SegmentedControl value={kind} onChange={(v) => setKind(v as any)} data={[{ value: 'income', label: 'Gelir kategorileri' }, { value: 'expense', label: 'Gider kategorileri' }]} />
        <Button size="xs" leftSection={<IconPlus size={14} />} onClick={() => setEdit('new')}>Yeni kategori</Button>
      </Group>
      <Table striped highlightOnHover fz="sm">
        <Table.Thead><Table.Tr><Table.Th>Ad</Table.Th><Table.Th>Üst kategori</Table.Th><Table.Th>Sıra</Table.Th><Table.Th>Kullanım</Table.Th><Table.Th>Durum</Table.Th><Table.Th /></Table.Tr></Table.Thead>
        <Table.Tbody>
          {rows.map((c) => (
            <Table.Tr key={c.id}>
              <Table.Td fw={500}>{c.name}</Table.Td><Table.Td>{c.parentName ?? '-'}</Table.Td><Table.Td>{c.sortOrder}</Table.Td>
              <Table.Td>{c.recordCount ? `${c.recordCount} kayıt` : '-'}</Table.Td>
              <Table.Td>{c.isActive ? <Badge size="sm" variant="dot" color="green">Aktif</Badge> : <Badge size="sm" variant="dot" color="gray">Pasif</Badge>}</Table.Td>
              <Table.Td>
                <Group gap={4} wrap="nowrap">
                  <ActionIcon variant="subtle" onClick={() => setEdit(c)}><IconEdit size={16} /></ActionIcon>
                  <Tooltip label={c.recordCount ? 'Kayıtlarda kullanılıyor; silmek yerine pasife alın' : 'Sil'}>
                    <ActionIcon variant="subtle" color="red" disabled={!!c.recordCount} onClick={() => setDel(c)}><IconTrash size={16} /></ActionIcon>
                  </Tooltip>
                </Group>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <Text size="xs" c="dimmed" mt="xs">Kullanılmış kategoriler silinmez; pasife alındığında yeni kayıtlarda görünmez, eski kayıtlarda adıyla görünmeye devam eder.</Text>
      <CategoryModal opened={edit !== null} category={edit === 'new' ? null : edit} kind={kind} all={list} onClose={() => setEdit(null)} onSaved={load} />
      <ConfirmDelete opened={!!del} name={del?.name} onClose={() => setDel(null)}
        onConfirm={async () => { if (!del) return; try { await service.deleteCategory(del.id); toast.success('Kategori silindi.'); load(); } catch (e) { toast.error(apiErrorMessage(e)); } setDel(null); }} />
    </Paper>
  );
}

function CategoryModal({ opened, category, kind, all, onClose, onSaved }: {
  opened: boolean; category: FinanceCategory | null; kind: 'income' | 'expense'; all: FinanceCategory[]; onClose: () => void; onSaved: () => void;
}) {
  const service = useFinanceManagementService();
  const [form, setForm] = useState({ name: '', kind, parentId: null as number | null, sortOrder: 0, isActive: true });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (opened) setForm(category ? { name: category.name, kind: category.kind, parentId: category.parentId ?? null, sortOrder: category.sortOrder, isActive: category.isActive }
      : { name: '', kind, parentId: null, sortOrder: 0, isActive: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, category?.id]);
  const parents = all.filter((c) => c.kind === form.kind && c.id !== category?.id && !c.parentId).map((c) => ({ value: String(c.id), label: c.name }));
  const save = async () => {
    setSaving(true);
    try { await service.saveCategory(form, category?.id); toast.success('Kategori kaydedildi.'); onSaved(); onClose(); }
    catch (e) { toast.error(apiErrorMessage(e)); } finally { setSaving(false); }
  };
  return (
    <Modal opened={opened} onClose={onClose} title={category ? 'Kategoriyi düzenle' : 'Yeni kategori'} centered>
      <Stack gap="sm">
        <TextInput label="Ad" required value={form.name} onChange={(e) => setForm({ ...form, name: e.currentTarget.value })} />
        <Group grow>
          <Select label="Tür" allowDeselect={false} data={[{ value: 'income', label: 'Gelir' }, { value: 'expense', label: 'Gider' }]} value={form.kind}
            onChange={(v) => setForm({ ...form, kind: (v as any) ?? 'income', parentId: null })} />
          <Select label="Üst kategori" clearable data={parents} value={form.parentId ? String(form.parentId) : null}
            onChange={(v) => setForm({ ...form, parentId: v ? Number(v) : null })} />
        </Group>
        <Group grow>
          <NumberInput label="Sıra" value={form.sortOrder} onChange={(v) => setForm({ ...form, sortOrder: Number(v) || 0 })} />
          <Select label="Durum" allowDeselect={false} data={[{ value: '1', label: 'Aktif' }, { value: '0', label: 'Pasif' }]} value={form.isActive ? '1' : '0'}
            onChange={(v) => setForm({ ...form, isActive: v === '1' })} />
        </Group>
        <Group justify="flex-end"><Button variant="default" onClick={onClose}>Vazgeç</Button><Button loading={saving} onClick={save}>Kaydet</Button></Group>
      </Stack>
    </Modal>
  );
}

function ConfirmDelete({ opened, name, onClose, onConfirm }: { opened: boolean; name?: string; onClose: () => void; onConfirm: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal opened={opened} onClose={onClose} title="Silme onayı" centered>
      <Stack gap="sm">
        <Text size="sm"><b>{name}</b> kalıcı olarak silinecek. Emin misiniz?</Text>
        <Group justify="flex-end"><Button variant="default" onClick={onClose}>Vazgeç</Button>
          <Button color="red" loading={busy} onClick={async () => { setBusy(true); await onConfirm(); setBusy(false); }}>Sil</Button></Group>
      </Stack>
    </Modal>
  );
}

// ---------------------------------------------------------------- Kasa / hesap türleri
function AccountTypesTab() {
  const service = useFinanceManagementService();
  const [list, setList] = useState<FinanceAccountType[]>([]);
  const [edit, setEdit] = useState<FinanceAccountType | 'new' | null>(null);
  const [del, setDel] = useState<FinanceAccountType | null>(null);
  const load = () => service.getAccountTypes(true).then(setList).catch((e) => toast.error(apiErrorMessage(e)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, []);

  return (
    <Paper withBorder p="sm" radius="md">
      <Group justify="space-between" mb="sm">
        <Text size="sm" c="dimmed">Banka hesabı, nakit, kasa, resmi hesap gibi türleri siz belirleyin. Her türün bakiyesi genel bakışta seçtiğiniz gruba eklenir.</Text>
        <Button size="xs" leftSection={<IconPlus size={14} />} onClick={() => setEdit('new')}>Yeni tür</Button>
      </Group>
      <Table striped highlightOnHover fz="sm">
        <Table.Thead><Table.Tr><Table.Th>Ad</Table.Th><Table.Th>Bakiye grubu</Table.Th><Table.Th>Sıra</Table.Th><Table.Th>Hesap sayısı</Table.Th><Table.Th>Durum</Table.Th><Table.Th /></Table.Tr></Table.Thead>
        <Table.Tbody>
          {list.map((t) => (
            <Table.Tr key={t.id}>
              <Table.Td fw={500}>{t.name}</Table.Td>
              <Table.Td><Badge size="sm" variant="light" color={balanceGroupColor[t.balanceGroup]}>{balanceGroupLabel[t.balanceGroup]}</Badge></Table.Td>
              <Table.Td>{t.sortOrder}</Table.Td><Table.Td>{t.accountCount || '-'}</Table.Td>
              <Table.Td>{t.isActive ? <Badge size="sm" variant="dot" color="green">Aktif</Badge> : <Badge size="sm" variant="dot" color="gray">Pasif</Badge>}</Table.Td>
              <Table.Td>
                <Group gap={4} wrap="nowrap">
                  <ActionIcon variant="subtle" onClick={() => setEdit(t)}><IconEdit size={16} /></ActionIcon>
                  <Tooltip label={t.accountCount ? 'Bu türde hesaplar var; silmek yerine pasife alın' : 'Sil'}>
                    <ActionIcon variant="subtle" color="red" disabled={!!t.accountCount} onClick={() => setDel(t)}><IconTrash size={16} /></ActionIcon>
                  </Tooltip>
                </Group>
              </Table.Td>
            </Table.Tr>
          ))}
          {list.length === 0 && <Table.Tr><Table.Td colSpan={6}><Text ta="center" c="dimmed" py="md">Henüz tür yok.</Text></Table.Td></Table.Tr>}
        </Table.Tbody>
      </Table>
      <Text size="xs" c="dimmed" mt="xs">Kullanılabilir: nakit ve banka gibi hemen harcanabilen. Bekleyen: POS ve çek gibi henüz hesaba geçmemiş. Ayrı izlenen: toplam kullanılabilir bakiyeye katılmayan hesaplar.</Text>
      <AccountTypeModal opened={edit !== null} type={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={load} />
      <ConfirmDelete opened={!!del} name={del?.name} onClose={() => setDel(null)}
        onConfirm={async () => { if (!del) return; try { await service.deleteAccountType(del.id); toast.success('Tür silindi.'); load(); } catch (e) { toast.error(apiErrorMessage(e)); } setDel(null); }} />
    </Paper>
  );
}

function AccountTypeModal({ opened, type, onClose, onSaved }: { opened: boolean; type: FinanceAccountType | null; onClose: () => void; onSaved: () => void }) {
  const service = useFinanceManagementService();
  const [form, setForm] = useState({ name: '', balanceGroup: 'available' as FinanceAccountType['balanceGroup'], sortOrder: 0, isActive: true });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (opened) setForm(type ? { name: type.name, balanceGroup: type.balanceGroup, sortOrder: type.sortOrder, isActive: type.isActive } : { name: '', balanceGroup: 'available', sortOrder: 0, isActive: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, type?.id]);
  const save = async () => {
    setSaving(true);
    try { await service.saveAccountType(form, type?.id); toast.success('Tür kaydedildi.'); onSaved(); onClose(); }
    catch (e) { toast.error(apiErrorMessage(e)); } finally { setSaving(false); }
  };
  return (
    <Modal opened={opened} onClose={onClose} title={type ? 'Türü düzenle' : 'Yeni kasa / hesap türü'} centered>
      <Stack gap="sm">
        <TextInput label="Ad" required placeholder="ör. Banka Hesabı, Nakit, Kasa, Resmi Hesap" value={form.name} onChange={(e) => setForm({ ...form, name: e.currentTarget.value })} />
        <Select label="Bakiye grubu" allowDeselect={false} data={balanceGroupOptions} value={form.balanceGroup}
          onChange={(v) => setForm({ ...form, balanceGroup: (v as any) ?? 'available' })} />
        <Group grow>
          <NumberInput label="Sıra" value={form.sortOrder} onChange={(v) => setForm({ ...form, sortOrder: Number(v) || 0 })} />
          <Select label="Durum" allowDeselect={false} data={[{ value: '1', label: 'Aktif' }, { value: '0', label: 'Pasif' }]} value={form.isActive ? '1' : '0'}
            onChange={(v) => setForm({ ...form, isActive: v === '1' })} />
        </Group>
        <Group justify="flex-end"><Button variant="default" onClick={onClose}>Vazgeç</Button><Button loading={saving} onClick={save}>Kaydet</Button></Group>
      </Stack>
    </Modal>
  );
}

// ---------------------------------------------------------------- Cari kartlar
function PartiesTab() {
  const service = useFinanceManagementService();
  const [list, setList] = useState<FinanceParty[]>([]);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<string | null>(null);
  const [edit, setEdit] = useState<FinanceParty | 'new' | null>(null);
  const load = () => service.getParties(search.trim() || undefined, role ?? undefined, true).then(setList).catch((e) => toast.error(apiErrorMessage(e)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); }, [search, role]);
  const roleLabel = (r: string) => partyRoleOptions.find((o) => o.value === r)?.label ?? r;

  return (
    <Paper withBorder p="sm" radius="md">
      <Group justify="space-between" mb="sm">
        <Group gap="sm">
          <TextInput placeholder="Ad, telefon, e-posta, vergi no" leftSection={<IconSearch size={16} />} w={260} value={search} onChange={(e) => setSearch(e.currentTarget.value)} />
          <Select placeholder="Rol" clearable w={150} data={partyRoleOptions} value={role} onChange={setRole} />
        </Group>
        <Button size="xs" leftSection={<IconPlus size={14} />} onClick={() => setEdit('new')}>Yeni cari kart</Button>
      </Group>
      <Table striped highlightOnHover fz="sm">
        <Table.Thead><Table.Tr><Table.Th>Ad / unvan</Table.Th><Table.Th>Tür</Table.Th><Table.Th>Roller</Table.Th><Table.Th>Telefon</Table.Th><Table.Th>E-posta</Table.Th><Table.Th>Durum</Table.Th><Table.Th /></Table.Tr></Table.Thead>
        <Table.Tbody>
          {list.map((p) => (
            <Table.Tr key={p.id}>
              <Table.Td fw={500}>{p.name}{p.memberId ? <Text size="xs" c="dimmed">Üye #{p.memberId}</Text> : null}</Table.Td>
              <Table.Td>{p.partyType === 'company' ? 'Kurum' : 'Kişi'}</Table.Td>
              <Table.Td><Group gap={4}>{(p.roles ?? '').split(',').filter(Boolean).map((r) => <Badge key={r} size="xs" variant="light">{roleLabel(r)}</Badge>)}</Group></Table.Td>
              <Table.Td>{p.phone || '-'}</Table.Td><Table.Td>{p.email || '-'}</Table.Td>
              <Table.Td>{p.isActive ? <Badge size="sm" variant="dot" color="green">Aktif</Badge> : <Badge size="sm" variant="dot" color="gray">Pasif</Badge>}</Table.Td>
              <Table.Td><ActionIcon variant="subtle" onClick={() => setEdit(p)}><IconEdit size={16} /></ActionIcon></Table.Td>
            </Table.Tr>
          ))}
          {list.length === 0 && <Table.Tr><Table.Td colSpan={7}><Text ta="center" c="dimmed" py="md">Kayıt yok.</Text></Table.Td></Table.Tr>}
        </Table.Tbody>
      </Table>
      <Text size="xs" c="dimmed" mt="xs">Bir kişi aynı kartta birden fazla rol taşıyabilir (ör. üye + bağışçı + referans). En fazla 500 sonuç gösterilir; aramayla daraltın.</Text>
      <PartyFormModal opened={edit !== null} party={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={load} />
    </Paper>
  );
}

// ---------------------------------------------------------------- Mali dönemler
function PeriodsTab() {
  const service = useFinanceManagementService();
  const [list, setList] = useState<FinancePeriod[]>([]);
  const [edit, setEdit] = useState<FinancePeriod | 'new' | null>(null);
  const [reopen, setReopen] = useState<FinancePeriod | null>(null);
  const [closeP, setCloseP] = useState<FinancePeriod | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => service.getPeriods().then(setList).catch((e) => toast.error(apiErrorMessage(e)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, []);

  const run = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    try { await fn(); toast.success(msg); load(); setReopen(null); setCloseP(null); } catch (e) { toast.error(apiErrorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <Paper withBorder p="sm" radius="md">
      <Group justify="space-between" mb="sm">
        <Text size="sm" c="dimmed">İşlem yılları kapatılabilir. Rapor dönemleri (ör. 01.10.2025–31.07.2026) sadece filtre içindir.</Text>
        <Button size="xs" leftSection={<IconPlus size={14} />} onClick={() => setEdit('new')}>Yeni dönem</Button>
      </Group>
      <Table striped fz="sm">
        <Table.Thead><Table.Tr><Table.Th>Ad</Table.Th><Table.Th>Tür</Table.Th><Table.Th>Başlangıç</Table.Th><Table.Th>Bitiş</Table.Th><Table.Th>Durum</Table.Th><Table.Th /></Table.Tr></Table.Thead>
        <Table.Tbody>
          {list.map((p) => (
            <Table.Tr key={p.id}>
              <Table.Td fw={500}>{p.name}</Table.Td>
              <Table.Td>{p.periodType === 'fiscalYear' ? 'İşlem yılı' : 'Rapor dönemi'}</Table.Td>
              <Table.Td>{formatDay(p.startDate)}</Table.Td><Table.Td>{formatDay(p.endDate)}</Table.Td>
              <Table.Td>{p.periodType === 'fiscalYear' ? (p.isClosed ? <Badge color="red" variant="light">Kapalı</Badge> : <Badge color="green" variant="light">Açık</Badge>) : '-'}</Table.Td>
              <Table.Td>
                <Group gap={4} wrap="nowrap">
                  {!p.isClosed && <Tooltip label="Düzenle"><ActionIcon variant="subtle" onClick={() => setEdit(p)}><IconEdit size={16} /></ActionIcon></Tooltip>}
                  {p.periodType === 'fiscalYear' && !p.isClosed && <Tooltip label="Dönemi kapat"><ActionIcon variant="subtle" color="red" onClick={() => setCloseP(p)}><IconLock size={16} /></ActionIcon></Tooltip>}
                  {p.periodType === 'fiscalYear' && p.isClosed && <Tooltip label="Dönemi yeniden aç"><ActionIcon variant="subtle" color="orange" onClick={() => { setReason(''); setReopen(p); }}><IconLockOpen size={16} /></ActionIcon></Tooltip>}
                </Group>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>

      <PeriodModal opened={edit !== null} period={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={load} />

      <Modal opened={!!closeP} onClose={() => setCloseP(null)} title="Dönemi kapat" centered>
        <Stack gap="sm">
          <Text size="sm"><b>{closeP?.name}</b> kapatılınca bu tarihlerde yeni kesin kayıt, iptal ve düzeltme yapılamaz. Dönemde taslak varsa önce kesinleştirin veya silin.</Text>
          <Group justify="flex-end"><Button variant="default" onClick={() => setCloseP(null)}>Vazgeç</Button>
            <Button color="red" loading={busy} onClick={() => closeP && run(() => service.closePeriod(closeP.id), 'Dönem kapatıldı.')}>Kapat</Button></Group>
        </Stack>
      </Modal>
      <Modal opened={!!reopen} onClose={() => setReopen(null)} title="Dönemi yeniden aç" centered>
        <Stack gap="sm">
          <Textarea label="Gerekçe" required value={reason} onChange={(e) => setReason(e.currentTarget.value)} />
          <Group justify="flex-end"><Button variant="default" onClick={() => setReopen(null)}>Vazgeç</Button>
            <Button color="orange" disabled={!reason.trim()} loading={busy} onClick={() => reopen && run(() => service.reopenPeriod(reopen.id, reason.trim()), 'Dönem açıldı.')}>Aç</Button></Group>
        </Stack>
      </Modal>
    </Paper>
  );
}

function PeriodModal({ opened, period, onClose, onSaved }: { opened: boolean; period: FinancePeriod | null; onClose: () => void; onSaved: () => void }) {
  const service = useFinanceManagementService();
  const y = new Date().getFullYear();
  const [form, setForm] = useState({ name: '', periodType: 'fiscalYear' as 'fiscalYear' | 'report', startDate: `${y}-01-01`, endDate: `${y}-12-31` });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (opened) setForm(period ? { name: period.name, periodType: period.periodType, startDate: period.startDate.slice(0, 10), endDate: period.endDate.slice(0, 10) }
      : { name: `${y} İşlem Yılı`, periodType: 'fiscalYear', startDate: `${y}-01-01`, endDate: `${y}-12-31` });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, period?.id]);
  const save = async () => {
    setSaving(true);
    try { await service.savePeriod(form, period?.id); toast.success('Dönem kaydedildi.'); onSaved(); onClose(); }
    catch (e) { toast.error(apiErrorMessage(e)); } finally { setSaving(false); }
  };
  return (
    <Modal opened={opened} onClose={onClose} title={period ? 'Dönemi düzenle' : 'Yeni dönem'} centered>
      <Stack gap="sm">
        <TextInput label="Ad" required value={form.name} onChange={(e) => setForm({ ...form, name: e.currentTarget.value })} />
        <Select label="Tür" allowDeselect={false} data={[{ value: 'fiscalYear', label: 'İşlem yılı (kapatılabilir)' }, { value: 'report', label: 'Rapor dönemi' }]}
          value={form.periodType} onChange={(v) => setForm({ ...form, periodType: (v as any) ?? 'fiscalYear' })} />
        <Group grow>
          <DateInput label="Başlangıç" valueFormat="DD.MM.YYYY" locale="tr" value={form.startDate} onChange={(v) => v && setForm({ ...form, startDate: String(v).slice(0, 10) })} />
          <DateInput label="Bitiş" valueFormat="DD.MM.YYYY" locale="tr" value={form.endDate} onChange={(v) => v && setForm({ ...form, endDate: String(v).slice(0, 10) })} />
        </Group>
        <Group justify="flex-end"><Button variant="default" onClick={onClose}>Vazgeç</Button><Button loading={saving} onClick={save}>Kaydet</Button></Group>
      </Stack>
    </Modal>
  );
}
