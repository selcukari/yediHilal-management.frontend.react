import { useMemo, useState } from 'react';
import { Stack, Paper, Table, Badge, Button, Text, ScrollArea, TextInput, Select, Checkbox, Alert, Anchor, Modal, FileInput, Group } from '@mantine/core';
import { IconSearch, IconFileSpreadsheet, IconUpload, IconDownload } from '@tabler/icons-react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useStockService, stockApiError, fmtQty, trackingColor, newRequestId, type OpeningRow, type OpeningResult } from '~/services/stockManagementService';
import { PageHeader, Toolbar, LoadingState, EmptyState, ErrorState } from '~/components/common/pageStates';
import { useStockOptions, useStockItems, useStockLocations, useStockInvalidate } from '~/components/inventory/useStockOptions';
import { DocLauncherButtons } from '~/components/inventory/DocLauncher';
import { exportExcel, downloadOpeningTemplate, parseOpeningFile } from '~/components/inventory/stockExcel';
import { FormErrors } from '~/components/inventory/FormErrors';
import { toast } from '~/utils/toastMessages';

export function meta() { return [{ title: 'Stok Durumu' }]; }

/** Stok durumu: ürün × depo × konum; açılış stoğu Excel şablonu ve içe aktarma. */
export default function StockStatus() {
  const service = useStockService();
  const opts = useStockOptions();
  const { items } = useStockItems();
  const { locations } = useStockLocations();
  const [f, setF] = useState({ search: '', itemId: null as string | null, categoryId: null as string | null, warehouseId: null as string | null, locationId: null as string | null, tracking: null as string | null, directOnly: false });
  const [imp, setImp] = useState(false);
  const q = useQuery({
    queryKey: ['stockRows', f],
    queryFn: () => service.getStock({ search: f.search || undefined, itemId: f.itemId ? Number(f.itemId) : null, categoryId: f.categoryId ? Number(f.categoryId) : null,
      warehouseId: f.warehouseId ? Number(f.warehouseId) : null, locationId: f.locationId ? Number(f.locationId) : null, trackingType: f.tracking, directOnly: f.directOnly }),
  });
  const locOptions = useMemo(() => locations.filter((l) => String(l.warehouseId) === f.warehouseId).map((l) => ({ value: String(l.id), label: l.path })), [locations, f.warehouseId]);
  if (opts.error) return <Alert m="md" color="red" title="Yetkiniz yok">{opts.error}</Alert>;
  const rows = q.data;
  const set = (p: Partial<typeof f>) => setF((o) => ({ ...o, ...p }));
  return (
    <Stack gap="sm" p={{ base: 'xs', sm: 'md' }}>
      <PageHeader title="Stok Durumu" description="Depo ve konum bazında miktarlar (konum filtresi alt konumları da kapsar)" actions={<>
        <DocLauncherButtons compact />
        {opts.can('operate') && <Button variant="default" leftSection={<IconUpload size={16} />} onClick={() => setImp(true)}>Açılış Stoğu (Excel)</Button>}
      </>} />
      <Toolbar>
        <TextInput label="Ara" placeholder="Ürün adı / kodu" leftSection={<IconSearch size={14} />} value={f.search} onChange={(e) => set({ search: e.currentTarget.value })} w={{ base: '100%', xs: 200 }} />
        <Select label="Ürün" searchable clearable placeholder="Tümü" data={items.map((i) => ({ value: String(i.id), label: `${i.name} (${i.code})` }))} value={f.itemId} onChange={(v) => set({ itemId: v })} w={{ base: '100%', xs: 220 }} />
        <Select label="Kategori" data={opts.categories} value={f.categoryId} onChange={(v) => set({ categoryId: v })} clearable placeholder="Tümü" w={{ base: '100%', xs: 160 }} />
        <Select label="Depo" data={opts.warehouseOptions('view', false)} value={f.warehouseId} onChange={(v) => set({ warehouseId: v, locationId: null })} clearable placeholder="Tümü" w={{ base: '100%', xs: 200 }} />
        <Select label="Konum" data={locOptions} value={f.locationId} onChange={(v) => set({ locationId: v })} clearable searchable disabled={!f.warehouseId} placeholder="Tümü" w={{ base: '100%', xs: 220 }} />
        <Select label="Takip türü" data={[{ value: 'consumable', label: 'Sarf' }, { value: 'quantityLoan', label: 'Adet Bazlı Emanet' }, { value: 'serialLoan', label: 'Seri Numaralı Emanet' }]}
          value={f.tracking} onChange={(v) => set({ tracking: v })} clearable placeholder="Tümü" w={{ base: '100%', xs: 190 }} />
        <Checkbox label="Yalnızca doğrudan depo" checked={f.directOnly} onChange={(e) => set({ directOnly: e.currentTarget.checked })} mb={8} />
        <Button variant="default" leftSection={<IconFileSpreadsheet size={16} />} disabled={!rows?.length}
          onClick={() => exportExcel('stok-durumu', 'Stok Durumu', [
            { header: 'Ürün Kodu', value: (r) => r.itemCode }, { header: 'Ürün Adı', value: (r) => r.itemName, width: 30 }, { header: 'Kategori', value: (r) => r.categoryName },
            { header: 'Takip Türü', value: (r) => r.trackingLabel, width: 22 }, { header: 'Depo', value: (r) => r.warehouseName, width: 24 }, { header: 'Konum', value: (r) => r.locationPath || 'Doğrudan depo', width: 36 },
            { header: 'Birim', value: (r) => r.unit }, { header: 'Kullanılabilir', value: (r) => r.available }, { header: 'Bakımda', value: (r) => r.maintenance }, { header: 'Toplam', value: (r) => r.available + r.maintenance },
          ], rows ?? [])}>Excel</Button>
      </Toolbar>
      {q.error && <ErrorState message={stockApiError(q.error)} onRetry={() => q.refetch()} />}
      <Paper withBorder radius="md">
        {!rows ? <LoadingState /> : rows.length === 0 ? <EmptyState title="Stok bulunamadı" /> : (
          <ScrollArea type="auto">
            <Table striped highlightOnHover verticalSpacing="xs" miw={820}>
              <Table.Thead><Table.Tr><Table.Th>Malzeme</Table.Th><Table.Th>Takip</Table.Th><Table.Th>Depo</Table.Th><Table.Th>Konum</Table.Th><Table.Th ta="right">Kullanılabilir</Table.Th><Table.Th ta="right">Bakımda</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {rows.map((r) => (
                  <Table.Tr key={`${r.itemId}-${r.warehouseId}-${r.locationId ?? 0}`}>
                    <Table.Td><Anchor component={Link} to={`/stock-items/${r.itemId}`} fw={600} size="sm">{r.itemName}</Anchor><Text size="xs" c="dimmed">{r.itemCode} · {r.categoryName ?? '-'}</Text></Table.Td>
                    <Table.Td><Badge variant="light" tt="none" color={trackingColor[r.trackingType]}>{r.trackingLabel}</Badge></Table.Td>
                    <Table.Td><Anchor component={Link} to={`/stock-warehouses/${r.warehouseId}`} size="sm">{r.warehouseName}</Anchor></Table.Td>
                    <Table.Td>{r.locationPath || <Text size="sm" c="dimmed">Doğrudan depo</Text>}</Table.Td>
                    <Table.Td ta="right" fw={600}>{fmtQty(r.available)} {r.unit}</Table.Td><Table.Td ta="right">{fmtQty(r.maintenance)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </ScrollArea>
        )}
      </Paper>
      <OpeningImportModal opened={imp} onClose={() => setImp(false)} />
    </Stack>
  );
}

function OpeningImportModal({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  const service = useStockService();
  const opts = useStockOptions();
  const { items } = useStockItems();
  const { locations } = useStockLocations();
  const invalidate = useStockInvalidate();
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<OpeningRow[]>([]);
  const [result, setResult] = useState<OpeningResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [reqId, setReqId] = useState(newRequestId());
  const reset = () => { setFile(null); setRows([]); setResult(null); setErr(null); setReqId(newRequestId()); };
  const pick = async (f: File | null) => {
    reset(); setFile(f); if (!f) return;
    if (!/\.xlsx?$/i.test(f.name)) { setErr('Yalnızca .xlsx veya .xls dosyası yükleyin.'); return; }
    if (f.size > 5 * 1024 * 1024) { setErr('Dosya en fazla 5 MB olabilir.'); return; }
    setBusy(true);
    try {
      const r = await parseOpeningFile(f);
      if (!r.length) { setErr('Dosyada aktarılacak satır bulunamadı.'); return; }
      if (r.length > 2000) { setErr(`Bir seferde en çok 2000 satır aktarılabilir (dosyada ${r.length} satır var).`); return; }
      setRows(r); setResult(await service.importOpening({ rows: r, commit: false }));
    }
    catch (e) { setErr(stockApiError(e)); } finally { setBusy(false); }
  };
  const commit = async () => {
    setBusy(true);
    try {
      const r = await service.importOpening({ rows, commit: true, clientRequestId: reqId });
      setResult(r);
      if (r.docNo) { toast.success(`${r.validCount} satır içe aktarıldı (${r.docNo}).`); invalidate(); onClose(); reset(); }
    } catch (e) { setErr(stockApiError(e)); } finally { setBusy(false); }
  };
  return (
    <Modal opened={opened} onClose={() => { onClose(); reset(); }} title="Açılış Stoğu Aktarımı (Excel)" size="xl">
      <Stack gap="sm">
        <Alert variant="light">Şablonu indirip doldurun. Dosya önce satır satır kontrol edilir; hatasız dosya tek bir açılış fişi (AC) olarak kaydedilir.
          {!opts.can('manage') && ' Kayıtlı olmayan ürün kodları için yeni malzeme kartı açılamaz (tam yetki gerekir).'}</Alert>
        <Group align="end">
          <Button variant="default" leftSection={<IconDownload size={16} />} onClick={() => downloadOpeningTemplate(opts, items, locations)}>Şablonu İndir</Button>
          <FileInput label="Doldurulmuş dosya" placeholder=".xlsx seçin" accept=".xlsx,.xls" value={file} onChange={pick} clearable style={{ flex: 1 }} />
        </Group>
        <FormErrors errors={err} />
        {busy && <LoadingState label="Kontrol ediliyor…" />}
        {result && (
          <>
            <Group gap="xs"><Badge color="green" variant="light">{result.validCount} geçerli satır</Badge><Badge color={result.errorCount ? 'red' : 'gray'} variant="light">{result.errorCount} hatalı satır</Badge></Group>
            <ScrollArea h={320} type="auto">
              <Table striped verticalSpacing={4} fz="sm">
                <Table.Thead><Table.Tr><Table.Th>Satır</Table.Th><Table.Th>Malzeme</Table.Th><Table.Th>Konum</Table.Th><Table.Th ta="right">Miktar</Table.Th><Table.Th>Sonuç</Table.Th></Table.Tr></Table.Thead>
                <Table.Tbody>{result.rows.map((r) => (
                  <Table.Tr key={r.rowNo} bg={r.ok ? undefined : 'var(--mantine-color-red-light)'}>
                    <Table.Td>{r.rowNo}</Table.Td><Table.Td>{r.itemText}</Table.Td><Table.Td>{r.placeText}</Table.Td><Table.Td ta="right">{fmtQty(r.quantity)}</Table.Td>
                    <Table.Td>{r.ok ? <Text size="xs" c="green">Uygun{r.warnings.length ? ` · ${r.warnings.join(' ')}` : ''}</Text> : <Text size="xs" c="red">{r.errors.join(' ')}</Text>}</Table.Td>
                  </Table.Tr>
                ))}</Table.Tbody>
              </Table>
            </ScrollArea>
          </>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={() => { onClose(); reset(); }}>Vazgeç</Button>
          <Button onClick={commit} loading={busy} disabled={!result || result.errorCount > 0 || result.validCount === 0}>İçe Aktar</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
