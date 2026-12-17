import { useEffect, useMemo, useState } from 'react';
import {
  Container, Stack, Group, Title, Text, Badge, Tabs, Paper, Button, Table, Select, MultiSelect, TextInput, NumberInput, Checkbox, Modal, Alert,
  ActionIcon, Tooltip, SegmentedControl, Skeleton, Anchor, SimpleGrid, ScrollArea, Pagination, List, Textarea,
} from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import {
  IconPlus, IconArrowUp, IconArrowDown, IconArchive, IconRestore, IconEdit, IconDownload, IconPlayerPlay, IconInfoCircle, IconLink, IconUserPlus,
  IconBan, IconTrash, IconCertificate, IconChevronRight,
} from '@tabler/icons-react';
import {
  useOrganizationService, orgError, type OrgDomain, type OrgOptions, type OrgUnit, type Department, type Title as OrgTitle, type Period,
  type IdentityReview, type MigrationResult, type PeopleRow, type PersonChoice,
} from '~/services/organizationService';
import { toast } from '~/utils/toastMessages';
import {
  useOrgOptions, useOrgInvalidate, formatPartial, PartialDateInput, toPartialIso, levelColor, exportXlsx, OfficialBadge, PersonLink, groupedUnitOptions,
} from './orgCommon';
import { ArchiveModal, useModalState } from './OrgModals';
import { PersonPicker } from './PersonPicker';
import { CadreView, UnitDepartmentsPanel, PeopleTable, AuditPanel, ChildUnitsPanel, AlumniTransferModal } from './OrgPanels';

export const domainTitle = (d: OrgDomain) => (d === 'university' ? 'Üniversite Birimi' : 'Temsilcilik Yönetimi');
const LEVELS: Record<OrgDomain, { value: string; label: string }[]> = {
  university: [{ value: 'uni_hq', label: 'Genel Merkez' }, { value: 'uni_province', label: 'İl Üniversiteler Teşkilatı' }, { value: 'uni_university', label: 'Üniversite Teşkilatı' }],
  branch: [{ value: 'branch', label: 'Temsilcilik' }],
};

export function NoAccess({ error }: { error?: any }) {
  return <Alert color="red" icon={<IconInfoCircle size={16} />}>{error ? orgError(error) : 'Bu ekran için yetkiniz yok.'}</Alert>;
}

export function PageTitle({ title, sub, right }: { title: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <Group justify="space-between" align="flex-end" wrap="wrap">
      <div><Title order={2}>{title}</Title>{sub && <Text size="sm" c="dimmed" component="div">{sub}</Text>}</div>
      {right}
    </Group>
  );
}

// ================================================================== Teşkilat çalışma alanı (Genel Merkez, il, üniversite)
export function UnitWorkspace({ domain, unitId, heading }: { domain: OrgDomain; unitId?: number | null; heading?: string }) {
  const { data: options, error, isLoading } = useOrgOptions(domain);
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'yonetim';
  const setTab = (t: string | null) => { const n = new URLSearchParams(params); if (!t || t === 'yonetim') n.delete('tab'); else n.set('tab', t); setParams(n, { replace: true }); };
  if (error) return <Container size="xl"><NoAccess error={error} /></Container>;
  if (isLoading || !options) return <Container size="xl"><Skeleton h={300} /></Container>;
  const id = unitId ?? options.hqUnitId;
  const unit = options.units.find((u) => u.id === id);
  if (!unit) return <Container size="xl"><Alert color="yellow">Teşkilat bulunamadı veya yetki kapsamınız dışında.</Alert></Container>;
  const parent = options.units.find((u) => u.id === unit.parentId);
  const children = options.units.filter((u) => u.parentId === unit.id);
  return (
    <Container size="xl">
      <Stack gap="md">
        <Stack gap={4}>
          {parent && <Anchor component={Link} to={`/university-units/${parent.id}`} size="sm" c="dimmed"><Group gap={4}><IconChevronRight size={12} />{parent.name}</Group></Anchor>}
          <PageTitle title={heading ?? unit.name} sub={<Group gap={6} component="span"><Badge variant="light" color={levelColor[unit.level]}>{unit.levelLabel}</Badge>
            {unit.provinceName && <Text span size="sm" c="dimmed">{unit.provinceName}</Text>}
            {unit.institutionName && unit.level === 'uni_university' && <Text span size="sm" c="dimmed">{unit.institutionName}</Text>}
            <Text span size="sm" c="dimmed">Başkan: {unit.headName ?? 'boş'}</Text></Group>} />
        </Stack>
        <Tabs value={tab} onChange={setTab} keepMounted={false}>
          <Tabs.List>
            <Tabs.Tab value="yonetim">Yönetim</Tabs.Tab>
            <Tabs.Tab value="birimler">Birimler</Tabs.Tab>
            <Tabs.Tab value="mensuplar">Mensuplar</Tabs.Tab>
            <Tabs.Tab value="gecmis">Geçmiş Dönemler</Tabs.Tab>
            {unit.level !== 'uni_university' && <Tabs.Tab value="bagli">{unit.level === 'uni_hq' ? 'Bağlı İl Teşkilatları' : 'Bağlı Üniversiteler'} ({children.length})</Tabs.Tab>}
            <Tabs.Tab value="islem">İşlem Geçmişi</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="yonetim" pt="md"><CadreView domain={domain} unit={unit} options={options} /></Tabs.Panel>
          <Tabs.Panel value="birimler" pt="md"><UnitDepartmentsPanel domain={domain} unit={unit} options={options} /></Tabs.Panel>
          <Tabs.Panel value="mensuplar" pt="md"><PeopleTable domain={domain} unit={unit} options={options} /></Tabs.Panel>
          <Tabs.Panel value="gecmis" pt="md"><PastPeriodsPanel domain={domain} unit={unit} options={options} /></Tabs.Panel>
          <Tabs.Panel value="bagli" pt="md"><ChildUnitsPanel units={children} domain={domain} /></Tabs.Panel>
          <Tabs.Panel value="islem" pt="md"><AuditPanel domain={domain} orgUnitId={unit.id} /></Tabs.Panel>
        </Tabs>
      </Stack>
    </Container>
  );
}

