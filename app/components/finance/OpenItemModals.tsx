import { useEffect, useMemo, useState } from 'react';
import { Modal, Stack, Group, Select, NumberInput, TextInput, Textarea, Button, Text, Alert, SegmentedControl, Table, Badge, Paper } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { IconInfoCircle, IconArrowDown, IconArrowUp } from '@tabler/icons-react';
import dayjs from 'dayjs';
import {
  useFinanceManagementService, apiErrorMessage, type OpenItem, type OpenItemDirection, type SaveOpenItemRequest, type FinanceRecordDetail,
} from '~/services/financeManagementService';
import { formatDay, formatMoney, itemTypeOptions, monthOptions, newIdempotencyKey, today, duesLabel, itemTypeLabel } from '~/utils/financeFormat';
import { toast } from '~/utils/toastMessages';
import { MemberSelect } from './MemberSelect';
import type { useFinanceLookups } from './useFinanceLookups';

type Lookups = ReturnType<typeof useFinanceLookups>;

/** Yönü kullanıcıya açıkça söyleyen başlıklar. */
export const openItemTitles: Record<OpenItemDirection, { title: string; hint: string }> = {
  receivable: { title: 'Borçlandır (alacak kaydı)', hint: 'Karşı taraf derneğe borçlanır. Kasa/banka bakiyesi değişmez; tahsil edilince değişir.' },
  payable: { title: 'Borç kaydet (derneğin borcu)', hint: 'Dernek karşı tarafa borçlanır. Kasa/banka bakiyesi değişmez; ödeme yapılınca değişir.' },
};

