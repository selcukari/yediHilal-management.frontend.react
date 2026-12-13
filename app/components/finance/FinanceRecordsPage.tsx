import { useState } from 'react';
import { Container, Stack, Button } from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import type { FinanceRecordDetail, RecordType } from '~/services/financeManagementService';
import { FinanceHeader } from './FinanceHeader';
import { FinanceRecordsTable } from './FinanceRecordsTable';
import { RecordDetailDrawer } from './RecordDetailDrawer';
import { RecordFormModal } from './RecordFormModal';
import { useFinanceLookups } from './useFinanceLookups';

const texts: Record<RecordType, { title: string; subtitle: string; button: string }> = {
  income: { title: 'Gelirler', subtitle: 'Aidat, bağış, zekât ve diğer tahsilatlar', button: 'Yeni Gelir' },
  expense: { title: 'Giderler', subtitle: 'Peşin harcamalar ve ödemeler', button: 'Yeni Gider' },
  transfer: { title: 'Kasalar Arası Transfer', subtitle: 'Gelir ve gider toplamlarını etkilemez', button: 'Yeni Transfer' },
};

/** Gelir / gider / transfer listesi + yeni kayıt formu + sağ detay paneli. */
export function FinanceRecordsSection({ recordType, lookups, embedded = false, onDataChanged }: {
  recordType: RecordType; lookups: ReturnType<typeof useFinanceLookups>; embedded?: boolean; onDataChanged?: () => void;
}) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [openId, setOpenId] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<FinanceRecordDetail | null>(null);
  const t = texts[recordType];
  const changed = () => { setRefreshKey((k) => k + 1); lookups.reload(); onDataChanged?.(); };

  const newButton = (
    <Button leftSection={<IconPlus size={16} />} onClick={() => { setEditing(null); setFormOpen(true); }}>{t.button}</Button>
  );

  return (
    <Stack gap="md">
      {embedded ? <div>{newButton}</div> : <FinanceHeader title={t.title} subtitle={t.subtitle} actions={newButton} />}
      <FinanceRecordsTable recordType={recordType} lookups={lookups} refreshKey={refreshKey} onOpen={setOpenId} />
      <RecordDetailDrawer recordId={openId} onClose={() => setOpenId(null)} onChanged={changed} onOpenRecord={setOpenId}
        onEdit={(r) => { setEditing(r); setFormOpen(true); }}
        projectName={(id) => lookups.projects.find((p) => p.value === String(id))?.label}
        branchName={(id) => lookups.branches.find((p) => p.value === String(id))?.label} />
      <RecordFormModal opened={formOpen} onClose={() => setFormOpen(false)} recordType={recordType} editing={editing} lookups={lookups}
        onSaved={(r) => { changed(); setOpenId(r.id); }} />
    </Stack>
  );
}

export function FinanceRecordsPage({ recordType }: { recordType: RecordType }) {
  const lookups = useFinanceLookups();
  return (
    <Container size="xl" py="sm">
      <FinanceRecordsSection recordType={recordType} lookups={lookups} />
    </Container>
  );
}
