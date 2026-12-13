import { useState } from 'react';
import { Button, Menu } from '@mantine/core';
import { IconPlus, IconPackageImport, IconPackageExport, IconArrowBackUp, IconArrowsExchange, IconAdjustments, IconChevronDown } from '@tabler/icons-react';
import { useNavigate } from 'react-router';
import { DocumentFormModal, type FormDocType, type DocumentDefaults } from './DocumentFormModal';
import { ReturnFormModal } from './ReturnFormModal';
import { useStockOptions } from './useStockOptions';

/**
 * Günlük işlemleri başlatan ortak düğmeler: Teslim Et, İade Al, Stok Girişi, Transfer, Düzeltme.
 * Depo ve malzeme ekranlarında varsayılan depo / konum / malzemeyle açılır.
 */
export function useDocLauncher(defaults?: DocumentDefaults, onDone?: () => void) {
  const navigate = useNavigate();
  const [docType, setDocType] = useState<FormDocType | null>(null);
  const [ret, setRet] = useState<{ memberId?: number | null; loanId?: number | null; search?: string; consumeLineId?: number | null } | null>(null);
  const [extra, setExtra] = useState<DocumentDefaults | undefined>(undefined);
  const open = (t: FormDocType, d?: DocumentDefaults) => { setExtra(d); setDocType(t); };
  const modals = (
    <>
      <DocumentFormModal opened={!!docType} docType={docType ?? 'issue'} defaults={{ ...defaults, ...extra }} onClose={() => setDocType(null)}
        onSaved={(d) => { onDone?.(); if (d.status === 'posted' || d.status === 'draft') navigate(`/stock-documents/${d.id}`); }} />
      <ReturnFormModal opened={!!ret} defaults={ret ?? undefined} onClose={() => setRet(null)} onSaved={(d) => { onDone?.(); navigate(`/stock-documents/${d.id}`); }} />
    </>
  );
  return { open, openReturn: (d?: typeof ret) => setRet(d ?? {}), modals };
}

export function DocLauncherButtons({ defaults, onDone, compact }: { defaults?: DocumentDefaults; onDone?: () => void; compact?: boolean }) {
  const opts = useStockOptions();
  const { open, openReturn, modals } = useDocLauncher(defaults, onDone);
  if (!opts.can('operate')) return null;
  return (
    <>
      <Button leftSection={<IconPackageExport size={16} />} onClick={() => open('issue')}>Teslim Et</Button>
      <Button variant="default" leftSection={<IconArrowBackUp size={16} />} onClick={() => openReturn()}>İade Al</Button>
      <Menu position="bottom-end" withinPortal>
        <Menu.Target><Button variant="default" rightSection={<IconChevronDown size={14} />} leftSection={<IconPlus size={16} />}>{compact ? 'Diğer' : 'Diğer işlemler'}</Button></Menu.Target>
        <Menu.Dropdown>
          <Menu.Item leftSection={<IconPackageImport size={14} />} onClick={() => open('receipt')}>Stok Girişi</Menu.Item>
          <Menu.Item leftSection={<IconArrowsExchange size={14} />} onClick={() => open('transfer')}>Transfer (konum / depo)</Menu.Item>
          <Menu.Item leftSection={<IconAdjustments size={14} />} onClick={() => open('adjustment')}>Düzeltme / Sayım / Bakım</Menu.Item>
        </Menu.Dropdown>
      </Menu>
      {modals}
    </>
  );
}
