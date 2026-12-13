import { useEffect, useState } from 'react';
import { Group, Title, Text, Select, SegmentedControl, Paper, Stack } from '@mantine/core';
import { DatePickerInput } from '@mantine/dates';
import { useLocation, useNavigate } from 'react-router';
import { useFinanceFilter } from './financeFilterStore';
import { useFinanceManagementService, type FinancePeriod } from '~/services/financeManagementService';

export const financeNav = [
  { value: '/finance-overview', label: 'Genel Bakış' },
  { value: '/finance-incomes', label: 'Gelirler' },
  { value: '/finance-expenses', label: 'Giderler' },
  { value: '/finance-accounts', label: 'Kasalar ve Transferler' },
  { value: '/finance-openitems', label: 'Borç / Alacak' },
  { value: '/finance-ledger', label: 'Hesap Planı' },
  { value: '/finance-settings', label: 'Finans Ayarları' },
];

/** Finans ekranlarının ortak üst çubuğu: bölüm geçişi, işlem yılı ve tarih aralığı. */
export function FinanceHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const service = useFinanceManagementService();
  const { periodId, from, to, setPeriod, setRange } = useFinanceFilter();
  const [periods, setPeriods] = useState<FinancePeriod[]>([]);

  useEffect(() => {
    service.getPeriods().then((p) => setPeriods(p ?? [])).catch(() => setPeriods([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onPeriod = (value: string | null) => {
    const p = periods.find((x) => String(x.id) === value);
    if (p) setPeriod(p.id, p.startDate.slice(0, 10), p.endDate.slice(0, 10));
  };

  return (
    <Stack gap="sm">
      <SegmentedControl fullWidth value={financeNav.find((n) => location.pathname.startsWith(n.value))?.value ?? ''}
        onChange={(v) => navigate(v)} data={financeNav} />
      <Paper withBorder p="sm" radius="md">
        <Group justify="space-between" align="flex-end" wrap="wrap" gap="sm">
          <div>
            <Title order={3}>{title}</Title>
            {subtitle && <Text size="sm" c="dimmed">{subtitle}</Text>}
          </div>
          <Group align="flex-end" gap="sm" wrap="wrap">
            <Select label="İşlem yılı / dönem" placeholder="Dönem seçin" w={200} clearable
              data={periods.map((p) => ({ value: String(p.id), label: p.name + (p.isClosed ? ' (kapalı)' : '') }))}
              value={periodId ? String(periodId) : null} onChange={onPeriod} />
            <DatePickerInput type="range" label="Tarih aralığı" w={260} valueFormat="DD.MM.YYYY" locale="tr"
              value={[from, to]} onChange={([f, t]) => { if (f && t) setRange(String(f).slice(0, 10), String(t).slice(0, 10)); }} />
            {actions}
          </Group>
        </Group>
      </Paper>
    </Stack>
  );
}
