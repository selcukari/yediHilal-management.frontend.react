import { useState } from 'react';
import { Stack, Paper, Table, Badge, Button, Text, ScrollArea, Checkbox, Alert, Group } from '@mantine/core';
import { IconPlus, IconShieldLock } from '@tabler/icons-react';
import { Link, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useStockService, stockApiError, fmtQty } from '~/services/stockManagementService';
import { PageHeader, Toolbar, LoadingState, EmptyState, ErrorState } from '~/components/common/pageStates';
import { useStockOptions } from '~/components/inventory/useStockOptions';
import { WarehouseFormModal, AccessScopesModal } from '~/components/inventory/WarehouseModals';
import { DocLauncherButtons } from '~/components/inventory/DocLauncher';

export function meta() { return [{ title: 'Depolar' }]; }

const levelLabel: Record<string, string> = { view: 'Görüntüleme', operate: 'İşlem', correct: 'Düzeltme', none: '-' };

/** Depolar: depo kartları, toplam stok, emanette / yolda miktarlar; depo detayına geçiş. */
export default function Warehouses() {
  const service = useStockService();
  const opts = useStockOptions();
  const navigate = useNavigate();
  const [inactive, setInactive] = useState(false);
  const [add, setAdd] = useState(false);
  const [scopes, setScopes] = useState(false);
  const q = useQuery({ queryKey: ['stockWarehouses', inactive], queryFn: () => service.getWarehouses(inactive) });
  if (opts.error) return <Alert m="md" color="red" title="Yetkiniz yok">{opts.error}</Alert>;
  const rows = q.data;
  return (
    <Stack gap="sm" p={{ base: 'xs', sm: 'md' }}>
      <PageHeader title="Depolar" description="Depo kartları, yerleşim (oda, raf, kat, göz) ve depo bazında stok" actions={<>
        <DocLauncherButtons compact />
        {opts.can('manage') && <Button variant="default" leftSection={<IconShieldLock size={16} />} onClick={() => setScopes(true)}>Depo Yetkileri</Button>}
        {opts.can('manage') && <Button leftSection={<IconPlus size={16} />} onClick={() => setAdd(true)}>Yeni Depo</Button>}
      </>} />
      <Toolbar>
        <Checkbox label="Pasif depoları göster" checked={inactive} onChange={(e) => setInactive(e.currentTarget.checked)} />
      </Toolbar>
      {q.error && <ErrorState message={stockApiError(q.error)} onRetry={() => q.refetch()} />}
      <Paper withBorder radius="md">
        {!rows ? <LoadingState label="Depolar yükleniyor…" /> : rows.length === 0 ? (
          <EmptyState title="Depo yok" description="İlk depoyu oluşturun." action={opts.can('manage') ? <Button onClick={() => setAdd(true)}>Yeni Depo</Button> : undefined} />
        ) : (
          <ScrollArea type="auto">
            <Table striped highlightOnHover verticalSpacing="sm" miw={880}>
              <Table.Thead><Table.Tr>
                <Table.Th>Depo</Table.Th><Table.Th>Şube / birim</Table.Th><Table.Th>Sorumlu</Table.Th><Table.Th ta="right">Konum</Table.Th><Table.Th ta="right">Kullanılabilir</Table.Th>
                <Table.Th ta="right">Emanette</Table.Th><Table.Th ta="right">Bakımda</Table.Th><Table.Th ta="right">Yolda</Table.Th><Table.Th>Yetkim</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {rows.map((w) => (
                  <Table.Tr key={w.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/stock-warehouses/${w.id}`)}>
                    <Table.Td>
                      <Group gap={6}><Link to={`/stock-warehouses/${w.id}`} onClick={(e) => e.stopPropagation()}><Text fw={600} span>{w.name}</Text></Link>
                        {w.code && <Badge size="xs" variant="default">{w.code}</Badge>}{!w.isActive && <Badge size="xs" color="gray">Pasif</Badge>}</Group>
                      {w.address && <Text size="xs" c="dimmed">{w.address}</Text>}
                    </Table.Td>
                    <Table.Td>{w.unitName ?? '-'}</Table.Td><Table.Td>{w.responsibleName ?? '-'}</Table.Td>
                    <Table.Td ta="right">{w.locationCount}</Table.Td><Table.Td ta="right" fw={600}>{fmtQty(w.available)}</Table.Td>
                    <Table.Td ta="right">{fmtQty(w.loaned)}</Table.Td><Table.Td ta="right">{fmtQty(w.maintenance)}</Table.Td><Table.Td ta="right">{fmtQty(w.inTransit)}</Table.Td>
                    <Table.Td><Badge variant="light" tt="none" color={w.level === 'correct' ? 'green' : w.level === 'operate' ? 'blue' : 'gray'}>{levelLabel[w.level]}</Badge></Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </ScrollArea>
        )}
      </Paper>
      <WarehouseFormModal opened={add} onClose={() => setAdd(false)} onSaved={(w) => navigate(`/stock-warehouses/${w.id}`)} />
      <AccessScopesModal opened={scopes} onClose={() => setScopes(false)} />
    </Stack>
  );
}