/** Alacak (üyeyi/cariyi borçlandır, aidat tahakkuku) veya borç (üyeye/tedarikçiye borç) kaydı. */
export function OpenItemFormModal({ opened, onClose, onSaved, direction, lookups, presetMemberId, presetType }: {
  opened: boolean; onClose: () => void; onSaved: (i: OpenItem) => void; direction: OpenItemDirection; lookups: Lookups;
  presetMemberId?: number | null; presetType?: string;
}) {
  const service = useFinanceManagementService();
  const blank = (): SaveOpenItemRequest => ({
    direction, itemType: presetType ?? (direction === 'receivable' ? 'dues' : presetMemberId ? 'memberDebt' : 'supplierDebt'),
    memberId: presetMemberId ?? null, partyId: null, categoryId: 0, recordDate: today(), dueDate: null, documentNo: '', amount: 0,
    duesYear: dayjs().year(), duesMonth: dayjs().month() + 1, description: '',
  });
  const [f, setF] = useState<SaveOpenItemRequest>(blank());
  const [mode, setMode] = useState<'member' | 'party'>('member');
  const [key, setKey] = useState(newIdempotencyKey());
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!opened) return;
    const b = blank();
    // Aidat tahakkukunda aidat takipli ilk gelir hesabı önerilir
    if (b.itemType === 'dues') {
      const dues = lookups.categories.find((c) => c.kind === 'income' && c.isActive && c.duesTracking && /aidat/i.test(c.name));
      if (dues) b.categoryId = dues.id;
    }
    setF(b); setMode(presetMemberId || direction === 'receivable' ? 'member' : 'party'); setKey(newIdempotencyKey()); setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened]);

  const set = <K extends keyof SaveOpenItemRequest>(k: K, v: SaveOpenItemRequest[K]) => setF((x) => ({ ...x, [k]: v }));
  const isDues = f.itemType === 'dues';

  const submit = async () => {
    if (mode === 'member' && !f.memberId) return setError('Üye seçin.');
    if (mode === 'party' && !f.partyId) return setError('Cari seçin.');
    if (!f.categoryId) return setError('Hesap seçin.');
    if (!f.amount || f.amount <= 0) return setError('Tutar sıfırdan büyük olmalıdır.');
    if (isDues && (!f.duesYear || !f.duesMonth)) return setError('Aidat dönemi (yıl ve ay) seçin.');
    setSaving(true); setError(null);
    try {
      const saved = await service.createOpenItem({
        ...f, direction, idempotencyKey: key,
        memberId: mode === 'member' ? f.memberId : null, partyId: mode === 'party' ? f.partyId : null,
        duesYear: isDues ? f.duesYear : null, duesMonth: isDues ? f.duesMonth : null,
      });
      toast.success(direction === 'receivable' ? 'Alacak kaydedildi.' : 'Borç kaydedildi.');
      onSaved(saved); onClose();
    } catch (e) { setError(apiErrorMessage(e)); } finally { setSaving(false); }
  };

  const kind = direction === 'receivable' ? 'income' : 'expense';
  return (
    <Modal opened={opened} onClose={onClose} centered size="lg" title={<Text fw={600}>{openItemTitles[direction].title}</Text>}>
      <Stack gap="sm">
        <Alert color={direction === 'receivable' ? 'teal' : 'orange'} icon={direction === 'receivable' ? <IconArrowDown size={16} /> : <IconArrowUp size={16} />}>
          {openItemTitles[direction].hint}
        </Alert>
        {error && <Alert color="red" icon={<IconInfoCircle size={16} />}>{error}</Alert>}
        <Group justify="space-between">
          <Text size="sm" fw={500}>{direction === 'receivable' ? 'Borçlanan (bize borçlu olan)' : 'Alacaklı (dernek ona borçlu)'}</Text>
          <SegmentedControl size="xs" value={mode} onChange={(v) => setMode(v as 'member' | 'party')} disabled={!!presetMemberId}
            data={[{ value: 'member', label: 'Üye' }, { value: 'party', label: 'Cari (tedarikçi, bağışçı)' }]} />
        </Group>
        {mode === 'member'
          ? <MemberSelect label={null} value={f.memberId} onChange={(id) => set('memberId', id)} disabled={!!presetMemberId} />
          : <Select searchable data={lookups.partyOptions([f.partyId])} value={f.partyId ? String(f.partyId) : null} onChange={(v) => set('partyId', v ? Number(v) : null)} />}
        <Group grow align="flex-start">
          <Select label="Tür" data={itemTypeOptions(direction)} value={f.itemType} onChange={(v) => set('itemType', v ?? 'other')} />
          <Select label={direction === 'receivable' ? 'Gelir hesabı' : 'Gider hesabı'} required searchable
            data={lookups.categoryOptions(kind, f.categoryId)} value={f.categoryId ? String(f.categoryId) : null} onChange={(v) => set('categoryId', Number(v) || 0)} />
        </Group>
        {isDues && (
          <Group grow>
            <NumberInput label="Aidat yılı" required min={2000} max={2100} value={f.duesYear ?? ''} onChange={(v) => set('duesYear', v === '' ? null : Number(v))} />
            <Select label="Aidat ayı" required data={monthOptions} value={f.duesMonth ? String(f.duesMonth) : null} onChange={(v) => set('duesMonth', v ? Number(v) : null)} />
          </Group>
        )}
        <Group grow align="flex-start">
          <NumberInput label="Tutar (₺)" required min={0} decimalScale={2} thousandSeparator="." decimalSeparator="," hideControls
            value={f.amount || ''} onChange={(v) => set('amount', Number(v) || 0)} />
          <DateInput label="Kayıt tarihi" required valueFormat="DD.MM.YYYY" locale="tr" value={f.recordDate} onChange={(v) => set('recordDate', v ? String(v).slice(0, 10) : today())} />
          <DateInput label="Vade" clearable valueFormat="DD.MM.YYYY" locale="tr" value={f.dueDate ?? null} onChange={(v) => set('dueDate', v ? String(v).slice(0, 10) : null)} />
        </Group>
        <Group grow>
          <TextInput label="Belge no" value={f.documentNo ?? ''} onChange={(e) => set('documentNo', e.currentTarget.value)} />
          <Select label="Şube / birim" clearable searchable data={lookups.branches} value={f.branchId ? String(f.branchId) : null} onChange={(v) => set('branchId', v ? Number(v) : null)} />
        </Group>
        <Textarea label="Açıklama" autosize minRows={2} value={f.description ?? ''} onChange={(e) => set('description', e.currentTarget.value)} />
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>Vazgeç</Button>
          <Button loading={saving} onClick={submit}>Kaydet</Button>
        </Group>
      </Stack>
    </Modal>
  );
}

/**
 * Tahsilat Al (alacakları kapatır, kasaya giriş) / Ödeme Yap (borçları kapatır, kasadan çıkış).
 * Tek bir gelir/gider kaydı oluşur ve seçilen kalemlere dağıtılır. Kalandan fazlası dağıtılamaz.
 */
