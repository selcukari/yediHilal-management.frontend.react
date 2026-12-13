import { useMemo } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { Container, Stack, Group, Title, Text, Badge, Tabs, Paper, SimpleGrid, Button, Alert, Anchor, Skeleton, Table } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { IconArrowLeft, IconArrowsExchange, IconInfoCircle, IconUserPlus } from '@tabler/icons-react';
import { useOrganizationService, orgError } from '~/services/organizationService';
import { useOrgOptions, formatPartial, PersonLink } from '~/components/organization/orgCommon';
import { NoAccess, PastPeriodsPanel } from '~/components/organization/OrgPages';
import { CadreView, PeopleTable, AuditPanel } from '~/components/organization/OrgPanels';
import { AssignModal, HandoverModal, useModalState } from '~/components/organization/OrgModals';

const Field = ({ label, value }: { label: string; value?: React.ReactNode }) => (
  <div><Text size="xs" c="dimmed" fw={500}>{label}</Text><Text size="sm">{value === undefined || value === null || value === '' ? '-' : value}</Text></div>
);

/** Temsilcilik detay: Genel Bilgiler · Yönetim ve Görevliler · Üyeler ve Mensuplar · Geçmiş Dönemler (+ İşlem Geçmişi). */
export default function BranchDetail() {
  const { id } = useParams();
  const branchId = Number(id);
  const svc = useOrganizationService('branch');
  const { data: options, error: optErr } = useOrgOptions('branch');
  const { data: ov, error, isLoading } = useQuery({ queryKey: ['branchOverview', branchId], queryFn: () => svc.branchOverview(branchId), enabled: branchId > 0 });
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'genel';
  const setTab = (t: string | null) => { const n = new URLSearchParams(params); if (!t || t === 'genel') n.delete('tab'); else n.set('tab', t); setParams(n, { replace: true }); };
  const assign = useModalState<boolean>();
  const handover = useModalState<boolean>();
  const unit = options?.units.find((u) => u.id === ov?.orgUnitId);
  const headTitle = useMemo(() => options?.titles.find((t) => t.role === 'head' && t.levels.includes('branch') && t.isActive), [options]);
  if (error || optErr) return <Container size="xl"><Back /><NoAccess error={error ?? optErr} /></Container>;
  if (isLoading || !ov || !options) return <Container size="xl"><Skeleton h={300} /></Container>;
  const canManage = options.permissions.canManage && !!unit?.inScope;
  return (
    <Container size="xl">
      <Stack gap="md">
        <Stack gap={4}>
          <Back />
          <Group justify="space-between" align="flex-end" wrap="wrap">
            <div>
              <Title order={2}>{ov.branchName}</Title>
              <Group gap={6}><Badge variant="light" color={ov.isActive ? 'green' : 'gray'}>{ov.isActive ? 'Aktif' : 'Pasif'}</Badge>
                <Text size="sm" c="dimmed">{[ov.provinceName, ov.districtName].filter(Boolean).join(' / ')}</Text></Group>
            </div>
          </Group>
        </Stack>
        <Tabs value={tab} onChange={setTab} keepMounted={false}>
          <Tabs.List>
            <Tabs.Tab value="genel">Genel Bilgiler</Tabs.Tab>
            <Tabs.Tab value="yonetim">Yönetim ve Görevliler</Tabs.Tab>
            <Tabs.Tab value="uyeler">Üyeler ve Mensuplar</Tabs.Tab>
            <Tabs.Tab value="gecmis">Geçmiş Dönemler</Tabs.Tab>
            <Tabs.Tab value="islem">İşlem Geçmişi</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="genel" pt="md">
            <Stack gap="md">
              <Paper withBorder p="md" radius="md">
                <Group justify="space-between" align="flex-start">
                  <div>
                    <Text size="xs" c="dimmed" fw={500}>Temsilcilik Başkanı</Text>
                    {ov.president ? (
                      <>
                        <PersonLink id={ov.president.memberId} name={ov.president.memberName} tab="temsilcilik" />
                        <Text size="xs" c="dimmed">{ov.president.titleName} · {formatPartial(ov.president.startDate)} tarihinden beri{ov.president.periodName ? ` · ${ov.president.periodName}` : ''}</Text>
                      </>
                    ) : <Text size="sm" c="dimmed">Aktif başkan ataması yok.</Text>}
                  </div>
                  {canManage && (ov.president
                    ? <Button size="xs" leftSection={<IconArrowsExchange size={14} />} onClick={() => handover.open(true)}>Başkan Devri</Button>
                    : <Button size="xs" leftSection={<IconUserPlus size={14} />} onClick={() => assign.open(true)}>Başkan Ata</Button>)}
                </Group>
                {ov.legacyHeadPending && (
                  <Alert mt="sm" color="yellow" p="xs" icon={<IconInfoCircle size={16} />}>
                    Eski kayıtta başkan olarak "{ov.legacyHeadName}" kullanıcı hesabı görünüyor ancak ortak kişi kaydıyla güvenilir şekilde eşleşmedi. Temsilcilik Ayarları &gt; Veri Geçişi ekranından eşleştirebilirsiniz.
                  </Alert>
                )}
              </Paper>
              <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="md">
                <Stat label="Resmî üye" hint="Bu temsilciliğe bağlı, resmî dernek üyesi olan kişiler" value={ov.officialMemberCount} onClick={() => setTab('uyeler')} />
                <Stat label="Aktif mensup" hint="Temsilcilik mensupluğu devam eden kişiler" value={ov.activeMemberCount} onClick={() => setTab('uyeler')} />
                <Stat label="Görevli" hint="Aktif görev ataması olan kişiler" value={ov.officerCount} onClick={() => setTab('yonetim')} />
                <Stat label="Geçmiş mensup" hint="Mensupluğu sona ermiş kişiler" value={ov.pastMemberCount} onClick={() => setTab('uyeler')} />
              </SimpleGrid>
              <Paper withBorder p="md" radius="md">
                <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
                  <Field label="Bağlılık" value={ov.parentLabel} />
                  <Field label="İl / İlçe" value={[ov.provinceName, ov.districtName].filter(Boolean).join(' / ')} />
                  <Field label="Adres" value={ov.address} />
                  <Field label="Telefon" value={ov.phone} />
                  <Field label="E-posta" value={ov.email} />
                  <Field label="Sosyal medya" value={ov.socialMedias} />
                  <Field label="Açılış tarihi" value={ov.openingDate ? new Date(ov.openingDate).toLocaleDateString('tr-TR') : null} />
                  <Field label="Kiralık mı" value={ov.isRent ? `Evet${ov.rentalPrice ? ` · ${ov.rentalPrice} ₺` : ''}` : 'Hayır'} />
                  <Field label="Sisteme giriş hesabı (eski başkan alanı)" value={ov.legacyHeadName ? `${ov.legacyHeadName}${ov.legacyHeadPhone ? ` · ${ov.legacyHeadPhone}` : ''}` : null} />
                </SimpleGrid>
                <Text size="xs" c="dimmed" mt="sm">Adres ve iletişim bilgileri Temsilcilikler listesindeki Güncelle ekranından değiştirilir.</Text>
              </Paper>
            </Stack>
          </Tabs.Panel>
          <Tabs.Panel value="yonetim" pt="md">{unit ? <CadreView domain="branch" unit={unit} options={options} /> : <NoAccess />}</Tabs.Panel>
          <Tabs.Panel value="uyeler" pt="md">{unit && <PeopleTable domain="branch" unit={unit} options={options} filterTabs addLabel="Kişi Ekle" />}</Tabs.Panel>
          <Tabs.Panel value="gecmis" pt="md">{unit && (
            <Stack gap="lg">
              <PersonnelHistory orgUnitId={unit.id} />
              <PastPeriodsPanel domain="branch" unit={unit} options={options} />
            </Stack>
          )}</Tabs.Panel>
          <Tabs.Panel value="islem" pt="md">{unit && <AuditPanel domain="branch" orgUnitId={unit.id} />}</Tabs.Panel>
        </Tabs>
      </Stack>
      {unit && <AssignModal opened={assign.opened} onClose={assign.close} domain="branch" options={options} unitId={unit.id} titleId={headTitle?.id} heading="Başkan Ata" />}
      {ov.president && <HandoverModal opened={handover.opened} onClose={handover.close} domain="branch" options={options} assignment={ov.president} heading="Başkan Devri" />}
    </Container>
  );
}

