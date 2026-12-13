import { useEffect, useMemo, useState } from 'react';
import {
  Container, Stack, Paper, Group, TextInput, Select, Button, Table, Badge, Text, ActionIcon, Tooltip, Modal, Switch, Alert,
  LoadingOverlay, SimpleGrid, FileButton, SegmentedControl, ScrollArea, Checkbox, Menu,
} from '@mantine/core';
import { DateInput } from '@mantine/dates';
import {
  IconChevronRight, IconChevronDown, IconSearch, IconPlus, IconEdit, IconTrash, IconFileSpreadsheet, IconUpload,
  IconArrowsMaximize, IconArrowsMinimize, IconInfoCircle, IconDots,
} from '@tabler/icons-react';
import { parseLedgerSheet } from '~/components/finance/ledgerImport';
import { FinanceHeader } from '~/components/finance/FinanceHeader';
import { useFinanceFilter } from '~/components/finance/financeFilterStore';
import {
  useFinanceManagementService, apiErrorMessage, type LedgerAccount, type SaveLedgerRequest, type LedgerImportRow,
  type LedgerImportResult, type FinanceAccountType, type LedgerKind,
} from '~/services/financeManagementService';
import {
  formatMoney, ledgerKindLabel, ledgerKindColor, natureLabel, reportEffectLabel, codeSortKey, today,
} from '~/utils/financeFormat';
import { exportFinanceExcel } from '~/components/finance/financeExcel';
import { toast } from '~/utils/toastMessages';

type Filters = { kind: string | null; nature: string | null; status: string | null; dues: string | null };

/**
 * Hesap Planı: hiyerarşik, açılır-kapanır tablo.
 * Grup toplamları alt detay hesapların hareketlerinden hesaplanır. Detay gelir/gider hesapları
 * gelir/gider formlarında, detay Kasa/Banka hesapları kasa seçicisinde görünür.
 */
