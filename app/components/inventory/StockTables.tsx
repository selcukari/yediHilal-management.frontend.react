import { Table, Badge, Text, Anchor, ScrollArea, Group, Button } from '@mantine/core';
import { Link } from 'react-router';
import dayjs from 'dayjs';
import { fmtQty, loanStatusColor, type Loan, type MovementLine } from '~/services/stockManagementService';
import { EmptyState } from '~/components/common/pageStates';

export const fmtDate = (d?: string | null) => (d ? dayjs(d).format('DD.MM.YYYY') : '-');
/** Sunucu zaman damgaları UTC'dir ve saat dilimi eki olmadan gelir; yerel saate çevrilerek gösterilir (önceden 3 saat geri görünüyordu). */
export const fmtDateTime = (d?: string | null) => {
  if (!d) return '-';
  const utc = /(Z|[+-]\d{2}:?\d{2})$/.test(d) ? d : `${d}Z`;
  return dayjs(utc).format('DD.MM.YYYY HH:mm');
};

/** Hareket satırları (ürün kartı, fiş detayı, hareketler ekranı). */
export function MovementTable({ rows, hideItem }: { rows: MovementLine[]; hideItem?: boolean }) {
  if (!rows.length) return <EmptyState title="Hareket yok" />;
  return (
    <ScrollArea type="auto">
      <Table striped verticalSpacing="xs" miw={900}>
        <Table.Thead><Table.Tr>
          <Table.Th>Tarih</Table.Th><Table.Th>Belge</Table.Th><Table.Th>İşlem</Table.Th>{!hideItem && <Table.Th>Malzeme</Table.Th>}
          <Table.Th ta="right">Miktar</Table.Th><Table.Th>Nereden</Table.Th><Table.Th>Nereye</Table.Th><Table.Th>Karşı taraf / Faaliyet</Table.Th><Table.Th>Kullanıcı</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {rows.map((m) => (
            <Table.Tr key={`${m.lineId}-${m.documentId}`}>
              <Table.Td>{fmtDate(m.docDate)}</Table.Td>
              <Table.Td>
                <Anchor component={Link} to={`/stock-documents/${m.documentId}`} size="sm" fw={600}>{m.docNo ?? 'Taslak'}</Anchor>
                <Text size="xs" c="dimmed">{m.docTypeLabel}</Text>
                {m.reversedByDocNo && <Badge size="xs" color="orange" variant="light">{m.reversedByDocNo} ile düzeltildi</Badge>}
                {m.reversalOfDocNo && <Badge size="xs" color="orange" variant="light">{m.reversalOfDocNo} ters kaydı</Badge>}
              </Table.Td>
              <Table.Td>{m.lineTypeLabel}{m.reason && <Text size="xs" c="dimmed">{m.reason}</Text>}</Table.Td>
              {!hideItem && <Table.Td><Anchor component={Link} to={`/stock-items/${m.itemId}`} size="sm">{m.itemName}</Anchor><Text size="xs" c="dimmed">{m.itemCode}{m.serialNo ? ` · SN ${m.serialNo}` : ''}</Text></Table.Td>}
              <Table.Td ta="right" fw={600}>{fmtQty(m.quantity)} {m.unit}</Table.Td>
              <Table.Td><Text size="sm">{m.fromText ?? '-'}</Text></Table.Td>
              <Table.Td><Text size="sm">{m.toText ?? '-'}</Text></Table.Td>
              <Table.Td><Text size="sm">{m.counterparty ?? '-'}</Text><Text size="xs" c="dimmed">{[m.unitName, m.activity].filter(Boolean).join(' · ')}</Text></Table.Td>
              <Table.Td><Text size="sm">{m.userName ?? '-'}</Text><Text size="xs" c="dimmed">{fmtDateTime(m.postedAt)}</Text></Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </ScrollArea>
  );
}

/** Emanet / zimmet satırları. onReturn verilirse açık satırlarda "İade Al" düğmesi görünür. */
export function LoanTable({ rows, onReturn, hideRecipient, hideItem }: { rows: Loan[]; onReturn?: (l: Loan) => void; hideRecipient?: boolean; hideItem?: boolean }) {
  if (!rows.length) return <EmptyState title="Emanet kaydı yok" />;
  return (
    <ScrollArea type="auto">
      <Table striped verticalSpacing="xs" miw={900}>
        <Table.Thead><Table.Tr>
          {!hideItem && <Table.Th>Malzeme</Table.Th>}{!hideRecipient && <Table.Th>Teslim alan</Table.Th>}<Table.Th>Birim / Faaliyet</Table.Th>
          <Table.Th>Teslim</Table.Th><Table.Th>İade tarihi</Table.Th><Table.Th ta="right">Verilen</Table.Th><Table.Th ta="right">İade</Table.Th><Table.Th ta="right">Kayıp</Table.Th>
          <Table.Th ta="right">Açık</Table.Th><Table.Th>Durum</Table.Th>{onReturn && <Table.Th />}
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {rows.map((l) => (
            <Table.Tr key={l.id}>
              {!hideItem && <Table.Td><Anchor component={Link} to={`/stock-items/${l.itemId}`} size="sm" fw={600}>{l.itemName}</Anchor>
                <Text size="xs" c="dimmed">{l.itemCode}{l.serialNo ? ` · SN ${l.serialNo}` : ''} · {l.loanKindLabel}</Text></Table.Td>}
              {!hideRecipient && <Table.Td>{l.recipientMemberId ? <Anchor component={Link} to={`/members/${l.recipientMemberId}`} size="sm">{l.recipientName}</Anchor> : <Text size="sm">{l.recipientName}</Text>}
                {l.recipientOrg && <Text size="xs" c="dimmed">{l.recipientOrg}</Text>}</Table.Td>}
              <Table.Td><Text size="sm">{l.unitName ?? '-'}</Text><Text size="xs" c="dimmed">{l.activity ?? ''}</Text></Table.Td>
              <Table.Td><Text size="sm">{fmtDate(l.issueDate)}</Text>
                <Anchor component={Link} to={`/stock-documents/${l.issueDocumentId}`} size="xs">{l.issueDocNo}</Anchor>
                <Text size="xs" c="dimmed">{[l.sourceWarehouseName, l.sourceLocationPath].filter(Boolean).join(' › ')}</Text></Table.Td>
              <Table.Td c={l.isOverdue ? 'red' : undefined}>{fmtDate(l.dueDate)}</Table.Td>
              <Table.Td ta="right">{fmtQty(l.quantity)} {l.unit}</Table.Td>
              <Table.Td ta="right">{fmtQty(l.returnedQuantity)}</Table.Td>
              <Table.Td ta="right">{fmtQty(l.lostQuantity)}</Table.Td>
              <Table.Td ta="right" fw={700}>{fmtQty(l.remaining)}</Table.Td>
              <Table.Td><Badge variant="light" color={loanStatusColor[l.displayStatus]}>{l.statusLabel}</Badge></Table.Td>
              {onReturn && <Table.Td>{l.remaining > 0 && <Button size="xs" variant="light" onClick={() => onReturn(l)}>İade Al</Button>}</Table.Td>}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </ScrollArea>
  );
}

export function QtyStat({ label, value, unit, color }: { label: string; value: number; unit?: string; color?: string }) {
  return (
    <div>
      <Text size="xs" c="dimmed">{label}</Text>
      <Group gap={4} align="baseline"><Text fw={700} size="xl" c={color}>{fmtQty(value)}</Text>{unit && <Text size="sm" c="dimmed">{unit}</Text>}</Group>
    </div>
  );
}
