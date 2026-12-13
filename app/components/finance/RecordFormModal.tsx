import { useEffect, useMemo, useState } from 'react';
import { Modal, Stack, Group, Select, NumberInput, TextInput, Textarea, Button, ActionIcon, Tooltip, Divider, Text, Alert, Collapse, SegmentedControl, Anchor } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { IconPlus, IconInfoCircle, IconChevronDown, IconChevronUp } from '@tabler/icons-react';
import { useFinanceManagementService, apiErrorMessage, type FinanceRecordDetail, type RecordType, type SaveRecordRequest } from '~/services/financeManagementService';
import { monthOptions, newIdempotencyKey, today, formatMoney } from '~/utils/financeFormat';
import { toast } from '~/utils/toastMessages';
import { PartyFormModal } from './PartyQuickAdd';
import { MemberSelect } from './MemberSelect';
import type { useFinanceLookups } from './useFinanceLookups';

type Lookups = ReturnType<typeof useFinanceLookups>;

const titles: Record<RecordType, [string, string]> = {
  income: ['Yeni Gelir', 'Gelir taslağını düzenle'],
  expense: ['Yeni Gider', 'Gider taslağını düzenle'],
  transfer: ['Yeni Transfer', 'Transfer taslağını düzenle'],
};

const emptyForm = (recordType: RecordType): SaveRecordRequest => ({
  recordType, transactionDate: today(), documentDate: null, documentNo: '', categoryId: null, accountId: 0, targetAccountId: null,
  partyId: null, referrerPartyId: null, memberId: null, referrerMemberId: null, branchId: null, projectId: null, fundName: '', tag: '', amount: 0, description: '',
  duesYear: null, duesMonth: null, onlinePaymentCode: '', post: false,
});

/**
 * Gelir, gider ve transfer formu. Yeni kayıt veya taslak düzenleme için kullanılır.
 * Zorunlu alanlar (tarih, kategori, kasa, tutar) en üstte; diğerleri "Ek bilgiler" altında.
 */