export default function FinanceLedgerPage() {
  const service = useFinanceManagementService();
  const { from, to } = useFinanceFilter();
  const [rows, setRows] = useState<LedgerAccount[]>([]);
  const [types, setTypes] = useState<FinanceAccountType[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<Filters>({ kind: null, nature: null, status: null, dues: null });
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [form, setForm] = useState<{ editing?: LedgerAccount; parent?: LedgerAccount } | null>(null);
  const [deleting, setDeleting] = useState<LedgerAccount | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [l, t] = await Promise.all([service.getLedger(from, to), service.getAccountTypes(false)]);
      setRows(l ?? []); setTypes(t ?? []);
    } catch (e) { toast.error(apiErrorMessage(e)); } finally { setLoading(false); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [from, to]);

  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const children = useMemo(() => {
    const m = new Map<number | null, LedgerAccount[]>();
    rows.forEach((r) => { const k = r.parentId ?? null; m.set(k, [...(m.get(k) ?? []), r]); });
    m.forEach((list) => list.sort((a, b) => codeSortKey(a.code).localeCompare(codeSortKey(b.code))));
    return m;
  }, [rows]);

  // Arama ve filtre: eşleşen hesap + tüm üst hesapları görünür; üstleri otomatik açılır.
  const filtering = !!search.trim() || Object.values(filters).some(Boolean);
  const visibleIds = useMemo(() => {
    if (!filtering) return null;
    const q = search.trim().toLocaleLowerCase('tr');
    const match = (r: LedgerAccount) =>
      (!q || r.code.toLocaleLowerCase('tr').startsWith(q) || r.code.includes(q) || r.name.toLocaleLowerCase('tr').includes(q)) &&
      (!filters.kind || r.accountKind === filters.kind) && (!filters.nature || r.nature === filters.nature) &&
      (!filters.status || (filters.status === 'active') === r.isActive) && (!filters.dues || (filters.dues === 'yes') === r.duesTracking);
    const set = new Set<number>();
    rows.filter(match).forEach((r) => {
      let cur: LedgerAccount | undefined = r;
      while (cur) { set.add(cur.id); cur = cur.parentId ? byId.get(cur.parentId) : undefined; }
    });
    return set;
  }, [filtering, search, filters, rows, byId]);
  const matchedCount = useMemo(() => {
    if (!visibleIds) return rows.length;
    const q = search.trim().toLocaleLowerCase('tr');
    return rows.filter((r) => visibleIds.has(r.id) && (!q || r.code.includes(q) || r.name.toLocaleLowerCase('tr').includes(q))).length;
  }, [visibleIds, rows, search]);

  const isOpen = (id: number) => (visibleIds ? true : expanded.has(id));
  const toggle = (id: number) => setExpanded((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const expandAll = () => setExpanded(new Set(rows.filter((r) => r.nature === 'group').map((r) => r.id)));
  const collapseAll = () => setExpanded(new Set());

  const flat: LedgerAccount[] = [];
  const walk = (parentId: number | null) => {
    (children.get(parentId) ?? []).forEach((r) => {
      if (visibleIds && !visibleIds.has(r.id)) return;
      flat.push(r);
      if (isOpen(r.id)) walk(r.id);
    });
  };
  walk(null);

  const exportExcel = () => {
    const all = [...rows].sort((a, b) => codeSortKey(a.code).localeCompare(codeSortKey(b.code)))
      .filter((r) => !visibleIds || visibleIds.has(r.id));
    exportFinanceExcel(all, [
      { header: 'Hesap Kodu', value: (r) => r.code, width: 14 },
      { header: 'Üst Hesap', value: (r) => r.parentCode ?? '', width: 12 },
      { header: 'Hesap Tipi', value: (r) => ledgerKindLabel[r.accountKind], width: 12 },
      { header: 'Hesap Adı', value: (r) => '   '.repeat(r.depth) + r.name, width: 40 },
      { header: 'Hesap Cinsi', value: (r) => natureLabel[r.nature], width: 10 },
      { header: 'Aidat Takip', value: (r) => (r.duesTracking ? 'EVET' : 'HAYIR'), width: 10 },
      { header: 'Önceki Yıldan', value: (r) => (r.fromPreviousYear ? 'EVET' : 'HAYIR'), width: 12 },
      { header: 'Devir Hesabı', value: (r) => r.carryOverCode ?? '', width: 12 },
      { header: 'Rapor Etkisi', value: (r) => reportEffectLabel[r.reportEffect], width: 24 },
      { header: 'Durum', value: (r) => (r.isActive ? 'Aktif' : 'Pasif'), width: 8 },
      { header: `Toplam (${from} – ${to})`, value: (r) => r.total, type: 'money' },
    ], 'hesap-plani');
  };

  const kindOptions = Object.entries(ledgerKindLabel).map(([value, label]) => ({ value, label }));

  return (
    <Container size="xl" py="sm" pos="relative">
      <LoadingOverlay visible={loading} />
      <Stack gap="md">
        <FinanceHeader title="Hesap Planı" subtitle="Grup hesapların toplamı, alt detay hesapların seçili dönemdeki hareketlerinden hesaplanır."
          actions={<Group gap="xs">
            <Button leftSection={<IconPlus size={16} />} onClick={() => setForm({})}>Yeni Ana Hesap</Button>
            <Button variant="light" leftSection={<IconUpload size={16} />} onClick={() => setImportOpen(true)}>Excel'den Aktar</Button>
            <Button variant="default" leftSection={<IconFileSpreadsheet size={16} />} onClick={exportExcel} disabled={!rows.length}>Excel'e Aktar</Button>
          </Group>} />

        <Paper withBorder p="sm" radius="md">
          <Group gap="sm" align="flex-end" wrap="wrap">
            <TextInput label="Kod veya ad ile ara" placeholder="ör. 740.10 veya Kira" leftSection={<IconSearch size={14} />} w={240}
              value={search} onChange={(e) => setSearch(e.currentTarget.value)} />
            <Select label="Hesap tipi" clearable w={140} data={kindOptions} value={filters.kind} onChange={(v) => setFilters((f) => ({ ...f, kind: v }))} />
            <Select label="Hesap cinsi" clearable w={120} data={[{ value: 'group', label: 'Grup' }, { value: 'detail', label: 'Detay' }]}
              value={filters.nature} onChange={(v) => setFilters((f) => ({ ...f, nature: v }))} />
            <Select label="Durum" clearable w={110} data={[{ value: 'active', label: 'Aktif' }, { value: 'passive', label: 'Pasif' }]}
              value={filters.status} onChange={(v) => setFilters((f) => ({ ...f, status: v }))} />
            <Select label="Aidat takip" clearable w={120} data={[{ value: 'yes', label: 'Evet' }, { value: 'no', label: 'Hayır' }]}
              value={filters.dues} onChange={(v) => setFilters((f) => ({ ...f, dues: v }))} />
            <Group gap={4} ml="auto">
              <Button size="xs" variant="subtle" leftSection={<IconArrowsMaximize size={14} />} onClick={expandAll} disabled={!!visibleIds}>Tümünü Genişlet</Button>
              <Button size="xs" variant="subtle" leftSection={<IconArrowsMinimize size={14} />} onClick={collapseAll} disabled={!!visibleIds}>Tümünü Daralt</Button>
            </Group>
          </Group>
          <Text size="xs" c="dimmed" mt={6}>
            {rows.length} hesap · {rows.filter((r) => r.nature === 'group').length} grup · {rows.filter((r) => r.nature === 'detail').length} detay
            {visibleIds && ` · filtreye uyan ${matchedCount} hesap (üst hesaplarıyla birlikte gösteriliyor)`}
          </Text>
        </Paper>

        {rows.length === 0 && !loading ? (
          <Alert icon={<IconInfoCircle size={16} />} title="Hesap planı boş">
            gridHesapPlan.xlsx dosyasını <b>Excel'den Aktar</b> ile yükleyin ya da <b>Yeni Ana Hesap</b> ile elle başlayın. Aktarım açılış bakiyesi veya hareket oluşturmaz.
          </Alert>
        ) : (
          <Paper withBorder radius="md">
            <ScrollArea>
              <Table highlightOnHover fz="sm" miw={1000} verticalSpacing={6}>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Hesap Kodu</Table.Th><Table.Th>Hesap Adı</Table.Th><Table.Th>Tip</Table.Th><Table.Th>Cins</Table.Th>
                    <Table.Th>Aidat</Table.Th><Table.Th>Önceki Yıl</Table.Th><Table.Th>Devir Hesabı</Table.Th><Table.Th>Durum</Table.Th>
                    <Table.Th ta="right">Toplam</Table.Th><Table.Th w={60} />
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {flat.map((r) => {
                    const hasChildren = (children.get(r.id) ?? []).length > 0;
                    return (
                      <Table.Tr key={r.id} style={{ opacity: r.isActive ? 1 : 0.55 }} bg={r.nature === 'group' ? 'gray.0' : undefined}>
                        <Table.Td>
                          <Group gap={4} wrap="nowrap" pl={r.depth * 18}>
                            {hasChildren
                              ? <ActionIcon size="sm" variant="subtle" onClick={() => toggle(r.id)} disabled={!!visibleIds}>
                                  {isOpen(r.id) ? <IconChevronDown size={14} /> : <IconChevronRight size={14} />}
                                </ActionIcon>
                              : <span style={{ width: 22, display: 'inline-block' }} />}
                            <Text size="sm" ff="monospace" fw={r.nature === 'group' ? 700 : 400}>{r.code}</Text>
                          </Group>
                        </Table.Td>
                        <Table.Td>
                          <Text size="sm" fw={r.nature === 'group' ? 600 : 400}>{r.name}</Text>
                          {r.reportEffect !== 'normal' && <Text size="xs" c="dimmed">{reportEffectLabel[r.reportEffect]}</Text>}
                        </Table.Td>
                        <Table.Td><Badge size="sm" variant="light" color={ledgerKindColor[r.accountKind]}>{ledgerKindLabel[r.accountKind]}</Badge></Table.Td>
                        <Table.Td>{natureLabel[r.nature]}</Table.Td>
                        <Table.Td>{r.duesTracking ? 'Evet' : 'Hayır'}</Table.Td>
                        <Table.Td>{r.fromPreviousYear ? 'Evet' : 'Hayır'}</Table.Td>
                        <Table.Td ff="monospace">{r.carryOverCode ?? '-'}</Table.Td>
                        <Table.Td>{r.isActive ? <Badge size="sm" color="green" variant="dot">Aktif</Badge> : <Badge size="sm" color="gray" variant="dot">Pasif</Badge>}</Table.Td>
                        <Table.Td ta="right" fw={r.nature === 'group' ? 700 : 400} c={r.total < 0 ? 'red' : undefined}>{formatMoney(r.total)}</Table.Td>
                        <Table.Td>
                          <Menu position="bottom-end" withinPortal>
                            <Menu.Target><ActionIcon variant="subtle"><IconDots size={16} /></ActionIcon></Menu.Target>
                            <Menu.Dropdown>
                              {r.nature === 'group' && <Menu.Item leftSection={<IconPlus size={14} />} onClick={() => setForm({ parent: r })}>Alt Hesap Ekle</Menu.Item>}
                              <Menu.Item leftSection={<IconEdit size={14} />} onClick={() => setForm({ editing: r })}>Düzenle</Menu.Item>
                              <Menu.Item leftSection={<IconTrash size={14} />} color="red" disabled={r.inUse || r.childCount > 0} onClick={() => setDeleting(r)}>
                                {r.inUse ? 'Sil (işlem görmüş, pasife alın)' : r.childCount > 0 ? 'Sil (alt hesabı var)' : 'Sil'}
                              </Menu.Item>
                            </Menu.Dropdown>
                          </Menu>
                        </Table.Td>
                      </Table.Tr>
                    );
                  })}
                </Table.Tbody>
              </Table>
            </ScrollArea>
          </Paper>
        )}
      </Stack>

      <LedgerFormModal state={form} onClose={() => setForm(null)} rows={rows} types={types}
        onSaved={(saved) => { setForm(null); load(); if (saved.parentId) setExpanded((s) => new Set(s).add(saved.parentId!)); }} />

      <Modal opened={!!deleting} onClose={() => setDeleting(null)} title="Hesabı sil" centered>
        <Stack gap="sm">
          <Text size="sm"><b>{deleting?.code} {deleting?.name}</b> silinecek. Bağlı kategori/kasa kaydı da (işlem görmediyse) kaldırılır.</Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setDeleting(null)}>Vazgeç</Button>
            <Button color="red" onClick={async () => {
              try { await service.deleteLedger(deleting!.id); toast.success('Hesap silindi.'); setDeleting(null); load(); }
              catch (e) { toast.error(apiErrorMessage(e)); }
            }}>Sil</Button>
          </Group>
        </Stack>
      </Modal>

      <LedgerImportModal opened={importOpen} onClose={() => setImportOpen(false)} onApplied={() => { load(); }} />
    </Container>
  );
}

// ------------------------------------------------------------------ Hesap formu
function LedgerFormModal({ state, onClose, onSaved, rows, types }: {
  state: { editing?: LedgerAccount; parent?: LedgerAccount } | null; onClose: () => void; onSaved: (r: LedgerAccount) => void;
  rows: LedgerAccount[]; types: FinanceAccountType[];
}) {
  const service = useFinanceManagementService();
  const empty: SaveLedgerRequest = { code: '', name: '', accountKind: 'income', nature: 'detail', duesTracking: false, fromPreviousYear: false, carryOverAccountId: null, reportEffect: null, isActive: true, accountTypeId: null };
  const [f, setF] = useState<SaveLedgerRequest>(empty);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const editing = state?.editing;

  useEffect(() => {
    if (!state) return;
    setError(null);
    if (state.editing) {
      const e = state.editing;
      setF({ code: e.code, name: e.name, accountKind: e.accountKind, nature: e.nature, parentId: e.parentId, duesTracking: e.duesTracking,
        fromPreviousYear: e.fromPreviousYear, carryOverAccountId: e.carryOverAccountId ?? null, reportEffect: e.reportEffect, isActive: e.isActive, accountTypeId: null });
    } else if (state.parent) {
      const p = state.parent;
      const siblings = rows.filter((r) => r.parentId === p.id).map((r) => Number(r.code.split('.').pop()));
      const next = String((siblings.length ? Math.max(...siblings) : 0) + 1).padStart(2, '0');
      setF({ ...empty, code: `${p.code}.${next}`, accountKind: p.accountKind, duesTracking: p.duesTracking, fromPreviousYear: p.fromPreviousYear });
    } else setF(empty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const set = <K extends keyof SaveLedgerRequest>(k: K, v: SaveLedgerRequest[K]) => setF((x) => ({ ...x, [k]: v }));
  const parentCode = f.code.includes('.') ? f.code.slice(0, f.code.lastIndexOf('.')) : null;
  const parent = parentCode ? rows.find((r) => r.code === parentCode) : undefined;
  const parentProblem = parentCode && !parent ? `Üst hesap ${parentCode} bulunamadı. Önce onu ekleyin.` : parent && parent.nature !== 'group' ? `Üst hesap ${parentCode} grup değil.` : null;

  const submit = async () => {
    if (!/^\d+(\.\d+)*$/.test(f.code.trim())) { setError('Hesap kodu yalnızca rakam ve nokta içermeli (ör. 740.10.01).'); return; }
    if (!f.name.trim()) { setError('Hesap adı zorunludur.'); return; }
    if (parentProblem) { setError(parentProblem); return; }
    setSaving(true); setError(null);
    try {
      const saved = await service.saveLedger({ ...f, code: f.code.trim(), name: f.name.trim(), parentId: parent?.id ?? null }, editing?.id);
      toast.success('Hesap kaydedildi.');
      onSaved(saved);
    } catch (e) { setError(apiErrorMessage(e)); } finally { setSaving(false); }
  };

  const locked = !!editing?.inUse;
  return (
    <Modal opened={!!state} onClose={onClose} centered size="lg"
      title={<Text fw={600}>{editing ? `Hesabı düzenle: ${editing.code}` : state?.parent ? `Alt hesap ekle: ${state.parent.code} ${state.parent.name}` : 'Yeni ana hesap'}</Text>}>
      <Stack gap="sm">
        {error && <Alert color="red" icon={<IconInfoCircle size={16} />}>{error}</Alert>}
        {locked && <Alert color="blue" icon={<IconInfoCircle size={16} />}>Bu hesap işlem görmüş. Tipi ve cinsi değiştirilemez; adı, bayrakları ve durumu değiştirilebilir.</Alert>}
        <Group grow align="flex-start">
          <TextInput label="Hesap kodu" required value={f.code} onChange={(e) => set('code', e.currentTarget.value)} disabled={!!editing}
            description={parentCode ? (parent ? `Üst hesap: ${parent.code} ${parent.name}` : `Üst hesap ${parentCode} yok`) : 'Ana hesap (üst hesap yok)'}
            error={parentProblem ?? undefined} />
          <Select label="Hesap tipi" required data={Object.entries(ledgerKindLabel).map(([value, label]) => ({ value, label }))} disabled={locked}
            value={f.accountKind} onChange={(v) => set('accountKind', (v ?? 'income') as LedgerKind)} />
        </Group>
        <TextInput label="Hesap adı" required value={f.name} onChange={(e) => set('name', e.currentTarget.value)}
          description="Farklı kodlarda aynı ad kullanılabilir." />
        <Group grow align="flex-start">
          <SegmentedControl value={f.nature} onChange={(v) => set('nature', v as 'group' | 'detail')} disabled={locked}
            data={[{ value: 'group', label: 'Grup (toplam hesabı)' }, { value: 'detail', label: 'Detay (işlem görür)' }]} />
        </Group>
        {f.accountKind === 'cashBank' && f.nature === 'detail' && !editing && (
          <Select label="Kasa / hesap türü" clearable data={types.map((t) => ({ value: String(t.id), label: t.name }))}
            value={f.accountTypeId ? String(f.accountTypeId) : null} onChange={(v) => set('accountTypeId', v ? Number(v) : null)}
            description="Boş bırakılırsa koddan ve addan tahmin edilir (100 nakit, 102 banka, POS, çek...)." />
        )}
        <Group grow>
          <Switch label="Aidat takip" checked={f.duesTracking} onChange={(e) => set('duesTracking', e.currentTarget.checked)} />
          <Switch label="Önceki yıldan" checked={f.fromPreviousYear} onChange={(e) => set('fromPreviousYear', e.currentTarget.checked)} />
          <Switch label="Aktif" checked={f.isActive} onChange={(e) => set('isActive', e.currentTarget.checked)} />
        </Group>
        <Group grow align="flex-start">
          <Select label="Devir hesabı" clearable searchable value={f.carryOverAccountId ? String(f.carryOverAccountId) : null}
            onChange={(v) => set('carryOverAccountId', v ? Number(v) : null)}
            data={rows.filter((r) => r.id !== editing?.id).sort((a, b) => codeSortKey(a.code).localeCompare(codeSortKey(b.code)))
              .map((r) => ({ value: String(r.id), label: `${r.code} ${r.name}` }))} />
          <Select label="Rapor etkisi" clearable placeholder="Otomatik" value={f.reportEffect ?? null} onChange={(v) => set('reportEffect', (v as any) ?? null)}
            data={Object.entries(reportEffectLabel).map(([value, label]) => ({ value, label }))}
            description="Boşsa: 336 (alınan borçlar) finansman, önceki yıldan hesaplar devir, diğerleri normal." />
        </Group>
        {!f.isActive && <Text size="xs" c="dimmed">Pasif hesap yeni işlemlerde seçilemez; eski hareketleri görünmeye devam eder.</Text>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>Vazgeç</Button>
          <Button loading={saving} onClick={submit}>Kaydet</Button>
        </Group>
      </Stack>
    </Modal>
  );
}

// ------------------------------------------------------------------ Excel'den aktarım
const actionLabel: Record<string, string> = { add: 'Eklenecek', match: 'Eşleşti', conflict: 'İnceleme bekliyor', error: 'Hata' };
const actionColor: Record<string, string> = { add: 'blue', match: 'green', conflict: 'yellow', error: 'red' };

function LedgerImportModal({ opened, onClose, onApplied }: { opened: boolean; onClose: () => void; onApplied: () => void }) {
  const service = useFinanceManagementService();
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<LedgerImportRow[]>([]);
  const [result, setResult] = useState<LedgerImportResult | null>(null);
  const [busy, setBusy] = useState<false | 'preview' | 'apply'>(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState('notes');
  const [updateConflicting, setUpdateConflicting] = useState(false);
  const [openingDate, setOpeningDate] = useState<string | null>(`${new Date().getFullYear()}-01-01`);

  useEffect(() => { if (opened) { setFileName(null); setRows([]); setResult(null); setError(null); setView('notes'); setUpdateConflicting(false); } }, [opened]);

  const onFile = async (file: File | null) => {
    if (!file) return;
    setFileName(file.name); setResult(null); setError(null);
    try {
      const parsed = parseLedgerSheet(await file.arrayBuffer());
      if (!parsed.length) { setError('Dosyada satır bulunamadı.'); return; }
      setRows(parsed);
      setBusy('preview');
      setResult(await service.importLedger(parsed, false));
    } catch (e) { setError(apiErrorMessage(e)); } finally { setBusy(false); }
  };

  const apply = async () => {
    setBusy('apply'); setError(null);
    try {
      const r = await service.importLedger(rows, true, updateConflicting, openingDate ?? today());
      setResult(r);
      toast.success(`Hesap planı aktarıldı: ${r.added} eklendi, ${r.matched} eşleşti${r.updated ? `, ${r.updated} güncellendi` : ''}.`);
      onApplied();
    } catch (e) { setError(apiErrorMessage(e)); } finally { setBusy(false); }
  };

  const shown = (result?.rows ?? []).filter((r) =>
    view === 'all' ? true : view === 'notes' ? r.messages.length > 0 || r.action === 'conflict' || r.action === 'error' : r.action === view);

  const stat = (label: string, value: number | undefined, color?: string) => (
    <Paper withBorder p="xs" radius="md"><Text size="xs" c="dimmed">{label}</Text><Text fw={700} size="lg" c={color}>{value ?? 0}</Text></Paper>
  );

  return (
    <Modal opened={opened} onClose={onClose} size="90%" centered title={<Text fw={600}>Hesap planını Excel'den aktar</Text>}>
      <Stack gap="sm">
        <Alert icon={<IconInfoCircle size={16} />} color="blue">
          Kod B/C/D sütunlarından hangisi doluysa oradan okunur; üst hesap koddan bulunur (740.10.01 → 740.10 → 740).
          Mevcut hesaplarla kod üzerinden karşılaştırılır, tekrar aktarım mükerrer kayıt oluşturmaz.
          Bu aktarım <b>açılış bakiyesi veya kasa hareketi oluşturmaz</b>; işlem aktarımından ayrıdır.
        </Alert>
        <Group>
          <FileButton onChange={onFile} accept=".xlsx,.xls">
            {(props) => <Button {...props} leftSection={<IconUpload size={16} />} loading={busy === 'preview'}>Dosya seç</Button>}
          </FileButton>
          {fileName && <Text size="sm">{fileName} · {rows.length} satır</Text>}
        </Group>
        {error && <Alert color="red">{error}</Alert>}

        {result && <>
          <SimpleGrid cols={{ base: 3, md: 6, lg: 11 }} spacing="xs">
            {stat('Satır', result.totalRows)}
            {stat('Grup', result.groupCount)}
            {stat('Detay', result.detailCount)}
            {stat(result.applied ? 'Eklendi' : 'Eklenecek', result.added, 'blue')}
            {stat('Mevcutla eşleşti', result.matched, 'green')}
            {stat('İnceleme bekliyor', result.review, 'yellow.8')}
            {stat('Güncellendi', result.updated)}
            {stat('Hata', result.errors, 'red')}
            {stat('Uyarı', result.warnings, 'orange')}
            {stat('Yeni kategori / kasa', result.categoriesCreated + result.cashAccountsCreated)}
            {stat('Mevcuda bağlanan', result.cashAccountsLinked + result.categoriesLinked)}
          </SimpleGrid>
          {result.applied
            ? <Alert color="green">Aktarım tamamlandı. {result.added} hesap eklendi, {result.matched} hesap mevcut kayıtla eşleşti{result.review ? `, ${result.review} hesap inceleme bekliyor` : ''}{result.errors ? `, ${result.errors} satır hatalı olduğu için atlandı` : ''}.</Alert>
            : <Text size="sm">Önizleme: henüz hiçbir şey kaydedilmedi. Gelir/gider detay hesapları için {result.categoriesCreated} kategori, Kasa/Banka detay hesapları için {result.cashAccountsCreated} kasa açılacak{result.cashAccountsLinked + result.categoriesLinked ? `, ${result.cashAccountsLinked + result.categoriesLinked} mevcut kayıt bağlanacak` : ''}.</Text>}
          <SegmentedControl size="xs" value={view} onChange={setView} data={[
            { value: 'notes', label: `Not / uyarı olanlar (${result.rows.filter((r) => r.messages.length || r.action === 'conflict' || r.action === 'error').length})` },
            { value: 'error', label: `Hatalar (${result.errors})` }, { value: 'conflict', label: `İnceleme (${result.review})` },
            { value: 'add', label: `Eklenecek (${result.added})` }, { value: 'all', label: `Tümü (${result.rows.length})` },
          ]} />
          <ScrollArea h={360}>
            <Table striped fz="xs" stickyHeader>
              <Table.Thead><Table.Tr><Table.Th>Satır</Table.Th><Table.Th>Kod</Table.Th><Table.Th>Üst</Table.Th><Table.Th>Ad</Table.Th><Table.Th>Tip</Table.Th>
                <Table.Th>Cins</Table.Th><Table.Th>Sonuç</Table.Th><Table.Th>Açıklama</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {shown.map((r) => (
                  <Table.Tr key={r.rowNo}>
                    <Table.Td>{r.rowNo}</Table.Td><Table.Td ff="monospace">{r.code ?? '-'}</Table.Td><Table.Td ff="monospace">{r.parentCode ?? '-'}</Table.Td>
                    <Table.Td>{r.name}</Table.Td><Table.Td>{r.accountKind ? ledgerKindLabel[r.accountKind] : '-'}</Table.Td>
                    <Table.Td>{r.nature ? natureLabel[r.nature] : '-'}</Table.Td>
                    <Table.Td style={{ whiteSpace: 'nowrap' }}><Text size="xs" fw={700} c={actionColor[r.action]}>{actionLabel[r.action]}</Text></Table.Td>
                    <Table.Td>{[...r.messages, r.mirror].filter(Boolean).map((m, i) => <Text key={i} size="xs">{m}</Text>)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </ScrollArea>
          {!result.applied && (
            <Group justify="space-between" align="flex-end">
              <Group align="flex-end">
                <DateInput label="Yeni kasaların açılış tarihi" valueFormat="DD.MM.YYYY" locale="tr" w={200} value={openingDate}
                  onChange={(v) => setOpeningDate(v ? String(v).slice(0, 10) : null)} description="Bakiye 0 açılır" />
                {result.review > 0 && <Checkbox label="İnceleme bekleyenlerin adını ve bayraklarını dosyadakiyle güncelle (tip ve üst hesap değişmez)"
                  checked={updateConflicting} onChange={(e) => setUpdateConflicting(e.currentTarget.checked)} />}
              </Group>
              <Group>
                {result.errors > 0 && <Text size="xs" c="red">{result.errors} hatalı satır atlanacak.</Text>}
                <Button variant="default" onClick={onClose}>Kapat</Button>
                <Button loading={busy === 'apply'} disabled={!!busy || result.added + (updateConflicting ? result.review : 0) === 0} onClick={apply}>
                  Aktarımı Uygula
                </Button>
              </Group>
            </Group>
          )}
        </>}
      </Stack>
    </Modal>
  );
}
