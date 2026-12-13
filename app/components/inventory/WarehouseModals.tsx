import { useEffect, useState } from 'react';
import { Modal, Stack, Group, Button, Select, TextInput, Textarea, SimpleGrid, NumberInput, Table, ActionIcon, Text, Paper, Badge, ScrollArea } from '@mantine/core';
import { IconTrash } from '@tabler/icons-react';
import { useStockService, stockApiError, type Warehouse, type LocationKind, type LocationNode, type AccessScope, type Level } from '~/services/stockManagementService';
import { useStockOptions, useStockInvalidate } from './useStockOptions';
import { FormErrors } from './FormErrors';
import { validateWarehouse, validateLocation, validateShelf, hasErrors, LIMITS, type FieldErrors } from './stockValidation';
import { toast } from '~/utils/toastMessages';

/** Depo kartı: ad, kısa kod, bağlı şube / birim, adres, sorumlu, açıklama. */
export function WarehouseFormModal({ opened, onClose, warehouse, onSaved }: { opened: boolean; onClose: () => void; warehouse?: Warehouse | null; onSaved?: (w: Warehouse) => void }) {
  const service = useStockService();
  const opts = useStockOptions();
  const invalidate = useStockInvalidate();
  const [f, setF] = useState({ name: '', code: '', unitKey: null as string | null, address: '', responsibleUserId: null as string | null, description: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fe, setFe] = useState<FieldErrors>({});
  useEffect(() => {
    if (!opened) return;
    setError(null); setFe({});
    setF({ name: warehouse?.name ?? '', code: warehouse?.code ?? '', unitKey: warehouse?.unitKey ?? null, address: warehouse?.address ?? '',
      responsibleUserId: warehouse?.responsibleUserId ? String(warehouse.responsibleUserId) : null, description: warehouse?.description ?? '' });
  }, [opened, warehouse]);
  const save = async () => {
    setError(null);
    const data = { name: f.name.trim(), code: f.code.trim() || null, unitKey: f.unitKey, address: f.address.trim() || null,
      responsibleUserId: f.responsibleUserId ? Number(f.responsibleUserId) : null, description: f.description.trim() || null };
    const errs = validateWarehouse(data);
    setFe(errs);
    if (hasErrors(errs)) return;
    setBusy(true);
    try {
      const w = await service.saveWarehouse(data, warehouse?.id);
      toast.success('Depo kaydedildi.'); invalidate(); onSaved?.(w); onClose();
    } catch (e) { setError(stockApiError(e)); } finally { setBusy(false); }
  };
  return (
    <Modal opened={opened} onClose={onClose} title={warehouse ? 'Depo Kartını Düzenle' : 'Yeni Depo'} size="lg">
      <Stack gap="sm">
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
          <TextInput label="Depo adı" required value={f.name} error={fe.name} maxLength={LIMITS.warehouseName} onChange={(e) => setF({ ...f, name: e.currentTarget.value })} />
          <TextInput label="Kısa kod" description="Excel ve listelerde kullanılır (ör. GM)" value={f.code} error={fe.code} maxLength={LIMITS.warehouseCode}
            onChange={(e) => setF({ ...f, code: e.currentTarget.value.toLocaleUpperCase('tr-TR').replace(/\s/g, '') })} />
          <Select label="Bağlı şube / birim" data={opts.orgUnits} value={f.unitKey} onChange={(v) => setF({ ...f, unitKey: v })} searchable clearable />
          <Select label="Sorumlu" data={opts.staff} value={f.responsibleUserId} onChange={(v) => setF({ ...f, responsibleUserId: v })} searchable clearable />
        </SimpleGrid>
        <Textarea label="Adres" autosize minRows={1} value={f.address} error={fe.address} maxLength={LIMITS.address} onChange={(e) => setF({ ...f, address: e.currentTarget.value })} />
        <Textarea label="Açıklama" autosize minRows={1} value={f.description} error={fe.description} maxLength={LIMITS.description} onChange={(e) => setF({ ...f, description: e.currentTarget.value })} />
        <FormErrors errors={error} />
        <Group justify="flex-end"><Button variant="default" onClick={onClose}>Vazgeç</Button><Button loading={busy} onClick={save}>Kaydet</Button></Group>
      </Stack>
    </Modal>
  );
}

/** Oda / bölüm, raf (yalnız adla), kat veya göz ekleme / yeniden adlandırma. */
export function LocationFormModal({ opened, onClose, warehouseId, parent, kind, edit, onSaved }: {
  opened: boolean; onClose: () => void; warehouseId: number; parent?: LocationNode | null; kind: LocationKind; edit?: LocationNode | null; onSaved?: () => void;
}) {
  const service = useStockService();
  const invalidate = useStockInvalidate();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fe, setFe] = useState<FieldErrors>({});
  useEffect(() => { if (opened) { setName(edit?.name ?? ''); setCode(edit?.code ?? ''); setError(null); setFe({}); } }, [opened, edit]);
  const label = { room: 'Oda / Bölüm', shelf: 'Raf', level: 'Kat', bin: 'Göz' }[edit?.kind ?? kind];
  const save = async () => {
    setError(null);
    const errs = validateLocation(name, code);
    setFe(errs);
    if (hasErrors(errs)) return;
    setBusy(true);
    try {
      await service.saveLocation({ warehouseId, parentId: parent?.id ?? null, kind: edit?.kind ?? kind, name: name.trim(), code: code.trim() || null }, edit?.id);
      toast.success(`${label} kaydedildi.`); invalidate(); onSaved?.(); onClose();
    } catch (e) { setError(stockApiError(e)); } finally { setBusy(false); }
  };
  return (
    <Modal opened={opened} onClose={onClose} title={edit ? `${label} adını düzenle` : `${label} ekle${parent ? ` · ${parent.path}` : ''}`}>
      <Stack gap="sm">
        <TextInput label={`${label} adı`} required value={name} error={fe.name} maxLength={LIMITS.locationName} onChange={(e) => setName(e.currentTarget.value)} data-autofocus />
        <TextInput label="Kod (isteğe bağlı)" value={code} error={fe.code} maxLength={LIMITS.locationCode} onChange={(e) => setCode(e.currentTarget.value)} />
        <FormErrors errors={error} />
        <Group justify="flex-end"><Button variant="default" onClick={onClose}>Vazgeç</Button><Button loading={busy} onClick={save}>Kaydet</Button></Group>
      </Stack>
    </Modal>
  );
}