export function RecordFormModal({ opened, onClose, onSaved, recordType, editing, lookups, presetMemberId }: {
  opened: boolean; onClose: () => void; onSaved: (r: FinanceRecordDetail) => void;
  recordType: RecordType; editing?: FinanceRecordDetail | null; lookups: Lookups;
  /** Üye kartından açıldığında üye önceden seçilir. */
  presetMemberId?: number | null;
}) {
  const service = useFinanceManagementService();
  const [form, setForm] = useState<SaveRecordRequest>(emptyForm(recordType));
  const [idemKey, setIdemKey] = useState(newIdempotencyKey());
  const [saving, setSaving] = useState<false | 'draft' | 'post'>(false);
  const [error, setError] = useState<string | null>(null);
  const [showMore, setShowMore] = useState(false);
  const [partyModal, setPartyModal] = useState<null | 'party' | 'referrer'>(null);
  // Karşı taraf: Üye Yönetimi'ndeki bir üye mi, yoksa cari kart (tedarikçi, üye olmayan bağışçı) mı?
  const [partyMode, setPartyMode] = useState<'member' | 'party'>('member');

  useEffect(() => {
    if (!opened) return;
    setError(null);
    setIdemKey(newIdempotencyKey());
    if (editing) {
      setForm({
        recordType: editing.recordType, transactionDate: editing.transactionDate.slice(0, 10), documentDate: editing.documentDate?.slice(0, 10) ?? null,
        documentNo: editing.documentNo ?? '', categoryId: editing.categoryId ?? null, accountId: editing.accountId, targetAccountId: editing.targetAccountId ?? null,
        partyId: editing.memberId ? null : editing.partyId ?? null, memberId: editing.memberId ?? null, referrerPartyId: editing.referrerPartyId ?? null, branchId: editing.branchId ?? null, projectId: editing.projectId ?? null,
        referrerMemberId: lookups.parties.find((x) => x.id === editing.referrerPartyId)?.memberId ?? null,
        fundName: editing.fundName ?? '', tag: editing.tag ?? '', amount: editing.amount, description: editing.description ?? '',
        duesYear: editing.duesYear ?? null, duesMonth: editing.duesMonth ?? null, onlinePaymentCode: editing.onlinePaymentCode ?? '', post: false,
      });
      setPartyMode(editing.memberId || (!editing.partyId && recordType === 'income') ? 'member' : 'party');
      setShowMore(true);
    } else {
      const f = emptyForm(recordType);
      const firstAccount = lookups.accounts.find((a) => a.isActive);
      if (firstAccount) f.accountId = firstAccount.id;
      if (presetMemberId) f.memberId = presetMemberId;
      setForm(f);
      setPartyMode(presetMemberId || recordType === 'income' ? 'member' : 'party');
      setShowMore(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, editing?.id, recordType]);

  const set = <K extends keyof SaveRecordRequest>(k: K, v: SaveRecordRequest[K]) => setForm((f) => ({ ...f, [k]: v }));
  const num = (v: string | null) => (v ? Number(v) : null);
  const str = (v: number | null | undefined) => (v ? String(v) : null);

  const isDues = useMemo(() => {
    const c = lookups.categories.find((x) => x.id === form.categoryId);
    return !!c && (!!c.duesTracking && /aidat/i.test(c.name) || /aidat/i.test(c.name + (c.parentName ?? '')));
  }, [form.categoryId, lookups.categories]);

  const validate = (): string | null => {
    if (!form.transactionDate) return 'İşlem tarihi zorunludur.';
    if (recordType !== 'transfer' && !form.categoryId) return recordType === 'income' ? 'Gelir kategorisi seçin.' : 'Gider kategorisi seçin.';
    if (!form.accountId) return recordType === 'transfer' ? 'Kaynak hesabı seçin.' : 'Kasa/banka hesabını seçin.';
    if (recordType === 'transfer' && !form.targetAccountId) return 'Hedef hesabı seçin.';
    if (recordType === 'transfer' && form.targetAccountId === form.accountId) return 'Kaynak ve hedef hesap aynı olamaz.';
    if (!form.amount || form.amount <= 0) return 'Tutar sıfırdan büyük olmalıdır.';
    if (!!form.duesMonth !== !!form.duesYear) return 'Aidat yılı ve ayını birlikte seçin.';
    return null;
  };

  const submit = async (post: boolean) => {
    const v = validate();
    if (v) { setError(v); return; }
    setError(null);
    setSaving(post ? 'post' : 'draft');
    try {
      const payload: SaveRecordRequest = {
        ...form, recordType, post, idempotencyKey: editing ? undefined : idemKey,
        memberId: recordType === 'transfer' || partyMode !== 'member' ? null : form.memberId,
        partyId: recordType === 'transfer' || partyMode === 'member' ? null : form.partyId,
      };
      const saved = editing ? await service.updateRecord(editing.id, payload) : await service.createRecord(payload);
      toast.success(post ? 'Kayıt kesinleşti.' : 'Taslak kaydedildi.');
      onSaved(saved);
      onClose();
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally { setSaving(false); }
  };

  const accountData = lookups.accountOptions(form.accountId);
  const selectedAccount = lookups.accounts.find((a) => a.id === form.accountId);

  return (
    <>
      <Modal opened={opened} onClose={onClose} size="lg" centered title={<Text fw={600}>{titles[recordType][editing ? 1 : 0]}</Text>}>
        <Stack gap="sm">
          {error && <Alert color="red" icon={<IconInfoCircle size={16} />}>{error}</Alert>}
          <Group grow align="flex-start">
            <DateInput label="İşlem tarihi" required valueFormat="DD.MM.YYYY" locale="tr" value={form.transactionDate}
              onChange={(v) => set('transactionDate', v ? String(v).slice(0, 10) : '')} />
            <NumberInput label="Tutar (₺)" required min={0} decimalScale={2} thousandSeparator="." decimalSeparator="," hideControls
              value={form.amount || ''} onChange={(v) => set('amount', Number(v) || 0)} data-autofocus />
          </Group>

          {recordType === 'transfer' ? (
            <Group grow align="flex-start">
              <Select label="Kaynak hesap" required searchable data={accountData} value={str(form.accountId)} onChange={(v) => set('accountId', Number(v) || 0)}
                description={selectedAccount ? `Bakiye: ${formatMoney(selectedAccount.balance)}` : undefined} />
              <Select label="Hedef hesap" required searchable data={lookups.accountOptions(form.targetAccountId).filter((o) => o.value !== str(form.accountId))}
                value={str(form.targetAccountId)} onChange={(v) => set('targetAccountId', num(v))} />
            </Group>
          ) : (
            <Group grow align="flex-start">
              <Select label={recordType === 'income' ? 'Gelir kategorisi' : 'Gider kategorisi'} required searchable
                data={lookups.categoryOptions(recordType, form.categoryId)} value={str(form.categoryId)} onChange={(v) => set('categoryId', num(v))} />
              <Select label={recordType === 'income' ? 'Paranın girdiği kasa/banka' : 'Ödemenin çıktığı kasa/banka'} required searchable
                data={accountData} value={str(form.accountId)} onChange={(v) => set('accountId', Number(v) || 0)}
                description={selectedAccount ? `Bakiye: ${formatMoney(selectedAccount.balance)}` : undefined} />
            </Group>
          )}

          {recordType !== 'transfer' && (
            <Stack gap={6}>
              <Group justify="space-between" align="center">
                <Text size="sm" fw={500}>{recordType === 'income' ? 'Parayı veren (ödeyen)' : 'Parayı alan (ödenen)'}</Text>
                <SegmentedControl size="xs" value={partyMode} onChange={(v) => setPartyMode(v as 'member' | 'party')}
                  data={[{ value: 'member', label: 'Üye' }, { value: 'party', label: recordType === 'income' ? 'Cari (üye olmayan bağışçı)' : 'Cari (tedarikçi, firma)' }]} />
              </Group>
              {partyMode === 'member' ? (
                <MemberSelect label={null} value={form.memberId} onChange={(id) => set('memberId', id)}
                  description={form.memberId ? <Anchor size="xs" href={`/member-finance?memberId=${form.memberId}`} target="_blank">Üye kartını aç (Finans)</Anchor> : 'İsteğe bağlı. Üye no ile bağlanır, ad değişse de geçmiş korunur.'} />
              ) : (
                <Group align="flex-end" gap="xs" wrap="nowrap">
                  <Select style={{ flex: 1 }} searchable clearable data={lookups.partyOptions([form.partyId])} value={str(form.partyId)} onChange={(v) => set('partyId', num(v))} />
                  <Tooltip label="Yeni cari kart"><ActionIcon size="lg" variant="light" onClick={() => setPartyModal('party')}><IconPlus size={16} /></ActionIcon></Tooltip>
                </Group>
              )}
            </Stack>
          )}

          {isDues && (
            <Group grow>
              <NumberInput label="Aidat yılı" min={2000} max={2100} value={form.duesYear ?? ''} onChange={(v) => set('duesYear', v === '' ? null : Number(v))} />
              <Select label="Aidat ayı" data={monthOptions} clearable value={str(form.duesMonth)} onChange={(v) => set('duesMonth', num(v))} />
            </Group>
          )}

          <Textarea label="Açıklama" autosize minRows={2} value={form.description ?? ''} onChange={(e) => set('description', e.currentTarget.value)} />

          <Button variant="subtle" size="xs" onClick={() => setShowMore((s) => !s)} leftSection={showMore ? <IconChevronUp size={14} /> : <IconChevronDown size={14} />} w="fit-content">
            Ek bilgiler (belge, şube, proje, fon)
          </Button>
          <Collapse in={showMore}>
            <Stack gap="sm">
              <Group grow>
                <TextInput label={recordType === 'income' ? 'Makbuz / belge no' : recordType === 'expense' ? 'Fatura / dekont no' : 'Dekont no'}
                  value={form.documentNo ?? ''} onChange={(e) => set('documentNo', e.currentTarget.value)} />
                <DateInput label="Belge tarihi" valueFormat="DD.MM.YYYY" locale="tr" clearable value={form.documentDate ?? null}
                  onChange={(v) => set('documentDate', v ? String(v).slice(0, 10) : null)} />
              </Group>
              <Group grow>
                <Select label="Şube / birim" clearable searchable data={lookups.branches} value={str(form.branchId)} onChange={(v) => set('branchId', num(v))} />
                <Select label="Proje / faaliyet" clearable searchable data={lookups.projects} value={str(form.projectId)} onChange={(v) => set('projectId', num(v))} />
              </Group>
              <Group grow>
                <TextInput label="Fon / kampanya" placeholder="ör. Burs fonu" value={form.fundName ?? ''} onChange={(e) => set('fundName', e.currentTarget.value)} />
                <TextInput label="Özel etiket" value={form.tag ?? ''} onChange={(e) => set('tag', e.currentTarget.value)} />
              </Group>
              {recordType === 'income' && (
                <Group grow align="flex-end">
                  <MemberSelect label="Referans üye (ödeyen değil)" value={form.referrerMemberId}
                    onChange={(id) => { set('referrerMemberId', id); if (id) set('referrerPartyId', null); }}
                    description="Bağışa vesile olan üye. Ödeyen kişi yukarıda seçilir." />
                  <TextInput label="Online ödeme kodu" value={form.onlinePaymentCode ?? ''} onChange={(e) => set('onlinePaymentCode', e.currentTarget.value)} />
                </Group>
              )}
              <Text size="xs" c="dimmed">Evrak ekleme (fiş, dekont, makbuz) 4. aşamada bu forma eklenecek.</Text>
            </Stack>
          </Collapse>

          <Divider />
          <Group justify="space-between">
            <Text size="xs" c="dimmed">Taslak kayıt kasa bakiyesini ve raporları etkilemez.</Text>
            <Group gap="xs">
              <Button variant="default" onClick={onClose}>Kapat</Button>
              <Button variant="light" loading={saving === 'draft'} disabled={!!saving} onClick={() => submit(false)}>Taslak Kaydet</Button>
              <Button loading={saving === 'post'} disabled={!!saving} onClick={() => submit(true)}>Kesinleştir</Button>
            </Group>
          </Group>
        </Stack>
      </Modal>
      <PartyFormModal opened={!!partyModal} onClose={() => setPartyModal(null)}
        defaultRoles={partyModal === 'referrer' ? ['referrer'] : recordType === 'income' ? ['donor'] : ['supplier']}
        onSaved={(p) => {
          lookups.setParties((prev) => [...prev, p].sort((a, b) => a.name.localeCompare(b.name, 'tr')));
          if (partyModal === 'referrer') set('referrerPartyId', p.id); else set('partyId', p.id);
        }} />
    </>
  );
}
