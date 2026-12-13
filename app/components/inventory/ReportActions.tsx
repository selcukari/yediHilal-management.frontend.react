import { useState } from 'react';
import { Button, Group, Modal, Stack, Text, Badge, Alert } from '@mantine/core';
import { IconEye, IconDownload, IconPrinter } from '@tabler/icons-react';
import { useStockService, stockApiError, type HandoverReport } from '~/services/stockManagementService';
import { downloadHandoverPdf, handoverPdfUrl, printHandoverPdf } from './handoverPdf';
import { toast } from '~/utils/toastMessages';

/** Fiş detayından ve tutanak listesinden: Tutanağı Önizle · PDF İndir · Yazdır. */
export function ReportActions({ reportId, size = 'sm', compact }: { reportId: number; size?: 'xs' | 'sm'; compact?: boolean }) {
  const service = useStockService();
  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ url: string; r: HandoverReport } | null>(null);
  const load = async () => service.getReport(reportId);
  const run = async (k: string, f: (r: HandoverReport) => Promise<void>) => {
    setBusy(k);
    try { await f(await load()); } catch (e) { toast.error(stockApiError(e)); } finally { setBusy(null); }
  };
  return (
    <>
      <Group gap={6} wrap="wrap">
        <Button size={size} variant="default" leftSection={<IconEye size={14} />} loading={busy === 'p'}
          onClick={() => run('p', async (r) => setPreview({ url: await handoverPdfUrl(r.snapshot, r.isCancelled ? r.cancelledByDocNo : null), r }))}>
          {compact ? 'Önizle' : 'Tutanağı Önizle'}
        </Button>
        <Button size={size} variant="default" leftSection={<IconDownload size={14} />} loading={busy === 'd'}
          onClick={() => run('d', (r) => downloadHandoverPdf(r.snapshot, r.isCancelled ? r.cancelledByDocNo : null))}>PDF İndir</Button>
        <Button size={size} variant="default" leftSection={<IconPrinter size={14} />} loading={busy === 'y'}
          onClick={() => run('y', (r) => printHandoverPdf(r.snapshot, r.isCancelled ? r.cancelledByDocNo : null))}>Yazdır</Button>
      </Group>
      <Modal opened={!!preview} onClose={() => { if (preview) URL.revokeObjectURL(preview.url); setPreview(null); }} size="70rem" title={preview ? `${preview.r.title} · ${preview.r.reportNo}` : ''}>
        {preview && (
          <Stack gap="xs">
            {preview.r.isCancelled && <Alert color="orange" variant="light">Bu tutanak {preview.r.cancelledByDocNo} ters kaydıyla düzeltildi. İçerik kesinleştiği andaki hâliyle saklanır.</Alert>}
            <Group gap="xs"><Badge variant="light">{preview.r.snapshot.lines.length} satır</Badge><Text size="sm" c="dimmed">Kesinleşme anındaki bilgilerle üretildi.</Text></Group>
            <iframe title="Tutanak önizleme" src={preview.url} style={{ width: '100%', height: '75vh', border: '1px solid var(--mantine-color-default-border)' }} />
          </Stack>
        )}
      </Modal>
    </>
  );
}
