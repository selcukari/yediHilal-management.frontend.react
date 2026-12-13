import { useEffect, useMemo, useState } from 'react';
import { Modal, Stack, Group, Button, Select, TextInput, NumberInput, Textarea, Table, ScrollArea, ActionIcon, Text, Divider, Anchor, Alert, List } from '@mantine/core';
import { IconPlus, IconTrash, IconCopy, IconPackageExport, IconAlertTriangle } from '@tabler/icons-react';

import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { useStockService, stockApiError, newRequestId, fmtQty } from '~/services/stockManagementService';
import type { StockRequest, ReviewStockRequest } from '~/services/stockRequestService';
import { useStockOptions, useStockItems } from './useStockOptions';
import { RequestInfo, RequestLinesTable } from './RequestViews';
import { FormErrors } from './FormErrors';
import { validateReview, hasErrors, errorList, isCountUnit, stockLimitError, LIMITS, MAX_REQUEST_LINES, type FieldErrors, type ReviewLineInput } from './stockValidation';
import type { DocumentDefaults } from './DocumentFormModal';
import { toast } from '~/utils/toastMessages';

type ReviewStatus = ReviewStockRequest['status'];

/**
 * Gelen talep değerlendirme: satırları katalog malzemesiyle eşle, miktarları güncelle, onay miktarını gir, onayla / reddet.
 * Onaylı talepten "Teslim Fişi Oluştur" ile onaylanan miktarlar teslim fişine aktarılır.
 */
