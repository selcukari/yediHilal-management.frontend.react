import { useState } from 'react';
import { Stack, Paper, Table, Badge, Button, Text, ScrollArea, TextInput, Select, Checkbox, Alert, Anchor, Group } from '@mantine/core';
import { IconPlus, IconSearch, IconFileSpreadsheet } from '@tabler/icons-react';
import { Link, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useStockService, stockApiError, fmtQty, trackingColor } from '~/services/stockManagementService';
import { PageHeader, Toolbar, LoadingState, EmptyState, ErrorState } from '~/components/common/pageStates';
import { useStockOptions } from '~/components/inventory/useStockOptions';
import { ItemFormModal } from '~/components/inventory/ItemFormModal';
import { DocLauncherButtons } from '~/components/inventory/DocLauncher';
import { exportExcel } from '~/components/inventory/stockExcel';

export function meta() { return [{ title: 'Malzemeler' }]; }

/** Malzemeler: kartlar, toplam ve durum bazında miktar; ürün kartına geçiş. */
export default function Items() {
  const service = useStockService();
  const opts = useStockOptions();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const [tt, setTt] = useState<string | null>(null);
  const [inactive, setInactive] = useState(false);
  const [add, setAdd] = useState(false);
  const q = useQuery({ queryKey: ['stockItems', 'list', search, cat, tt, inactive], queryFn: () => service.getItems({ search: search || undefined, categoryId: cat ? Number(cat) : null, trackingType: tt, includeInactive: inactive }) });
  if (opts.error) return <Alert m="md" color="red" title="Yetkiniz yok">{opts.error}</Alert>;
  const rows = q.data;
  return (
    <Stack gap="sm" p={{ base: 'xs', sm: 'md' }}>
      <PageHeader title="Malzemeler" description="Malzeme kartları ve depolardaki toplam miktarlar" actions={<>
        <DocLauncherButtons compact />
        {opts.can('manage') && <Button leftSection={<IconPlus size={16} />} onClick={() => setAdd(true)}>Yeni Malzeme</Button>}
      </>} />
      <Toolbar>
        <TextInput label="Ara" placeholder="Ürün adı veya kodu" leftSection={<IconSearch size={14} />} value={search} onChange={(e) => setSearch(e.currentTarget.value)} w={{ base: '100%', xs: 220 }} />
        <Select label="Kategori" data={opts.categories} value={cat} onChange={setCat} clearable placeholder="Tümü" w={{ base: '100%', xs: 180 }} />
        <Select label="Takip türü" data={[{ value: 'consumable', label: 'Sarf' }, { value: 'quantityLoan', label: 'Adet Bazlı Emanet' }, { value: 'serialLoan', label: 'Seri Numaralı Emanet' }]}
          value={tt} onChange={setTt} clearable placeholder="Tümü" w={{ base: '100%', xs: 200 }} />
        <Checkbox label="Pasifleri göster" checked={inactive} onChange={(e) => setInactive(e.currentTarget.checked)} mb={8} />
        <Button variant="default" leftSection={<IconFileSpreadsheet size={16} />} disabled={!rows?.length}
          onClick={() => exportExcel('malzemeler', 'Malzemeler', [
            { header: 'Ürün Kodu', value: (r) => r.code }, { header: 'Ürün Adı', value: (r) => r.name, width: 30 }, { header: 'Kategori', value: (r) => r.categoryName },
            { header: 'Birim', value: (r) => r.unit }, { header: 'Takip Türü', value: (r) => r.trackingLabel, width: 22 }, { header: 'Kullanılabilir', value: (r) => r.available },
            { header: 'Emanette', value: (r) => r.loaned }, { header: 'Bakımda', value: (r) => r.maintenance }, { header: 'Yolda', value: (r) => r.inTransit }, { header: 'Toplam', value: (r) => r.total },
          ], rows ?? [])}>Excel</Button>
      </Toolbar>
      {q.error && <ErrorState message={stockApiError(q.error)} onRetry={() => q.refetch()} />}
      <Paper withBorder radius="md">
        {!rows ? <LoadingState /> : rows.length === 0 ? <EmptyState title="Malzeme bulunamadı" /> : (
          <ScrollArea type="auto">
            <Table striped highlightOnHover verticalSpacing="sm" miw={820}>
              <Table.Thead><Table.Tr><Table.Th>Malzeme</Table.Th><Table.Th>Kategori</Table.Th><Table.Th>Takip</Table.Th><Table.Th ta="right">Kullanılabilir</Table.Th><Table.Th ta="right">Emanette</Table.Th><Table.Th ta="right">Bakımda</Table.Th><Table.Th ta="right">Yolda</Table.Th><Table.Th ta="right">Toplam</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {rows.map((i) => (
                  <Table.Tr key={i.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/stock-items/${i.id}`)}>
                    <Table.Td><Anchor component={Link} to={`/stock-items/${i.id}`} fw={600} onClick={(e) => e.stopPropagation()}>{i.name}</Anchor>
                      <Group gap={4}><Text size="xs" c="dimmed">{i.code} · {i.unit}</Text>{!i.isActive && <Badge size="xs" color="gray">Pasif</Badge>}</Group></Table.Td>
                    <Table.Td>{i.categoryName ?? '-'}</Table.Td>
                    <Table.Td><Badge variant="light" tt="none" color={trackingColor[i.trackingType]}>{i.trackingLabel}</Badge></Table.Td>
                    <Table.Td ta="right" fw={600}>{fmtQty(i.available)}</Table.Td><Table.Td ta="right">{fmtQty(i.loaned)}</Table.Td><Table.Td ta="right">{fmtQty(i.maintenance)}</Table.Td>
                    <Table.Td ta="right">{fmtQty(i.inTransit)}</Table.Td><Table.Td ta="right">{fmtQty(i.total)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </ScrollArea>
        )}
      </Paper>
      <ItemFormModal opened={add} onClose={() => setAdd(false)} onSaved={(i) => navigate(`/stock-items/${i.id}`)} />
    </Stack>
  );
}
