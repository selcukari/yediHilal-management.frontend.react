import { useEffect, useState } from 'react';
import { Container, Stack, SimpleGrid, Paper, Text, Group, Table, Badge, Progress, LoadingOverlay, Title, Anchor } from '@mantine/core';
import { useNavigate } from 'react-router';
import { FinanceHeader } from '~/components/finance/FinanceHeader';
import { useFinanceFilter } from '~/components/finance/financeFilterStore';
import { useFinanceManagementService, apiErrorMessage, type FinanceOverview, type CategoryTotal } from '~/services/financeManagementService';
import { formatMoney, formatDay, balanceGroupColor } from '~/utils/financeFormat';
import { toast } from '~/utils/toastMessages';

function StatCard({ label, value, color, hint, onClick }: { label: string; value: number; color?: string; hint?: string; onClick?: () => void }) {
  return (
    <Paper withBorder p="md" radius="md" onClick={onClick} style={onClick ? { cursor: 'pointer' } : undefined}>
      <Text size="xs" c="dimmed" tt="uppercase" fw={600}>{label}</Text>
      <Text size="xl" fw={700} c={color} mt={4}>{formatMoney(value)}</Text>
      {hint && <Text size="xs" c="dimmed" mt={2}>{hint}</Text>}
    </Paper>
  );
}

function CategoryList({ title, rows, total, color }: { title: string; rows: CategoryTotal[]; total: number; color: string }) {
  return (
    <Paper withBorder p="md" radius="md">
      <Title order={5} mb="sm">{title}</Title>
      {rows.length === 0 && <Text size="sm" c="dimmed">Bu dönemde kesinleşmiş kayıt yok.</Text>}
      <Stack gap="xs">
        {rows.map((r) => (
          <div key={r.categoryId ?? r.categoryName}>
            <Group justify="space-between"><Text size="sm">{r.categoryName} <Text span size="xs" c="dimmed">({r.count})</Text></Text><Text size="sm" fw={600}>{formatMoney(r.total)}</Text></Group>
            <Progress value={total ? (r.total / total) * 100 : 0} color={color} size="sm" />
          </div>
        ))}
      </Stack>
    </Paper>
  );
}

export default function FinanceOverviewPage() {
  const service = useFinanceManagementService();
  const navigate = useNavigate();
  const { from, to } = useFinanceFilter();
  const [data, setData] = useState<FinanceOverview | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    service.getOverview(from, to).then(setData).catch((e) => toast.error(apiErrorMessage(e))).finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to]);

  return (
    <Container size="xl" py="sm" pos="relative">
      <LoadingOverlay visible={loading} />
      <Stack gap="md">
        <FinanceHeader title="Genel Bakış" subtitle={`${formatDay(from)} – ${formatDay(to)} · kesinleşmiş kayıtlar esas alınır`} />
        {data && <>
          <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
            <StatCard label="Toplam gelir" value={data.totalIncome} color="teal" onClick={() => navigate('/finance-incomes')} />
            <StatCard label="Toplam gider" value={data.totalExpense} color="red" onClick={() => navigate('/finance-expenses')} />
            <StatCard label="Gelir − gider farkı" value={data.net} color={data.net >= 0 ? 'teal' : 'red'} hint="Seçilen dönemin sonucu" />
            <StatCard label="Kullanılabilir kasa / banka" value={data.availableBalance} hint={`${formatDay(to)} itibarıyla, açılış bakiyeleri dahil`} onClick={() => navigate('/finance-accounts')} />
            <StatCard label="Bekleyen (POS, çek)" value={data.pendingBalance} hint="Kullanılabilir bakiyeye dahil değil" onClick={() => navigate('/finance-accounts')} />
            <StatCard label="Ayrı izlenen hesaplar" value={data.otherBalance} hint="ör. resmi hesaplar" onClick={() => navigate('/finance-accounts')} />
          </SimpleGrid>
          <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }}>
            <StatCard label="Açık alacak (bize borçlu)" value={data.openReceivable} color="teal" hint={data.overdueReceivable ? `Vadesi geçen: ${formatMoney(data.overdueReceivable)}` : 'Aidat tahakkukları dahil'} onClick={() => navigate('/finance-openitems')} />
            <StatCard label="Açık borç (biz borçluyuz)" value={data.openPayable} color="orange" onClick={() => navigate('/finance-openitems')} />
            <StatCard label="Finansman (alınan borç vb.)" value={data.financingIn - data.financingOut} hint={`Giriş ${formatMoney(data.financingIn)} · çıkış ${formatMoney(data.financingOut)} · gelir/gidere dahil değil`} />
            <StatCard label="Önceki yıldan devir" value={data.carryOverIn - data.carryOverOut} hint="Gelir/gidere dahil değil" />
          </SimpleGrid>
          {data.draftCount > 0 && (
            <Paper withBorder p="sm" radius="md" bg="yellow.0">
              <Text size="sm">Bu dönemde <b>{data.draftCount}</b> taslak kayıt var. Taslaklar toplamlara dahil değildir.</Text>
            </Paper>
          )}
          <SimpleGrid cols={{ base: 1, md: 2 }}>
            <CategoryList title="Gelirler (kategori bazında)" rows={data.incomeByCategory} total={data.totalIncome} color="teal" />
            <CategoryList title="Giderler (kategori bazında)" rows={data.expenseByCategory} total={data.totalExpense} color="red" />
          </SimpleGrid>
          <Paper withBorder p="md" radius="md">
            <Group justify="space-between" mb="sm"><Title order={5}>Kasa ve banka bakiyeleri</Title><Anchor size="sm" onClick={() => navigate('/finance-accounts')}>Tümü</Anchor></Group>
            <Table striped fz="sm">
              <Table.Thead><Table.Tr><Table.Th>Hesap</Table.Th><Table.Th>Tür</Table.Th><Table.Th ta="right">Bakiye ({formatDay(to)})</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {data.accounts.map((a) => (
                  <Table.Tr key={a.id}><Table.Td>{a.name}</Table.Td><Table.Td><Badge variant="light" size="sm" color={balanceGroupColor[a.balanceGroup]}>{a.accountTypeName}</Badge></Table.Td>
                    <Table.Td ta="right" fw={600} c={a.balance < 0 ? 'red' : undefined}>{formatMoney(a.balance)}</Table.Td></Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Paper>
        </>}
      </Stack>
    </Container>
  );
}