export function RequestReviewModal({ requestId, onClose, onChanged, onDeliver }: {
  requestId: number | null; onClose: () => void; onChanged?: () => void; onDeliver?: (defaults: DocumentDefaults) => void;
}) {
  const service = useStockService();
  const opts = useStockOptions();
  const { items } = useStockItems();
  const q = useQuery({ queryKey: ['stockRequest', requestId], queryFn: () => service.getRequest(requestId!), enabled: !!requestId });
  const r = q.data;
  const canReview = opts.can('operate') || opts.can('manage') || opts.can('correct');
  const editable = !!r && canReview && ['pending', 'approved', 'rejected'].includes(r.status);
  const [lines, setLines] = useState<ReviewLineInput[]>([]);
  const [adminNote, setAdminNote] = useState('');
  const [warehouseId, setWarehouseId] = useState<string | null>(null);
  const [fe, setFe] = useState<FieldErrors>({});
  const [checked, setChecked] = useState<ReviewStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<ReviewStatus | null>(null);

  const load = (x: StockRequest) => {
    setLines(x.lines.map((l) => ({ key: newRequestId(), id: l.id, itemId: l.itemId ?? null, itemName: l.itemName, unit: l.unit, requestedQuantity: l.requestedQuantity,
      approvedQuantity: l.approvedQuantity ?? '', adminNote: l.adminNote ?? '' })));
    setAdminNote(x.adminNote ?? ''); setWarehouseId(x.warehouseId ? String(x.warehouseId) : null);
    setFe({}); setChecked(null); setError(null);
  };
  useEffect(() => { if (r) load(r); }, [r]); // eslint-disable-line react-hooks/exhaustive-deps

  const itemOf = (id: number) => { const it = items.find((i) => i.id === id); return it ? { name: it.name, unit: it.unit, isActive: it.isActive } : undefined; };
  const availableOf = (id: number | null) => (id ? r?.lines.find((l) => l.itemId === id)?.available ?? items.find((i) => i.id === id)?.available : undefined);
  const validate = (st: ReviewStatus, ls = lines) => validateReview(st, adminNote, ls, itemOf, (id) => availableOf(id) ?? undefined);
  useEffect(() => { if (checked) setFe(validate(checked)); }, [lines, adminNote, checked]); // eslint-disable-line react-hooks/exhaustive-deps
  const update = (k: string, p: Partial<ReviewLineInput>) => setLines((ls) => ls.map((l) => (l.key === k ? { ...l, ...p } : l)));
  // Stoktan fazla onaylanamaz / güncellenemez: onay miktarı (yoksa talep miktarı) depodaki miktarı geçemez. Reddetme serbesttir.
  const approvedGiven = (l: ReviewLineInput) => l.approvedQuantity !== '';
  const limitOf = (l: ReviewLineInput) => {
    if (!l.itemId) return null;
    const it = items.find((x) => x.id === l.itemId);
    return stockLimitError(approvedGiven(l) ? l.approvedQuantity : l.requestedQuantity, availableOf(l.itemId), it?.unit ?? l.unit, it?.name ?? l.itemName,
      approvedGiven(l) ? 'onaylanan' : 'talep edilen');
  };
  const limits = lines.map((l) => limitOf(l)).filter((x): x is string => !!x);
  const itemOptions = useMemo(() => items.filter((i) => i.isActive).map((i) => ({ value: String(i.id), label: `${i.name} (${i.code})` })), [items]);

  const save = async (status: ReviewStatus) => {
    if (!r) return;
    setError(null);
    // Onayda boş onay miktarı = talep edilen miktar (en yaygın durum); stok sınırı ardından doğrulanır
    const ls = status === 'approved' ? lines.map((l) => (l.approvedQuantity === '' ? { ...l, approvedQuantity: l.requestedQuantity } : l)) : lines;
    if (ls !== lines) setLines(ls);
    const errs = validate(status, ls);
    setChecked(status); setFe(errs);
    if (hasErrors(errs)) return;
    setBusy(status);
    try {
      const x = await service.reviewRequest(r.id, {
        status, adminNote: adminNote.trim() || null, warehouseId: warehouseId ? Number(warehouseId) : null,
        lines: ls.map((l) => {
          const it = l.itemId ? itemOf(l.itemId) : undefined;
          return { id: l.id ?? null, itemId: l.itemId, itemName: it ? null : l.itemName.trim(), unit: it ? null : l.unit, requestedQuantity: Number(l.requestedQuantity),
            approvedQuantity: l.approvedQuantity === '' ? null : Number(l.approvedQuantity), adminNote: l.adminNote.trim() || null };
        }),
      });
      toast.success(status === 'approved' ? `${x.requestNo} onaylandı.` : status === 'rejected' ? `${x.requestNo} reddedildi.` : 'Talep güncellendi.');
      q.refetch(); onChanged?.();
    } catch (e) { setError(stockApiError(e)); } finally { setBusy(null); }
  };

  const deliver = () => {
    if (!r) return;
    const deliverLines = r.lines.filter((l) => l.itemId && (l.approvedQuantity ?? 0) > 0).map((l) => ({ itemId: l.itemId!, quantity: l.approvedQuantity!, note: l.note }));
    onDeliver?.({
      warehouseId: r.warehouseId ?? null, stockRequestId: r.id, stockRequestNo: r.requestNo, lines: deliverLines,
      recipient: r.requestedByMemberId
        ? { kind: 'member', memberId: r.requestedByMemberId, activity: r.activity, purpose: r.purpose, note: `Ürün talebi ${r.requestNo}` }
        : { kind: 'person', name: r.requesterName, org: [r.channelLabel, r.provinceName].filter(Boolean).join(' - '), phone: r.contactPhone, activity: r.activity, purpose: r.purpose, note: `Ürün talebi ${r.requestNo}` },
    });
  };

  const st = r?.status;
  const dirty = !!r && (
    JSON.stringify(lines.map((l) => [l.id, l.itemId, l.itemName, l.requestedQuantity, l.approvedQuantity, l.adminNote])) !==
      JSON.stringify(r.lines.map((l) => [l.id, l.itemId ?? null, l.itemName, l.requestedQuantity, l.approvedQuantity ?? '', l.adminNote ?? '']))
    || adminNote !== (r.adminNote ?? '') || warehouseId !== (r.warehouseId ? String(r.warehouseId) : null));
  return (
    <Modal opened={!!requestId} onClose={onClose} title={r ? `Gelen Talep · ${r.requestNo}` : 'Gelen Talep'} size="80rem" fullScreen={typeof window !== 'undefined' && window.innerWidth < 640}>
      {q.error ? <FormErrors errors={stockApiError(q.error)} /> : !r ? <Text c="dimmed">Yükleniyor…</Text> : (
        <Stack gap="sm">
          <RequestInfo r={r} admin />
          {r.issueDocumentId && <Text size="sm">Teslim fişi: <Anchor component={Link} to={`/stock-documents/${r.issueDocumentId}`}>{r.issueDocNo}</Anchor></Text>}
          <Divider label={editable ? 'Satırlar (eşle, güncelle, onay miktarı gir)' : 'Satırlar'} labelPosition="left" />
          {!editable ? <RequestLinesTable r={r} /> : (
            <>
              <ScrollArea>
                <Table miw={900} verticalSpacing={6}>
                  <Table.Thead><Table.Tr>
                    <Table.Th w={30}>#</Table.Th><Table.Th>Talep edilen / Malzeme kartı</Table.Th><Table.Th w={130}>Talep</Table.Th><Table.Th w={150}>Onay</Table.Th>
                    <Table.Th w={110} ta="right">Depoda</Table.Th><Table.Th>Not (talep eden görür)</Table.Th><Table.Th w={36} />
                  </Table.Tr></Table.Thead>
                  <Table.Tbody>
                    {lines.map((l, i) => {
                      const it = l.itemId ? items.find((x) => x.id === l.itemId) : undefined;
                      const unit = it?.unit ?? l.unit;
                      const orig = r.lines.find((x) => x.id === l.id);
                      const err = (f: string) => fe[`${l.key}.${f}`];
                      const avail = availableOf(l.itemId);
                      return (
                        <Table.Tr key={l.key}>
                          <Table.Td>{i + 1}</Table.Td>
                          <Table.Td>
                            {orig && !orig.itemId && <Text size="xs" c="orange">Talep eden yazdı: “{orig.itemName}” ({orig.unit}){orig.note ? ` · ${orig.note}` : ''}</Text>}
                            {orig?.itemId && orig.note && <Text size="xs" c="dimmed">Açıklama: {orig.note}</Text>}
                            <Select size="xs" searchable clearable data={itemOptions} value={l.itemId ? String(l.itemId) : null} placeholder="Katalogdan malzeme seçin" error={err('item')}
                              aria-label={`${i + 1}. satır malzeme`} onChange={(v) => update(l.key, { itemId: v ? Number(v) : null })} />
                            {!l.itemId && !orig && (
                              <TextInput size="xs" mt={4} placeholder="veya ürün adı" value={l.itemName} maxLength={LIMITS.itemName} onChange={(e) => update(l.key, { itemName: e.currentTarget.value })} />
                            )}
                          </Table.Td>
                          <Table.Td>
                            <NumberInput size="xs" min={0} allowNegative={false} decimalScale={isCountUnit(unit) ? 0 : 3} value={l.requestedQuantity} suffix={` ${unit}`}
                              error={err('requested') || (!approvedGiven(l) && limitOf(l)) ? true : undefined} title={err('requested') ?? (!approvedGiven(l) ? limitOf(l) ?? undefined : undefined)} aria-label="Talep miktarı" onChange={(v) => update(l.key, { requestedQuantity: typeof v === 'number' ? v : '' })} />
                          </Table.Td>
                          <Table.Td>
                            <NumberInput size="xs" min={0} allowNegative={false} decimalScale={isCountUnit(unit) ? 0 : 3} value={l.approvedQuantity} placeholder="= talep" suffix={` ${unit}`}
                              error={err('approved') || (approvedGiven(l) && limitOf(l)) ? true : undefined} title={err('approved') ?? limitOf(l) ?? undefined} aria-label="Onay miktarı"
                              onChange={(v) => update(l.key, { approvedQuantity: typeof v === 'number' ? v : '' })} />
                            {limitOf(l) && <Text size="xs" c="red"><IconAlertTriangle size={11} style={{ verticalAlign: -1 }} /> Stoktan fazla — en çok {fmtQty(Math.max(avail ?? 0, 0))}</Text>}
                          </Table.Td>
                          <Table.Td ta="right">
                            {avail == null ? <Text size="xs" c="dimmed">-</Text> : (
                              <Text size="sm" fw={limitOf(l) ? 600 : undefined} c={limitOf(l) ? 'red' : undefined}>{fmtQty(avail)}</Text>
                            )}
                          </Table.Td>
                          <Table.Td><TextInput size="xs" value={l.adminNote} maxLength={LIMITS.lineNote} error={err('adminNote') ? true : undefined} aria-label="Satır notu"
                            placeholder="Ör. muadili verildi" onChange={(e) => update(l.key, { adminNote: e.currentTarget.value })} /></Table.Td>
                          <Table.Td>{lines.length > 1 && <ActionIcon variant="subtle" color="red" aria-label="Satırı kaldır" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}><IconTrash size={14} /></ActionIcon>}</Table.Td>
                        </Table.Tr>
                      );
                    })}
                  </Table.Tbody>
                </Table>
              </ScrollArea>
              <Group gap="xs">
                <Button size="xs" variant="default" leftSection={<IconPlus size={14} />} disabled={lines.length >= MAX_REQUEST_LINES}
                  onClick={() => setLines((ls) => [...ls, { key: newRequestId(), id: null, itemId: null, itemName: '', unit: 'Adet', requestedQuantity: '', approvedQuantity: '', adminNote: '' }])}>Satır ekle</Button>
                <Button size="xs" variant="subtle" leftSection={<IconCopy size={14} />} title="Her satıra talep miktarı yazılır; stok yetmiyorsa stoktaki miktar yazılır"
                  onClick={() => setLines((ls) => ls.map((l) => {
                    const a = l.itemId ? availableOf(l.itemId) : undefined;
                    const req = l.requestedQuantity === '' ? 0 : l.requestedQuantity;
                    return { ...l, approvedQuantity: a == null ? l.requestedQuantity : Math.max(0, Math.min(req, a)) };
                  }))}>Onay miktarlarını doldur (stokla sınırlı)</Button>
                {fe.lines && <Text size="xs" c="red">{fe.lines}</Text>}
              </Group>
              <Group grow align="flex-start">
                <Select label="Planlanan depo" description="Teslim fişi bu depodan açılır (isteğe bağlı)" data={opts.warehouseOptions('operate')} value={warehouseId} onChange={setWarehouseId} clearable searchable />
                <Textarea label="Değerlendirme notu" description="Talep eden görür; reddetmede zorunlu" autosize minRows={2} value={adminNote} error={fe.adminNote} maxLength={LIMITS.note}
                  onChange={(e) => setAdminNote(e.currentTarget.value)} />
              </Group>
            </>
          )}
          {editable && limits.length > 0 && !hasErrors(fe) && (
            <Alert color="red" variant="light" icon={<IconAlertTriangle size={16} />} title="Stoktan fazla miktar — onaylanamaz" py={8}>
              <List size="sm" spacing={2}>{limits.map((s) => <List.Item key={s}>{s}</List.Item>)}</List>
              <Text size="xs" mt={4}>Onay miktarını stoğa göre düşürün (“Onay miktarlarını doldur” stokla sınırlı doldurur) veya talebi reddedin. “Depoda” sütunu görebildiğiniz depolardaki kullanılabilir toplamdır.</Text>
            </Alert>
          )}
          {!editable && (r.stockWarnings?.length ?? 0) > 0 && (
            <Alert color="orange" variant="light" icon={<IconAlertTriangle size={16} />} title="Stoktan fazla miktar" py={8}>
              <List size="sm" spacing={2}>{r.stockWarnings!.map((s) => <List.Item key={s}>{s}</List.Item>)}</List>
            </Alert>
          )}
          {!canReview && <Alert variant="light" color="gray" py={6}>Talepleri değerlendirmek için stok işlem yetkisi gerekir.</Alert>}
          {hasErrors(fe) && <FormErrors errors={errorList(fe)} />}
          <FormErrors errors={error} />
          <Group justify="space-between" gap="xs">
            <Button variant="default" onClick={onClose}>Kapat</Button>
            {editable && (
              <Group gap="xs">
                {st === 'pending' && <>
                  <Button variant="default" loading={busy === 'pending'} disabled={!dirty} onClick={() => save('pending')}>Kaydet</Button>
                  <Button color="red" variant="light" loading={busy === 'rejected'} onClick={() => save('rejected')}>Reddet</Button>
                  <Button color="green" loading={busy === 'approved'} onClick={() => save('approved')}>Onayla</Button>
                </>}
                {st === 'approved' && <>
                  <Button variant="default" loading={busy === 'approved'} disabled={!dirty} onClick={() => save('approved')}>Kaydet</Button>
                  <Button variant="subtle" loading={busy === 'pending'} onClick={() => save('pending')}>Onayı geri al</Button>
                  <Button color="red" variant="light" loading={busy === 'rejected'} onClick={() => save('rejected')}>Reddet</Button>
                  {opts.can('operate') && <Button leftSection={<IconPackageExport size={16} />} disabled={dirty} title={dirty ? 'Önce değişiklikleri kaydedin' : undefined} onClick={deliver}>Teslim Fişi Oluştur</Button>}
                </>}
                {st === 'rejected' && <>
                  <Button variant="default" loading={busy === 'pending'} onClick={() => save('pending')}>Yeniden değerlendir</Button>
                  <Button color="green" loading={busy === 'approved'} onClick={() => save('approved')}>Onayla</Button>
                </>}
              </Group>
            )}
          </Group>
        </Stack>
      )}
    </Modal>
  );
}