/** Raf kurulumu: "4 kat, her katta 3 göz" → 12 konum. Her katın göz sayısı ve adlar ayrıca düzenlenebilir. */
export function ShelfSetupModal({ opened, onClose, warehouseId, parent, onSaved }: { opened: boolean; onClose: () => void; warehouseId: number; parent?: LocationNode | null; onSaved?: () => void }) {
  const service = useStockService();
  const invalidate = useStockInvalidate();
  const [name, setName] = useState('');
  const [levels, setLevels] = useState<number | ''>(0);
  const [bins, setBins] = useState<number | ''>(0);
  const [plan, setPlan] = useState<{ name: string; bins: string[] }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fe, setFe] = useState<FieldErrors>({});
  useEffect(() => { if (opened) { setName(''); setLevels(0); setBins(0); setPlan([]); setError(null); setFe({}); } }, [opened]);
  const generate = (lv: number, bn: number) => setPlan(Array.from({ length: lv }, (_, i) => ({ name: `${i + 1}. Kat`, bins: Array.from({ length: bn }, (_, j) => `${i + 1}-${j + 1}`) })));
  const total = plan.reduce((s, l) => s + l.bins.length, 0);
  const save = async () => {
    setError(null);
    const errs = validateShelf(name, plan);
    setFe(errs);
    if (hasErrors(errs)) return;
    setBusy(true);
    try {
      await service.setupShelf({ warehouseId, parentId: parent?.id ?? null, name: name.trim(), levels: plan.map((l) => ({ name: l.name.trim(), bins: l.bins.map((b) => b.trim()) })) });
      toast.success(`Raf kuruldu${plan.length ? `: ${plan.length} kat, ${total} göz` : ''}.`); invalidate(); onSaved?.(); onClose();
    } catch (e) { setError(stockApiError(e)); } finally { setBusy(false); }
  };
  return (
    <Modal opened={opened} onClose={onClose} title={`Raf kur${parent ? ` · ${parent.path}` : ' · doğrudan depoya'}`} size="xl">
      <Stack gap="sm">
        <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="xs">
          <TextInput label="Raf adı" required value={name} error={fe.name} maxLength={LIMITS.locationName} onChange={(e) => setName(e.currentTarget.value)} placeholder="Ör. A Rafı" />
          <NumberInput label="Kat sayısı" description="Boş bırakılırsa raf yalnızca adıyla tanımlanır" min={0} max={LIMITS.maxShelfLevels} value={levels} allowDecimal={false} allowNegative={false} clampBehavior="strict"
            error={fe.levels} onChange={(v) => { const n = typeof v === 'number' ? v : 0; setLevels(n); generate(n, typeof bins === 'number' ? bins : 0); }} />
          <NumberInput label="Her katta göz" min={0} max={LIMITS.maxShelfBins} value={bins} allowDecimal={false} allowNegative={false} clampBehavior="strict"
            onChange={(v) => { const n = typeof v === 'number' ? v : 0; setBins(n); generate(typeof levels === 'number' ? levels : 0, n); }} />
        </SimpleGrid>
        {plan.length > 0 && (
          <Paper withBorder p="xs">
            <Group justify="space-between" mb={6}><Text size="sm" fw={600}>Oluşacak konumlar</Text><Badge variant="light">{plan.length} kat · {total} göz</Badge></Group>
            <ScrollArea.Autosize mah={320}>
              <Stack gap={6}>
                {plan.map((l, i) => (
                  <Group key={i} gap={6} wrap="nowrap" align="flex-end">
                    <TextInput size="xs" w={110} label={i === 0 ? 'Kat adı' : undefined} value={l.name} aria-label={`${i + 1}. kat adı`} error={fe[`level.${i}`] ? true : undefined} title={fe[`level.${i}`]} maxLength={LIMITS.locationName}
                      onChange={(e) => { const v = e.currentTarget.value; setPlan((p) => p.map((x, k) => (k === i ? { ...x, name: v } : x))); }} />
                    <NumberInput size="xs" w={80} label={i === 0 ? 'Göz' : undefined} min={0} max={LIMITS.maxShelfBins} value={l.bins.length} aria-label={`${i + 1}. kat göz sayısı`} allowDecimal={false} allowNegative={false} clampBehavior="strict"
                      onChange={(v) => { const n = typeof v === 'number' ? v : 0; setPlan((p) => p.map((x, k) => (k === i ? { ...x, bins: Array.from({ length: n }, (_, j) => x.bins[j] ?? `${i + 1}-${j + 1}`) } : x))); }} />
                    <Group gap={4} wrap="wrap" style={{ flex: 1 }}>
                      {l.bins.map((b, j) => (
                        <TextInput key={j} size="xs" w={70} value={b} aria-label={`${l.name} göz ${j + 1}`} error={fe[`bin.${i}.${j}`] ? true : undefined} title={fe[`bin.${i}.${j}`]} maxLength={LIMITS.locationName}
                          onChange={(e) => { const v = e.currentTarget.value; setPlan((p) => p.map((x, k) => (k === i ? { ...x, bins: x.bins.map((bb, m) => (m === j ? v : bb)) } : x))); }} />
                      ))}
                    </Group>
                  </Group>
                ))}
              </Stack>
            </ScrollArea.Autosize>
          </Paper>
        )}
        {hasErrors(fe) && <FormErrors errors={Array.from(new Set(Object.values(fe)))} />}
        <FormErrors errors={error} />
        <Group justify="flex-end"><Button variant="default" onClick={onClose}>Vazgeç</Button><Button loading={busy} onClick={save}>Rafı Kur</Button></Group>
      </Stack>
    </Modal>
  );
}

