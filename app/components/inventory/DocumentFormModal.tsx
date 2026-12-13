import { useEffect, useMemo, useState } from 'react';
import {
  Modal, Stack, Group, Button, Select, TextInput, NumberInput, SegmentedControl, Paper, Text, ActionIcon, SimpleGrid, MultiSelect, TagsInput,
  Textarea, Checkbox, Badge, Divider, Alert, Anchor,
} from '@mantine/core';
import { IconPlus, IconTrash, IconInfoCircle, IconChevronDown, IconChevronUp } from '@tabler/icons-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  useStockService, stockApiError, newRequestId, fmtQty, trackingLabels, type DocType, type LineType, type SaveDocument, type StockDocument, type StockItem, type StockRow,
} from '~/services/stockManagementService';
import { StockMemberSelect } from '~/components/inventory/StockMemberSelect';
import { useStockOptions, useStockItems, useStockInvalidate } from './useStockOptions';
import { PlaceSelect, SourceSelect, useAvailableAt, type Place } from './PlaceSelect';
import { FormErrors } from './FormErrors';
import { validateDocument, hasErrors, errorList, isCountUnit, LIMITS, type FieldErrors } from './stockValidation';
import { toast } from '~/utils/toastMessages';

export type FormDocType = 'issue' | 'receipt' | 'transfer' | 'adjustment';
export interface DocumentDefaults {
  warehouseId?: number | null; locationId?: number | null; itemId?: number | null; recipientMemberId?: number | null;
  /** Ürün talebinden teslim: satırlar (onaylanan miktarlar), teslim alan ve talep bağlantısı. */
  lines?: { itemId: number; quantity: number; note?: string | null }[];
  recipient?: { kind: 'member' | 'person' | 'unit'; memberId?: number | null; name?: string | null; org?: string | null; phone?: string | null; activity?: string | null; purpose?: string | null; note?: string | null };
  stockRequestId?: number | null; stockRequestNo?: string | null;
}

interface LineState {
  key: string; itemId: number | null; lineType: LineType; quantity: number | ''; serialIds: string[]; serialNumbers: string[];
  source: Place; target: Place; loanKind: 'temporary' | 'assignment'; dueDate: string; condition: string; accessories: string; note: string; reason: string; more: boolean;
}
const noPlace: Place = { warehouseId: null, locationId: null };
const titles: Record<FormDocType, string> = { issue: 'Teslim Fişi (emanet / zimmet / sarf)', receipt: 'Stok Girişi', transfer: 'Transfer', adjustment: 'Düzeltme / Sayım / Bakım' };
const defaultLineType = (t: FormDocType, item?: StockItem): LineType =>
  t === 'issue' ? (item?.trackingType === 'consumable' ? 'consume' : 'loan') : t === 'receipt' ? 'in' : t === 'transfer' ? 'transfer' : 'adjustOut';
const adjustTypes = [
  { value: 'adjustIn', label: 'Sayım fazlası (giriş)' }, { value: 'adjustOut', label: 'Sayım eksiği (düşüm)' },
  { value: 'toMaintenance', label: 'Bakıma al' }, { value: 'fromMaintenance', label: 'Bakımdan çıkar' }, { value: 'scrap', label: 'Hurda / kayıp (bakımdan)' },
];
const needsSource = (t: LineType) => ['loan', 'consume', 'transfer', 'adjustOut', 'toMaintenance', 'fromMaintenance', 'scrap'].includes(t);
const needsTarget = (t: LineType) => ['in', 'adjustIn', 'transfer', 'fromMaintenance'].includes(t);
const srcBucketOf = (t: LineType): 'available' | 'maintenance' => (['fromMaintenance', 'scrap'].includes(t) ? 'maintenance' : 'available');

