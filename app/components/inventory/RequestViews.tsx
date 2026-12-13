import type { ReactNode } from 'react';
import { Badge, SimpleGrid, Text, Stack, Table, ScrollArea, Alert } from '@mantine/core';
import { fmtQty } from '~/services/stockManagementService';
import { requestStatusColor, type StockRequest } from '~/services/stockRequestService';
import { fmtDate, fmtDateTime } from './StockTables';

export function RequestStatusBadge({ r }: { r: Pick<StockRequest, 'status' | 'statusLabel'> }) {
  return <Badge color={requestStatusColor[r.status] ?? 'gray'} variant="light" tt="none">{r.statusLabel}</Badge>;
}

function Field({ label, value }: { label: string; value?: ReactNode }) {
  if (value === undefined || value === null || value === '') return null;
  return <Stack gap={0}><Text size="xs" c="dimmed">{label}</Text><Text size="sm">{value}</Text></Stack>;
}

/** Talep başlığı (talep eden, faaliyet, tarih, değerlendirme). */
export function RequestInfo({ r, admin }: { r: StockRequest; admin?: boolean }) {
  return (
    <Stack gap="xs">
      <SimpleGrid cols={{ base: 2, sm: 3, lg: 4 }} spacing="xs">
        <Field label="Talep No" value={r.requestNo} />
        <Field label="Durum" value={<RequestStatusBadge r={r} />} />
        <Field label="Talep tarihi" value={fmtDateTime(r.createdAt)} />
        <Field label="İhtiyaç tarihi" value={r.neededBy ? fmtDate(r.neededBy) : undefined} />
        {admin && <Field label="Talep eden" value={r.requesterName} />}
        {admin && <Field label="Panel / İl" value={[r.channelLabel, r.provinceName].filter(Boolean).join(' · ')} />}
        <Field label="Telefon" value={r.contactPhone} />
        <Field label="Faaliyet" value={r.activity} />
        <Field label="Kullanım amacı" value={r.purpose} />
        <Field label="Planlanan depo" value={r.warehouseName} />
        <Field label="Değerlendiren" value={r.reviewedByName ? `${r.reviewedByName}${r.reviewedAt ? ` · ${fmtDateTime(r.reviewedAt)}` : ''}` : undefined} />
        <Field label="Teslim" value={r.issueDocNo ? `${r.issueDocNo}${r.deliveredAt ? ` · ${fmtDateTime(r.deliveredAt)}` : ''}` : undefined} />
      </SimpleGrid>
      {r.note && <Field label="Talep notu" value={r.note} />}
      {r.adminNote && (
        <Alert variant="light" color={r.status === 'rejected' ? 'red' : 'blue'} py={6} title={r.status === 'rejected' ? 'Red gerekçesi' : 'Stok biriminin notu'}>{r.adminNote}</Alert>
      )}
    </Stack>
  );
}

/** Salt okunur satırlar: talep edilen / onaylanan. */
export function RequestLinesTable({ r }: { r: StockRequest }) {
  const showApproved = r.status !== 'pending' && r.status !== 'cancelled';
  return (
    <ScrollArea>
      <Table striped miw={560} verticalSpacing={6}>
        <Table.Thead><Table.Tr>
          <Table.Th>#</Table.Th><Table.Th>Ürün</Table.Th><Table.Th ta="right">Talep</Table.Th>{showApproved && <Table.Th ta="right">Onaylanan</Table.Th>}<Table.Th>Açıklama</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {r.lines.map((l) => (
            <Table.Tr key={l.id}>
              <Table.Td>{l.lineNo}</Table.Td>
              <Table.Td><Text size="sm" fw={500}>{l.itemName}</Text>{l.itemCode && <Text size="xs" c="dimmed">{l.itemCode}</Text>}</Table.Td>
              <Table.Td ta="right">{fmtQty(l.requestedQuantity)} {l.unit}</Table.Td>
              {showApproved && <Table.Td ta="right" c={l.approvedQuantity == null ? 'dimmed' : l.approvedQuantity < l.requestedQuantity ? 'orange' : undefined}>
                {l.approvedQuantity == null ? '-' : `${fmtQty(l.approvedQuantity)} ${l.unit}`}</Table.Td>}
              <Table.Td><Text size="sm">{l.note}</Text>{l.adminNote && <Text size="xs" c="blue">Stok birimi: {l.adminNote}</Text>}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </ScrollArea>
  );
}
