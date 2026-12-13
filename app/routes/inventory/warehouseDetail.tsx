import { useState } from 'react';
import { useParams, Link } from 'react-router';
import { Stack, Grid, Paper, Group, Text, Badge, Button, UnstyledButton, ActionIcon, Menu, Table, ScrollArea, Anchor, SimpleGrid, Alert, Modal, TextInput } from '@mantine/core';
import { IconChevronRight, IconChevronDown, IconDots, IconPlus, IconEdit, IconArrowLeft, IconBuildingWarehouse, IconLayoutRows, IconArrowsExchange, IconPackageExport } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useStockService, stockApiError, fmtQty, trackingColor, type LocationNode, type LocationKind } from '~/services/stockManagementService';
import { PageHeader, LoadingState, EmptyState, ErrorState } from '~/components/common/pageStates';
import { useStockOptions, useStockInvalidate } from '~/components/inventory/useStockOptions';
import { WarehouseFormModal, LocationFormModal, ShelfSetupModal } from '~/components/inventory/WarehouseModals';
import { useDocLauncher } from '~/components/inventory/DocLauncher';
import { reasonError, LIMITS } from '~/components/inventory/stockValidation';
import { toast } from '~/utils/toastMessages';

export function meta() { return [{ title: 'Depo Detayı' }]; }

type Sel = { kind: 'all' } | { kind: 'direct' } | { kind: 'loc'; node: LocationNode };
const childKind: Record<LocationKind, LocationKind | null> = { room: 'room', shelf: 'level', level: 'bin', bin: null };