function LineEditor({ docType, line, items, onChange, onRemove, canRemove, index, errors, docDate, defaultSource }: {
  docType: FormDocType; line: LineState; items: StockItem[]; onChange: (p: Partial<LineState>) => void; onRemove: () => void; canRemove: boolean; index: number;
  errors: FieldErrors; docDate: string; defaultSource: Place;
}) {
  const service = useStockService();
  const item = items.find((i) => i.id === line.itemId);
  const serial = item?.trackingType === 'serialLoan';
  const srcBucket = srcBucketOf(line.lineType);
  const available = useAvailableAt(line.itemId, line.source, srcBucket);
  const err = (f: string) => errors[`${line.key}.${f}`];
  const serialsQ = useQuery({
    queryKey: ['stockSerials', line.itemId, line.source.warehouseId, line.source.locationId, srcBucket],
    queryFn: () => service.getSerials({ itemId: line.itemId!, warehouseId: line.source.warehouseId!, status: srcBucket }),
    enabled: serial && !!line.itemId && !!line.source.warehouseId && needsSource(line.lineType),
  });
  const serialOptions = (serialsQ.data ?? []).filter((s) => (s.locationId ?? null) === (line.source.locationId ?? null)).map((s) => ({ value: String(s.id), label: s.serialNo }));
  const typeOptions = docType === 'issue'
    ? [{ value: 'loan', label: 'Emanet / Zimmet', disabled: item?.trackingType === 'consumable' }, { value: 'consume', label: 'Sarf', disabled: !!item && item.trackingType !== 'consumable' }]
    : docType === 'adjustment' ? adjustTypes : [];
  const overAvailable = needsSource(line.lineType) && typeof line.quantity === 'number' && line.quantity > available && !!line.source.warehouseId;
  return (
    <Paper withBorder p="sm" radius="md" data-testid={`line-${index}`} style={Object.keys(errors).some((k) => k.startsWith(`${line.key}.`)) ? { borderColor: 'var(--mantine-color-red-5)' } : undefined}>
      <Group justify="space-between" mb={6}>
        <Group gap={6}><Text fw={600} size="sm">{index + 1}. satır</Text>{item && <Badge size="xs" variant="light" tt="none">{trackingLabels[item.trackingType]}</Badge>}</Group>
        {canRemove && <ActionIcon variant="subtle" color="red" aria-label="Satırı sil" onClick={onRemove}><IconTrash size={16} /></ActionIcon>}
      </Group>
      <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="xs">
        <Select label="Ürün / Malzeme" required searchable data={items.filter((i) => i.isActive || i.id === line.itemId).map((i) => ({ value: String(i.id), label: `${i.name} (${i.code})` }))}
          value={line.itemId ? String(line.itemId) : null} nothingFoundMessage="Malzeme bulunamadı" error={err('item')}
          onChange={(v) => {
            const it = items.find((i) => i.id === Number(v));
            const lineType = docType === 'adjustment' ? line.lineType : defaultLineType(docType, it);
            // Malzeme değişince eski kaynak konum geçersiz kalabilir: varsayılan konuma (yoksa boşa) döner
            onChange({ itemId: v ? Number(v) : null, serialIds: [], serialNumbers: [], lineType, source: needsSource(lineType) ? defaultSource : noPlace });
          }} />
        {typeOptions.length > 0 && (
          <Select label="Hareket türü" required data={typeOptions} value={line.lineType} allowDeselect={false}
            onChange={(v) => v && onChange({ lineType: v as LineType, serialIds: [], source: srcBucketOf(v as LineType) === srcBucket ? line.source : noPlace })} />
        )}
        {needsSource(line.lineType) && (
          <SourceSelect itemId={line.itemId} bucket={srcBucket} value={line.source} required error={err('source')} onChange={(p) => onChange({ source: p, serialIds: [] })} />
        )}
        {needsTarget(line.lineType) && (
          <PlaceSelect label={line.lineType === 'transfer' ? 'Hedef konum' : 'Giriş konumu'} required={line.lineType !== 'fromMaintenance'} value={line.target} onChange={(p) => onChange({ target: p })}
            error={err('target')} description={line.lineType === 'fromMaintenance' ? 'Boş bırakılırsa aynı konuma döner' : undefined} />
        )}
        {serial && needsSource(line.lineType) ? (
          <MultiSelect label="Seri numaraları" required data={serialOptions} value={line.serialIds} onChange={(v) => onChange({ serialIds: v })} searchable error={err('serial')}
            placeholder={line.source.warehouseId ? (serialOptions.length ? 'Cihaz seçin' : 'Bu konumda cihaz yok') : 'Önce kaynak konum'} />
        ) : serial ? (
          <TagsInput label="Seri numaraları" required description="Her cihaz için seri numarası yazıp Enter'a basın" value={line.serialNumbers} error={err('serial')}
            onChange={(v) => onChange({ serialNumbers: v.map((s) => s.trim()).filter(Boolean) })} maxTags={LIMITS.maxLines} />
        ) : (
          <NumberInput label={`Miktar${item ? ` (${item.unit})` : ''}`} required min={0} max={LIMITS.maxQuantity} decimalScale={isCountUnit(item?.unit) ? 0 : 3} thousandSeparator="." decimalSeparator="," value={line.quantity}
            allowNegative={false} onChange={(v) => onChange({ quantity: typeof v === 'number' ? v : '' })}
            description={needsSource(line.lineType) && line.source.warehouseId ? `Konumda ${srcBucket === 'available' ? 'kullanılabilir' : 'bakımda'}: ${fmtQty(available)}` : undefined}
            error={err('quantity') ?? (overAvailable ? 'Kullanılabilir miktarı aşıyor' : undefined)} />
        )}
        {line.lineType === 'loan' && (
          <>
            <SegmentedControl data={[{ value: 'temporary', label: 'Emanet' }, { value: 'assignment', label: 'Zimmet' }]} value={line.loanKind}
              onChange={(v) => onChange({ loanKind: v as LineState['loanKind'] })} mt={{ base: 0, sm: 24 }} />
            <TextInput type="date" label={line.loanKind === 'assignment' ? 'İade tarihi (isteğe bağlı)' : 'İade tarihi'} required={line.loanKind === 'temporary'}
              min={docDate || undefined} value={line.dueDate} error={err('dueDate')} onChange={(e) => onChange({ dueDate: e.currentTarget.value })} />
          </>
        )}
        {['adjustIn', 'adjustOut', 'scrap'].includes(line.lineType) && (
          <TextInput label="Gerekçe" required description="Genel gerekçe yazıldıysa boş bırakılabilir" value={line.reason} error={err('reason')} maxLength={LIMITS.reason}
            onChange={(e) => onChange({ reason: e.currentTarget.value })} />
        )}
      </SimpleGrid>
      <Anchor component="button" type="button" size="xs" mt={6} onClick={() => onChange({ more: !line.more })}>
        <Group gap={2}>{line.more ? <IconChevronUp size={12} /> : <IconChevronDown size={12} />}Kondisyon, aksesuar ve satır notu</Group>
      </Anchor>
      {(line.more || err('condition') || err('accessories') || err('note')) && (
        <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="xs" mt={6}>
          <TextInput label="Kondisyon" placeholder="Ör. sağlam, çizik var" value={line.condition} error={err('condition')} maxLength={LIMITS.condition} onChange={(e) => onChange({ condition: e.currentTarget.value })} />
          <TextInput label="Aksesuar" placeholder="Ör. kumanda, kablo" value={line.accessories} error={err('accessories')} maxLength={LIMITS.accessories} onChange={(e) => onChange({ accessories: e.currentTarget.value })} />
          <TextInput label="Satır notu" value={line.note} error={err('note')} maxLength={LIMITS.lineNote} onChange={(e) => onChange({ note: e.currentTarget.value })} />
        </SimpleGrid>
      )}
    </Paper>
  );
}