/** Geçmiş dönemler: dönemin yönetim kadrosu + o dönemin Geçmiş Dönem Mensupları grubu. */
export function PastPeriodsPanel({ domain, unit, options }: { domain: OrgDomain; unit: OrgUnit; options?: OrgOptions }) {
  const periods = options?.periods ?? [];
  const [period, setPeriod] = useState<string | null>(null);
  useEffect(() => { if (!period && periods.length) setPeriod(String((periods.find((p) => !p.isActive) ?? periods[0]).id)); }, [periods.length]);
  return (
    <Stack gap="md">
      {periods.length === 0 ? <Alert color="gray">Henüz dönem tanımlı değil. Dönemler Birimler ekranından eklenir.</Alert> : (
        <>
          <Select label="Dönem" w={300} data={periods.map((p) => ({ value: String(p.id), label: `${p.name} (${p.rangeLabel})` }))} value={period} onChange={setPeriod} />
          {period && <CadreView key={period} domain={domain} unit={unit} options={options} initialMode="period" initialPeriodId={Number(period)} />}
          <Title order={5}>Geçmiş Dönem Mensupları</Title>
          {period && <AlumniTable domain={domain} options={options} fixed={{ orgUnitId: unit.id, periodId: Number(period), group: 'past' }} compact />}
        </>
      )}
    </Stack>
  );
}

// ================================================================== Mezunlar / Geçmiş Dönem Mensupları
const alumniColumns = (domain: OrgDomain) => [
  { header: 'Üye No', value: (r: PeopleRow) => r.memberId, width: 9 }, { header: 'Ad Soyad', value: (r: PeopleRow) => r.fullName, width: 26 },
  { header: 'Telefon', value: (r: PeopleRow) => r.phone, width: 16 }, { header: 'E-posta', value: (r: PeopleRow) => r.email, width: 26 },
  { header: 'Resmî üyelik', value: (r: PeopleRow) => r.officialStatus },
  ...(domain === 'university' ? [{ header: 'Üniversite', value: (r: PeopleRow) => r.institutionName, width: 28 }, { header: 'Bölüm', value: (r: PeopleRow) => r.department },
    { header: 'Mezuniyet yılı', value: (r: PeopleRow) => r.graduationYear, width: 10 }] : []),
  { header: 'Geçmiş dönem grubu', value: (r: PeopleRow) => r.pastGroups, width: 30 }, { header: 'Geçmiş görevler', value: (r: PeopleRow) => r.pastTitles, width: 40 },
  { header: 'Durum', value: (r: PeopleRow) => r.membershipStatus },
];

