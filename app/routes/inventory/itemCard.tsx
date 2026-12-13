import { useState } from 'react';
import { Stack, Paper, Table, Badge, Button, Text, ScrollArea, Group, Tabs, SimpleGrid, Anchor, Alert, Breadcrumbs } from '@mantine/core';
import { IconEdit, IconArrowsExchange, IconPackageExport, IconArrowBackUp, IconPackageImport } from '@tabler/icons-react';
import { Link, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useStockService, stockApiError, fmtQty, trackingColor } from '~/services/stockManagementService';
import { PageHeader, LoadingState, EmptyState, ErrorState } from '~/components/common/pageStates';
import { useStockOptions, useStockInvalidate } from '~/components/inventory/useStockOptions';
import { ItemFormModal } from '~/components/inventory/ItemFormModal';
import { useDocLauncher } from '~/components/inventory/DocLauncher';
import { MovementTable, LoanTable, QtyStat } from '~/components/inventory/StockTables';
import { toast } from '~/utils/toastMessages';

export function meta() { return [{ title: 'Malzeme Kartı' }]; }

/** Ürün kartı: toplam, konum bazında dağılım, seri numaraları, açık emanetler ve hareketler. */
export default function ItemCard() {
  const id = Number(useParams().id);
  const service = useStockService();
  const opts = useStockOptions();
  const invalidate = useStockInvalidate();
  const [edit, setEdit] = useState(false);
  const q = useQuery({ queryKey: ['stockItemCard', id], queryFn: () => service.getItem(id), enabled: id > 0 });
  const launcher = useDocLauncher({ itemId: id }, () => q.refetch());
  if (q.error) return <Stack p="md"><ErrorState message={stockApiError(q.error)} onRetry={() => q.refetch()} /></Stack>;
  if (!q.data) return <LoadingState />;
  const { item, distribution, serials, openLoans, movements } = q.data;
  const operate = opts.can('operate');
  const toggle = async () => {
    try { await service.setItemActive(id, !item.isActive); invalidate(); q.refetch(); toast.success(item.isActive ? 'Malzeme pasife alındı.' : 'Malzeme aktifleştirildi.'); }
    catch (e) { toast.error(stockApiError(e)); }
  };
  return (
    <Stack gap="sm" p={{ base: 'xs', sm: 'md' }}>
      <Breadcrumbs><Anchor component={Link} to="/stock-items" size="sm">Malzemeler</Anchor><Text size="sm">{item.name}</Text></Breadcrumbs>
      <PageHeader title={<Group gap="xs">{item.name}<Badge variant="light" tt="none" color={trackingColor[item.trackingType]}>{item.trackingLabel}</Badge>{!item.isActive && <Badge color="gray">Pasif</Badge>}</Group>}
        description={`${item.code} · ${item.categoryName ?? 'Kategorisiz'} · Birim: ${item.unit}${item.description ? ` · ${item.description}` : ''}`}
        actions={<>
          {operate && item.isActive && <>
            <Button leftSection={<IconPackageExport size={16} />} onClick={() => launcher.open('issue')}>Teslim Et</Button>
            <Button variant="default" leftSection={<IconArrowBackUp size={16} />} onClick={() => launcher.openReturn({ search: item.code })}>İade Al</Button>
            <Button variant="default" leftSection={<IconPackageImport size={16} />} onClick={() => launcher.open('receipt')}>Stok Girişi</Button>
            <Button variant="default" leftSection={<IconArrowsExchange size={16} />} onClick={() => launcher.open('transfer')}>Transfer</Button>
          </>}
          {opts.can('manage') && <Button variant="default" leftSection={<IconEdit size={16} />} onClick={() => setEdit(true)}>Düzenle</Button>}
          {opts.can('manage') && <Button variant="subtle" color={item.isActive ? 'red' : 'green'} onClick={toggle}>{item.isActive ? 'Pasife al' : 'Aktifleştir'}</Button>}
        </>} />
      <Paper withBorder radius="md" p="md">
        <SimpleGrid cols={{ base: 2, sm: 5 }}>
          <QtyStat label="Toplam" value={item.total} unit={item.unit} />
          <QtyStat label="Kullanılabilir" value={item.available} color="green" />
          <QtyStat label="Emanette" value={item.loaned} color="blue" />
          <QtyStat label="Bakımda" value={item.maintenance} color="orange" />
          <QtyStat label="Yolda" value={item.inTransit} color="grape" />
        </SimpleGrid>
      </Paper>
      <Tabs defaultValue="dagilim" keepMounted={false}>
        <Tabs.List>
          <Tabs.Tab value="dagilim">Konum Dağılımı ({distribution.length})</Tabs.Tab>
          {item.trackingType === 'serialLoan' && <Tabs.Tab value="seri">Seri Numaraları ({serials.length})</Tabs.Tab>}
          {item.trackingType !== 'consumable' && <Tabs.Tab value="emanet">Açık Emanetler ({openLoans.length})</Tabs.Tab>}
          <Tabs.Tab value="hareket">Hareketler</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="dagilim" pt="sm">
          <Paper withBorder radius="md">
            {distribution.length === 0 ? <EmptyState title="Depolarda stok yok" /> : (
              <ScrollArea type="auto">
                <Table striped verticalSpacing="xs" miw={640}>
                  <Table.Thead><Table.Tr><Table.Th>Depo</Table.Th><Table.Th>Konum</Table.Th><Table.Th ta="right">Kullanılabilir</Table.Th><Table.Th ta="right">Bakımda</Table.Th><Table.Th ta="right">Toplam</Table.Th></Table.Tr></Table.Thead>
                  <Table.Tbody>
                    {distribution.map((d) => (
                      <Table.Tr key={`${d.warehouseId}-${d.locationId ?? 0}`}>
                        <Table.Td><Anchor component={Link} to={`/stock-warehouses/${d.warehouseId}`} size="sm">{d.warehouseName}</Anchor></Table.Td>
                        <Table.Td>{d.locationPath || <Text size="sm" c="dimmed">Doğrudan depo</Text>}</Table.Td>
                        <Table.Td ta="right" fw={600}>{fmtQty(d.available)}</Table.Td><Table.Td ta="right">{fmtQty(d.maintenance)}</Table.Td><Table.Td ta="right">{fmtQty(d.available + d.maintenance)}</Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </ScrollArea>
            )}
          </Paper>
        </Tabs.Panel>
        <Tabs.Panel value="seri" pt="sm">
          <Paper withBorder radius="md">
            {serials.length === 0 ? <EmptyState title="Seri numarası yok" /> : (
              <ScrollArea type="auto"><Table striped verticalSpacing="xs" miw={600}>
                <Table.Thead><Table.Tr><Table.Th>Seri No</Table.Th><Table.Th>Durum</Table.Th><Table.Th>Konum / Kimde</Table.Th><Table.Th>Kondisyon</Table.Th></Table.Tr></Table.Thead>
                <Table.Tbody>{serials.map((s) => (
                  <Table.Tr key={s.id}><Table.Td fw={600}>{s.serialNo}</Table.Td><Table.Td><Badge variant="light">{s.statusLabel}</Badge></Table.Td>
                    <Table.Td>{s.holderName ?? [s.warehouseName, s.locationPath].filter(Boolean).join(' › ')}</Table.Td><Table.Td>{s.condition ?? '-'}</Table.Td></Table.Tr>
                ))}</Table.Tbody>
              </Table></ScrollArea>
            )}
          </Paper>
        </Tabs.Panel>
        <Tabs.Panel value="emanet" pt="sm">
          <Paper withBorder radius="md"><LoanTable rows={openLoans} hideItem onReturn={operate ? (l) => launcher.openReturn({ loanId: l.id, memberId: l.recipientMemberId, search: l.recipientMemberId ? undefined : l.recipientName }) : undefined} /></Paper>
        </Tabs.Panel>
        <Tabs.Panel value="hareket" pt="sm">
          <Paper withBorder radius="md"><MovementTable rows={movements} hideItem /></Paper>
          {movements.length >= 100 && <Alert mt="xs" variant="light">Son 100 hareket gösteriliyor. Tümü için <Anchor component={Link} to={`/stock-movements?itemId=${id}`}>Stok Hareketleri</Anchor>.</Alert>}
        </Tabs.Panel>
      </Tabs>
      <ItemFormModal opened={edit} item={item} onClose={() => setEdit(false)} onSaved={() => { invalidate(); q.refetch(); }} />
      {launcher.modals}
    </Stack>
  );
}
