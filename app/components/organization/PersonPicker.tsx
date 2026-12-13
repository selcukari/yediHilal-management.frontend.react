import { useEffect, useState } from 'react';
import { Stack, TextInput, Paper, Group, Text, Badge, Button, Alert, Select, SimpleGrid, Checkbox, Loader, UnstyledButton } from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { useQuery } from '@tanstack/react-query';
import { IconSearch, IconUserPlus, IconInfoCircle, IconCheck, IconX } from '@tabler/icons-react';
import { useOrganizationService, type OrgDomain, type PersonChoice, type PersonSummary, type NewPerson } from '~/services/organizationService';
import { useProvinceService } from '~/services/provinceService';
import { OfficialBadge } from './orgCommon';

function PersonRow({ p, selected, onSelect }: { p: PersonSummary; selected?: boolean; onSelect?: () => void }) {
  const details = [p.provinceName, p.birthYear ? `Doğum yılı ${p.birthYear}` : null, p.phone ? `Tel ${p.phone}` : null, p.email, `Üye No ${p.id}`].filter(Boolean).join(' · ');
  return (
    <UnstyledButton onClick={onSelect} w="100%" aria-pressed={selected} data-testid={`person-${p.id}`}>
      <Paper withBorder p="xs" radius="sm" style={selected ? { borderColor: 'var(--mantine-primary-color-filled)', borderWidth: 2 } : undefined}>
        <Group justify="space-between" wrap="nowrap" gap="xs">
          <div style={{ minWidth: 0 }}>
            <Group gap={6}><Text fw={600} size="sm">{p.fullName}</Text>{selected && <IconCheck size={14} />}</Group>
            <Text size="xs" c="dimmed">{details}</Text>
            {p.relations && <Text size="xs" c="dimmed">Kayıtlı ilişki: {p.relations}</Text>}
          </div>
          <OfficialBadge official={p.isOfficialMember} label={p.officialStatus} />
        </Group>
      </Paper>
    </UnstyledButton>
  );
}

/**
 * Ortak kişi seçimi: önce Üye Yönetimi'ndeki kişilerde arar. Bulunamazsa yetkili kullanıcı aynı akışta yeni kişi kaydı girer
 * (sunucu kimlik no / telefon / e-posta / ad soyad benzerliğinde önce mevcut kayıtları gösterir; isim benzerliğiyle birleştirme yapılmaz).
 */