/** Depo veya şube / birim bazlı kullanıcı yetkileri. Kapsam tanımlanan kullanıcı yalnızca bu depoları görür. */
export function AccessScopesModal({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  const service = useStockService();
  const opts = useStockOptions();
  const [rows, setRows] = useState<AccessScope[]>([]);
  const [f, setF] = useState({ userId: null as string | null, target: null as string | null, level: 'operate' as Level });
  const [error, setError] = useState<string | null>(null);
  const load = () => service.getScopes().then(setRows).catch((e) => setError(stockApiError(e)));
  useEffect(() => { if (opened) { setError(null); load(); } }, [opened]); // eslint-disable-line react-hooks/exhaustive-deps
  const targets = [
    { group: 'Depo', items: opts.warehouses.map((w) => ({ value: `w:${w.id}`, label: w.name })) },
    { group: 'Şube / birim (bağlı tüm depolar)', items: opts.orgUnits.map((u) => ({ value: `u:${u.value}`, label: u.label })) },
  ];
  const add = async () => {
    if (!f.userId || !f.target) { setError(!f.userId ? 'Kullanıcı seçin.' : 'Depo veya şube / birim seçin.'); return; }
    const [tt, vv] = [f.target.slice(0, 1), f.target.slice(2)];
    if (rows.some((r) => r.userId === Number(f.userId) && (tt === 'w' ? r.warehouseId === Number(vv) : !r.warehouseId && r.unitKey === vv))) {
      setError('Bu kullanıcıya bu depo / birim için zaten yetki tanımlı. Seviyeyi değiştirmek için önce mevcut kaydı kaldırın.'); return;
    }
    setError(null);
    try {
      const [t, v] = [f.target.slice(0, 1), f.target.slice(2)];
      await service.addScope({ userId: Number(f.userId), warehouseId: t === 'w' ? Number(v) : null, unitKey: t === 'u' ? v : null, level: f.level });
      setF({ ...f, target: null }); load();
    } catch (e) { setError(stockApiError(e)); }
  };
  const levels = { view: 'Görüntüleme', operate: 'İşlem kaydetme', correct: 'Düzeltme (ters kayıt)', none: '-' };
  return (
    <Modal opened={opened} onClose={onClose} title="Depo Yetkileri" size="xl">
      <Stack gap="sm">
        <Text size="sm" c="dimmed">
          Modül yetkileri Kullanıcı Yönetimi'nden verilir: Stok ve Depo (tam), Stok Düzeltme, Stok İşlem, Stok Görüntüleme. Burada bir kullanıcıya depo veya şube eklenirse
          kullanıcı yalnızca bu depolarla sınırlanır; seviye modül yetkisini aşamaz.
        </Text>
        <SimpleGrid cols={{ base: 1, sm: 4 }} spacing="xs">
          <Select label="Kullanıcı" required data={opts.staff} value={f.userId} onChange={(v) => setF({ ...f, userId: v })} searchable />
          <Select label="Depo / şube" required data={targets} value={f.target} onChange={(v) => setF({ ...f, target: v })} searchable />
          <Select label="Seviye" required allowDeselect={false} data={(['view', 'operate', 'correct'] as Level[]).map((l) => ({ value: l, label: levels[l] }))} value={f.level} onChange={(v) => setF({ ...f, level: (v ?? 'view') as Level })} />
          <Button mt={{ base: 0, sm: 24 }} onClick={add}>Ekle</Button>
        </SimpleGrid>
        <FormErrors errors={error} />
        <Table striped>
          <Table.Thead><Table.Tr><Table.Th>Kullanıcı</Table.Th><Table.Th>Depo / şube</Table.Th><Table.Th>Seviye</Table.Th><Table.Th /></Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.length === 0 && <Table.Tr><Table.Td colSpan={4}><Text size="sm" c="dimmed">Kapsam tanımı yok; modül yetkisi olan kullanıcılar tüm depoları görür.</Text></Table.Td></Table.Tr>}
            {rows.map((r) => (
              <Table.Tr key={r.id}>
                <Table.Td>{r.userName}</Table.Td><Table.Td>{r.warehouseName ?? `${r.unitName} (tüm depoları)`}</Table.Td><Table.Td>{levels[r.level]}</Table.Td>
                <Table.Td><ActionIcon variant="subtle" color="red" aria-label="Kaldır" onClick={() => service.deleteScope(r.id).then(load).catch((e) => setError(stockApiError(e)))}><IconTrash size={16} /></ActionIcon></Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Stack>
    </Modal>
  );
}
