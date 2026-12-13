import type { ReactNode } from 'react';
import { Group, Stack, Title, Text, Paper, Center, Loader, Button, ThemeIcon, Alert } from '@mantine/core';
import { IconInbox, IconAlertTriangle, IconRefresh } from '@tabler/icons-react';

/**
 * Ortak sayfa yapı taşları: başlık + eylemler, filtre/araç çubuğu, boş / yükleniyor / hata durumları.
 * Renkler ve köşe yarıçapları theme.ts'den gelir; sayfalarda ayrıca stil verilmez.
 */
export function PageHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm" mb="md">
      <Stack gap={2} style={{ minWidth: 0 }}>
        <Title order={2} fz={{ base: 'h3', sm: 'h2' }}>{title}</Title>
        {description && <Text c="dimmed" size="sm">{description}</Text>}
      </Stack>
      {actions && <Group gap="xs" wrap="wrap">{actions}</Group>}
    </Group>
  );
}

export function Toolbar({ children }: { children: ReactNode }) {
  return (
    <Paper withBorder p="sm" mb="md" role="search">
      <Group gap="sm" align="flex-end" wrap="wrap">{children}</Group>
    </Paper>
  );
}

export function LoadingState({ label = 'Yükleniyor…' }: { label?: string }) {
  return (
    <Center py="xl" role="status" aria-live="polite">
      <Group gap="xs"><Loader size="sm" color="gray" /><Text c="dimmed" size="sm">{label}</Text></Group>
    </Center>
  );
}

export function EmptyState({ title = 'Kayıt bulunmuyor', description, action }: { title?: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <Center py="xl">
      <Stack align="center" gap={6} maw={420} ta="center">
        <ThemeIcon variant="light" color="gray" size={44} radius="xl"><IconInbox size={22} /></ThemeIcon>
        <Text fw={600}>{title}</Text>
        {description && <Text c="dimmed" size="sm">{description}</Text>}
        {action}
      </Stack>
    </Center>
  );
}

export function ErrorState({ message, onRetry }: { message: ReactNode; onRetry?: () => void }) {
  return (
    <Alert color="red" variant="light" icon={<IconAlertTriangle size={18} />} title="Veriler yüklenemedi" role="alert">
      <Group justify="space-between" wrap="wrap" gap="xs">
        <Text size="sm">{message}</Text>
        {onRetry && <Button size="xs" variant="default" leftSection={<IconRefresh size={14} />} onClick={onRetry}>Tekrar dene</Button>}
      </Group>
    </Alert>
  );
}