export function AlumniTable({ domain, options, fixed, compact }: { domain: OrgDomain; options?: OrgOptions; fixed?: Record<string, any>; compact?: boolean }) {
  const svc = useOrganizationService(domain);
  const [group, setGroup] = useState(domain === 'university' ? 'graduates' : 'past');
  const [search, setSearch] = useState('');
  const [f, setF] = useState<Record<string, string | null>>({});
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const transfer = useModalState<boolean>();
  const q = { group, search, periodId: f.periodId, graduationYear: f.graduationYear, institutionId: f.institutionId, orgUnitId: f.orgUnitId, departmentId: f.departmentId, titleId: f.titleId, ...fixed, page, pageSize: 25 };
  useEffect(() => { setPage(1); setSelected([]); }, [group, search, f]);
  const { data, isLoading, error } = useQuery({ queryKey: ['orgAlumni', domain, q], queryFn: () => svc.alumni(q), placeholderData: (p) => p });
  const set = (k: string) => (v: string | null) => setF((s) => ({ ...s, [k]: v }));
  const perms = options?.permissions;
  const items = data?.items ?? [];
  const doExport = async () => {
    setBusy(true);
    try { const all = await svc.alumni({ ...q, export: true, page: 1 }); exportXlsx(all.items, alumniColumns(domain), group === 'graduates' ? 'mezunlar' : 'gecmis-donem-mensuplari'); }
    catch (e) { toast.error(orgError(e)); } finally { setBusy(false); }
  };
  return (
    <Stack gap="sm">
      {!fixed && (
        <SegmentedControl value={group} onChange={setGroup} data={domain === 'university'
          ? [{ value: 'graduates', label: 'Mezunlar (akademik)' }, { value: 'past', label: 'Geçmiş Dönem Mensupları' }, { value: 'all', label: 'Tümü' }]
          : [{ value: 'past', label: 'Geçmiş Dönem Mensupları' }]} />
      )}
      {!compact && (
        <Group gap="sm" align="flex-end" wrap="wrap">
          <TextInput label="Ara" w={200} value={search} onChange={(e) => setSearch(e.currentTarget.value)} />
          {group !== 'graduates' && <Select label="Dönem" w={200} clearable data={(options?.periods ?? []).map((p) => ({ value: String(p.id), label: p.name }))} value={f.periodId ?? null} onChange={set('periodId')} />}
          {domain === 'university' && <TextInput label="Mezuniyet yılı" w={120} value={f.graduationYear ?? ''} onChange={(e) => set('graduationYear')(e.currentTarget.value || null)} />}
          {domain === 'university' && <Select label="Üniversite" w={220} clearable searchable data={options?.institutions ?? []} value={f.institutionId ?? null} onChange={set('institutionId')} />}
          <Select label="Teşkilat" w={220} clearable searchable data={groupedUnitOptions(options?.units ?? [])} value={f.orgUnitId ?? null} onChange={set('orgUnitId')} />
          <Select label="Birim" w={160} clearable data={(options?.departments ?? []).map((d) => ({ value: String(d.id), label: d.name }))} value={f.departmentId ?? null} onChange={set('departmentId')} />
          <Select label="Görev" w={200} clearable searchable data={(options?.titles ?? []).map((t) => ({ value: String(t.id), label: t.name }))} value={f.titleId ?? null} onChange={set('titleId')} />
          <Group gap="xs" ml="auto">
            {perms?.canExport && <Button variant="default" leftSection={<IconDownload size={16} />} loading={busy} onClick={doExport}>Excel</Button>}
            {perms?.canManage && selected.length > 0 && <Button leftSection={<IconCertificate size={16} />} onClick={() => transfer.open(true)}>Geçmiş Dönem Grubuna Al ({selected.length})</Button>}
          </Group>
        </Group>
      )}
      {error && <NoAccess error={error} />}
      <ScrollArea>
        <Table striped withTableBorder miw={800}>
          <Table.Thead><Table.Tr>
            {!compact && perms?.canManage && <Table.Th w={36}><Checkbox aria-label="Tümünü seç" checked={items.length > 0 && items.every((r) => selected.includes(r.memberId))}
              onChange={(e) => setSelected(e.currentTarget.checked ? items.map((r) => r.memberId) : [])} /></Table.Th>}
            <Table.Th>Ad Soyad</Table.Th><Table.Th>Resmî üyelik</Table.Th>{domain === 'university' && <Table.Th>Üniversite / Mezuniyet</Table.Th>}
            <Table.Th>Geçmiş dönem grubu</Table.Th><Table.Th>Geçmiş görevler</Table.Th><Table.Th>Durum</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {isLoading && <Table.Tr><Table.Td colSpan={7}><Skeleton h={20} /></Table.Td></Table.Tr>}
            {!isLoading && items.length === 0 && <Table.Tr><Table.Td colSpan={7}><Text size="sm" c="dimmed" ta="center" py="sm">Kayıt yok.</Text></Table.Td></Table.Tr>}
            {items.map((r) => (
              <Table.Tr key={r.memberId}>
                {!compact && perms?.canManage && <Table.Td><Checkbox aria-label={`${r.fullName} seç`} checked={selected.includes(r.memberId)} onChange={(e) => setSelected((s) => e.currentTarget.checked ? [...s, r.memberId] : s.filter((x) => x !== r.memberId))} /></Table.Td>}
                <Table.Td><PersonLink id={r.memberId} name={r.fullName} tab={domain === 'university' ? 'universite' : 'temsilcilik'} /></Table.Td>
                <Table.Td><OfficialBadge official={r.isOfficialMember} label={r.officialStatus} /></Table.Td>
                {domain === 'university' && <Table.Td><Text size="sm">{r.institutionName ?? '-'}</Text><Text size="xs" c="dimmed">{r.isGraduated ? `Mezun ${r.graduationYear ?? ''}` : 'Mezuniyet kaydı yok'}</Text></Table.Td>}
                <Table.Td><Text size="sm">{r.pastGroups || '-'}</Text></Table.Td>
                <Table.Td><Text size="sm" lineClamp={2}>{r.pastTitles || '-'}</Text></Table.Td>
                <Table.Td><Text size="sm" c={r.membershipStatus === 'Mensup' ? 'green' : 'dimmed'} style={{ whiteSpace: 'nowrap' }}>{r.membershipStatus}</Text></Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </ScrollArea>
      <Group justify="space-between"><Text size="sm" c="dimmed">{data?.total ?? 0} kişi</Text>
        {(data?.total ?? 0) > 25 && <Pagination size="sm" value={page} onChange={setPage} total={Math.ceil((data?.total ?? 0) / 25)} />}</Group>
      <AlumniTransferModal opened={transfer.opened} onClose={() => { transfer.close(); setSelected([]); }} domain={domain} options={options} memberIds={selected} />
    </Stack>
  );
}

// ================================================================== Tanımlar: Birimler, Görev Unvanları, Dönemler
export function DefinitionsPage({ domain }: { domain: OrgDomain }) {
  const { data: options, error } = useOrgOptions(domain);
  const [tab, setTab] = useState<string | null>('birimler');
  if (error) return <Container size="xl"><NoAccess error={error} /></Container>;
  return (
    <Container size="xl">
      <Stack gap="md">
        <PageTitle title={domain === 'university' ? 'Birimler' : 'Birimler, Unvanlar ve Dönemler'} sub="Birim tanımları, görev unvanları ve dönemler bu alandaki tüm teşkilatlarda ortaktır." />
        <Tabs value={tab} onChange={setTab}>
          <Tabs.List><Tabs.Tab value="birimler">Birim Tanımları</Tabs.Tab><Tabs.Tab value="unvanlar">Görev Unvanları</Tabs.Tab><Tabs.Tab value="donemler">Dönemler</Tabs.Tab></Tabs.List>
          <Tabs.Panel value="birimler" pt="md"><DepartmentsAdmin domain={domain} options={options} /></Tabs.Panel>
          <Tabs.Panel value="unvanlar" pt="md"><TitlesAdmin domain={domain} options={options} /></Tabs.Panel>
          <Tabs.Panel value="donemler" pt="md"><PeriodsAdmin domain={domain} options={options} /></Tabs.Panel>
        </Tabs>
      </Stack>
    </Container>
  );
}

function DepartmentsAdmin({ domain, options }: { domain: OrgDomain; options?: OrgOptions }) {
  const svc = useOrganizationService(domain);
  const invalidate = useOrgInvalidate();
  const { data, refetch } = useQuery({ queryKey: ['orgDepartments', domain], queryFn: () => svc.departments(true) });
  const edit = useModalState<Partial<Department>>();
  const archive = useModalState<Department>();
  const [form, setForm] = useState({ name: '', description: '' });
  const admin = !!options?.permissions.canAdmin;
  useEffect(() => { if (edit.value) setForm({ name: edit.value.name ?? '', description: edit.value.description ?? '' }); }, [edit.value]);
  const list = data ?? [];
  const act = async (fn: () => Promise<any>, ok: string) => { try { await fn(); toast.success(ok); refetch(); invalidate(); } catch (e) { toast.error(orgError(e)); } };
  const move = (i: number, dir: -1 | 1) => {
    const active = list.filter((d) => !d.isArchived).map((d) => d.id);
    const j = i + dir; if (j < 0 || j >= active.length) return;
    [active[i], active[j]] = [active[j], active[i]];
    act(() => svc.reorderDepartments(active), 'Sıra güncellendi.');
  };
  return (
    <Stack gap="sm">
      <Group justify="space-between"><Text size="sm" c="dimmed">Bir teşkilatta birim açmak için teşkilatın Birimler sekmesini kullanın. Aynı birim bir teşkilatta iki kez açılamaz.</Text>
        {admin && <Button size="xs" leftSection={<IconPlus size={14} />} onClick={() => edit.open({})}>Yeni Birim</Button>}</Group>
      <Table withTableBorder striped>
        <Table.Thead><Table.Tr><Table.Th>Sıra</Table.Th><Table.Th>Birim</Table.Th><Table.Th>Durum</Table.Th><Table.Th ta="right">Açık olduğu teşkilat</Table.Th><Table.Th ta="right">Ekip</Table.Th><Table.Th ta="right">Görevli</Table.Th><Table.Th /></Table.Tr></Table.Thead>
        <Table.Tbody>
          {list.map((d) => {
            const i = list.filter((x) => !x.isArchived).findIndex((x) => x.id === d.id);
            return (
              <Table.Tr key={d.id} opacity={d.isArchived ? 0.6 : 1}>
                <Table.Td w={80}>{admin && !d.isArchived && <Group gap={0}><ActionIcon size="sm" variant="subtle" aria-label="Yukarı" onClick={() => move(i, -1)}><IconArrowUp size={14} /></ActionIcon>
                  <ActionIcon size="sm" variant="subtle" aria-label="Aşağı" onClick={() => move(i, 1)}><IconArrowDown size={14} /></ActionIcon></Group>}</Table.Td>
                <Table.Td><Text fw={500} size="sm">{d.name}</Text>{d.description && <Text size="xs" c="dimmed">{d.description}</Text>}</Table.Td>
                <Table.Td><Badge size="sm" variant="light" color={d.isArchived ? 'gray' : 'green'}>{d.isArchived ? 'Arşivde' : 'Aktif'}</Badge></Table.Td>
                <Table.Td ta="right">{d.openCount}</Table.Td><Table.Td ta="right">{d.activeMemberCount}</Table.Td><Table.Td ta="right">{d.activeAssignmentCount}</Table.Td>
                <Table.Td ta="right">{admin && <Group gap={4} justify="flex-end">
                  <Tooltip label="Düzenle"><ActionIcon variant="subtle" aria-label="Düzenle" onClick={() => edit.open(d)}><IconEdit size={14} /></ActionIcon></Tooltip>
                  {d.isArchived ? <Tooltip label="Arşivden çıkar"><ActionIcon variant="subtle" aria-label="Arşivden çıkar" onClick={() => act(() => svc.restoreDepartment(d.id), 'Birim yeniden aktif.')}><IconRestore size={14} /></ActionIcon></Tooltip>
                    : <Tooltip label="Arşivle"><ActionIcon variant="subtle" color="red" aria-label="Arşivle" onClick={() => archive.open(d)}><IconArchive size={14} /></ActionIcon></Tooltip>}
                </Group>}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
      <Modal opened={edit.opened} onClose={edit.close} title={edit.value?.id ? 'Birimi düzenle' : 'Yeni birim'}>
        <Stack gap="sm">
          <TextInput label="Birim adı" required value={form.name} onChange={(e) => setForm({ ...form, name: e.currentTarget.value })} />
          <Textarea label="Açıklama" value={form.description} onChange={(e) => setForm({ ...form, description: e.currentTarget.value })} />
          <Group justify="flex-end"><Button variant="default" onClick={edit.close}>Vazgeç</Button>
            <Button disabled={!form.name.trim()} onClick={() => act(() => svc.saveDepartment({ domain, ...form, sortOrder: edit.value?.sortOrder }, edit.value?.id), 'Birim kaydedildi.').then(edit.close)}>Kaydet</Button></Group>
        </Stack>
      </Modal>
      <ArchiveModal opened={archive.opened} onClose={() => { archive.close(); refetch(); }} domain={domain} options={options} kind="definition" id={archive.value?.id ?? null} name={archive.value?.name ?? ''} />
    </Stack>
  );
}

function TitlesAdmin({ domain, options }: { domain: OrgDomain; options?: OrgOptions }) {
  const svc = useOrganizationService(domain);
  const invalidate = useOrgInvalidate();
  const { data, refetch } = useQuery({ queryKey: ['orgTitles', domain], queryFn: () => svc.titles(true) });
  const edit = useModalState<Partial<OrgTitle>>();
  const [f, setF] = useState<any>({});
  const admin = !!options?.permissions.canAdmin;
  useEffect(() => {
    if (edit.value) setF({ name: edit.value.name ?? '', levels: edit.value.levels ?? LEVELS[domain].map((l) => l.value), scope: edit.value.scope ?? 'org',
      departmentId: edit.value.departmentId ? String(edit.value.departmentId) : null, role: edit.value.role ?? 'member', capacity: edit.value.capacity ?? '', isActive: edit.value.isActive ?? true, sortOrder: edit.value.sortOrder ?? 0 });
  }, [edit.value]);
  const save = async () => {
    try {
      await svc.saveTitle({ domain, ...f, departmentId: f.departmentId ? Number(f.departmentId) : null, capacity: f.capacity === '' ? null : Number(f.capacity) }, edit.value?.id);
      toast.success('Unvan kaydedildi.'); edit.close(); refetch(); invalidate();
    } catch (e) { toast.error(orgError(e)); }
  };
  const levelLabel = (v: string) => LEVELS[domain].find((l) => l.value === v)?.label ?? v;
  return (
    <Stack gap="sm">
      <Group justify="space-between"><Text size="sm" c="dimmed">Unvanın kullanılabileceği teşkilat düzeyleri, kapsamı (teşkilat / birim) ve kişi sınırı burada belirlenir. Tek kişilik unvanlarda tarih çakışması engellenir.</Text>
        {admin && <Button size="xs" leftSection={<IconPlus size={14} />} onClick={() => edit.open({})}>Yeni Unvan</Button>}</Group>
      <ScrollArea><Table withTableBorder striped miw={760}>
        <Table.Thead><Table.Tr><Table.Th>Unvan</Table.Th><Table.Th>Düzeyler</Table.Th><Table.Th>Kapsam</Table.Th><Table.Th>Rol</Table.Th><Table.Th ta="right">Kişi sınırı</Table.Th><Table.Th ta="right">Aktif görevli</Table.Th><Table.Th /></Table.Tr></Table.Thead>
        <Table.Tbody>
          {(data ?? []).map((t) => (
            <Table.Tr key={t.id} opacity={t.isActive ? 1 : 0.55}>
              <Table.Td fw={500}>{t.name}{!t.isActive && <Badge ml={6} size="xs" color="gray">pasif</Badge>}</Table.Td>
              <Table.Td><Group gap={4}>{t.levels.map((l) => <Badge key={l} size="xs" variant="light" color={levelColor[l]}>{levelLabel(l)}</Badge>)}</Group></Table.Td>
              <Table.Td><Text size="sm">{t.scope === 'org' ? 'Teşkilat geneli' : t.scope === 'department' ? 'Birim içi' : 'Teşkilat veya birim'}{t.departmentName ? ` · ${t.departmentName}` : ''}</Text></Table.Td>
              <Table.Td><Text size="sm">{t.role === 'head' ? 'Başkan' : t.role === 'deputy' ? 'Yardımcı' : 'Görevli'}</Text></Table.Td>
              <Table.Td ta="right">{t.capacity ?? 'Sınırsız'}</Table.Td><Table.Td ta="right">{t.activeCount}</Table.Td>
              <Table.Td ta="right">{admin && <ActionIcon variant="subtle" aria-label="Düzenle" onClick={() => edit.open(t)}><IconEdit size={14} /></ActionIcon>}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table></ScrollArea>
      <Modal opened={edit.opened} onClose={edit.close} title={edit.value?.id ? 'Unvanı düzenle' : 'Yeni unvan'} size="lg">
        <Stack gap="sm">
          <TextInput label="Unvan" required value={f.name ?? ''} onChange={(e) => setF({ ...f, name: e.currentTarget.value })} />
          <MultiSelect label="Kullanılabileceği düzeyler" data={LEVELS[domain]} value={f.levels ?? []} onChange={(v) => setF({ ...f, levels: v })} />
          <SimpleGrid cols={2} spacing="sm">
            <Select label="Kapsam" data={[{ value: 'org', label: 'Teşkilat geneli' }, { value: 'department', label: 'Birim içi' }, { value: 'any', label: 'Teşkilat veya birim' }]} value={f.scope} onChange={(v) => setF({ ...f, scope: v })} />
            <Select label="Bağlı birim (varsa)" clearable disabled={f.scope === 'org'} data={(options?.departments ?? []).map((d) => ({ value: String(d.id), label: d.name }))} value={f.departmentId} onChange={(v) => setF({ ...f, departmentId: v })} />
            <Select label="Rol" data={[{ value: 'head', label: 'Başkan' }, { value: 'deputy', label: 'Başkan yardımcısı' }, { value: 'member', label: 'Görevli' }]} value={f.role} onChange={(v) => setF({ ...f, role: v })} />
            <NumberInput label="Kişi sınırı" description="Boş = sınırsız; 1 = tek kişilik" min={1} value={f.capacity} onChange={(v) => setF({ ...f, capacity: v })} />
          </SimpleGrid>
          <Checkbox label="Aktif (yeni atamalarda seçilebilir)" checked={!!f.isActive} onChange={(e) => setF({ ...f, isActive: e.currentTarget.checked })} />
          <Group justify="flex-end"><Button variant="default" onClick={edit.close}>Vazgeç</Button><Button disabled={!f.name?.trim() || !f.levels?.length} onClick={save}>Kaydet</Button></Group>
        </Stack>
      </Modal>
    </Stack>
  );
}

function PeriodsAdmin({ domain, options }: { domain: OrgDomain; options?: OrgOptions }) {
  const svc = useOrganizationService(domain);
  const invalidate = useOrgInvalidate();
  const { data, refetch } = useQuery({ queryKey: ['orgPeriods', domain], queryFn: () => svc.periods() });
  const edit = useModalState<Partial<Period>>();
  const [f, setF] = useState<any>({});
  const admin = !!options?.permissions.canAdmin;
  useEffect(() => { if (edit.value) setF({ name: edit.value.name ?? '', startDate: formatPartial(edit.value.startDate), endDate: formatPartial(edit.value.endDate), orgUnitId: edit.value.orgUnitId ? String(edit.value.orgUnitId) : null }); }, [edit.value]);
  const save = async () => {
    try { await svc.savePeriod({ domain, name: f.name, startDate: toPartialIso(f.startDate), endDate: toPartialIso(f.endDate), orgUnitId: f.orgUnitId ? Number(f.orgUnitId) : null }, edit.value?.id); toast.success('Dönem kaydedildi.'); edit.close(); refetch(); invalidate(); }
    catch (e) { toast.error(orgError(e)); }
  };
  return (
    <Stack gap="sm">
      <Group justify="space-between"><Text size="sm" c="dimmed">Dönem tarihleri yalnızca bilindiği kadar girilir (ör. 2019 veya 09.2019); sistem eksik gün veya ay üretmez.</Text>
        {admin && <Button size="xs" leftSection={<IconPlus size={14} />} onClick={() => edit.open({})}>Yeni Dönem</Button>}</Group>
      <Table withTableBorder striped>
        <Table.Thead><Table.Tr><Table.Th>Dönem</Table.Th><Table.Th>Tarih aralığı</Table.Th><Table.Th>Teşkilat</Table.Th><Table.Th>Durum</Table.Th><Table.Th /></Table.Tr></Table.Thead>
        <Table.Tbody>
          {(data ?? []).length === 0 && <Table.Tr><Table.Td colSpan={5}><Text size="sm" c="dimmed">Dönem yok.</Text></Table.Td></Table.Tr>}
          {(data ?? []).map((p) => (
            <Table.Tr key={p.id}>
              <Table.Td fw={500}>{p.name}</Table.Td><Table.Td>{p.rangeLabel}</Table.Td><Table.Td>{p.orgUnitName ?? 'Tümü'}</Table.Td>
              <Table.Td><Badge size="sm" variant="light" color={p.isActive ? 'green' : 'gray'}>{p.isActive ? 'Devam ediyor' : 'Tamamlandı'}</Badge></Table.Td>
              <Table.Td ta="right">{admin && <ActionIcon variant="subtle" aria-label="Düzenle" onClick={() => edit.open(p)}><IconEdit size={14} /></ActionIcon>}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <Modal opened={edit.opened} onClose={edit.close} title={edit.value?.id ? 'Dönemi düzenle' : 'Yeni dönem'}>
        <Stack gap="sm">
          <TextInput label="Dönem adı" required placeholder="ör. 2023-2025 Dönemi" value={f.name ?? ''} onChange={(e) => setF({ ...f, name: e.currentTarget.value })} />
          <SimpleGrid cols={2} spacing="sm">
            <PartialDateInput label="Başlangıç" required value={f.startDate ?? ''} onChange={(e) => setF({ ...f, startDate: e.currentTarget.value })} />
            <PartialDateInput label="Bitiş" value={f.endDate ?? ''} onChange={(e) => setF({ ...f, endDate: e.currentTarget.value })} />
          </SimpleGrid>
          <Select label="Yalnızca bu teşkilat için (isteğe bağlı)" clearable searchable data={groupedUnitOptions(options?.units ?? [])} value={f.orgUnitId} onChange={(v) => setF({ ...f, orgUnitId: v })} />
          <Group justify="flex-end"><Button variant="default" onClick={edit.close}>Vazgeç</Button><Button disabled={!f.name?.trim() || !f.startDate} onClick={save}>Kaydet</Button></Group>
        </Stack>
      </Modal>
    </Stack>
  );
}

// ================================================================== Teşkilat Yapısı: ağaç, yetki kapsamları, veri geçişi, resmî üyelik tipleri
export function StructurePage({ domain }: { domain: OrgDomain }) {
  const { data: options, error } = useOrgOptions(domain);
  const [tab, setTab] = useState<string | null>(domain === 'university' ? 'agac' : 'gecis');
  if (error) return <Container size="xl"><NoAccess error={error} /></Container>;
  const admin = !!options?.permissions.canAdmin;
  return (
    <Container size="xl">
      <Stack gap="md">
        <PageTitle title={domain === 'university' ? 'Teşkilat Yapısı' : 'Temsilcilik Ayarları'} sub={domain === 'university' ? 'Genel Merkez → İl Üniversiteler Teşkilatı → Üniversite Teşkilatı' : 'Unvanlar, dönemler, yetki kapsamları ve eski başkan/görevli kayıtlarının aktarımı'} />
        <Tabs value={tab} onChange={setTab}>
          <Tabs.List>
            {domain === 'university' && <Tabs.Tab value="agac">Teşkilat Ağacı</Tabs.Tab>}
            {domain === 'branch' && <Tabs.Tab value="tanimlar">Birimler, Unvanlar, Dönemler</Tabs.Tab>}
            <Tabs.Tab value="gecis">Veri Geçişi ve Eşleştirme</Tabs.Tab>
            {admin && <Tabs.Tab value="kapsam">Yetki Kapsamları</Tabs.Tab>}
            <Tabs.Tab value="resmi">Resmî Üyelik Tipleri</Tabs.Tab>
          </Tabs.List>
          {domain === 'university' && <Tabs.Panel value="agac" pt="md"><OrgTree options={options} /></Tabs.Panel>}
          {domain === 'branch' && <Tabs.Panel value="tanimlar" pt="md">
            <Tabs defaultValue="unvanlar" variant="pills"><Tabs.List mb="sm"><Tabs.Tab value="birimler">Birim Tanımları</Tabs.Tab><Tabs.Tab value="unvanlar">Görev Unvanları</Tabs.Tab><Tabs.Tab value="donemler">Dönemler</Tabs.Tab></Tabs.List>
              <Tabs.Panel value="birimler"><DepartmentsAdmin domain={domain} options={options} /></Tabs.Panel>
              <Tabs.Panel value="unvanlar"><TitlesAdmin domain={domain} options={options} /></Tabs.Panel>
              <Tabs.Panel value="donemler"><PeriodsAdmin domain={domain} options={options} /></Tabs.Panel></Tabs>
          </Tabs.Panel>}
          <Tabs.Panel value="gecis" pt="md"><MigrationPanel domain={domain} options={options} /></Tabs.Panel>
          {admin && <Tabs.Panel value="kapsam" pt="md"><ScopesPanel domain={domain} options={options} /></Tabs.Panel>}
          <Tabs.Panel value="resmi" pt="md"><OfficialTypesPanel /></Tabs.Panel>
        </Tabs>
      </Stack>
    </Container>
  );
}

function OrgTree({ options }: { options?: OrgOptions }) {
  const svc = useOrganizationService('university');
  const invalidate = useOrgInvalidate();
  const add = useModalState<boolean>();
  const [f, setF] = useState<{ name: string; provinceId: string | null }>({ name: '', provinceId: null });
  if (!options) return <Skeleton h={200} />;
  const units = options.units;
  const hq = units.find((u) => u.level === 'uni_hq');
  const provinces = units.filter((u) => u.level === 'uni_province').sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  const unis = units.filter((u) => u.level === 'uni_university');
  const orphan = unis.filter((u) => !provinces.some((p) => p.id === u.parentId));
  const Row = ({ u, depth }: { u: OrgUnit; depth: number }) => (
    <Group gap="xs" pl={depth * 28} py={4} wrap="nowrap" style={{ borderBottom: '1px solid var(--mantine-color-default-border)' }}>
      <Badge size="xs" variant="light" color={levelColor[u.level]} w={150}>{u.levelLabel}</Badge>
      <Anchor component={Link} to={u.level === 'uni_hq' ? '/university-hq' : `/university-units/${u.id}`} fw={depth === 0 ? 700 : 500} size="sm">{u.name}</Anchor>
      {!u.isActive && <Badge size="xs" color="gray">pasif</Badge>}
      <Text size="xs" c="dimmed" ml="auto">Başkan: {u.headName ?? 'boş'} · {u.activeMemberCount} mensup · {u.activeAssignmentCount} görevli</Text>
    </Group>
  );
  const save = async () => {
    try { await svc.saveUnit({ level: 'uni_province', name: f.name, parentId: hq?.id, provinceId: f.provinceId ? Number(f.provinceId) : null }); toast.success('İl teşkilatı eklendi.'); add.close(); invalidate(); }
    catch (e) { toast.error(orgError(e)); }
  };
  return (
    <Stack gap="sm">
      <Group justify="space-between"><Text size="sm" c="dimmed">Üniversite teşkilatları Üniversite Yönetimi kayıtlarından gelir ve iline göre il teşkilatına bağlanır.</Text>
        <Group gap="xs"><Button size="xs" variant="default" component={Link} to="/university-branches">Üniversite kayıtları</Button>
          {options.permissions.canAdmin && <Button size="xs" leftSection={<IconPlus size={14} />} onClick={() => { setF({ name: '', provinceId: null }); add.open(true); }}>İl Teşkilatı Ekle</Button>}</Group></Group>
      <Paper withBorder radius="md" p="sm">
        {hq && <Row u={hq} depth={0} />}
        {provinces.map((p) => (
          <div key={p.id}><Row u={p} depth={1} />{unis.filter((u) => u.parentId === p.id).map((u) => <Row key={u.id} u={u} depth={2} />)}</div>
        ))}
        {orphan.map((u) => <Row key={u.id} u={u} depth={1} />)}
      </Paper>
      <Modal opened={add.opened} onClose={add.close} title="İl Üniversiteler Teşkilatı Ekle">
        <Stack gap="sm">
          <Select label="İl" searchable data={options.provinces} value={f.provinceId} onChange={(v) => setF({ name: f.name || `${options.provinces.find((p) => p.value === v)?.label ?? ''} Üniversiteler Teşkilatı`, provinceId: v })} />
          <TextInput label="Teşkilat adı" required value={f.name} onChange={(e) => setF({ ...f, name: e.currentTarget.value })} />
          <Group justify="flex-end"><Button variant="default" onClick={add.close}>Vazgeç</Button><Button disabled={!f.name.trim() || !f.provinceId} onClick={save}>Kaydet</Button></Group>
        </Stack>
      </Modal>
    </Stack>
  );
}

function MigrationPanel({ domain, options }: { domain: OrgDomain; options?: OrgOptions }) {
  const svc = useOrganizationService(domain);
  const invalidate = useOrgInvalidate();
  const [status, setStatus] = useState('pending');
  const [result, setResult] = useState<MigrationResult | null>(null);
  const [busy, setBusy] = useState(false);
  const { data, refetch, isLoading } = useQuery({ queryKey: ['orgReviews', domain, status], queryFn: () => svc.reviews(status) });
  const pick = useModalState<IdentityReview>();
  const [choice, setChoice] = useState<PersonChoice | null>(null);
  const admin = !!options?.permissions.canAdmin;
  const run = async () => {
    setBusy(true);
    try { setResult(await svc.runMigration()); refetch(); invalidate(); } catch (e) { toast.error(orgError(e)); } finally { setBusy(false); }
  };
  const resolve = async (r: IdentityReview, action: 'link' | 'create' | 'ignore', memberId?: number) => {
    try { await svc.resolveReview(r.id, { action, memberId }); toast.success(action === 'ignore' ? 'Kayıt yok sayıldı.' : 'Kişi eşleştirildi ve görev aktarıldı.'); pick.close(); refetch(); invalidate(); }
    catch (e) { toast.error(orgError(e)); }
  };
  return (
    <Stack gap="sm">
      <Alert color="blue" p="sm" icon={<IconInfoCircle size={16} />}>
        <Text size="sm">Eski {domain === 'university' ? 'üniversite' : 'temsilcilik'} başkanı (kullanıcı hesabı) ve görevli (sancaktar) kayıtları ortak kişi kaydına yalnızca güvenilir eşleşmeyle bağlanır:
          TC kimlik no tek kişiyle eşleşirse, ya da telefon + ad soyad veya e-posta + ad soyad tek kişiyi gösterirse. Yalnız isim benzerliği otomatik eşleştirilmez; bu kayıtlar aşağıda incelemeye düşer.
          İşlem tekrar çalıştırılabilir; işlenmiş kayıtlar ikinci kez aktarılmaz.</Text>
      </Alert>
      <Group>
        {admin && <Button leftSection={<IconPlayerPlay size={16} />} loading={busy} onClick={run}>Veri Geçişini Çalıştır</Button>}
        <SegmentedControl value={status} onChange={setStatus} data={[{ value: 'pending', label: 'İnceleme bekleyen' }, { value: 'linked', label: 'Eşleşen' }, { value: 'ignored', label: 'Yok sayılan' }]} />
      </Group>
      {result && (
        <Alert color="green" title="Veri geçişi tamamlandı">
          <Text size="sm">Yeni teşkilat: {result.unitsCreated} · Bağlanan başkan: {result.headsLinked} · Bağlanan görevli: {result.officersLinked} · İncelemeye düşen: {result.pendingReviews} · Önceden işlenmiş: {result.alreadyProcessed} · Yok sayılan: {result.ignored}</Text>
          {result.notes.length > 0 && <List size="xs" mt={4}>{result.notes.slice(0, 10).map((n, i) => <List.Item key={i}>{n}</List.Item>)}</List>}
        </Alert>
      )}
      <ScrollArea><Table withTableBorder striped miw={900}>
        <Table.Thead><Table.Tr><Table.Th>Kaynak</Table.Th><Table.Th>Teşkilat</Table.Th><Table.Th>Eski kayıttaki kişi</Table.Th><Table.Th>Görev</Table.Th><Table.Th>{status === 'linked' ? 'Eşleşen kişi' : 'Olası kişiler'}</Table.Th><Table.Th /></Table.Tr></Table.Thead>
        <Table.Tbody>
          {isLoading && <Table.Tr><Table.Td colSpan={6}><Skeleton h={20} /></Table.Td></Table.Tr>}
          {!isLoading && (data ?? []).length === 0 && <Table.Tr><Table.Td colSpan={6}><Text size="sm" c="dimmed">Kayıt yok.</Text></Table.Td></Table.Tr>}
          {(data ?? []).map((r) => (
            <Table.Tr key={r.id}>
              <Table.Td><Badge size="sm" variant="light">{r.sourceTypeLabel}</Badge></Table.Td>
              <Table.Td>{r.orgUnitName}</Table.Td>
              <Table.Td><Text size="sm" fw={500}>{r.sourceName ?? '-'}</Text><Text size="xs" c="dimmed">{[r.sourcePhone, r.sourceEmail].filter(Boolean).join(' · ')}</Text></Table.Td>
              <Table.Td><Text size="sm">{r.sourceTitle ?? '-'}</Text><Text size="xs" c="dimmed">{r.sourceRange}{r.sourceActive ? ' · aktif' : ''}</Text></Table.Td>
              <Table.Td>{status === 'linked' ? (r.resolvedMemberId ? <PersonLink id={r.resolvedMemberId} name={r.resolvedMemberName ?? ''} /> : '-') : (
                <Stack gap={2}>{r.candidates.length === 0 && <Text size="xs" c="dimmed">Aday yok</Text>}
                  {r.candidates.map((c) => <Group key={c.id} gap={4} wrap="nowrap"><Text size="xs">{c.fullName} · No {c.id}{c.provinceName ? ` · ${c.provinceName}` : ''}{c.phone ? ` · ${c.phone}` : ''}</Text>
                    {admin && status === 'pending' && <Button size="compact-xs" variant="light" onClick={() => resolve(r, 'link', c.id)}>Bu kişi</Button>}</Group>)}</Stack>
              )}{r.matchRule && <Text size="xs" c="dimmed">{r.matchRule}</Text>}</Table.Td>
              <Table.Td ta="right">{admin && status === 'pending' && (
                <Group gap={4} justify="flex-end" wrap="nowrap">
                  <Tooltip label="Kişi ara ve bağla"><ActionIcon variant="subtle" aria-label="Kişi ara ve bağla" onClick={() => { setChoice(null); pick.open(r); }}><IconLink size={14} /></ActionIcon></Tooltip>
                  <Tooltip label="Yok say"><ActionIcon variant="subtle" color="gray" aria-label="Yok say" onClick={() => resolve(r, 'ignore')}><IconBan size={14} /></ActionIcon></Tooltip>
                </Group>)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table></ScrollArea>
      <Modal opened={pick.opened} onClose={pick.close} title="Kişiyle eşleştir" size="lg">
        {pick.value && (
          <Stack gap="sm">
            <Text size="sm">Eski kayıt: <b>{pick.value.sourceName}</b> · {pick.value.sourceTitle} · {pick.value.orgUnitName}</Text>
            <PersonPicker domain={domain} value={choice} onChange={setChoice} canCreate={false} label="Ortak kişi kaydı" />
            <Group justify="space-between">
              <Button variant="subtle" leftSection={<IconUserPlus size={14} />} onClick={() => resolve(pick.value!, 'create')}>Eski kayıttaki bilgilerle yeni kişi oluştur</Button>
              <Button disabled={!choice?.memberId} onClick={() => resolve(pick.value!, 'link', choice?.memberId)}>Eşleştir</Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </Stack>
  );
}

function ScopesPanel({ domain, options }: { domain: OrgDomain; options?: OrgOptions }) {
  const svc = useOrganizationService(domain);
  const { data, refetch } = useQuery({ queryKey: ['orgScopes', domain], queryFn: () => svc.scopes() });
  const { data: users } = useQuery({ queryKey: ['orgScopeUsers', domain], queryFn: () => svc.scopeUsers() });
  const [f, setF] = useState<{ userId: string | null; kind: string; orgUnitId: string | null; provinceId: string | null }>({ userId: null, kind: 'unit', orgUnitId: null, provinceId: null });
  const act = async (fn: () => Promise<any>) => { try { await fn(); toast.success('Kaydedildi.'); refetch(); } catch (e) { toast.error(orgError(e)); } };
  return (
    <Stack gap="sm">
      <Alert color="gray" p="xs" icon={<IconInfoCircle size={16} />}>Kapsam tanımlanan kullanıcı yalnızca seçilen teşkilatları (ve bunlara bağlı alt teşkilatları) veya ildeki teşkilatları görür ve yönetir. Bu sınır API'de ve Excel aktarımında da uygulanır. Kapsamı olmayan kısıtlı kullanıcılar yalnızca başkanı oldukları teşkilatı görür.</Alert>
      <Group align="flex-end" wrap="wrap">
        <Select label="Kullanıcı" w={240} searchable data={users ?? []} value={f.userId} onChange={(v) => setF({ ...f, userId: v })} />
        <SegmentedControl value={f.kind} onChange={(v) => setF({ ...f, kind: v })} data={[{ value: 'unit', label: 'Teşkilat' }, { value: 'province', label: 'İl' }]} />
        {f.kind === 'unit' ? <Select label="Teşkilat" w={280} searchable data={groupedUnitOptions(options?.units ?? [])} value={f.orgUnitId} onChange={(v) => setF({ ...f, orgUnitId: v })} />
          : <Select label="İl" w={200} searchable data={options?.provinces ?? []} value={f.provinceId} onChange={(v) => setF({ ...f, provinceId: v })} />}
        <Button disabled={!f.userId || (f.kind === 'unit' ? !f.orgUnitId : !f.provinceId)} onClick={() => act(() => svc.addScope({ userId: Number(f.userId), domain, orgUnitId: f.kind === 'unit' ? Number(f.orgUnitId) : null, provinceId: f.kind === 'province' ? Number(f.provinceId) : null }))}>Kapsam Ekle</Button>
      </Group>
      <Table withTableBorder striped>
        <Table.Thead><Table.Tr><Table.Th>Kullanıcı</Table.Th><Table.Th>Kapsam</Table.Th><Table.Th /></Table.Tr></Table.Thead>
        <Table.Tbody>
          {(data ?? []).length === 0 && <Table.Tr><Table.Td colSpan={3}><Text size="sm" c="dimmed">Tanımlı kapsam yok.</Text></Table.Td></Table.Tr>}
          {(data ?? []).map((s) => (
            <Table.Tr key={s.id}><Table.Td>{s.userName}</Table.Td><Table.Td>{s.orgUnitName ?? `${s.provinceName} ili`}</Table.Td>
              <Table.Td ta="right"><ActionIcon variant="subtle" color="red" aria-label="Kaldır" onClick={() => act(() => svc.removeScope(s.id))}><IconTrash size={14} /></ActionIcon></Table.Td></Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Stack>
  );
}

function OfficialTypesPanel() {
  const svc = useOrganizationService('university');
  const invalidate = useOrgInvalidate();
  const { data, refetch, error } = useQuery({ queryKey: ['orgOfficialTypes'], queryFn: () => svc.officialTypes() });
  const [sel, setSel] = useState<string[]>([]);
  useEffect(() => { if (data) setSel(data.filter((t) => t.isActive).map((t) => t.value)); }, [data]);
  if (error) return <NoAccess error={error} />;
  return (
    <Stack gap="sm" maw={640}>
      <Text size="sm">Resmî dernek üyeliği, üye kaydındaki <b>üye tipine</b> göre belirlenir. Üniversite veya temsilcilik mensupluğu tek başına resmî üyelik oluşturmaz ve aidat/borç kaydı açmaz.
        Yeni eklenen kişiler "Mensup (dernek üyesi değil)" tipiyle kaydedilir.</Text>
      <MultiSelect label="Resmî üyelik sayılan üye tipleri" data={(data ?? []).map((t) => ({ value: t.value, label: t.label }))} value={sel} onChange={setSel} />
      <Group><Button onClick={async () => { try { await svc.setOfficialTypes(sel.map(Number)); toast.success('Kaydedildi.'); refetch(); invalidate(); } catch (e) { toast.error(orgError(e)); } }}>Kaydet</Button>
        <Text size="xs" c="dimmed">Değiştirmek için Üye Yönetimi yetkisi gerekir.</Text></Group>
    </Stack>
  );
}