/** Depo detayı: solda açılır kapanır yerleşim ağacı, sağda seçili konumun stok listesi. */
export default function WarehouseDetail() {
  const id = Number(useParams().id);
  const service = useStockService();
  const opts = useStockOptions();
  const invalidate = useStockInvalidate();
  const q = useQuery({ queryKey: ['stockWarehouse', id], queryFn: () => service.getWarehouse(id), enabled: id > 0 });
  const [sel, setSel] = useState<Sel>({ kind: 'all' });
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const [edit, setEdit] = useState(false);
  const [loc, setLoc] = useState<{ parent: LocationNode | null; kind: LocationKind; edit?: LocationNode } | null>(null);
  const [shelf, setShelf] = useState<{ parent: LocationNode | null } | null>(null);
  const [closing, setClosing] = useState<LocationNode | null>(null);
  const [reason, setReason] = useState('');
  const [whClosing, setWhClosing] = useState(false);
  const canManage = opts.can('manage');
  const level = opts.levelOf(id);
  const selLoc = sel.kind === 'loc' ? sel.node : null;
  const launcher = useDocLauncher({ warehouseId: id, locationId: selLoc?.id ?? null }, () => q.refetch());

  const stockQ = useQuery({
    queryKey: ['stockRows', 'warehouse', id, sel.kind, selLoc?.id],
    queryFn: () => service.getStock({ warehouseId: id, locationId: selLoc?.id ?? null, directOnly: sel.kind === 'direct' }),
    enabled: id > 0,
  });
  const refresh = () => { invalidate(); q.refetch(); stockQ.refetch(); };


  const act = async (f: () => Promise<any>, msg: string) => { try { await f(); toast.success(msg); refresh(); } catch (e) { toast.error(stockApiError(e)); } };

  if (q.error) return <Stack p="md"><ErrorState message={stockApiError(q.error)} onRetry={() => q.refetch()} /></Stack>;
  if (!q.data) return <LoadingState label="Depo yükleniyor…" />;
  const { warehouse: w, tree } = q.data;

  const Node = ({ n, depth }: { n: LocationNode; depth: number }) => {
    const has = n.children.length > 0;
    const isOpen = open[n.id] ?? depth < 1;
    const active = selLoc?.id === n.id;
    const ck = childKind[n.kind];
    return (
      <div>
        <Group gap={2} wrap="nowrap" pl={depth * 14} py={2} className="yh-tree-row"
          style={{ borderRadius: 6, background: active ? 'var(--mantine-color-default-hover)' : undefined, opacity: n.isActive ? 1 : 0.55 }}>
          <ActionIcon size="sm" variant="subtle" color="gray" aria-label={isOpen ? 'Kapat' : 'Aç'} onClick={() => setOpen({ ...open, [n.id]: !isOpen })} style={{ visibility: has ? 'visible' : 'hidden' }}>
            {isOpen ? <IconChevronDown size={14} /> : <IconChevronRight size={14} />}
          </ActionIcon>
          <UnstyledButton onClick={() => setSel({ kind: 'loc', node: n })} style={{ flex: 1, minWidth: 0 }} aria-current={active ? 'true' : undefined}>
            <Group gap={6} wrap="nowrap">
              <Text size="sm" fw={active ? 700 : 500} truncate>{n.name}</Text>
              <Text size="xs" c="dimmed">{n.kindLabel}</Text>
              {!n.isActive && <Badge size="xs" color="gray">Pasif</Badge>}
            </Group>
          </UnstyledButton>
          {n.totalQuantity > 0 && <Badge size="xs" variant="light" color="gray">{fmtQty(n.totalQuantity)}</Badge>}
          {canManage && (
            <Menu position="bottom-end" withinPortal>
              <Menu.Target><ActionIcon size="sm" variant="subtle" color="gray" aria-label={`${n.name} işlemleri`}><IconDots size={14} /></ActionIcon></Menu.Target>
              <Menu.Dropdown>
                {n.isActive && ck && <Menu.Item onClick={() => setLoc({ parent: n, kind: ck })}>{ck === 'room' ? 'Alt bölüm ekle' : ck === 'level' ? 'Kat ekle' : 'Göz ekle'}</Menu.Item>}
                {n.isActive && n.kind === 'room' && <Menu.Item onClick={() => setShelf({ parent: n })}>Bu odaya raf kur</Menu.Item>}
                <Menu.Item onClick={() => setLoc({ parent: null, kind: n.kind, edit: n })}>Yeniden adlandır</Menu.Item>
                {n.isActive ? <Menu.Item color="orange" onClick={() => { setReason(''); setClosing(n); }}>Pasife al</Menu.Item>
                  : <Menu.Item onClick={() => act(() => service.setLocationActive(n.id, true), 'Konum etkinleştirildi.')}>Etkinleştir</Menu.Item>}
                {!n.used && <Menu.Item color="red" onClick={() => act(() => service.deleteLocation(n.id), 'Konum silindi.')}>Sil (hiç kullanılmadı)</Menu.Item>}
              </Menu.Dropdown>
            </Menu>
          )}
        </Group>
        {has && isOpen && n.children.map((c) => <Node key={c.id} n={c} depth={depth + 1} />)}
      </div>
    );
  };

  const rows = stockQ.data ?? [];
  const title = sel.kind === 'all' ? 'Tüm depo (doğrudan depo + alt konumlar)' : sel.kind === 'direct' ? 'Doğrudan depo seviyesi' : selLoc!.path;
  return (
    <Stack gap="sm" p={{ base: 'xs', sm: 'md' }}>
      <Anchor component={Link} to="/stock-warehouses" size="sm" c="dimmed"><Group gap={4}><IconArrowLeft size={14} />Depolar</Group></Anchor>
      <PageHeader title={<Group gap="xs">{w.name}{w.code && <Badge variant="default">{w.code}</Badge>}{!w.isActive && <Badge color="gray">Pasif</Badge>}</Group>}
        description={[w.unitName, w.address, w.responsibleName && `Sorumlu: ${w.responsibleName}`].filter(Boolean).join(' · ') || undefined}
        actions={<>
          {level >= 2 && w.isActive && <>
            <Button leftSection={<IconPackageExport size={16} />} onClick={() => launcher.open('issue')}>Teslim Et</Button>
            <Button variant="default" onClick={() => launcher.openReturn()}>İade Al</Button>
            <Button variant="default" onClick={() => launcher.open('receipt')}>Stok Girişi</Button>
            <Button variant="default" leftSection={<IconArrowsExchange size={16} />} onClick={() => launcher.open('transfer')}>Transfer</Button>
          </>}
          {canManage && <Button variant="default" leftSection={<IconEdit size={16} />} onClick={() => setEdit(true)}>Depo Kartı</Button>}
          {canManage && (w.isActive
            ? <Button variant="subtle" color="orange" onClick={() => { setReason(''); setWhClosing(true); }}>Depoyu pasife al</Button>
            : <Button variant="subtle" color="green" onClick={() => act(() => service.setWarehouseActive(id, true), 'Depo etkinleştirildi.')}>Depoyu etkinleştir</Button>)}
        </>} />
      <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="xs">
        {[['Depo toplamı', q.data.totalQuantity], ['Doğrudan depoda', q.data.directQuantity], ['Emanette', w.loaned], ['Yolda', w.inTransit]].map(([l, v]) => (
          <Paper key={l as string} withBorder p="sm"><Text size="xs" c="dimmed">{l}</Text><Text fw={700} fz="lg">{fmtQty(v as number)}</Text></Paper>
        ))}
      </SimpleGrid>
      <Grid gutter="sm">
        <Grid.Col span={{ base: 12, md: 4 }}>
          <Paper withBorder p="xs" radius="md">
            <Group justify="space-between" mb={4}>
              <Text fw={600} size="sm">Yerleşim</Text>
              {canManage && w.isActive && (
                <Menu withinPortal position="bottom-end">
                  <Menu.Target><Button size="xs" variant="default" leftSection={<IconPlus size={12} />}>Ekle</Button></Menu.Target>
                  <Menu.Dropdown>
                    <Menu.Item leftSection={<IconBuildingWarehouse size={14} />} onClick={() => setLoc({ parent: null, kind: 'room' })}>Oda / bölüm ekle</Menu.Item>
                    <Menu.Item leftSection={<IconLayoutRows size={14} />} onClick={() => setShelf({ parent: null })}>Depoya doğrudan raf kur</Menu.Item>
                  </Menu.Dropdown>
                </Menu>
              )}
            </Group>
            <Stack gap={0}>
              <UnstyledButton onClick={() => setSel({ kind: 'all' })} p={4} style={{ borderRadius: 6, background: sel.kind === 'all' ? 'var(--mantine-color-default-hover)' : undefined }}>
                <Group justify="space-between"><Text size="sm" fw={sel.kind === 'all' ? 700 : 500}>Tüm depo</Text><Badge size="xs" variant="light" color="gray">{fmtQty(q.data.totalQuantity)}</Badge></Group>
              </UnstyledButton>
              <UnstyledButton onClick={() => setSel({ kind: 'direct' })} p={4} style={{ borderRadius: 6, background: sel.kind === 'direct' ? 'var(--mantine-color-default-hover)' : undefined }}>
                <Group justify="space-between"><Text size="sm" fw={sel.kind === 'direct' ? 700 : 500}>Doğrudan depo seviyesi</Text><Badge size="xs" variant="light" color="gray">{fmtQty(q.data.directQuantity)}</Badge></Group>
              </UnstyledButton>
              {tree.length === 0 && <Text size="xs" c="dimmed" p={4}>Henüz oda veya raf yok. Stok doğrudan depoda tutulabilir; yerleşim sonradan genişletilebilir.</Text>}
              {tree.map((n) => <Node key={n.id} n={n} depth={0} />)}
            </Stack>
          </Paper>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 8 }}>
          <Paper withBorder radius="md">
            <Group justify="space-between" p="sm" pb={4}><Text fw={600} size="sm">{title}</Text><Text size="xs" c="dimmed">{rows.length} satır</Text></Group>
            {stockQ.isLoading ? <LoadingState /> : rows.length === 0 ? <EmptyState title="Bu konumda stok yok" /> : (
              <ScrollArea type="auto">
                <Table striped verticalSpacing="xs" miw={640}>
                  <Table.Thead><Table.Tr><Table.Th>Malzeme</Table.Th><Table.Th>Konum</Table.Th><Table.Th ta="right">Kullanılabilir</Table.Th><Table.Th ta="right">Emanette</Table.Th><Table.Th ta="right">Bakımda</Table.Th><Table.Th ta="right">Yolda</Table.Th></Table.Tr></Table.Thead>
                  <Table.Tbody>
                    {rows.map((r) => (
                      <Table.Tr key={`${r.itemId}-${r.locationId}`}>
                        <Table.Td><Anchor component={Link} to={`/stock-items/${r.itemId}`} size="sm" fw={600}>{r.itemName}</Anchor>
                          <Group gap={4}><Text size="xs" c="dimmed">{r.itemCode}</Text><Badge size="xs" variant="light" tt="none" color={trackingColor[r.trackingType]}>{r.trackingLabel}</Badge></Group></Table.Td>
                        <Table.Td><Text size="sm">{r.locationPath}</Text></Table.Td>
                        <Table.Td ta="right" fw={600}>{fmtQty(r.available)} <Text span size="xs" c="dimmed">{r.unit}</Text></Table.Td>
                        <Table.Td ta="right">{fmtQty(r.loaned)}</Table.Td><Table.Td ta="right">{fmtQty(r.maintenance)}</Table.Td><Table.Td ta="right">{fmtQty(r.inTransit)}</Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </ScrollArea>
            )}
          </Paper>
        </Grid.Col>
      </Grid>
      <WarehouseFormModal opened={edit} onClose={() => setEdit(false)} warehouse={w} onSaved={() => refresh()} />
      {loc && <LocationFormModal opened onClose={() => setLoc(null)} warehouseId={id} parent={loc.parent} kind={loc.kind} edit={loc.edit} onSaved={refresh} />}
      {shelf && <ShelfSetupModal opened onClose={() => setShelf(null)} warehouseId={id} parent={shelf.parent} onSaved={refresh} />}
      <Modal opened={!!closing} onClose={() => setClosing(null)} title={`Konumu pasife al · ${closing?.path ?? ''}`}>
        <Stack gap="sm">
          <Alert variant="light" color="orange">Stok bulunan konum kapatılamaz; önce transferle taşıyın. Pasif konum yeni girişlerde seçilmez, eski hareketlerde görünmeye devam eder. Alt konumlar da pasife alınır.</Alert>
          <TextInput label="Gerekçe" value={reason} maxLength={LIMITS.reason} error={reasonError(reason, false)} onChange={(e) => setReason(e.currentTarget.value)} />
          <Group justify="flex-end"><Button variant="default" onClick={() => setClosing(null)}>Vazgeç</Button>
            <Button color="orange" disabled={!!reasonError(reason, false)} onClick={() => { const n = closing!; setClosing(null); act(() => service.setLocationActive(n.id, false, reason.trim() || undefined), 'Konum pasife alındı.'); }}>Pasife al</Button></Group>
        </Stack>
      </Modal>
      <Modal opened={whClosing} onClose={() => setWhClosing(false)} title={`Depoyu pasife al · ${w.name}`}>
        <Stack gap="sm">
          <Alert variant="light" color="orange">Stoğu veya yolda transferi olan depo pasife alınamaz; önce stoğu başka depoya taşıyın. Pasif depoya giriş yapılamaz, geçmiş kayıtlar görünmeye devam eder.</Alert>
          <TextInput label="Gerekçe" value={reason} maxLength={LIMITS.reason} error={reasonError(reason, false)} onChange={(e) => setReason(e.currentTarget.value)} />
          <Group justify="flex-end"><Button variant="default" onClick={() => setWhClosing(false)}>Vazgeç</Button>
            <Button color="orange" disabled={!!reasonError(reason, false)} onClick={() => { setWhClosing(false); act(() => service.setWarehouseActive(id, false, reason.trim() || undefined), 'Depo pasife alındı.'); }}>Pasife al</Button></Group>
        </Stack>
      </Modal>
      {launcher.modals}
    </Stack>
  );
}
