import { useEffect, useState } from 'react';
import { Modal, Stack, Group, Button, Select, TextInput, NumberInput, Textarea, SimpleGrid, Paper, Text, ActionIcon, SegmentedControl, Badge } from '@mantine/core';
import { IconPlus, IconTrash } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '~/authContext';
import { stockApiError, newRequestId } from '~/services/stockManagementService';
import { useStockRequestService, requestChannelOf, type StockRequest, type SaveStockRequest } from '~/services/stockRequestService';
import { FormErrors } from './FormErrors';
import { validateRequest, hasErrors, errorList, isCountUnit, stockLimitError, LIMITS, MAX_REQUEST_LINES, type FieldErrors, type RequestLineInput } from './stockValidation';
import { toast } from '~/utils/toastMessages';

const blank = (): RequestLineInput => ({ key: newRequestId(), mode: 'catalog', itemId: null, itemName: '', unit: 'Adet', quantity: '', note: '' });

/** Ürün talebi oluşturma / düzenleme (talep eden: temsilcilik ve üniversite paneli). */
export function RequestFormModal({ opened, onClose, edit, onSaved }: { opened: boolean; onClose: () => void; edit?: StockRequest | null; onSaved?: (r: StockRequest) => void }) {
  const service = useStockRequestService();
  const { currentUser } = useAuthStore();
  const catalogQ = useQuery({ queryKey: ['stockRequestCatalog'], queryFn: () => service.getCatalog(), enabled: opened, staleTime: 60000 });
  const catalog = catalogQ.data;
  const today = catalog?.today ?? new Date().toISOString().slice(0, 10);
  const [h, setH] = useState({ activity: '', purpose: '', neededBy: '', phone: '', note: '' });
  const [lines, setLines] = useState<RequestLineInput[]>([blank()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fe, setFe] = useState<FieldErrors>({});
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (!opened) return;
    setError(null); setFe({}); setChecked(false);
    setH({ activity: edit?.activity ?? '', purpose: edit?.purpose ?? '', neededBy: edit?.neededBy?.slice(0, 10) ?? '', phone: edit?.contactPhone ?? currentUser?.phone ?? '', note: edit?.note ?? '' });
    setLines(edit?.lines.length
      ? edit.lines.map((l) => ({ key: newRequestId(), mode: l.itemId ? 'catalog' : 'manual', itemId: l.itemId ?? null, itemName: l.itemName, unit: l.unit, quantity: l.requestedQuantity, note: l.note ?? '' }))
      : [blank()]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, edit]);

  const itemOf = (id: number | null) => catalog?.items.find((i) => i.id === id);
  const unitOf = (l: RequestLineInput) => (l.mode === 'catalog' ? itemOf(l.itemId)?.unit : l.unit);
  const availableOf = (l: RequestLineInput) => (l.mode === 'catalog' ? itemOf(l.itemId)?.available : undefined);
  const validate = () => validateRequest(h, lines, today, unitOf, availableOf);
  useEffect(() => { if (checked) setFe(validate()); }, [h, lines, checked, catalog]); // eslint-disable-line react-hooks/exhaustive-deps
  const update = (k: string, p: Partial<RequestLineInput>) => setLines((ls) => ls.map((l) => (l.key === k ? { ...l, ...p } : l)));
  // Stoktan fazla talep gönderilemez: hata gönderimden önce de (yazarken) gösterilir
  const limitOf = (l: RequestLineInput) => {
    const it = l.mode === 'catalog' ? itemOf(l.itemId) : undefined;
    return it ? stockLimitError(l.quantity, it.available, it.unit, it.name, 'talep edilen') : null;
  };

  const submit = async () => {
    setError(null);
    const errs = validate();
    setChecked(true); setFe(errs);
    if (hasErrors(errs)) return;
    const data: SaveStockRequest = {
      channel: requestChannelOf(currentUser?.userType), contactPhone: h.phone.trim() || null, activity: h.activity.trim() || null, purpose: h.purpose.trim() || null,
      neededBy: h.neededBy || null, note: h.note.trim() || null,
      lines: lines.map((l) => ({
        itemId: l.mode === 'catalog' ? l.itemId : null, itemName: l.mode === 'manual' ? l.itemName.trim() : null, unit: l.mode === 'manual' ? l.unit : null,
        quantity: Number(l.quantity), note: l.note.trim() || null,
      })),
    };
    setBusy(true);
    try {
      const r = edit ? await service.update(edit.id, data) : await service.create(data);
      toast.success(edit ? 'Talep güncellendi.' : `${r.requestNo} numaralı talebiniz iletildi. Onaylandığında bu ekranda görebilirsiniz.`);
      onSaved?.(r); onClose();
    } catch (e) { setError(stockApiError(e)); } finally { setBusy(false); }
  };

  // Stokta olmayan ürün seçilemez (talep edilemez)
  const itemOptions = (catalog?.items ?? []).map((i) => ({
    value: String(i.id), label: `${i.name} (${i.code})${i.categoryName ? ` · ${i.categoryName}` : ''}${i.available > 0 ? '' : ' — stokta yok'}`, disabled: i.available <= 0,
  }));
  return (
    <Modal opened={opened} onClose={onClose} title={edit ? `Talebi düzenle · ${edit.requestNo}` : 'Yeni Ürün Talebi'} size="70rem" fullScreen={typeof window !== 'undefined' && window.innerWidth < 640}>
      <Stack gap="sm">
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="xs">
          <TextInput label="Faaliyet" placeholder="Ör. Gençlik Buluşması" value={h.activity} error={fe.activity} maxLength={LIMITS.activity} onChange={(e) => setH({ ...h, activity: e.currentTarget.value })} />
          <TextInput label="Kullanım amacı" description="Faaliyet veya amaçtan biri zorunlu" value={h.purpose} error={fe.purpose} maxLength={LIMITS.purpose} onChange={(e) => setH({ ...h, purpose: e.currentTarget.value })} />
          <TextInput type="date" label="İhtiyaç tarihi" min={today} value={h.neededBy} error={fe.neededBy} onChange={(e) => setH({ ...h, neededBy: e.currentTarget.value })} />
          <TextInput type="tel" label="İletişim telefonu" placeholder="05xx xxx xx xx" value={h.phone} error={fe.phone} maxLength={LIMITS.phone} onChange={(e) => setH({ ...h, phone: e.currentTarget.value })} />
        </SimpleGrid>

        <Stack gap="xs">
          {lines.map((l, i) => {
            const it = itemOf(l.itemId);
            const unit = unitOf(l) ?? 'Adet';
            const err = (f: string) => fe[`${l.key}.${f}`];
            return (
              <Paper key={l.key} withBorder p="sm" radius="md" style={Object.keys(fe).some((k) => k.startsWith(`${l.key}.`)) ? { borderColor: 'var(--mantine-color-red-5)' } : undefined}>
                <Group justify="space-between" mb={6}>
                  <Group gap={6}><Text fw={600} size="sm">{i + 1}. ürün</Text>{it && <Badge size="xs" variant="light" tt="none">{it.trackingLabel}</Badge>}</Group>
                  <Group gap={6}>
                    <SegmentedControl size="xs" value={l.mode} data={[{ value: 'catalog', label: 'Listeden seç' }, { value: 'manual', label: 'Listede yok' }]}
                      onChange={(v) => update(l.key, { mode: v as RequestLineInput['mode'], itemId: null, itemName: '', unit: 'Adet' })} />
                    {lines.length > 1 && <ActionIcon variant="subtle" color="red" aria-label="Satırı sil" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}><IconTrash size={16} /></ActionIcon>}
                  </Group>
                </Group>
                <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="xs">
                  {l.mode === 'catalog' ? (
                    <Select label="Ürün" required searchable data={itemOptions} value={l.itemId ? String(l.itemId) : null} error={err('item')}
                      nothingFoundMessage={catalogQ.isLoading ? 'Yükleniyor…' : 'Bulunamadı — "Listede yok" ile yazabilirsiniz'}
                      onChange={(v) => update(l.key, { itemId: v ? Number(v) : null })} />
                  ) : (
                    <>
                      <TextInput label="Ürün adı" required value={l.itemName} error={err('item')} maxLength={LIMITS.itemName} placeholder="İstediğiniz ürünü tarif edin"
                        onChange={(e) => update(l.key, { itemName: e.currentTarget.value })} />
                      <Select label="Birim" data={catalog?.units ?? ['Adet']} value={l.unit} allowDeselect={false} onChange={(v) => update(l.key, { unit: v ?? 'Adet' })} />
                    </>
                  )}
                  <NumberInput label={`Miktar (${unit})`} required min={0} max={LIMITS.maxQuantity} allowNegative={false} decimalScale={isCountUnit(unit) ? 0 : 3}
                    thousandSeparator="." decimalSeparator="," value={l.quantity} error={err('quantity') ?? limitOf(l) ?? undefined}
                    onChange={(v) => update(l.key, { quantity: typeof v === 'number' ? v : '' })}
                    description={it ? (it.available > 0 ? `Stokta: ${it.available.toLocaleString('tr-TR')} ${it.unit}` : 'Stokta yok') : undefined} />
                  <TextInput label="Açıklama" placeholder="Renk, beden, model vb." value={l.note} error={err('note')} maxLength={LIMITS.lineNote} onChange={(e) => update(l.key, { note: e.currentTarget.value })} />
                </SimpleGrid>

              </Paper>
            );
          })}
          <Group>
            <Button variant="default" size="xs" leftSection={<IconPlus size={14} />} disabled={lines.length >= MAX_REQUEST_LINES} onClick={() => setLines((ls) => [...ls, blank()])}>Ürün ekle</Button>
            {fe.lines && <Text size="xs" c="red">{fe.lines}</Text>}
          </Group>
        </Stack>
        <Textarea label="Not" autosize minRows={1} value={h.note} error={fe.note} maxLength={LIMITS.note} onChange={(e) => setH({ ...h, note: e.currentTarget.value })} />
        {hasErrors(fe) && <FormErrors errors={errorList(fe)} />}
        <FormErrors errors={error} />
        {catalogQ.error && <FormErrors errors={stockApiError(catalogQ.error)} title="Ürün listesi yüklenemedi" />}
        <Group justify="flex-end" gap="xs">
          <Button variant="default" onClick={onClose}>Vazgeç</Button>
          <Button loading={busy} onClick={submit}>{edit ? 'Kaydet' : 'Talebi Gönder'}</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