export function PersonPicker({ domain, value, onChange, canCreate, label = 'Kişi', duplicates, excludeIds }: {
  domain: OrgDomain; value: PersonChoice | null; onChange: (v: PersonChoice | null) => void; canCreate: boolean; label?: string;
  duplicates?: PersonSummary[] | null; excludeIds?: number[];
}) {
  const svc = useOrganizationService(domain);
  const [q, setQ] = useState('');
  const [debounced] = useDebouncedValue(q, 300);
  const [creating, setCreating] = useState(false);
  const [np, setNp] = useState<NewPerson>({ fullName: '', countryCode: '90', phone: '', email: '', provinceId: null, dateOfBirth: '', identificationNumber: '' });
  const provinceSvc = useProvinceService(import.meta.env.VITE_APP_API_BASE_CONTROLLER);
  const { data: provinces } = useQuery({ queryKey: ['provincesTR'], queryFn: () => provinceSvc.getProvinces('1'), enabled: creating, staleTime: 600000 });
  const { data: results, isFetching } = useQuery({
    queryKey: ['orgPersonSearch', domain, debounced], queryFn: () => svc.search(debounced), enabled: debounced.trim().length >= 2,
  });

  useEffect(() => {
    if (creating) onChange(np.fullName.trim() ? { newPerson: np, label: `${np.fullName} (yeni kayıt)` } : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [creating, np]);

  if (value?.memberId && !creating) {
    return (
      <Stack gap={4}>
        <Text size="sm" fw={500}>{label}</Text>
        <Paper withBorder p="xs"><Group justify="space-between"><Text size="sm" fw={600}>{value.label}</Text>
          <Button size="xs" variant="subtle" color="gray" leftSection={<IconX size={14} />} onClick={() => onChange(null)}>Değiştir</Button></Group></Paper>
      </Stack>
    );
  }

  const list = (results ?? []).filter((p) => !excludeIds?.includes(p.id));
  return (
    <Stack gap="xs">
      {!creating && (
        <>
          <TextInput label={label} description="Önce Üye Yönetimi'ndeki kayıtlarda arayın (ad soyad, telefon veya üye no)" placeholder="Ad soyad, telefon veya üye no"
            leftSection={<IconSearch size={16} />} rightSection={isFetching ? <Loader size="xs" /> : null} value={q} onChange={(e) => setQ(e.currentTarget.value)} data-autofocus />
          {debounced.trim().length >= 2 && !isFetching && list.length === 0 && <Text size="sm" c="dimmed">Kayıt bulunamadı.</Text>}
          <Stack gap={6} mah={260} style={{ overflowY: 'auto' }}>
            {list.map((p) => <PersonRow key={p.id} p={p} onSelect={() => onChange({ memberId: p.id, label: p.fullName })} />)}
          </Stack>
          {list.length > 1 && new Set(list.map((p) => p.fullName.toLocaleLowerCase('tr'))).size < list.length &&
            <Alert color="yellow" icon={<IconInfoCircle size={16} />} p="xs">Aynı adlı birden fazla kayıt var. İl, doğum yılı, telefon ve üye no ile ayırt edin.</Alert>}
          {canCreate && <Button variant="default" size="xs" leftSection={<IconUserPlus size={14} />} onClick={() => { setCreating(true); setNp((s) => ({ ...s, fullName: q.match(/\d/) ? '' : q })); }} w="fit-content">
            Kayıt yok: yeni ortak kişi kaydı oluştur</Button>}
        </>
      )}
      {creating && (
        <Paper withBorder p="sm">
          <Group justify="space-between" mb="xs"><Text fw={600} size="sm">Yeni ortak kişi kaydı</Text>
            <Button size="xs" variant="subtle" color="gray" onClick={() => { setCreating(false); onChange(null); }}>Aramaya dön</Button></Group>
          <Text size="xs" c="dimmed" mb="xs">Kişi Üye Yönetimi'nde de görünür; resmî dernek üyesi sayılmaz, aidat veya borç oluşmaz.</Text>
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
            <TextInput label="Ad Soyad" required value={np.fullName} onChange={(e) => setNp({ ...np, fullName: e.currentTarget.value })} />
            <TextInput label="Telefon" placeholder="5XX XXX XX XX" value={np.phone} onChange={(e) => setNp({ ...np, phone: e.currentTarget.value })} />
            <TextInput label="E-posta" value={np.email} onChange={(e) => setNp({ ...np, email: e.currentTarget.value })} />
            <Select label="İl" searchable clearable data={(Array.isArray(provinces) ? provinces : []).map((p: any) => ({ value: String(p.id), label: p.name }))}
              value={np.provinceId ? String(np.provinceId) : null} onChange={(v) => setNp({ ...np, provinceId: v ? Number(v) : null })} />
            <TextInput label="Doğum yılı" value={np.dateOfBirth} onChange={(e) => setNp({ ...np, dateOfBirth: e.currentTarget.value })} />
            <TextInput label="Kimlik numarası" value={np.identificationNumber} onChange={(e) => setNp({ ...np, identificationNumber: e.currentTarget.value })} />
          </SimpleGrid>
          {duplicates && duplicates.length > 0 && (
            <Stack gap={6} mt="sm">
              <Alert color="yellow" icon={<IconInfoCircle size={16} />} p="xs">Benzer kayıtlar bulundu. Aynı kişiyse aşağıdan seçin; farklı kişiyse onaylayarak yeni kayıt oluşturun.</Alert>
              {duplicates.map((p) => <PersonRow key={p.id} p={p} onSelect={() => { setCreating(false); onChange({ memberId: p.id, label: p.fullName }); }} />)}
              <Checkbox label="Bu kişiler farklı; yeni kayıt oluştur" checked={!!np.confirmNoDuplicate} onChange={(e) => setNp({ ...np, confirmNoDuplicate: e.currentTarget.checked })} />
            </Stack>
          )}
          <Badge mt="xs" variant="light" color="gray" leftSection={<IconUserPlus size={12} />}>Kaydet dediğinizde kişi ve ilişki aynı işlemde oluşturulur</Badge>
        </Paper>
      )}
    </Stack>
  );
}
