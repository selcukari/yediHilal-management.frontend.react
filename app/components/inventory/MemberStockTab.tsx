import { Stack, Paper, Table, Badge, Text, ScrollArea, Group, Button, Anchor, Title } from '@mantine/core';
import { IconPackageExport, IconArrowBackUp } from '@tabler/icons-react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useStockService, stockApiError, docStatusColor } from '~/services/stockManagementService';
import { LoadingState, EmptyState, ErrorState } from '~/components/common/pageStates';
import { useStockOptions } from './useStockOptions';
import { useDocLauncher } from './DocLauncher';
import { LoanTable, fmtDate } from './StockTables';

/** Üye Kartı > Emanet ve Zimmetler: açık emanetler (iade tarihi, kalan miktar), geçmiş ve fişler. */
export function MemberStockTab({ memberId }: { memberId: number }) {
  const service = useStockService();
  const opts = useStockOptions();
  const q = useQuery({ queryKey: ['memberStock', memberId], queryFn: () => service.getMemberStock(memberId), enabled: memberId > 0 });
  const launcher = useDocLauncher({ recipientMemberId: memberId }, () => q.refetch());
  if (q.error) return <ErrorState message={stockApiError(q.error)} onRetry={() => q.refetch()} />;
  if (!q.data) return <LoadingState />;
  const { open, closed, documents } = q.data;
  const operate = opts.can('operate');
  const overdue = open.filter((l) => l.isOverdue).length;
  return (
    <Stack gap="md">
      <Group justify="space-between" wrap="wrap">
        <Group gap="xs"><Badge size="lg" variant="light">{open.length} açık emanet</Badge>{overdue > 0 && <Badge size="lg" color="red" variant="light">{overdue} gecikmiş</Badge>}</Group>
        {operate && <Group gap="xs">
          <Button size="sm" leftSection={<IconPackageExport size={16} />} onClick={() => launcher.open('issue', { recipientMemberId: memberId })}>Teslim Et</Button>
          <Button size="sm" variant="default" leftSection={<IconArrowBackUp size={16} />} disabled={!open.length} onClick={() => launcher.openReturn({ memberId })}>İade Al</Button>
        </Group>}
      </Group>
      <div>
        <Title order={5} mb={6}>Üzerindeki emanet ve zimmetler</Title>
        <Paper withBorder radius="md"><LoanTable rows={open} hideRecipient onReturn={operate ? (l) => launcher.openReturn({ memberId, loanId: l.id }) : undefined} /></Paper>
      </div>
      {closed.length > 0 && <div>
        <Title order={5} mb={6}>Kapanmış emanetler</Title>
        <Paper withBorder radius="md"><LoanTable rows={closed} hideRecipient /></Paper>
      </div>}
      <div>
        <Title order={5} mb={6}>Fişler ve tutanaklar</Title>
        <Paper withBorder radius="md">
          {documents.length === 0 ? <EmptyState title="Fiş yok" /> : (
            <ScrollArea type="auto">
              <Table striped verticalSpacing="xs" miw={640}>
                <Table.Thead><Table.Tr><Table.Th>Belge</Table.Th><Table.Th>Tarih</Table.Th><Table.Th>Malzemeler</Table.Th><Table.Th>Faaliyet</Table.Th><Table.Th>Durum</Table.Th></Table.Tr></Table.Thead>
                <Table.Tbody>{documents.map((d) => (
                  <Table.Tr key={d.id}>
                    <Table.Td><Anchor component={Link} to={`/stock-documents/${d.id}`} fw={600} size="sm">{d.docNo ?? `Taslak #${d.id}`}</Anchor><Text size="xs" c="dimmed">{d.docTypeLabel}</Text></Table.Td>
                    <Table.Td>{fmtDate(d.docDate)}</Table.Td><Table.Td><Text size="sm" lineClamp={2}>{d.itemSummary}</Text></Table.Td><Table.Td>{d.activity ?? '-'}</Table.Td>
                    <Table.Td><Badge variant="light" color={docStatusColor[d.status] ?? 'gray'}>{d.statusLabel}</Badge></Table.Td>
                  </Table.Tr>
                ))}</Table.Tbody>
              </Table>
            </ScrollArea>
          )}
        </Paper>
      </div>
      {launcher.modals}
    </Stack>
  );
}
