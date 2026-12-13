import { useEffect, useState } from 'react';
import { Modal, Stack, Group, Button, Select, TextInput, Textarea, SimpleGrid, SegmentedControl, Text } from '@mantine/core';
import { useStockService, stockApiError, type StockItem, type TrackingType } from '~/services/stockManagementService';
import { useStockOptions, useStockInvalidate } from './useStockOptions';
import { FormErrors } from './FormErrors';
import { validateItem, hasErrors, LIMITS, type FieldErrors } from './stockValidation';
import { toast } from '~/utils/toastMessages';

/** Malzeme kartı: ürün adı, kodu, kategori, ölçü birimi, takip türü, açıklama. */
export function ItemFormModal({ opened, onClose, item, onSaved }: { opened: boolean; onClose: () => void; item?: StockItem | null; onSaved?: (i: StockItem) => void }) {
  const service = useStockService();
  const opts = useStockOptions();
  const invalidate = useStockInvalidate();
  const [f, setF] = useState({ code: '', name: '', categoryId: null as string | null, newCategory: '', unit: 'Adet', trackingType: 'consumable' as TrackingType, description: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fe, setFe] = useState<FieldErrors>({});
  useEffect(() => {
    if (!opened) return;
    setError(null); setFe({});
    setF({ code: item?.code ?? '', name: item?.name ?? '', categoryId: item?.categoryId ? String(item.categoryId) : null, newCategory: '', unit: item?.unit ?? 'Adet',
      trackingType: item?.trackingType ?? 'consumable', description: item?.description ?? '' });
  }, [opened, item]);
  const data = () => ({ code: f.code.trim(), name: f.name.trim(), categoryId: f.categoryId ? Number(f.categoryId) : null, newCategoryName: f.newCategory.trim() || null,
    unit: f.unit, trackingType: f.trackingType, description: f.description.trim() || null });
  const save = async () => {
    setError(null);
    const errs = validateItem(data(), opts.units);
    setFe(errs);
    if (hasErrors(errs)) return;
    setBusy(true);
    try {
      const r = await service.saveItem(data(), item?.id);
      toast.success('Malzeme kaydedildi.'); invalidate(); onSaved?.(r); onClose();
    } catch (e) { setError(stockApiError(e)); } finally { setBusy(false); }
  };
  const help: Record<TrackingType, string> = {
    consumable: 'Kullanıldıkça tükenir (su, kâğıt). Sarf çıkışı ve sarf iadesi yapılır.',
    quantityLoan: 'Adetle emanet / zimmet verilir ve iade alınır (sandalye, masa).',
    serialLoan: 'Her cihaz seri numarasıyla ayrı izlenir (projektör, bilgisayar).',
  };
  return (
    <Modal opened={opened} onClose={onClose} title={item ? 'Malzeme Kartını Düzenle' : 'Yeni Malzeme'} size="lg">
      <Stack gap="sm">
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
          <TextInput label="Ürün adı" required value={f.name} error={fe.name} maxLength={LIMITS.itemName} onChange={(e) => setF({ ...f, name: e.currentTarget.value })} />
          <TextInput label="Ürün kodu" required value={f.code} error={fe.code} maxLength={LIMITS.itemCode} description="Harf, rakam ve . _ / - (boşluksuz)"
            onChange={(e) => setF({ ...f, code: e.currentTarget.value.toLocaleUpperCase('tr-TR').replace(/\s/g, '') })} />
          <Select label="Kategori" data={opts.categories} value={f.categoryId} onChange={(v) => setF({ ...f, categoryId: v, newCategory: '' })} searchable clearable />
          <TextInput label="veya yeni kategori" value={f.newCategory} error={fe.newCategory} maxLength={LIMITS.categoryName} onChange={(e) => setF({ ...f, newCategory: e.currentTarget.value, categoryId: null })} />
          <Select label="Ölçü birimi" required data={opts.units} value={f.unit} error={fe.unit} allowDeselect={false} onChange={(v) => setF({ ...f, unit: v ?? 'Adet' })} searchable
            description={item && (item.total > 0) ? 'Hareket görmüş malzemede birim değiştirilemez' : undefined} disabled={!!item && item.total > 0} />
        </SimpleGrid>
        <div>
          <Text size="sm" fw={500} mb={4}>Takip türü</Text>
          <SegmentedControl fullWidth data={[{ value: 'consumable', label: 'Sarf' }, { value: 'quantityLoan', label: 'Adet Bazlı Emanet' }, { value: 'serialLoan', label: 'Seri Numaralı Emanet' }]}
            value={f.trackingType} onChange={(v) => setF({ ...f, trackingType: v as TrackingType })} disabled={!!item && item.total > 0} />
          <Text size="xs" c="dimmed" mt={4}>{help[f.trackingType]}</Text>
        </div>
        <Textarea label="Açıklama" autosize minRows={1} value={f.description} error={fe.description} maxLength={LIMITS.itemDescription} onChange={(e) => setF({ ...f, description: e.currentTarget.value })} />
        <FormErrors errors={error} />
        <Group justify="flex-end"><Button variant="default" onClick={onClose}>Vazgeç</Button><Button loading={busy} onClick={save}>Kaydet</Button></Group>
      </Stack>
    </Modal>
  );
}
