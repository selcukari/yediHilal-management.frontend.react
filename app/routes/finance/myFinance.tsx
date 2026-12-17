import { useState } from 'react';
import { Container, Stack, Group, Paper, Text, Tabs, Table, Badge, SimpleGrid, Title, Alert, LoadingOverlay, ScrollArea, Button } from '@mantine/core';
import { DatePickerInput } from '@mantine/dates';
import { useQuery } from '@tanstack/react-query';
import { IconArrowDown, IconArrowUp, IconInfoCircle, IconReceipt, IconCash } from '@tabler/icons-react';
import { useAuthStore } from '~/authContext';
import { useMemberFinanceService, type MemberSelfRecord, type MemberSelfOpenItem } from '~/services/memberFinanceService';
import { apiErrorMessage } from '~/services/financeManagementService';
import { formatDay, formatMoney, toApiDate, duesLabel, itemStatusLabel, itemStatusColor, itemTypeLabel } from '~/utils/financeFormat';

/**
 * Üye paneli > Finans: yalnızca giriş yapan üyenin kayıtları.
 * Gelir: üyenin derneğe ödemeleri (aidat, bağış, tahsilat). Gider: derneğin üyeye ödemeleri.
 * Alacak: derneğin üyeden kalan alacağı (üyenin borcu). Borç: derneğin üyeye kalan borcu.
 */