const Back = () => <Anchor component={Link} to="/branches" size="sm" c="dimmed"><Group gap={4}><IconArrowLeft size={14} />Temsilcilikler</Group></Anchor>;
const Stat = ({ label, value, hint, onClick }: { label: string; value: number; hint: string; onClick: () => void }) => (
  <Paper withBorder p="md" radius="md" component="button" type="button" onClick={onClick} style={{ textAlign: 'left', cursor: 'pointer' }}>
    <Text size="xs" c="dimmed" fw={500}>{label}</Text><Text fw={700} fz={22}>{value}</Text><Text size="xs" c="dimmed">{hint} · listeyi aç</Text>
  </Paper>
);

/** Personel geçmişi: bu temsilcilikte görev almış herkesin görevleri, başkanlık sırası dahil. */
function PersonnelHistory({ orgUnitId }: { orgUnitId: number }) {
  const svc = useOrganizationService('branch');
  const { data, error } = useQuery({ queryKey: ['orgPeople', 'branch', 'history', orgUnitId], queryFn: () => svc.people({ orgUnitId, status: 'all', pageSize: 500 }) });
  if (error) return <Alert color="red">{orgError(error)}</Alert>;
  const rows = (data?.items ?? []).filter((r) => r.currentTitles || r.pastTitles);
  return (
    <Paper withBorder p="md" radius="md">
      <Title order={5} mb="xs">Personel Geçmişi</Title>
      <Table verticalSpacing={4} striped>
        <Table.Thead><Table.Tr><Table.Th>Kişi</Table.Th><Table.Th>Mevcut görev</Table.Th><Table.Th>Geçmiş görevler</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>
          {rows.length === 0 && <Table.Tr><Table.Td colSpan={3}><Text size="sm" c="dimmed">Görev kaydı yok.</Text></Table.Td></Table.Tr>}
          {rows.map((r) => (
            <Table.Tr key={r.memberId}>
              <Table.Td><PersonLink id={r.memberId} name={r.fullName} tab="temsilcilik" /></Table.Td>
              <Table.Td><Text size="sm">{r.currentTitles || '-'}</Text></Table.Td>
              <Table.Td><Text size="sm">{r.pastTitles || '-'}</Text></Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Paper>
  );
}