export function SettleModal({ opened, onClose, onSaved, direction, memberId, partyId, preselectId, lookups }: {
  opened: boolean; onClose: () => void; onSaved: (r: FinanceRecordDetail) => void; direction: OpenItemDirection;
  memberId?: number | null; partyId?: number | null; preselectId?: number | null; lookups: Lookups;
}) {
  const service = useFinanceManagementService();
  const [selMember, setSelMember] = useState<number | null>(memberId ?? null);
  const [items, setItems] = useState<OpenItem[]>([]);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [alloc, setAlloc] = useState<Record<number, number>>({});
  const [amount, setAmount] = useState<number>(0);
  const [accountId, setAccountId] = useState<number | null>(null);
  const [date, setDate] = useState(today());
  const [documentNo, setDocumentNo] = useState('');
  const [description, setDescription] = useState('');
  const [key, setKey] = useState(newIdempotencyKey());
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadItems = async (mId: number | null) => {
    setItems([]); setAlloc({}); setCategoryId(null);
    if (!mId && !partyId && !preselectId) return;
    try {
      let list = await service.getOpenItems({ direction, status: 'open', memberId: mId ?? undefined, partyId: mId ? undefined : partyId ?? undefined });
      if (preselectId && !mId && !partyId) list = list.filter((i) => i.id === preselectId);
      setItems(list);
      const first = list.find((i) => i.id === preselectId) ?? list[0];
      if (first) setCategoryId(first.categoryId);
    } catch (e) { setError(apiErrorMessage(e)); }
  };

  useEffect(() => {
    if (!opened) return;
    setSelMember(memberId ?? null); setAmount(0); setDate(today()); setDocumentNo(''); setDescription(''); setError(null); setKey(newIdempotencyKey());
    const firstAcc = lookups.accountOptions()[0];
    setAccountId(firstAcc ? Number(firstAcc.value) : null);
    loadItems(memberId ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened]);

  const visible = useMemo(() => items.filter((i) => !categoryId || i.categoryId === categoryId), [items, categoryId]);
  const categories = useMemo(() => Array.from(new Map(items.map((i) => [i.categoryId, i.categoryName ?? ''])).entries()), [items]);
  const allocTotal = Object.values(alloc).reduce((s, v) => s + (v || 0), 0);

  // Girilen tutarı en eski vadeden başlayarak dağıt
  const distribute = (total: number) => {
    let rest = Math.round(total * 100) / 100;
    const next: Record<number, number> = {};
    const ordered = [...visible].sort((a, b) => (preselectId === a.id ? -1 : preselectId === b.id ? 1 : 0)
      || (a.dueDate ?? a.recordDate).localeCompare(b.dueDate ?? b.recordDate) || a.id - b.id);
    for (const i of ordered) {
      if (rest <= 0) break;
      const take = Math.min(rest, i.remaining);
      if (take > 0) { next[i.id] = Math.round(take * 100) / 100; rest = Math.round((rest - take) * 100) / 100; }
    }
    setAlloc(next);
  };

  const remainingTotal = visible.reduce((s, i) => s + i.remaining, 0);
  const submit = async () => {
    const allocations = Object.entries(alloc).filter(([, v]) => v > 0).map(([id, v]) => ({ openItemId: Number(id), amount: v }));
    if (!accountId) return setError('Kasa/banka hesabı seçin.');
    if (!allocations.length) return setError('Kapatılacak kalem ve tutar girin.');
    if (Math.abs(allocTotal - amount) > 0.001) return setError(`Dağıtım toplamı (${formatMoney(allocTotal)}) hareket tutarına (${formatMoney(amount)}) eşit olmalı.`);
    setSaving(true); setError(null);
    try {
      const r = await service.settleOpenItems({ accountId, transactionDate: date, amount, documentNo: documentNo || null, description: description || null, allocations, idempotencyKey: key });
      toast.success(direction === 'receivable' ? `Tahsilat kaydedildi (#${r.id}).` : `Ödeme kaydedildi (#${r.id}).`);
      onSaved(r); onClose();
    } catch (e) { setError(apiErrorMessage(e)); } finally { setSaving(false); }
  };

  const isIn = direction === 'receivable';
  return (
    <Modal opened={opened} onClose={onClose} centered size="xl"
      title={<Text fw={600}>{isIn ? 'Tahsilat Al (para girişi)' : 'Ödeme Yap (para çıkışı)'}</Text>}>
      <Stack gap="sm">
        <Alert color={isIn ? 'teal' : 'orange'} icon={isIn ? <IconArrowDown size={16} /> : <IconArrowUp size={16} />}>
          {isIn ? 'Seçilen alacaklar kapanır ve tutar kasa/bankaya GİRER.' : 'Seçilen borçlar kapanır ve tutar kasa/bankadan ÇIKAR.'}
        </Alert>
        {error && <Alert color="red" icon={<IconInfoCircle size={16} />}>{error}</Alert>}
        {!partyId && !(preselectId && !memberId) && (
          <MemberSelect label={isIn ? 'Ödeyen üye' : 'Ödeme yapılan üye'} value={selMember} disabled={!!memberId}
            onChange={(id) => { setSelMember(id); loadItems(id); }} />
        )}
        {categories.length > 1 && (
          <Select label="Hesap" description="Farklı hesaplardaki kalemler ayrı işlemle kapatılır." data={categories.map(([id, n]) => ({ value: String(id), label: n }))}
            value={categoryId ? String(categoryId) : null} onChange={(v) => { setCategoryId(v ? Number(v) : null); setAlloc({}); }} />
        )}
        {visible.length === 0
          ? <Text size="sm" c="dimmed">{selMember || partyId || preselectId ? 'Açık kalem yok.' : 'Önce üye seçin.'}</Text>
          : (
            <Paper withBorder radius="md">
              <Table fz="sm" striped>
                <Table.Thead><Table.Tr><Table.Th>#</Table.Th><Table.Th>Tür / dönem</Table.Th><Table.Th>Vade</Table.Th><Table.Th ta="right">Tutar</Table.Th>
                  <Table.Th ta="right">Kalan</Table.Th><Table.Th w={150}>Bu işlemde</Table.Th></Table.Tr></Table.Thead>
                <Table.Tbody>
                  {visible.map((i) => (
                    <Table.Tr key={i.id}>
                      <Table.Td>{i.id}</Table.Td>
                      <Table.Td>{i.itemType === 'dues' ? `Aidat ${duesLabel(i.duesYear, i.duesMonth)}` : itemTypeLabel[i.itemType] ?? i.itemType}
                        {i.status === 'partial' && <Badge ml={4} size="xs" color="yellow">Kısmi</Badge>}</Table.Td>
                      <Table.Td c={i.isOverdue ? 'red' : undefined}>{formatDay(i.dueDate)}</Table.Td>
                      <Table.Td ta="right">{formatMoney(i.amount)}</Table.Td>
                      <Table.Td ta="right" fw={600}>{formatMoney(i.remaining)}</Table.Td>
                      <Table.Td>
                        <NumberInput size="xs" min={0} max={i.remaining} decimalScale={2} thousandSeparator="." decimalSeparator="," hideControls
                          value={alloc[i.id] || ''} onChange={(v) => setAlloc((a) => ({ ...a, [i.id]: Number(v) || 0 }))} />
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Paper>
          )}
        <Group grow align="flex-end">
          <NumberInput label={isIn ? 'Tahsil edilen tutar (₺)' : 'Ödenen tutar (₺)'} required min={0} max={remainingTotal} decimalScale={2}
            thousandSeparator="." decimalSeparator="," hideControls value={amount || ''}
            onChange={(v) => { const n = Number(v) || 0; setAmount(n); distribute(n); }}
            description={`Toplam kalan: ${formatMoney(remainingTotal)} · dağıtılan: ${formatMoney(allocTotal)}`} />
          <Select label={isIn ? 'Paranın girdiği kasa/banka' : 'Paranın çıktığı kasa/banka'} required searchable data={lookups.accountOptions(accountId)}
            value={accountId ? String(accountId) : null} onChange={(v) => setAccountId(v ? Number(v) : null)} />
          <DateInput label="İşlem tarihi" required valueFormat="DD.MM.YYYY" locale="tr" value={date} onChange={(v) => setDate(v ? String(v).slice(0, 10) : today())} />
        </Group>
        <Group grow>
          <TextInput label={isIn ? 'Makbuz / dekont no' : 'Dekont no'} value={documentNo} onChange={(e) => setDocumentNo(e.currentTarget.value)} />
          <TextInput label="Açıklama" value={description} onChange={(e) => setDescription(e.currentTarget.value)} />
        </Group>
        <Group justify="space-between">
          <Button variant="subtle" size="xs" onClick={() => { setAmount(remainingTotal); distribute(remainingTotal); }} disabled={!visible.length}>Kalanın tamamı</Button>
          <Group>
            <Button variant="default" onClick={onClose}>Vazgeç</Button>
            <Button color={isIn ? 'teal' : 'orange'} loading={saving} onClick={submit}>{isIn ? 'Tahsilatı Kaydet' : 'Ödemeyi Kaydet'}</Button>
          </Group>
        </Group>
      </Stack>
    </Modal>
  );
}