export default function MyFinancePage() {
  const { currentUser } = useAuthStore();
  const service = useMemberFinanceService();
  const [range, setRange] = useState<[string | null, string | null]>([null, null]);
  const from = toApiDate(range[0]);
  const to = toApiDate(range[1]);
  const { data, isLoading, error } = useQuery({
    queryKey: ['memberSelfFinance', currentUser?.id, from, to],
    queryFn: () => service.me(from, to),
    enabled: !!currentUser,
  });

  const stat = (label: string, value: number, color: string, hint: string, icon: React.ReactNode) => (
    <Paper withBorder p="sm" radius="md">
      <Group gap={6}>{icon}<Text size="xs" c="dimmed" fw={600}>{label}</Text></Group>
      <Text fw={700} size="lg" c={color}>{formatMoney(value)}</Text>
      <Text size="xs" c="dimmed">{hint}</Text>
    </Paper>
  );

  const recordTable = (rows: MemberSelfRecord[], empty: string) => rows.length === 0 ? <Text c="dimmed" size="sm" p="sm">{empty}</Text> : (
    <ScrollArea>
      <Table striped highlightOnHover withTableBorder miw={700}>
        <Table.Thead><Table.Tr>
          <Table.Th>Tarih</Table.Th><Table.Th>Hesap</Table.Th><Table.Th>Aidat dönemi</Table.Th><Table.Th>Açıklama</Table.Th><Table.Th>Belge no</Table.Th><Table.Th ta="right">Tutar</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>{rows.map((r) => (
          <Table.Tr key={r.id}>
            <Table.Td>{formatDay(r.date)}</Table.Td>
            <Table.Td>{r.categoryName ?? '-'}</Table.Td>
            <Table.Td>{r.duesYear ? duesLabel(r.duesYear, r.duesMonth) : '-'}</Table.Td>
            <Table.Td>{r.description ?? '-'}</Table.Td>
            <Table.Td>{r.documentNo ?? '-'}</Table.Td>
            <Table.Td ta="right" fw={600}>{formatMoney(r.amount)}</Table.Td>
          </Table.Tr>
        ))}</Table.Tbody>
      </Table>
    </ScrollArea>
  );

  const itemTable = (rows: MemberSelfOpenItem[], empty: string) => rows.length === 0 ? <Text c="dimmed" size="sm" p="sm">{empty}</Text> : (
    <ScrollArea>
      <Table striped highlightOnHover withTableBorder miw={820}>
        <Table.Thead><Table.Tr>
          <Table.Th>Tarih</Table.Th><Table.Th>Tür</Table.Th><Table.Th>Hesap</Table.Th><Table.Th>Vade</Table.Th><Table.Th>Açıklama</Table.Th>
          <Table.Th ta="right">Tutar</Table.Th><Table.Th ta="right">Ödenen</Table.Th><Table.Th ta="right">Kalan</Table.Th><Table.Th>Durum</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>{rows.map((i) => (
          <Table.Tr key={i.id}>
            <Table.Td>{formatDay(i.recordDate)}</Table.Td>
            <Table.Td>{i.itemType === 'dues' && i.duesYear ? `Aidat · ${duesLabel(i.duesYear, i.duesMonth)}` : itemTypeLabel[i.itemType] ?? i.itemType}</Table.Td>
            <Table.Td>{i.categoryName ?? '-'}</Table.Td>
            <Table.Td>{formatDay(i.dueDate)}</Table.Td>
            <Table.Td>{i.description ?? '-'}</Table.Td>
            <Table.Td ta="right">{formatMoney(i.amount)}</Table.Td>
            <Table.Td ta="right">{formatMoney(i.settledAmount)}</Table.Td>
            <Table.Td ta="right" fw={600}>{formatMoney(i.remaining)}</Table.Td>
            <Table.Td>
              <Group gap={4}>
                <Badge size="sm" variant="light" color={itemStatusColor[i.status]}>{itemStatusLabel[i.status] ?? i.status}</Badge>
                {i.isOverdue && i.remaining > 0 && <Badge size="sm" color="red">Vadesi geçti</Badge>}
              </Group>
            </Table.Td>
          </Table.Tr>
        ))}</Table.Tbody>
      </Table>
    </ScrollArea>
  );

  return (
    <Container size="xl" py="sm">
      <Stack gap="md" pos="relative">
        <LoadingOverlay visible={isLoading} />
        <div>
          <Title order={2}>Finans Bilgilerim</Title>
          <Text size="sm" c="dimmed">Yalnızca size ait gelir, gider, alacak ve borç kayıtları listelenir.</Text>
        </div>

        <Paper withBorder p="sm" radius="md">
          <Group align="flex-end">
            <DatePickerInput type="range" label="Tarih aralığı" placeholder="Tüm kayıtlar" clearable valueFormat="DD.MM.YYYY" miw={260}
              value={range} onChange={(v) => setRange(v as [string | null, string | null])} />
            {(range[0] || range[1]) && <Button variant="subtle" onClick={() => setRange([null, null])}>Temizle</Button>}
          </Group>
        </Paper>

        {error && <Alert color="red" icon={<IconInfoCircle size={16} />}>{apiErrorMessage(error)}</Alert>}

        {data && (
          <>
            <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }}>
              {stat('Gelir', data.totalIncome, 'teal', 'Derneğe yaptığınız ödemeler', <IconArrowDown size={14} />)}
              {stat('Gider', data.totalExpense, 'blue', 'Derneğin size yaptığı ödemeler', <IconArrowUp size={14} />)}
              {stat('Alacak (borcunuz)', data.receivableRemaining, data.receivableRemaining > 0 ? 'red' : 'dimmed',
                data.overdue > 0 ? `Vadesi geçen: ${formatMoney(data.overdue)}` : 'Derneğe kalan borcunuz', <IconReceipt size={14} />)}
              {stat('Borç (derneğin borcu)', data.payableRemaining, 'orange', 'Derneğin size kalan borcu', <IconCash size={14} />)}
            </SimpleGrid>

            <Paper withBorder radius="md" p="sm">
              <Tabs defaultValue="income">
                <Tabs.List>
                  <Tabs.Tab value="income">Gelir ({data.incomes.length})</Tabs.Tab>
                  <Tabs.Tab value="expense">Gider ({data.expenses.length})</Tabs.Tab>
                  <Tabs.Tab value="receivable">Alacak ({data.receivables.length})</Tabs.Tab>
                  <Tabs.Tab value="payable">Borç ({data.payables.length})</Tabs.Tab>
                </Tabs.List>
                <Tabs.Panel value="income" pt="sm">{recordTable(data.incomes, 'Gelir kaydı yok.')}</Tabs.Panel>
                <Tabs.Panel value="expense" pt="sm">{recordTable(data.expenses, 'Gider kaydı yok.')}</Tabs.Panel>
                <Tabs.Panel value="receivable" pt="sm">{itemTable(data.receivables, 'Alacak kaydı yok (derneğe borcunuz bulunmuyor).')}</Tabs.Panel>
                <Tabs.Panel value="payable" pt="sm">{itemTable(data.payables, 'Borç kaydı yok.')}</Tabs.Panel>
              </Tabs>
            </Paper>
          </>
        )}
      </Stack>
    </Container>
  );
}
