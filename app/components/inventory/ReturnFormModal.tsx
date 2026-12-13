import { useEffect, useMemo, useState } from 'react';
import { Modal, Stack, Group, Button, Select, TextInput, NumberInput, SegmentedControl, Paper, Text, SimpleGrid, Checkbox, Table, ScrollArea, Badge, Textarea } from '@mantine/core';
import { IconSearch } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { useStockService, stockApiError, newRequestId, fmtQty, loanStatusColor, type StockDocument, type SaveLine } from '~/services/stockManagementService';
import { StockMemberSelect } from '~/components/inventory/StockMemberSelect';
import { useStockOptions, useStockInvalidate } from './useStockOptions';
import { PlaceSelect, type Place } from './PlaceSelect';
import { FormErrors } from './FormErrors';
import { validateReturn, hasErrors, errorList, isCountUnit, LIMITS, type FieldErrors, type ReturnPick as Pick } from './stockValidation';
import { toast } from '~/utils/toastMessages';

const ownerOf = (memberId?: number | null, name?: string | null) => (memberId ? `m${memberId}` : `n${(name ?? '').trim().toLocaleUpperCase('tr-TR')}`);

/** İade fişi: açık emanetlerden kısmi / tam iade (sağlam, hasarlı → bakım, kayıp) ve ilk çıkış satırına bağlı sarf iadesi. */
export function ReturnFormModal({ opened, onClose, defaults, onSaved }: {
  opened: boolean; onClose: () => void; defaults?: { memberId?: number | null; loanId?: number | null; search?: string; consumeLineId?: number | null }; onSaved?: (d: StockDocument) => void;
}) {
  const service = useStockService();
  const opts = useStockOptions();
  const invalidate = useStockInvalidate();
  const [mode, setMode] = useState<'member' | 'search'>('member');
  const [memberId, setMemberId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [target, setTarget] = useState<Place>({ warehouseId: null, locationId: null });
  const [picks, setPicks] = useState<Record<string, Pick>>({});
  const [h, setH] = useState({ date: '', receivedBy: null as string | null, receivedByTitle: '', actual: '', note: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [checked, setChecked] = useState(false);
  const [requestId, setRequestId] = useState(newRequestId());
  const today = opts.today?.slice(0, 10) ?? '';

  useEffect(() => {
    if (!opened) return;
    setMode(defaults?.memberId || !defaults?.search ? 'member' : 'search');
    setMemberId(defaults?.memberId ?? null); setSearch(defaults?.search ?? ''); setPicks({}); setError(null); setFieldErrors({}); setChecked(false); setRequestId(newRequestId());
    setTarget({ warehouseId: null, locationId: null });
    setH({ date: opts.today?.slice(0, 10) ?? '', receivedBy: opts.userId ? String(opts.userId) : null, receivedByTitle: '', actual: '', note: '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened]);

  const filterKey = mode === 'member' ? `m${memberId ?? ''}` : `s${search}`;
  const enabled = opened && (mode === 'member' ? !!memberId : search.trim().length >= 2);
  const loansQ = useQuery({
    queryKey: ['stockLoans', 'return', filterKey], enabled,
    queryFn: () => service.getLoans(mode === 'member' ? { memberId: memberId!, status: 'active' } : { search: search.trim(), status: 'active' }),
  });
  const consumeQ = useQuery({
    queryKey: ['stockConsume', 'return', filterKey], enabled,
    queryFn: () => service.getConsumeLines(mode === 'member' ? { memberId } : { search: search.trim() }),
  });
  const loans = loansQ.data ?? [];
  const consumes = useMemo(() => (consumeQ.data ?? []).filter((c) => c.returnable > 0), [consumeQ.data]);

  // Üye / arama değişince önceki seçimler başka kişiye ait olabilir: temizlenir
  useEffect(() => { setPicks({}); }, [filterKey]);

  useEffect(() => {
    if (defaults?.loanId && loans.some((l) => l.id === defaults.loanId) && !picks[`L${defaults.loanId}`]) {
      const l = loans.find((x) => x.id === defaults.loanId)!;
      setPicks((p) => ({ ...p, [`L${l.id}`]: { on: true, qty: l.remaining, cond: 'good', reason: '' } }));
    }
    if (defaults?.consumeLineId && consumes.some((c) => c.lineId === defaults.consumeLineId) && !picks[`C${defaults.consumeLineId}`])
      setPicks((p) => ({ ...p, [`C${defaults.consumeLineId}`]: { on: true, qty: '', cond: 'good', reason: '' } }));
  }, [loansQ.data, consumes]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (k: string, def: number | ''): Pick => picks[k] ?? { on: false, qty: def, cond: 'good', reason: '' };
  const setPick = (k: string, def: number | '', p: Partial<Pick>) => setPicks((x) => ({ ...x, [k]: { ...pick(k, def), ...p } }));

  const validate = () => validateReturn({
    loans: loans.map((l) => ({ id: l.id, itemName: l.itemName, unit: l.unit, remaining: l.remaining, serialNo: l.serialNo, owner: ownerOf(l.recipientMemberId, l.recipientName) })),
    consumes: consumes.map((c) => ({ lineId: c.lineId, itemName: c.itemName, unit: c.unit, returnable: c.returnable, owner: ownerOf(c.recipientMemberId, c.recipientName) })),
    picks, target, date: h.date, today, actual: h.actual, title: h.receivedByTitle, note: h.note,
  });
  useEffect(() => { if (checked) setFieldErrors(validate()); }, [picks, target, h, loansQ.data, consumes, checked]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    setError(null);
    const errs = validate();
    setChecked(true); setFieldErrors(errs);
    if (hasErrors(errs)) return;
    const lines: SaveLine[] = [];
    for (const l of loans) {
      const p = picks[`L${l.id}`]; if (!p?.on) continue;
      lines.push({ itemId: l.itemId, lineType: p.cond === 'lost' ? 'loanLost' : 'loanReturn', quantity: l.serialNo ? 1 : Number(p.qty || 0), relatedLoanId: l.id,
        returnCondition: p.cond === 'damaged' ? 'damaged' : 'good', reason: p.reason.trim() || null,
        targetWarehouseId: p.cond === 'lost' ? null : target.warehouseId, targetLocationId: p.cond === 'lost' ? null : target.locationId });
    }
    for (const c of consumes) {
      const p = picks[`C${c.lineId}`]; if (!p?.on) continue;
      lines.push({ itemId: c.itemId, lineType: 'consumeReturn', quantity: Number(p.qty || 0), relatedLineId: c.lineId, targetWarehouseId: target.warehouseId, targetLocationId: target.locationId });
    }
    setBusy(true);
    try {
      const d = await service.createDocument({
        docType: 'return', post: true, clientRequestId: requestId, docDate: h.date || null, note: h.note.trim() || null, actualReceiverName: h.actual.trim() || null,
        recipientMemberId: mode === 'member' ? memberId : null, deliveredByUserId: h.receivedBy ? Number(h.receivedBy) : null, deliveredByTitle: h.receivedByTitle.trim() || null, lines,
      });
      toast.success(`${d.docNo} kesinleşti. Malzeme İade Tutanağı oluşturuldu.`);
      invalidate(); onSaved?.(d); onClose();
    } catch (e) { setError(stockApiError(e)); setRequestId(newRequestId()); } finally { setBusy(false); }
  };

  return (
    <Modal opened={opened} onClose={onClose} title="İade Al (emanet / zimmet iadesi, kayıp, sarf iadesi)" size="80rem" fullScreen={typeof window !== 'undefined' && window.innerWidth < 640}>
      <Stack gap="sm">
        <Paper withBorder p="sm" radius="md">
          <SegmentedControl mb="xs" data={[{ value: 'member', label: 'Üyeden' }, { value: 'search', label: 'Ada / birime / faaliyete göre ara' }]} value={mode} onChange={(v) => setMode(v as any)} />
          <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="xs">
            {mode === 'member'
              ? <StockMemberSelect label="İade eden üye" value={memberId} onChange={(id) => setMemberId(id)} />
              : <TextInput label="Teslim alan / ürün / faaliyet" leftSection={<IconSearch size={14} />} value={search} onChange={(e) => setSearch(e.currentTarget.value)} placeholder="En az 2 harf" />}
            <TextInput label="İadeyi fiilen getiren" description="Farklı kişiyse" value={h.actual} error={fieldErrors.actual} maxLength={LIMITS.personName} onChange={(e) => setH({ ...h, actual: e.currentTarget.value })} />
            <TextInput type="date" label="İade tarihi" max={today || undefined} value={h.date} error={fieldErrors.date} onChange={(e) => setH({ ...h, date: e.currentTarget.value })} />
            <Select label="Teslim alan görevli" data={opts.staff} value={h.receivedBy} onChange={(v) => setH({ ...h, receivedBy: v })} searchable />
          </SimpleGrid>
        </Paper>

        <Text fw={600} size="sm">Açık emanet ve zimmetler</Text>
        {!enabled ? <Text size="sm" c="dimmed">Üye seçin veya arama yapın.</Text> : loans.length === 0 ? <Text size="sm" c="dimmed">{loansQ.isLoading ? 'Yükleniyor…' : 'Açık emanet yok.'}</Text> : (
          <ScrollArea type="auto">
            <Table miw={900} verticalSpacing={6} striped>
              <Table.Thead><Table.Tr><Table.Th /><Table.Th>Ürün</Table.Th><Table.Th>Teslim alan</Table.Th><Table.Th>Teslim / İade tarihi</Table.Th><Table.Th ta="right">Açık</Table.Th><Table.Th>İade miktarı</Table.Th><Table.Th>Durum</Table.Th><Table.Th>Gerekçe</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {loans.map((l) => {
                  const k = `L${l.id}`; const p = pick(k, l.remaining);
                  return (
                    <Table.Tr key={l.id}>
                      <Table.Td><Checkbox aria-label={`${l.itemName} seç`} checked={p.on} onChange={(e) => setPick(k, l.remaining, { on: e.currentTarget.checked })} /></Table.Td>
                      <Table.Td>{l.itemName}{l.serialNo && <Text size="xs" c="dimmed">Seri No {l.serialNo}</Text>}<Text size="xs" c="dimmed">{l.issueDocNo} · {l.loanKindLabel}</Text></Table.Td>
                      <Table.Td>{l.recipientName}{l.activity && <Text size="xs" c="dimmed">{l.activity}</Text>}</Table.Td>
                      <Table.Td>{dayjs(l.issueDate).format('DD.MM.YYYY')}{l.dueDate && <Text size="xs" c={l.isOverdue ? 'red' : 'dimmed'}>İade: {dayjs(l.dueDate).format('DD.MM.YYYY')}</Text>}</Table.Td>
                      <Table.Td ta="right"><Badge variant="light" color={loanStatusColor[l.displayStatus]}>{fmtQty(l.remaining)} {l.unit}</Badge></Table.Td>
                      <Table.Td w={120}>
                        <NumberInput size="xs" min={0} max={l.remaining} disabled={!p.on || !!l.serialNo} value={l.serialNo ? 1 : p.qty} aria-label="İade miktarı" allowNegative={false}
                          decimalScale={isCountUnit(l.unit) ? 0 : 3} error={fieldErrors[k] ? true : undefined} title={fieldErrors[k]}
                          onChange={(v) => setPick(k, l.remaining, { qty: typeof v === 'number' ? v : '' })} />
                      </Table.Td>
                      <Table.Td w={170}>
                        <Select size="xs" disabled={!p.on} value={p.cond} aria-label="İade durumu" onChange={(v) => setPick(k, l.remaining, { cond: (v ?? 'good') as any })}
                          data={[{ value: 'good', label: 'Sağlam' }, { value: 'damaged', label: 'Hasarlı (bakıma)' }, { value: 'lost', label: 'Kayıp (kesinleşen)' }]} />
                      </Table.Td>
                      <Table.Td><TextInput size="xs" disabled={!p.on} placeholder={p.cond === 'lost' ? 'Zorunlu' : ''} value={p.reason} maxLength={LIMITS.reason} aria-label="Gerekçe"
                        error={fieldErrors[`${k}.reason`] ? true : undefined} title={fieldErrors[`${k}.reason`]} onChange={(e) => setPick(k, l.remaining, { reason: e.currentTarget.value })} /></Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
          </ScrollArea>
        )}

        <Text fw={600} size="sm">Sarf iadesi (kullanılmadan dönen)</Text>
        {!enabled ? null : consumes.length === 0 ? <Text size="sm" c="dimmed">{consumeQ.isLoading ? 'Yükleniyor…' : 'İade alınabilecek sarf çıkışı yok.'}</Text> : (
          <ScrollArea type="auto">
            <Table miw={760} verticalSpacing={6} striped>
              <Table.Thead><Table.Tr><Table.Th /><Table.Th>Çıkış fişi</Table.Th><Table.Th>Ürün</Table.Th><Table.Th>Faaliyet / birim</Table.Th><Table.Th ta="right">Çıkış</Table.Th><Table.Th ta="right">İade edilebilir</Table.Th><Table.Th>İade miktarı</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {consumes.map((c) => {
                  const k = `C${c.lineId}`; const p = pick(k, '');
                  return (
                    <Table.Tr key={c.lineId}>
                      <Table.Td><Checkbox aria-label={`${c.itemName} sarf iadesi seç`} checked={p.on} onChange={(e) => setPick(k, '', { on: e.currentTarget.checked })} /></Table.Td>
                      <Table.Td>{c.docNo}<Text size="xs" c="dimmed">{dayjs(c.docDate).format('DD.MM.YYYY')}</Text></Table.Td>
                      <Table.Td>{c.itemName}</Table.Td>
                      <Table.Td>{c.activity ?? '-'}<Text size="xs" c="dimmed">{c.unitName ?? c.recipientName}</Text></Table.Td>
                      <Table.Td ta="right">{fmtQty(c.issued)} {c.unit}</Table.Td>
                      <Table.Td ta="right">{fmtQty(c.returnable)}</Table.Td>
                      <Table.Td w={130}><NumberInput size="xs" min={0} max={c.returnable} disabled={!p.on} value={p.qty} aria-label="Sarf iade miktarı" allowNegative={false}
                        decimalScale={isCountUnit(c.unit) ? 0 : 3} error={fieldErrors[k] ? true : undefined} title={fieldErrors[k]} onChange={(v) => setPick(k, '', { qty: typeof v === 'number' ? v : '' })} /></Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
          </ScrollArea>
        )}

        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
          <PlaceSelect label="İade alınacak depo / konum" required value={target} onChange={setTarget} error={fieldErrors.target} description="Yalnızca işlem yetkiniz olan depolar (yalnızca kayıp satırlarında gerekmez)" />
          <TextInput label="Teslim alan görevlinin görevi" value={h.receivedByTitle} error={fieldErrors.title} maxLength={LIMITS.title} onChange={(e) => setH({ ...h, receivedByTitle: e.currentTarget.value })} />
        </SimpleGrid>
        <Textarea label="Not" autosize minRows={1} value={h.note} error={fieldErrors.note} maxLength={LIMITS.note} onChange={(e) => setH({ ...h, note: e.currentTarget.value })} />
        {hasErrors(fieldErrors) && <FormErrors errors={errorList(fieldErrors)} />}
        <FormErrors errors={error} />
        <Group justify="flex-end" gap="xs">
          <Button variant="default" onClick={onClose}>Vazgeç</Button>
          <Button loading={busy} onClick={submit}>İadeyi Kesinleştir</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
