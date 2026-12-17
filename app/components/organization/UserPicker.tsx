import { useState } from 'react';
import { Stack, TextInput, Paper, Group, Text, Button, Loader, UnstyledButton, Alert, Badge } from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { useQuery } from '@tanstack/react-query';
import { IconSearch, IconX, IconCheck, IconAlertTriangle } from '@tabler/icons-react';
import { useOrganizationService, type OrgDomain, type AssignableUser } from '~/services/organizationService';

export interface UserChoice { userId: number; label: string; activeAssignments: string[] }

function UserRow({ u, onSelect }: { u: AssignableUser; onSelect: () => void }) {
  const details = [u.provinceName, u.email, u.phone ? `Tel ${u.phone}` : null, `Kullanıcı No ${u.id}`].filter(Boolean).join(' · ');
  return (
    <UnstyledButton onClick={onSelect} w="100%" data-testid={`user-${u.id}`}>
      <Paper withBorder p="xs" radius="sm">
        <Group justify="space-between" wrap="nowrap" gap="xs">
          <div style={{ minWidth: 0 }}>
            <Text fw={600} size="sm">{u.fullName}</Text>
            <Text size="xs" c="dimmed">{details}</Text>
            {u.activeAssignments.length > 0 && <Text size="xs" c="orange">Mevcut görev: {u.activeAssignments.join(', ')}</Text>}
          </div>
          {u.activeAssignments.length > 0 && <Badge size="xs" color="orange" variant="light">Görevli</Badge>}
        </Group>
      </Paper>
    </UnstyledButton>
  );
}

/**
 * Üniversite Birimi / Temsilcilik görev ataması (başkan, yardımcı ve diğer tüm unvanlar): kişi yalnızca Kullanıcılar'dan seçilir.
 * Üye Yönetimi kaydı aranmaz, "yeni kişi kaydı" seçeneği yoktur.
 * Kullanıcı aynı alanda başka bir teşkilatta görevliyse uyarı gösterilir; kayıtta o görev sona erdirilir.
 */
export function UserPicker({ domain, value, onChange, label = 'Görevli (kullanıcı)', excludeIds, currentUnitName }: {
  domain: OrgDomain; value: UserChoice | null; onChange: (v: UserChoice | null) => void; label?: string; excludeIds?: number[]; currentUnitName?: string;
}) {
  const svc = useOrganizationService(domain);
  const [q, setQ] = useState('');
  const [debounced] = useDebouncedValue(q, 300);
  const { data: results, isFetching } = useQuery({
    queryKey: ['orgUserSearch', domain, debounced], queryFn: () => svc.searchUsers(debounced), enabled: debounced.trim().length >= 2,
  });

  if (value) {
    // Aynı teşkilattaki görevler sona ermez; yalnızca başka teşkilattakiler uyarı olarak gösterilir
    const others = value.activeAssignments.filter((x) => !currentUnitName || !x.startsWith(`${currentUnitName} ·`));
    return (
      <Stack gap={4}>
        <Text size="sm" fw={500}>{label}</Text>
        <Paper withBorder p="xs"><Group justify="space-between"><Group gap={6}><IconCheck size={14} /><Text size="sm" fw={600}>{value.label}</Text></Group>
          <Button size="xs" variant="subtle" color="gray" leftSection={<IconX size={14} />} onClick={() => onChange(null)}>Değiştir</Button></Group></Paper>
        {others.length > 0 && (
          <Alert color="orange" icon={<IconAlertTriangle size={16} />} p="xs">
            Bu kullanıcının başka teşkilatta etkin görevi var: <b>{others.join(', ')}</b>. Kaydettiğinizde o görev bu atamanın başlangıç tarihinde sona erer
            ve kullanıcı {domain === 'branch' ? 'temsilcilik' : 'üniversite'} girişinde yalnızca yeni {domain === 'branch' ? 'temsilciliğine' : 'teşkilatına'} girebilir.
          </Alert>
        )}
      </Stack>
    );
  }

  const list = (results ?? []).filter((u) => !excludeIds?.includes(u.id));
  return (
    <Stack gap="xs">
      <TextInput label={label} description="Kullanıcılar listesinde arayın (ad soyad, e-posta, telefon veya kullanıcı no)" placeholder="Ad soyad, e-posta veya telefon"
        leftSection={<IconSearch size={16} />} rightSection={isFetching ? <Loader size="xs" /> : null} value={q} onChange={(e) => setQ(e.currentTarget.value)} data-autofocus />
      {debounced.trim().length >= 2 && !isFetching && list.length === 0 &&
        <Text size="sm" c="dimmed">Kullanıcı bulunamadı. Kişinin önce Kullanıcı Yönetimi'nde hesabı açılmalıdır.</Text>}
      <Stack gap={6} mah={260} style={{ overflowY: 'auto' }}>
        {list.map((u) => <UserRow key={u.id} u={u} onSelect={() => onChange({ userId: u.id, label: u.fullName, activeAssignments: u.activeAssignments })} />)}
      </Stack>
    </Stack>
  );
}