/** Stok girişi, teslim fişi (emanet + sarf aynı fişte), transfer ve düzeltme fişi. Teslim alan ve faaliyet bir kez girilir. */
export function DocumentFormModal({ opened, onClose, docType, defaults, onSaved }: {
  opened: boolean; onClose: () => void; docType: FormDocType; defaults?: DocumentDefaults; onSaved?: (d: StockDocument) => void;
}) {
  const service = useStockService();
  const qc = useQueryClient();
  const opts = useStockOptions();
  const { items } = useStockItems();
  const invalidate = useStockInvalidate();
  const [requestId, setRequestId] = useState(newRequestId());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [checked, setChecked] = useState<boolean | null>(null); // son doğrulama modu (null: henüz gönderilmedi)
  const [kind, setKind] = useState<'member' | 'person' | 'unit'>('member');
  const [h, setH] = useState({ memberId: null as number | null, name: '', org: '', title: '', phone: '', actual: '', unitKey: null as string | null, activity: '', purpose: '',
    deliveredBy: null as string | null, deliveredByTitle: '', note: '', date: '', shipment: false, reason: '' });
  const today = opts.today?.slice(0, 10) ?? '';
  const defaultSource: Place = defaults?.warehouseId ? { warehouseId: defaults.warehouseId, locationId: defaults.locationId ?? null } : noPlace;
  const blankLine = (it?: StockItem): LineState => ({
    key: newRequestId(), itemId: it?.id ?? null, lineType: defaultLineType(docType, it), quantity: '', serialIds: [], serialNumbers: [],
    source: needsSource(defaultLineType(docType, it)) ? defaultSource : noPlace,
    target: defaults?.warehouseId && docType !== 'transfer' ? defaultSource : noPlace,
    loanKind: 'temporary', dueDate: '', condition: '', accessories: '', note: '', reason: '', more: false,
  });
  const [lines, setLines] = useState<LineState[]>([]);

  useEffect(() => {
    if (!opened) return;
    const rc = defaults?.recipient;
    setRequestId(newRequestId()); setError(null); setFieldErrors({}); setChecked(null); setKind(rc?.kind ?? 'member');
    setH({ memberId: rc?.memberId ?? defaults?.recipientMemberId ?? null, name: rc?.name ?? '', org: rc?.org ?? '', title: '', phone: rc?.phone ?? '', actual: '', unitKey: null,
      activity: rc?.activity ?? '', purpose: rc?.purpose ?? '', deliveredBy: opts.userId ? String(opts.userId) : null, deliveredByTitle: '', note: rc?.note ?? '', date: today, shipment: false, reason: '' });
    if (defaults?.lines?.length) {
      // Talepten gelen satırlar: sarf → sarf çıkışı, diğerleri emanet; seri numaralı cihazlar teslimde seçilir
      setLines(defaults.lines.map((x) => {
        const it = items.find((i) => i.id === x.itemId);
        return { ...blankLine(it), itemId: x.itemId, quantity: it?.trackingType === 'serialLoan' ? '' : x.quantity, note: x.note ?? '', more: !!x.note };
      }));
    } else setLines([blankLine(items.find((i) => i.id === defaults?.itemId))]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened]);

  // Malzeme listesi modal açıldıktan sonra yüklenirse varsayılan malzemeyi ilk satıra yerleştir
  useEffect(() => {
    if (!opened || !defaults?.itemId || !items.length) return;
    setLines((ls) => (ls.length === 1 && !ls[0].itemId ? [blankLine(items.find((i) => i.id === defaults.itemId))] : ls));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.length, opened]);

  const set = (p: Partial<typeof h>) => setH((x) => ({ ...x, ...p }));
  const update = (k: string, p: Partial<LineState>) => setLines((ls) => ls.map((l) => (l.key === k ? { ...l, ...p } : l)));
  const hasLoan = useMemo(() => lines.some((l) => l.lineType === 'loan'), [lines]);

  const availableOf = (l: Pick<LineState, 'itemId' | 'source' | 'lineType'>) => {
    const rows = qc.getQueryData<StockRow[]>(['stockRows', 'source', l.itemId]);
    if (!rows) return undefined;
    const r = rows.find((x) => x.warehouseId === l.source.warehouseId && (x.locationId ?? null) === (l.source.locationId ?? null));
    return r ? (srcBucketOf(l.lineType) === 'available' ? r.available : r.maintenance) : 0;
  };
  const validate = (post: boolean) => validateDocument({ ...h, docType, kind }, lines, post, today, (id) => items.find((i) => i.id === id), availableOf);

  // İlk gönderim denemesinden sonra hatalar yazdıkça güncellenir
  useEffect(() => {
    if (checked === null) return;
    setFieldErrors(validate(checked));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h, lines, kind, checked]);

  const build = (post: boolean): SaveDocument => ({
    docType: docType as DocType, post, clientRequestId: requestId, docDate: h.date || null, note: h.note.trim() || null, reason: h.reason.trim() || null,
    transferMode: docType === 'transfer' ? (h.shipment ? 'shipment' : 'direct') : null,
    ...(docType === 'issue' ? {
      recipientKind: kind, recipientMemberId: kind === 'member' ? h.memberId : null, recipientName: kind === 'member' ? null : h.name.trim() || null,
      recipientOrg: kind === 'member' ? null : h.org.trim() || null, recipientTitle: h.title.trim() || null, recipientPhone: kind === 'member' ? null : h.phone.trim() || null,
      actualReceiverName: h.actual.trim() || null, unitKey: h.unitKey, activity: h.activity.trim() || null, purpose: h.purpose.trim() || null,
      deliveredByUserId: h.deliveredBy ? Number(h.deliveredBy) : null, deliveredByTitle: h.deliveredByTitle.trim() || null,
    } : { deliveredByUserId: opts.userId || null }),
    stockRequestId: docType === 'issue' ? defaults?.stockRequestId ?? null : null,
    lines: lines.filter((l) => l.itemId).map((l) => {
      const it = items.find((i) => i.id === l.itemId);
      const serial = it?.trackingType === 'serialLoan';
      return {
        itemId: l.itemId!, lineType: l.lineType, quantity: serial ? 1 : Number(l.quantity || 0),
        serialIds: serial && needsSource(l.lineType) ? l.serialIds.map(Number) : undefined, serialNumbers: serial && !needsSource(l.lineType) ? l.serialNumbers : undefined,
        sourceWarehouseId: needsSource(l.lineType) ? l.source.warehouseId : null, sourceLocationId: needsSource(l.lineType) ? l.source.locationId : null,
        targetWarehouseId: needsTarget(l.lineType) ? l.target.warehouseId : null, targetLocationId: needsTarget(l.lineType) ? l.target.locationId : null,
        loanKind: l.lineType === 'loan' ? l.loanKind : null, dueDate: l.lineType === 'loan' && l.dueDate ? l.dueDate : null,
        condition: l.condition.trim() || null, accessories: l.accessories.trim() || null, note: l.note.trim() || null, reason: l.reason.trim() || null,
      };
    }),
  });

  const submit = async (post: boolean) => {
    setError(null);
    const errs = validate(post);
    setChecked(post); setFieldErrors(errs);
    if (hasErrors(errs)) return;
    setBusy(true);
    try {
      const d = await service.createDocument(build(post));
      toast.success(post ? `${d.docNo} kesinleşti.${d.reportNo ? ' Teslim tutanağı oluşturuldu.' : ''}` : 'Taslak kaydedildi. Taslak stoğu etkilemez.');
      invalidate();
      onSaved?.(d); onClose();
    } catch (e) {
      // Kesinleştirme başarısızsa sunucu taslağı geri alır; yeni deneme yeni istek kimliğiyle yapılır
      setError(stockApiError(e)); setRequestId(newRequestId());
    } finally { setBusy(false); }
  };

  const fe = fieldErrors;
  const lineErrorCount = Object.keys(fe).filter((k) => k.includes('.')).length;
  return (
    <Modal opened={opened} onClose={onClose} title={titles[docType]} size="80rem" fullScreen={typeof window !== 'undefined' && window.innerWidth < 640}>
      <Stack gap="sm">
        {docType === 'issue' && defaults?.stockRequestId && (
          <Alert variant="light" color="teal" icon={<IconInfoCircle size={16} />} py={6}>
            {defaults.stockRequestNo ?? 'Ürün talebi'} için teslim. Fiş kesinleşince talep “Teslim edildi” olur ve talep eden kendi ekranında görür.
            Satırlar onaylanan miktarlarla geldi; kaynak konumu{lines.some((l) => items.find((i) => i.id === l.itemId)?.trackingType === 'serialLoan') ? ', seri numaralarını' : ''} ve emanet ise iade tarihini seçin.
          </Alert>
        )}
        {docType === 'issue' && (
          <Paper withBorder p="sm" radius="md">
            <Text fw={600} size="sm" mb={6}>Teslim alan ve faaliyet (bir kez girilir)</Text>
            <SegmentedControl mb="xs" data={[{ value: 'member', label: 'Üye' }, { value: 'person', label: 'Üye olmayan kişi' }, { value: 'unit', label: 'Kurum / birim' }]}
              value={kind} onChange={(v) => setKind(v as typeof kind)} />
            <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="xs">
              {kind === 'member'
                ? <StockMemberSelect label="Teslim alan üye" required value={h.memberId} error={fe.recipient} onChange={(id) => set({ memberId: id })} />
                : <TextInput label={kind === 'unit' ? 'Kurum / birim adı' : 'Ad soyad'} required value={h.name} error={fe.recipient} maxLength={LIMITS.personName} onChange={(e) => set({ name: e.currentTarget.value })} />}
              {kind !== 'member' && <TextInput label={kind === 'unit' ? 'Kurum / birim (ayrıntı)' : 'Kurum'} value={h.org} error={fe.org} maxLength={LIMITS.org} onChange={(e) => set({ org: e.currentTarget.value })} />}
              <TextInput label="Görev / unvan" value={h.title} error={fe.title} maxLength={LIMITS.title} onChange={(e) => set({ title: e.currentTarget.value })} />
              {kind !== 'member' && <TextInput label="Telefon" type="tel" placeholder="05xx xxx xx xx" value={h.phone} error={fe.phone} maxLength={LIMITS.phone} onChange={(e) => set({ phone: e.currentTarget.value })} />}
              <TextInput label="Teslimi fiilen alan kişi" required={kind === 'unit'} description={kind === 'unit' ? 'Kurum adına teslim alan' : 'Farklıysa'} value={h.actual} error={fe.actual}
                maxLength={LIMITS.personName} onChange={(e) => set({ actual: e.currentTarget.value })} />
              <Select label="İlgili birim / şube" data={opts.orgUnits} value={h.unitKey} onChange={(v) => set({ unitKey: v })} searchable clearable />
              <TextInput label="Faaliyet" placeholder="Ör. Gençlik Buluşması" value={h.activity} error={fe.activity} maxLength={LIMITS.activity} onChange={(e) => set({ activity: e.currentTarget.value })} />
              <TextInput label="Kullanım amacı" value={h.purpose} error={fe.purpose} maxLength={LIMITS.purpose} onChange={(e) => set({ purpose: e.currentTarget.value })} />
            </SimpleGrid>
            <Divider my="xs" />
            <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="xs">
              <TextInput type="date" label="Teslim tarihi" max={today || undefined} value={h.date} error={fe.date} onChange={(e) => set({ date: e.currentTarget.value })} />
              <Select label="Teslim eden" description="Kaydı giren kişiden farklıysa gerçek teslim edeni seçin" data={opts.staff} value={h.deliveredBy} onChange={(v) => set({ deliveredBy: v })} searchable />
              <TextInput label="Teslim edenin görevi / birimi" value={h.deliveredByTitle} error={fe.deliveredByTitle} maxLength={LIMITS.title} onChange={(e) => set({ deliveredByTitle: e.currentTarget.value })} />
            </SimpleGrid>
          </Paper>
        )}
        {docType !== 'issue' && (
          <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="xs">
            <TextInput type="date" label="Fiş tarihi" max={today || undefined} value={h.date} error={fe.date} onChange={(e) => set({ date: e.currentTarget.value })} />
            {docType === 'adjustment' && <TextInput label="Genel gerekçe" description="Satırda gerekçe yoksa bu kullanılır" value={h.reason} error={fe.reason} maxLength={LIMITS.reason} onChange={(e) => set({ reason: e.currentTarget.value })} />}
            {docType === 'transfer' && (
              <Checkbox mt={{ base: 0, sm: 28 }} label="Gönderim ve teslim ayrı kaydedilecek (teslim alınana kadar Yolda)" checked={h.shipment} onChange={(e) => set({ shipment: e.currentTarget.checked })} />
            )}
          </SimpleGrid>
        )}

        <Stack gap="xs">
          {lines.map((l, i) => (
            <LineEditor key={l.key} index={i} docType={docType} line={l} items={items} canRemove={lines.length > 1} errors={fe} docDate={h.date || today} defaultSource={defaultSource}
              onChange={(p) => update(l.key, p)} onRemove={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} />
          ))}
          <Group>
            <Button variant="default" size="xs" leftSection={<IconPlus size={14} />} disabled={lines.length >= LIMITS.maxLines} onClick={() => setLines((ls) => [...ls, blankLine()])}>Ürün satırı ekle</Button>
            {fe.lines && <Text size="xs" c="red">{fe.lines}</Text>}
          </Group>
        </Stack>
        <Textarea label="Fiş notu" autosize minRows={1} value={h.note} error={fe.note} maxLength={LIMITS.note} onChange={(e) => set({ note: e.currentTarget.value })} />
        {docType === 'issue' && hasLoan && (
          <Alert variant="light" color="blue" icon={<IconInfoCircle size={16} />} py={6}>
            Kesinleşince emanet / zimmet miktarı kaynak konumdan düşer ve teslim alanın açık kaydına eklenir; sarf satırları stoktan düşer. Malzeme Teslim Tutanağı otomatik oluşur.
          </Alert>
        )}
        {hasErrors(fe) && <FormErrors errors={errorList(fe)} title={lineErrorCount ? `Formda ${errorList(fe).length} hata var` : undefined} />}
        <FormErrors errors={error} />
        <Group justify="flex-end" gap="xs">
          <Button variant="default" onClick={onClose}>Vazgeç</Button>
          <Button variant="default" loading={busy} onClick={() => submit(false)}>Taslak Kaydet</Button>
          <Button loading={busy} onClick={() => submit(true)}>Kesinleştir</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
