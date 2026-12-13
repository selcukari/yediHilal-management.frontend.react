import { useMemo } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { Container, Paper, Group, Stack, Title, Text, Badge, Tabs, Button, Alert } from '@mantine/core';
import { IconArrowLeft, IconPackage, IconSchool, IconBuildings, IconInfoCircle } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '~/authContext';
import { useStockService } from '~/services/stockManagementService';
import { useOrganizationService } from '~/services/organizationService';
import { MemberStockTab } from '~/components/inventory/MemberStockTab';
import { PersonOrgTab } from '~/components/organization/OrgPanels';

/**
 * Üye kaydı: Stok ve Depo (Emanet ve Zimmetler) ile Üniversite Birimi / Temsilcilik bilgileri tek kişide.
 * Kişi bilgisi Üye Yönetimi'ndeki ortak kayıttan (members) okunur. Sekmeler yetkiye göre görünür; veriler sunucuda ayrıca yetki ve kapsamla süzülür.
 * Bağlantı: /members/:id (?tab=emanet | universite | temsilcilik)
 */
export default function MemberRecord() {
  const { id } = useParams();
  const memberId = Number(id);
  const [params, setParams] = useSearchParams();
  const { currentUser } = useAuthStore();
  // Backend kuralıyla aynı: roleId 2/3 olan kullanıcılar modül anahtarına göre, diğer yöneticiler tam yetkili
  const has = useMemo(() => {
    const full = currentUser && currentUser.roleId !== 2 && currentUser.roleId !== 3;
    const roles: string = currentUser?.moduleRoles ?? '';
    return (...keys: string[]) => !!full || keys.some((k) => roles.split(/[,; |]+/).map((x) => x.replace(/["[\]]/g, '')).includes(k));
  }, [currentUser]);
  const canSeeStock = has('stock', 'stockView', 'stockOperate', 'stockCorrect');
  const canSeeUniversity = has('universityBranch', 'universityView', 'universityPersonnel');
  const canSeeBranch = has('branch', 'branchView', 'branchPersonnel');
  const stock = useStockService();
  const uniService = useOrganizationService('university');
  const branchService = useOrganizationService('branch');

  // Başlık bilgisi: yetkili olunan modülün üye ucundan (teşkilat profili ya da stok üye seçimi); veriler aynı members kaydından gelir
  const { data: member, isLoading } = useQuery({
    queryKey: ['memberRecord', memberId, canSeeUniversity, canSeeBranch, canSeeStock],
    queryFn: async (): Promise<{ id: number; fullName: string; isActive: boolean; provinceName?: string | null; officialStatus?: string; isOfficialMember?: boolean } | null> => {
      if (canSeeUniversity || canSeeBranch) {
        try { return (await (canSeeUniversity ? uniService : branchService).profile(memberId)).person; } catch { /* diğer kaynağı dene */ }
      }
      if (canSeeStock) return await stock.getMemberOption(memberId);
      return null;
    },
    enabled: Number.isFinite(memberId) && memberId > 0 && (canSeeStock || canSeeUniversity || canSeeBranch),
  });

  const tabs = [canSeeStock && 'emanet', canSeeUniversity && 'universite', canSeeBranch && 'temsilcilik'].filter(Boolean) as string[];
  const tab = tabs.includes(params.get('tab') ?? '') ? params.get('tab')! : tabs[0];

  return (
    <Container size="xl" py="md">
      <Stack gap="md">
        <Group justify="space-between">
          <Button component={Link} to="/" variant="subtle" leftSection={<IconArrowLeft size={16} />}>Üye Yönetimi</Button>
        </Group>
        <Paper withBorder p="md" radius="md">
          {isLoading ? <Text c="dimmed">Yükleniyor…</Text> : !member ? <Text c="red">Üye kaydı bulunamadı.</Text> : (
            <Group justify="space-between" align="flex-start">
              <Stack gap={4}>
                <Title order={3}>{member.fullName}</Title>
                <Group gap="xs">
                  <Badge variant="light">Üye No {member.id}</Badge>
                  <Badge variant="light" color={member.isActive ? 'green' : 'gray'}>{member.isActive ? 'Aktif kayıt' : 'Pasif kayıt'}</Badge>
                  {member.officialStatus && <Badge variant={member.isOfficialMember ? 'light' : 'outline'} color={member.isOfficialMember ? 'blue' : 'gray'}>Resmî üyelik: {member.officialStatus}</Badge>}
                  {member.provinceName && <Text size="sm" c="dimmed">{member.provinceName}</Text>}
                </Group>
              </Stack>
            </Group>
          )}
        </Paper>
        {tabs.length === 0 ? (
          <Alert icon={<IconInfoCircle size={16} />} color="gray">Bu kişi için görüntüleyebileceğiniz stok veya teşkilat bilgisi yok.</Alert>
        ) : (
          <Tabs value={tab} onChange={(v) => v && setParams({ tab: v }, { replace: true })} keepMounted={false}>
            <Tabs.List>
              {canSeeStock && <Tabs.Tab value="emanet" leftSection={<IconPackage size={14} />}>Emanet ve Zimmetler</Tabs.Tab>}
              {canSeeUniversity && <Tabs.Tab value="universite" leftSection={<IconSchool size={14} />}>Üniversite</Tabs.Tab>}
              {canSeeBranch && <Tabs.Tab value="temsilcilik" leftSection={<IconBuildings size={14} />}>Temsilcilikler</Tabs.Tab>}
            </Tabs.List>
            {canSeeStock && <Tabs.Panel value="emanet" pt="md"><MemberStockTab memberId={memberId} /></Tabs.Panel>}
            {canSeeUniversity && member && <Tabs.Panel value="universite" pt="md"><PersonOrgTab domain="university" memberId={memberId} memberName={member.fullName} /></Tabs.Panel>}
            {canSeeBranch && member && <Tabs.Panel value="temsilcilik" pt="md"><PersonOrgTab domain="branch" memberId={memberId} memberName={member.fullName} /></Tabs.Panel>}
          </Tabs>
        )}
      </Stack>
    </Container>
  );
}
