import { useEffect, useMemo, useState } from 'react';
import {
  Stack, Group, Button, Select, Table, Text, Badge, Paper, SegmentedControl, TextInput, Checkbox, Alert, Pagination, Title, Menu, ActionIcon,
  SimpleGrid, Modal, Divider, Tooltip, ScrollArea, Skeleton, Anchor,
} from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import {
  IconPlus, IconDownload, IconDots, IconArrowsExchange, IconCalendarOff, IconEdit, IconUserPlus, IconHistory, IconInfoCircle, IconSchool,
  IconUsersGroup, IconTrash, IconCertificate,
} from '@tabler/icons-react';
import { Link } from 'react-router';
import {
  useOrganizationService, orgError, type OrgDomain, type OrgOptions, type OrgUnit, type Assignment, type Membership, type DeptMembership,
  type PeopleRow, type CadreRow, type Education, type Reference, type AlumniPreviewPerson,
} from '~/services/organizationService';
import { toast } from '~/utils/toastMessages';
import {
  formatPartial, PartialDateInput, toPartialIso, todayTr, StatusBadge, OfficialBadge, PersonLink, useOrgInvalidate, exportXlsx, groupedUnitOptions,
  levelColor, type XlsColumn,
} from './orgCommon';
import {
  LinkMemberModal, AssignModal, HandoverModal, EndModal, EditDatesModal, DeptMemberModal, OpenDepartmentModal, ArchiveModal, EducationModal,
  ReferenceModal, useModalState,
} from './OrgModals';

export const personWord = (domain: OrgDomain) => (domain === 'university' ? 'Mensup' : 'Kişi');

// ================================================================== Kadro (güncel / dönem / tarih)
export function CadreView({ domain, unit, options, initialMode = 'current', initialPeriodId, departmentId }: { domain: OrgDomain; unit: OrgUnit; options?: OrgOptions; initialMode?: 'current' | 'period' | 'date'; initialPeriodId?: number | null; departmentId?: number | null }) {
  const svc = useOrganizationService(domain);
  const [mode, setMode] = useState<'current' | 'period' | 'date'>(initialMode);
  const [period, setPeriod] = useState<string | null>(initialPeriodId ? String(initialPeriodId) : null);
  const [date, setDate] = useState(todayTr());
  const canManage = !!options?.permissions.canManage && unit.inScope;
  const q = { orgUnitId: unit.id, periodId: mode === 'period' ? Number(period) || null : null, date: mode === 'date' ? toPartialIso(date) ?? null : null };
  const enabled = mode === 'current' || (mode === 'period' && !!period) || (mode === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(q.date ?? ''));
  const { data, isLoading, error } = useQuery({ queryKey: ['orgCadre', domain, q], queryFn: () => svc.cadre(q), enabled });
  const assign = useModalState<{ titleId?: number; unitDepartmentId?: number; historical?: boolean }>();
  const handover = useModalState<Assignment>();
  const end = useModalState<{ kind: 'assignment' | 'dept' | 'membership'; record: any }>();
  const edit = useModalState<{ kind: 'assignment' | 'dept' | 'membership'; record: any }>();
  const deptMember = useModalState<{ unitDepartmentId?: number; replace?: DeptMembership }>();
  const openDept = useModalState<boolean>();
  const archive = useModalState<{ id: number; name: string }>();
  const headWord = domain === 'branch' ? 'Başkan' : 'Başkan';

  const rowActions = (a: Assignment) => canManage && a.status === 'active' && (
    <Menu position="bottom-end" withinPortal>
      <Menu.Target><ActionIcon variant="subtle" color="gray" aria-label="İşlemler"><IconDots size={16} /></ActionIcon></Menu.Target>
      <Menu.Dropdown>
        <Menu.Item leftSection={<IconArrowsExchange size={14} />} onClick={() => handover.open(a)}>{a.titleRole === 'head' ? `${headWord} Devri` : 'Görev Devri'}</Menu.Item>
        <Menu.Item leftSection={<IconEdit size={14} />} onClick={() => edit.open({ kind: 'assignment', record: a })}>Tarih / dönem düzenle</Menu.Item>
        <Menu.Item color="red" leftSection={<IconCalendarOff size={14} />} onClick={() => end.open({ kind: 'assignment', record: a })}>Görevi bitir</Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );

  const RowsTable = ({ rows, unitDepartmentId }: { rows: CadreRow[]; unitDepartmentId?: number }) => (
    <Table verticalSpacing={6} striped={false}>
      <Table.Tbody>
        {rows.map((r, i) => (
          <Table.Tr key={`${r.titleId}-${r.assignment?.id ?? 'v' + i}`}>
            <Table.Td w="34%"><Text size="sm" fw={500}>{r.titleName}</Text></Table.Td>
            <Table.Td w="30%">
              {r.vacant ? <Badge variant="outline" color="gray">Atama yapılmadı</Badge> : r.assignment && (
                <Group gap={6} wrap="wrap"><PersonLink id={r.assignment.memberId} name={r.assignment.memberName} tab={domain === 'university' ? 'universite' : 'temsilcilik'} />
                  {r.assignment.dateUncertain && <Badge size="xs" variant="outline" color="gray">tarih kesin değil</Badge>}</Group>
              )}
            </Table.Td>
            <Table.Td><Text size="xs" c="dimmed" style={{ whiteSpace: 'nowrap' }}>{r.assignment ? r.assignment.rangeLabel : ''}</Text>{r.assignment?.periodName && <Text size="xs" c="dimmed">{r.assignment.periodName}</Text>}</Table.Td>
            <Table.Td w={90} ta="right">
              {r.vacant && canManage && mode === 'current'
                ? <Button size="compact-xs" variant="light" onClick={() => assign.open({ titleId: r.titleId, unitDepartmentId })}>Ata</Button>
                : r.assignment && rowActions(r.assignment)}
            </Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );

  return (
    <Stack gap="md">
      <Group justify="space-between" wrap="wrap">
        <Group gap="sm" wrap="wrap">
          <SegmentedControl value={mode} onChange={(v) => setMode(v as any)} data={[{ value: 'current', label: 'Güncel kadro' }, { value: 'period', label: 'Dönem görünümü' }, { value: 'date', label: 'Tarihteki kadro' }]} />
          {mode === 'period' && <Select placeholder="Dönem seçin" w={220} data={(options?.periods ?? []).map((p) => ({ value: String(p.id), label: `${p.name} (${p.rangeLabel})` }))} value={period} onChange={setPeriod} />}
          {mode === 'date' && <PartialDateInput requireDay w={160} value={date} onChange={(e) => setDate(e.currentTarget.value)} aria-label="Tarih" />}
        </Group>
        {canManage && (
          <Group gap="xs">
            {mode === 'current' && <Button size="xs" leftSection={<IconUserPlus size={14} />} onClick={() => assign.open({})}>Görev Ata</Button>}
            <Button size="xs" variant="default" leftSection={<IconHistory size={14} />} onClick={() => assign.open({ historical: true })}>Geçmiş Görev Ekle</Button>
            {mode === 'current' && <Button size="xs" variant="default" leftSection={<IconPlus size={14} />} onClick={() => openDept.open(true)}>Birim Ekle</Button>}
          </Group>
        )}
      </Group>
      {error && <Alert color="red">{orgError(error)}</Alert>}
      {!enabled && <Text size="sm" c="dimmed">{mode === 'period' ? 'Görüntülemek için dönem seçin.' : 'Tam tarih girin (GG.AA.YYYY).'}</Text>}
      {enabled && (isLoading || !data) && <Skeleton h={160} />}
      {data && (
        <>
          <Paper withBorder radius="md" p="md">
            <Group justify="space-between" mb="xs"><Title order={5}>Yönetim</Title>
              {mode !== 'current' && <Text size="xs" c="dimmed">{mode === 'period' ? `${data.periodName} dönemi` : `${formatPartial(data.date)} tarihindeki kadro`}</Text>}</Group>
            {data.leadership.length === 0 ? <Text size="sm" c="dimmed">Kayıt yok.</Text> : <RowsTable rows={data.leadership} />}
          </Paper>
          <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
            {data.departments.filter((d) => !departmentId || d.departmentId === departmentId).map((d) => (
              <Paper key={d.unitDepartmentId} withBorder radius="md" p="md">
                <Group justify="space-between" mb="xs">
                  <Group gap={6}><Title order={5}>{d.name}</Title>{d.status !== 'active' && <Badge size="sm" color="gray">Kapalı</Badge>}</Group>
                  {canManage && d.status === 'active' && mode === 'current' && (
                    <Menu position="bottom-end" withinPortal>
                      <Menu.Target><ActionIcon variant="subtle" color="gray" aria-label={`${d.name} işlemleri`}><IconDots size={16} /></ActionIcon></Menu.Target>
                      <Menu.Dropdown>
                        <Menu.Item leftSection={<IconUserPlus size={14} />} onClick={() => assign.open({ unitDepartmentId: d.unitDepartmentId })}>Birimde görev ata</Menu.Item>
                        <Menu.Item leftSection={<IconUsersGroup size={14} />} onClick={() => deptMember.open({ unitDepartmentId: d.unitDepartmentId })}>Birime kişi bağla</Menu.Item>
                        <Menu.Item color="red" leftSection={<IconCalendarOff size={14} />} onClick={() => archive.open({ id: d.unitDepartmentId, name: d.name })}>Birimi kapat</Menu.Item>
                      </Menu.Dropdown>
                    </Menu>
                  )}
                </Group>
                {d.rows.length > 0 ? <RowsTable rows={d.rows} unitDepartmentId={d.unitDepartmentId} /> : <Text size="sm" c="dimmed">Görevli yok.</Text>}
                <Divider my="xs" label={`Ekip (${d.team.length})`} labelPosition="left" />
                <Group gap={6} wrap="wrap">
                  {d.team.length === 0 && <Text size="xs" c="dimmed">Birime bağlı kişi yok.</Text>}
                  {d.team.map((m) => (
                    <Badge key={m.id} variant={m.isPrimary ? 'light' : 'default'} size="lg" style={{ textTransform: 'none', fontWeight: 500 }}
                      rightSection={canManage && m.status === 'active' && mode === 'current' ? (
                        <Menu withinPortal><Menu.Target><ActionIcon size="xs" variant="transparent" aria-label="İşlemler"><IconDots size={12} /></ActionIcon></Menu.Target>
                          <Menu.Dropdown>
                            <Menu.Item onClick={() => deptMember.open({ replace: m })}>Birim değiştir</Menu.Item>
                            <Menu.Item onClick={() => edit.open({ kind: 'dept', record: m })}>Düzenle</Menu.Item>
                            <Menu.Item color="red" onClick={() => end.open({ kind: 'dept', record: m })}>Birimden ayır</Menu.Item>
                          </Menu.Dropdown></Menu>
                      ) : undefined}>
                      <Anchor component={Link} to={`/members/${m.memberId}`} size="sm" c="inherit">{m.memberName}</Anchor>
                    </Badge>
                  ))}
                </Group>
              </Paper>
            ))}
          </SimpleGrid>
          {mode !== 'current' && (
            <Paper withBorder radius="md" p="md">
              <Title order={5} mb="xs">Bu {mode === 'period' ? 'dönemdeki' : 'tarihteki'} mensuplar ({data.periodMemberships.length})</Title>
              <Group gap={6} wrap="wrap">{data.periodMemberships.map((m) => <Badge key={m.id} variant="default" style={{ textTransform: 'none', fontWeight: 500 }}>{m.memberName} · {m.rangeLabel}</Badge>)}
                {data.periodMemberships.length === 0 && <Text size="sm" c="dimmed">Kayıt yok.</Text>}</Group>
            </Paper>
          )}
        </>
      )}
      <AssignModal opened={assign.opened} onClose={assign.close} domain={domain} options={options} unitId={unit.id} unitDepartmentId={assign.value?.unitDepartmentId}
        titleId={assign.value?.titleId} historicalDefault={assign.value?.historical} periodId={mode === 'period' ? Number(period) || null : null} />
      <HandoverModal opened={handover.opened} onClose={handover.close} domain={domain} options={options} assignment={handover.value}
        heading={handover.value?.titleRole === 'head' ? 'Başkan Devri' : 'Görev Devri'} />
      <EndModal opened={end.opened} onClose={end.close} domain={domain} kind={end.value?.kind ?? 'assignment'} record={end.value?.record ?? null} />
      <EditDatesModal opened={edit.opened} onClose={edit.close} domain={domain} options={options} kind={edit.value?.kind ?? 'assignment'} record={edit.value?.record ?? null} />
      <DeptMemberModal opened={deptMember.opened} onClose={deptMember.close} domain={domain} options={options} unitId={unit.id}
        unitDepartmentId={deptMember.value?.unitDepartmentId} replace={deptMember.value?.replace} />
      <OpenDepartmentModal opened={openDept.opened} onClose={openDept.close} domain={domain} options={options} unitId={unit.id} />
      <ArchiveModal opened={archive.opened} onClose={archive.close} domain={domain} options={options} kind="opening" id={archive.value?.id ?? null} name={archive.value?.name ?? ''} />
    </Stack>
  );
}

// ================================================================== Teşkilattaki birimler (açılış / kapanış)
export function UnitDepartmentsPanel({ domain, unit, options }: { domain: OrgDomain; unit: OrgUnit; options?: OrgOptions }) {
  const svc = useOrganizationService(domain);
  const { data, isLoading } = useQuery({ queryKey: ['orgUnitDepartments', domain, unit.id, 'all'], queryFn: () => svc.unitDepartments(unit.id, true) });
  const canManage = !!options?.permissions.canManage && unit.inScope;
  const openDept = useModalState<boolean>();
  const archive = useModalState<{ id: number; name: string }>();
  return (
    <Stack gap="sm">
      <Group justify="space-between"><Text size="sm" c="dimmed">Birim tanımları ortaktır; burada bu teşkilatta açılan birimler listelenir.</Text>
        {canManage && <Button size="xs" leftSection={<IconPlus size={14} />} onClick={() => openDept.open(true)}>Birim Ekle</Button>}</Group>
      {isLoading ? <Skeleton h={120} /> : (
        <Table withTableBorder striped>
          <Table.Thead><Table.Tr><Table.Th>Birim</Table.Th><Table.Th>Durum</Table.Th><Table.Th>Açılış</Table.Th><Table.Th>Sorumlu</Table.Th><Table.Th ta="right">Ekip</Table.Th><Table.Th /></Table.Tr></Table.Thead>
          <Table.Tbody>
            {(data ?? []).length === 0 && <Table.Tr><Table.Td colSpan={6}><Text size="sm" c="dimmed">Bu teşkilatta açılmış birim yok.</Text></Table.Td></Table.Tr>}
            {(data ?? []).map((d) => (
              <Table.Tr key={d.id}>
                <Table.Td fw={500}>{d.departmentName}{d.departmentArchived && <Badge ml={6} size="xs" color="gray">tanım arşivde</Badge>}</Table.Td>
                <Table.Td><Badge size="sm" variant="light" color={d.status === 'active' ? 'green' : 'gray'}>{d.status === 'active' ? 'Açık' : 'Kapalı'}</Badge></Table.Td>
                <Table.Td>{formatPartial(d.openedOn)}</Table.Td>
                <Table.Td>{d.headNames.join(', ') || <Text span size="sm" c="dimmed">Boş</Text>}</Table.Td>
                <Table.Td ta="right">{d.activeMemberCount}</Table.Td>
                <Table.Td ta="right">{canManage && d.status === 'active' && <Button size="compact-xs" variant="subtle" color="red" onClick={() => archive.open({ id: d.id, name: d.departmentName })}>Kapat</Button>}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
      <OpenDepartmentModal opened={openDept.opened} onClose={openDept.close} domain={domain} options={options} unitId={unit.id} />
      <ArchiveModal opened={archive.opened} onClose={archive.close} domain={domain} options={options} kind="opening" id={archive.value?.id ?? null} name={archive.value?.name ?? ''} />
    </Stack>
  );
}

// ================================================================== Kişi listesi (Mensuplar / Üyeler ve Mensuplar)
const peopleColumns = (domain: OrgDomain): XlsColumn<PeopleRow>[] => [
  { header: 'Üye No', value: (r) => r.memberId, width: 9 },
  { header: 'Ad Soyad', value: (r) => r.fullName, width: 26 },
  { header: 'Telefon', value: (r) => r.phone, width: 16 },
  { header: 'E-posta', value: (r) => r.email, width: 26 },
  { header: 'İl', value: (r) => r.provinceName, width: 14 },
  { header: 'Resmî üyelik', value: (r) => r.officialStatus, width: 14 },
  ...(domain === 'university' ? [
    { header: 'Üniversite', value: (r: PeopleRow) => r.institutionName, width: 28 },
    { header: 'Fakülte', value: (r: PeopleRow) => r.faculty }, { header: 'Bölüm', value: (r: PeopleRow) => r.department },
    { header: 'Sınıf', value: (r: PeopleRow) => r.grade, width: 8 },
  ] : []),
  { header: domain === 'university' ? 'Teşkilat' : 'Temsilcilik', value: (r) => r.orgNames, width: 30 },
  { header: 'Ana birim', value: (r) => r.primaryDepartment }, { header: 'Birimler', value: (r) => r.departments },
  { header: 'Mevcut görev', value: (r) => r.currentTitles, width: 30 }, { header: 'Durum', value: (r) => r.membershipStatus, width: 14 },
  { header: 'Katılım', value: (r) => formatPartial(r.joinDate), width: 12 }, { header: 'Ayrılış', value: (r) => formatPartial(r.leftDate), width: 12 },
  ...(domain === 'university' ? [{ header: 'Mezuniyet yılı', value: (r: PeopleRow) => r.graduationYear, width: 10 }] : []),
  { header: 'Geçmiş dönem grubu', value: (r) => r.pastGroups, width: 24 }, { header: 'Geçmiş görevler', value: (r) => r.pastTitles, width: 34 },
];

export function PeopleTable({ domain, options, unit, filterTabs = false, showOrgFilters = false, addLabel }: {
  domain: OrgDomain; options?: OrgOptions; unit?: OrgUnit | null; filterTabs?: boolean; showOrgFilters?: boolean; addLabel?: string;
}) {
  const svc = useOrganizationService(domain);
  const perms = options?.permissions;
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState<string>('active');
  const [f, setF] = useState<Record<string, string | null>>({});
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<number[]>([]);
  const [exporting, setExporting] = useState(false);
  const add = useModalState<boolean>();
  const alumni = useModalState<boolean>();
  useEffect(() => { const t = setTimeout(() => setDebounced(search), 300); return () => clearTimeout(t); }, [search]);
  useEffect(() => { setPage(1); setSelected([]); }, [filter, debounced, status, f, unit?.id]);
  const effStatus = filterTabs ? (filter === 'past' || filter === 'all' ? 'all' : 'active') : status;
  const query = {
    orgUnitId: unit?.id, includeChildren: !!unit && unit.level !== 'branch' && !!f.children, filter: filterTabs ? filter : f.filter ?? undefined, search: debounced, status: effStatus,
    departmentId: f.departmentId, titleId: f.titleId, provinceId: f.provinceId, institutionId: f.institutionId, provinceOrgId: f.provinceOrgId,
    universityOrgId: f.universityOrgId, hq: f.hq === 'hq' ? true : undefined, joinedFrom: toPartialIso(f.joinedFrom), joinedTo: toPartialIso(f.joinedTo), page, pageSize: 25,
  };
  const { data, isLoading, error } = useQuery({ queryKey: ['orgPeople', domain, query], queryFn: () => svc.people(query), placeholderData: (p) => p });
  const counts = data?.counts ?? {};
  const set = (k: string) => (v: string | null) => setF((s) => ({ ...s, [k]: v }));
  const canManage = !!perms?.canManage && (!unit || unit.inScope);
  const doExport = async () => {
    setExporting(true);
    try {
      const all = await svc.people({ ...query, export: true, page: 1 });
      exportXlsx(all.items, peopleColumns(domain), unit ? `${unit.name}-kisiler` : domain === 'university' ? 'universite-mensuplar' : 'temsilcilik-kisiler');
    } catch (e) { toast.error(orgError(e)); } finally { setExporting(false); }
  };
  const provinceUnits = (options?.units ?? []).filter((u) => u.level === 'uni_province');
  const uniUnits = (options?.units ?? []).filter((u) => u.level === 'uni_university' && (!f.provinceOrgId || u.parentId === Number(f.provinceOrgId)));
  const items = data?.items ?? [];
  const allSel = items.length > 0 && items.every((r) => selected.includes(r.memberId));

  return (
    <Stack gap="sm">
      {filterTabs && (
        <SegmentedControl value={filter} onChange={setFilter} data={[
          { value: 'all', label: `Tümü${counts.all !== undefined ? ` (${counts.all})` : ''}` },
          { value: 'official', label: `Resmî Üyeler${counts.official !== undefined ? ` (${counts.official})` : ''}` },
          { value: 'active', label: `Mensuplar${counts.active !== undefined ? ` (${counts.active})` : ''}` },
          { value: 'past', label: `Geçmiş Mensuplar${counts.past !== undefined ? ` (${counts.past})` : ''}` },
        ]} />
      )}
      <Group gap="sm" align="flex-end" wrap="wrap">
        <TextInput label="Ara" placeholder="Ad soyad" w={200} value={search} onChange={(e) => setSearch(e.currentTarget.value)} />
        {!filterTabs && <Select label="Durum" w={150} data={[{ value: 'active', label: 'Aktif' }, { value: 'ended', label: 'Ayrılmış' }, { value: 'all', label: 'Tümü' }]} value={status} onChange={(v) => setStatus(v ?? 'active')} />}
        {!filterTabs && <Select label="Resmî üyelik" w={150} clearable data={[{ value: 'official', label: 'Resmî üyeler' }]} value={f.filter ?? null} onChange={set('filter')} placeholder="Tümü" />}
        {showOrgFilters && domain === 'university' && (
          <>
            <Select label="Genel Merkez" w={150} clearable data={[{ value: 'hq', label: 'Yalnız Genel Merkez' }]} value={f.hq ?? null} onChange={set('hq')} placeholder="Tümü" />
            <Select label="İl teşkilatı" w={200} clearable searchable data={provinceUnits.map((u) => ({ value: String(u.id), label: u.name }))} value={f.provinceOrgId ?? null} onChange={(v) => setF((s) => ({ ...s, provinceOrgId: v, universityOrgId: null }))} />
            <Select label="Üniversite teşkilatı" w={220} clearable searchable data={uniUnits.map((u) => ({ value: String(u.id), label: u.name }))} value={f.universityOrgId ?? null} onChange={set('universityOrgId')} />
            <Select label="Okuduğu üniversite" w={220} clearable searchable data={options?.institutions ?? []} value={f.institutionId ?? null} onChange={set('institutionId')} />
          </>
        )}
        {unit && unit.childCount > 0 && <Checkbox label="Bağlı teşkilatlar dahil" checked={!!f.children} onChange={(e) => set('children')(e.currentTarget.checked ? '1' : null)} />}
        <Select label="Birim" w={170} clearable data={(options?.departments ?? []).map((d) => ({ value: String(d.id), label: d.name }))} value={f.departmentId ?? null} onChange={set('departmentId')} />
        <Select label="Görev" w={200} clearable searchable data={(options?.titles ?? []).map((t) => ({ value: String(t.id), label: t.name }))} value={f.titleId ?? null} onChange={set('titleId')} />
        <Select label="İl" w={150} clearable searchable data={options?.provinces ?? []} value={f.provinceId ?? null} onChange={set('provinceId')} />
        <PartialDateInput label="Katılım (başlangıç)" w={140} description={undefined} value={f.joinedFrom ?? ''} onChange={(e) => set('joinedFrom')(e.currentTarget.value)} />
        <PartialDateInput label="Katılım (bitiş)" w={140} description={undefined} value={f.joinedTo ?? ''} onChange={(e) => set('joinedTo')(e.currentTarget.value)} />
        <Group gap="xs" ml="auto">
          {perms?.canExport && <Button variant="default" leftSection={<IconDownload size={16} />} loading={exporting} onClick={doExport}>Excel</Button>}
          {canManage && unit && selected.length > 0 && <Button variant="light" leftSection={<IconCertificate size={16} />} onClick={() => alumni.open(true)}>Geçmiş Dönem Grubuna Al ({selected.length})</Button>}
          {canManage && <Button leftSection={<IconUserPlus size={16} />} onClick={() => add.open(true)}>{addLabel ?? `${personWord(domain)} Ekle`}</Button>}
        </Group>
      </Group>
      {error && <Alert color="red">{orgError(error)}</Alert>}
      <ScrollArea>
        <Table striped highlightOnHover withTableBorder miw={900}>
          <Table.Thead>
            <Table.Tr>
              {canManage && unit && <Table.Th w={36}><Checkbox aria-label="Tümünü seç" checked={allSel} onChange={() => setSelected(allSel ? [] : items.map((r) => r.memberId))} /></Table.Th>}
              <Table.Th>Ad Soyad</Table.Th><Table.Th>Resmî üyelik</Table.Th>
              {domain === 'university' && <Table.Th>Üniversite / Bölüm</Table.Th>}
              {!unit && <Table.Th>{domain === 'university' ? 'Teşkilat' : 'Temsilcilik'}</Table.Th>}
              <Table.Th>Birim</Table.Th><Table.Th>Görev</Table.Th><Table.Th>Durum</Table.Th><Table.Th>Katılım</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {isLoading && <Table.Tr><Table.Td colSpan={9}><Skeleton h={24} /></Table.Td></Table.Tr>}
            {!isLoading && items.length === 0 && <Table.Tr><Table.Td colSpan={9}><Text size="sm" c="dimmed" ta="center" py="md">Filtreye uyan kişi yok.</Text></Table.Td></Table.Tr>}
            {items.map((r) => (
              <Table.Tr key={r.memberId}>
                {canManage && unit && <Table.Td><Checkbox aria-label={`${r.fullName} seç`} checked={selected.includes(r.memberId)} onChange={(e) => setSelected((s) => e.currentTarget.checked ? [...s, r.memberId] : s.filter((x) => x !== r.memberId))} /></Table.Td>}
                <Table.Td><PersonLink id={r.memberId} name={r.fullName} tab={domain === 'university' ? 'universite' : 'temsilcilik'} />
                  <Text size="xs" c="dimmed">{[r.provinceName, r.phone].filter(Boolean).join(' · ')}</Text></Table.Td>
                <Table.Td><OfficialBadge official={r.isOfficialMember} label={r.officialStatus} /></Table.Td>
                {domain === 'university' && <Table.Td><Text size="sm">{r.institutionName ?? '-'}</Text><Text size="xs" c="dimmed">{[r.department, r.grade ? `${r.grade}. sınıf` : null, r.isGraduated ? `Mezun ${r.graduationYear ?? ''}` : null].filter(Boolean).join(' · ')}</Text></Table.Td>}
                {!unit && <Table.Td><Text size="sm">{r.orgNames || '-'}</Text></Table.Td>}
                <Table.Td><Text size="sm">{r.primaryDepartment ?? r.departments ?? '-'}</Text></Table.Td>
                <Table.Td><Text size="sm">{r.currentTitles || '-'}</Text>{r.pastTitles && <Text size="xs" c="dimmed" lineClamp={1}>Geçmiş: {r.pastTitles}</Text>}</Table.Td>
                <Table.Td><Badge size="sm" variant="light" color={r.membershipStatus === 'Mensup' ? 'green' : r.membershipStatus === 'Görevli' ? 'blue' : 'gray'}>{r.membershipStatus}</Badge>
                  {r.inPastGroup && <Badge ml={4} size="sm" variant="outline" color="grape">Geçmiş dönem</Badge>}</Table.Td>
                <Table.Td><Text size="sm">{formatPartial(r.joinDate) || '-'}</Text>{r.leftDate && <Text size="xs" c="dimmed">Ayrılış {formatPartial(r.leftDate)}</Text>}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </ScrollArea>
      <Group justify="space-between"><Text size="sm" c="dimmed">{data?.total ?? 0} kişi</Text>
        {(data?.total ?? 0) > 25 && <Pagination size="sm" value={page} onChange={setPage} total={Math.ceil((data?.total ?? 0) / 25)} />}</Group>
      <LinkMemberModal opened={add.opened} onClose={add.close} domain={domain} options={options} unitId={unit?.id} title={addLabel} />
      {unit && <AlumniTransferModal opened={alumni.opened} onClose={() => { alumni.close(); setSelected([]); }} domain={domain} options={options} unitId={unit.id} memberIds={selected} />}
    </Stack>
  );
}

// ================================================================== Geçmiş Dönem Grubuna Al (tekli / toplu, önizlemeli)
export function AlumniTransferModal({ opened, onClose, domain, options, unitId, memberIds }: {
  opened: boolean; onClose: () => void; domain: OrgDomain; options?: OrgOptions; unitId?: number | null; memberIds: number[];
}) {
  const svc = useOrganizationService(domain);
  const invalidate = useOrgInvalidate();
  const [unit, setUnit] = useState<string | null>(null);
  const [period, setPeriod] = useState<string | null>(null);
  const [date, setDate] = useState(todayTr());
  const [note, setNote] = useState('');
  const [preview, setPreview] = useState<AlumniPreviewPerson[] | null>(null);
  const [close, setClose] = useState<{ ms: number[]; as: number[]; dm: number[] }>({ ms: [], as: [], dm: [] });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  useEffect(() => { if (opened) { setUnit(unitId ? String(unitId) : null); setPeriod(null); setPreview(null); setResult(null); setNote(''); setDate(todayTr()); } }, [opened]);
  const req = () => ({ orgUnitId: Number(unit), periodId: Number(period), memberIds, closeMembershipIds: close.ms, closeAssignmentIds: close.as, closeDepartmentMembershipIds: close.dm, endDate: toPartialIso(date), note });
  const loadPreview = async () => {
    setBusy(true);
    try {
      const p = await svc.alumniPreview(req());
      setPreview(p);
      // Varsayılan: yalnızca bu teşkilattaki açık kayıtlar kapatılmak üzere işaretlenir; diğer teşkilatlardakiler korunur.
      const u = Number(unit);
      setClose({
        ms: p.flatMap((x) => x.openMemberships.filter((m) => m.orgUnitId === u).map((m) => m.id)),
        as: p.flatMap((x) => x.openAssignments.filter((m) => m.orgUnitId === u).map((m) => m.id)),
        dm: p.flatMap((x) => x.openDepartmentMemberships.filter((m) => m.orgUnitId === u).map((m) => m.id)),
      });
    } catch (e) { toast.error(orgError(e)); } finally { setBusy(false); }
  };
  const submit = async () => {
    setBusy(true);
    try {
      const r = await svc.alumniTransfer(req());
      setResult(`${r.added} kişi gruba eklendi${r.alreadyInGroup ? `, ${r.alreadyInGroup} kişi zaten gruptaydı` : ''}. Kapatılan: ${r.closedMemberships} mensupluk, ${r.closedAssignments} görev, ${r.closedDepartmentMemberships} birim bağlılığı.`);
      toast.success('Geçmiş dönem grubuna alındı.'); invalidate();
    } catch (e) { toast.error(orgError(e)); } finally { setBusy(false); }
  };
  const toggle = (k: 'ms' | 'as' | 'dm', id: number) => setClose((c) => ({ ...c, [k]: c[k].includes(id) ? c[k].filter((x) => x !== id) : [...c[k], id] }));
  return (
    <Modal opened={opened} onClose={onClose} title={`Geçmiş Dönem Grubuna Al (${memberIds.length} kişi)`} size="xl">
      <Stack gap="sm">
        <Alert color="gray" p="xs" icon={<IconInfoCircle size={16} />}>Akademik mezuniyetten ayrı bir işlemdir. Resmî üyelik ve görev geçmişi değişmez; yalnızca aşağıda işaretlediğiniz açık kayıtlar kapatılır. Aynı kişi aynı dönem grubuna ikinci kez eklenmez.</Alert>
        <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="sm">
          {!unitId && <Select label="Teşkilat" required searchable data={groupedUnitOptions(options?.units ?? [])} value={unit} onChange={(v) => { setUnit(v); setPreview(null); }} />}
          <Select label="Dönem" required data={(options?.periods ?? []).map((p) => ({ value: String(p.id), label: `${p.name} (${p.rangeLabel})` }))} value={period} onChange={(v) => { setPeriod(v); setPreview(null); }} />
          <PartialDateInput label="Kapanış tarihi" value={date} onChange={(e) => setDate(e.currentTarget.value)} />
        </SimpleGrid>
        <TextInput label="Not" value={note} onChange={(e) => setNote(e.currentTarget.value)} />
        {preview && !result && (
          <ScrollArea.Autosize mah={360}>
            <Stack gap="xs">
              {preview.map((p) => (
                <Paper key={p.memberId} withBorder p="xs" radius="sm">
                  <Group justify="space-between"><Text fw={600} size="sm">{p.fullName}</Text>{p.alreadyInGroup && <Badge color="gray" size="sm">Zaten bu dönem grubunda</Badge>}</Group>
                  <Text size="xs" c="dimmed">Bu dönemdeki görevleri: {p.periodAssignments.map((a) => a.titleName).join(', ') || 'kayıt yok'}</Text>
                  {p.openMemberships.map((m) => <Checkbox key={`m${m.id}`} size="xs" mt={4} label={`Mensupluğu kapat: ${m.orgUnitName}`} checked={close.ms.includes(m.id)} onChange={() => toggle('ms', m.id)} />)}
                  {p.openAssignments.map((a) => <Checkbox key={`a${a.id}`} size="xs" mt={4} label={`Görevi bitir: ${a.titleName} · ${a.orgUnitName}`} checked={close.as.includes(a.id)} onChange={() => toggle('as', a.id)} />)}
                  {p.openDepartmentMemberships.map((d) => <Checkbox key={`d${d.id}`} size="xs" mt={4} label={`Birim bağlılığını kapat: ${d.departmentName} · ${d.orgUnitName}`} checked={close.dm.includes(d.id)} onChange={() => toggle('dm', d.id)} />)}
                </Paper>
              ))}
            </Stack>
          </ScrollArea.Autosize>
        )}
        {result && <Alert color="green">{result}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>{result ? 'Kapat' : 'Vazgeç'}</Button>
          {!result && !preview && <Button loading={busy} disabled={!unit || !period} onClick={loadPreview}>Önizle</Button>}
          {!result && preview && <Button loading={busy} onClick={submit}>Onayla ve Aktar</Button>}
        </Group>
      </Stack>
    </Modal>
  );
}

// ================================================================== İşlem geçmişi
export function AuditPanel({ domain, orgUnitId, memberId }: { domain: OrgDomain; orgUnitId?: number; memberId?: number }) {
  const svc = useOrganizationService(domain);
  const { data, isLoading, error } = useQuery({ queryKey: ['orgAudit', domain, orgUnitId, memberId], queryFn: () => svc.audit({ orgUnitId, memberId }) });
  if (error) return <Alert color="red">{orgError(error)}</Alert>;
  return (
    <ScrollArea>
      <Table striped withTableBorder miw={700}>
        <Table.Thead><Table.Tr><Table.Th>Tarih</Table.Th><Table.Th>İşlem</Table.Th><Table.Th>Kişi</Table.Th><Table.Th>Teşkilat</Table.Th><Table.Th>Açıklama</Table.Th><Table.Th>Kullanıcı</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>
          {isLoading && <Table.Tr><Table.Td colSpan={6}><Skeleton h={20} /></Table.Td></Table.Tr>}
          {(data ?? []).length === 0 && !isLoading && <Table.Tr><Table.Td colSpan={6}><Text size="sm" c="dimmed">Kayıt yok.</Text></Table.Td></Table.Tr>}
          {(data ?? []).map((r) => (
            <Table.Tr key={r.id}>
              <Table.Td><Text size="sm">{new Date(r.createdAt).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' })}</Text></Table.Td>
              <Table.Td><Badge size="sm" variant="light">{r.actionLabel}</Badge></Table.Td>
              <Table.Td>{r.memberName ?? '-'}</Table.Td><Table.Td>{r.orgUnitName ?? '-'}</Table.Td>
              <Table.Td><Text size="sm">{r.summary}</Text></Table.Td><Table.Td>{r.userName ?? '-'}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </ScrollArea>
  );
}

// ================================================================== Referanslar
function ReferencesPanel({ domain, memberId, memberName, received, given, canManage }: {
  domain: OrgDomain; memberId: number; memberName: string; received: Reference[]; given: Reference[]; canManage: boolean;
}) {
  const svc = useOrganizationService(domain);
  const invalidate = useOrgInvalidate();
  const add = useModalState<boolean>();
  const remove = async (r: Reference) => {
    try { await svc.removeReference(r.id); toast.success('Referans kaldırıldı.'); invalidate(); } catch (e) { toast.error(orgError(e)); }
  };
  return (
    <Paper withBorder p="md" radius="md">
      <Group justify="space-between" mb="xs"><Title order={5}>Referanslar</Title>
        {canManage && <Button size="xs" variant="light" leftSection={<IconPlus size={14} />} onClick={() => add.open(true)}>Referans Ekle</Button>}</Group>
      <Text size="xs" c="dimmed" fw={600} mb={4}>Referans verenler</Text>
      {received.length === 0 ? <Text size="sm" c="dimmed">Kayıt yok.</Text> : (
        <Table verticalSpacing={4}><Table.Tbody>{received.map((r) => (
          <Table.Tr key={r.id}>
            <Table.Td>{r.referrerMemberId ? <PersonLink id={r.referrerMemberId} name={r.referrerName} /> : <Text size="sm">{r.referrerName} <Badge size="xs" variant="outline">sistem dışı</Badge></Text>}
              {r.referrerContact && <Text size="xs" c="dimmed">{r.referrerContact}</Text>}</Table.Td>
            <Table.Td><Text size="sm">{formatPartial(r.referenceDate)}</Text></Table.Td>
            <Table.Td><Badge size="xs" variant="light" color="gray">{r.contextLabel}</Badge>{r.orgUnitName && <Text size="xs" c="dimmed">{r.orgUnitName}</Text>}</Table.Td>
            <Table.Td><Text size="sm">{r.description}</Text><Text size="xs" c="dimmed">Kaydeden: {r.createdByName ?? (r.source === 'legacy' ? 'eski kayıt' : '-')}</Text></Table.Td>
            <Table.Td w={40}>{canManage && r.source !== 'legacy' && <Tooltip label="Kaldır"><ActionIcon variant="subtle" color="red" onClick={() => remove(r)} aria-label="Kaldır"><IconTrash size={14} /></ActionIcon></Tooltip>}</Table.Td>
          </Table.Tr>))}</Table.Tbody></Table>
      )}
      <Text size="xs" c="dimmed" fw={600} mt="sm" mb={4}>Referans olduğu kişiler</Text>
      {given.length === 0 ? <Text size="sm" c="dimmed">Kayıt yok.</Text> : (
        <Group gap={6}>{given.map((r) => <Badge key={r.id} variant="default" style={{ textTransform: 'none', fontWeight: 500 }}>
          <Anchor component={Link} to={`/members/${r.memberId}`} size="sm" c="inherit">{r.memberName}</Anchor>{r.referenceDate ? ` · ${formatPartial(r.referenceDate)}` : ''}</Badge>)}</Group>
      )}
      <ReferenceModal opened={add.opened} onClose={add.close} domain={domain} memberId={memberId} memberName={memberName} />
    </Paper>
  );
}

// ================================================================== Üye Kartı sekmesi (Üniversite / Temsilcilikler)
export function PersonOrgTab({ domain, memberId, memberName }: { domain: OrgDomain; memberId: number; memberName: string }) {
  const svc = useOrganizationService(domain);
  const { data: options } = useQueryOptions(domain);
  const { data: p, isLoading, error } = useQuery({ queryKey: ['orgProfile', domain, memberId], queryFn: () => svc.profile(memberId) });
  const link = useModalState<boolean>();
  const assign = useModalState<{ historical?: boolean }>();
  const edu = useModalState<{ education?: Education | null; graduate?: boolean }>();
  const end = useModalState<{ kind: 'assignment' | 'dept' | 'membership'; record: any }>();
  const edit = useModalState<{ kind: 'assignment' | 'dept' | 'membership'; record: any }>();
  const handover = useModalState<Assignment>();
  const alumni = useModalState<{ unitId: number }>();
  const dept = useModalState<{ unitId: number; replace?: DeptMembership }>();
  if (error) return <Alert color="red" icon={<IconInfoCircle size={16} />}>{orgError(error)}</Alert>;
  if (isLoading || !p) return <Skeleton h={240} />;
  const perms = p.permissions;
  const units = options?.units ?? [];
  const canIn = (unitId: number) => perms.canManage && (perms.allUnits || perms.unitIds.includes(unitId));
  const activeMs = p.memberships.filter((m) => m.status === 'active');
  const pastMs = p.memberships.filter((m) => m.status !== 'active');
  const activeAs = p.assignments.filter((a) => a.status === 'active');
  const pastAs = p.assignments.filter((a) => a.status !== 'active');
  const isUni = domain === 'university';
  const linkLabel = isUni ? 'Üniversite Mensubu Olarak Bağla' : 'Temsilciliğe Bağla';

  const asgMenu = (a: Assignment) => canIn(a.orgUnitId) && (
    <Menu position="bottom-end" withinPortal>
      <Menu.Target><ActionIcon variant="subtle" color="gray" aria-label="İşlemler"><IconDots size={16} /></ActionIcon></Menu.Target>
      <Menu.Dropdown>
        {a.status === 'active' && <Menu.Item onClick={() => handover.open(a)}>{a.titleRole === 'head' ? 'Başkan Devri' : 'Görev Devri'}</Menu.Item>}
        <Menu.Item onClick={() => edit.open({ kind: 'assignment', record: a })}>Tarih / dönem düzenle</Menu.Item>
        {a.status === 'active' && <Menu.Item color="red" onClick={() => end.open({ kind: 'assignment', record: a })}>Görevi bitir</Menu.Item>}
      </Menu.Dropdown>
    </Menu>
  );

  return (
    <Stack gap="md">
      <Group justify="space-between" wrap="wrap">
        <Group gap="xs">
          <OfficialBadge official={p.person.isOfficialMember} label={`Resmî üyelik: ${p.person.officialStatus}`} />
          <Badge variant="light" color={activeMs.length ? 'green' : 'gray'}>{activeMs.length ? (isUni ? 'Aktif mensup' : 'Aktif mensup') : pastMs.length ? 'Geçmiş mensup' : 'Mensupluk yok'}</Badge>
          {isUni && p.isGraduated && <Badge variant="light" color="grape" leftSection={<IconSchool size={12} />}>Mezun</Badge>}
          {p.alumni.length > 0 && <Badge variant="outline" color="grape">Geçmiş dönem grubu</Badge>}
        </Group>
        {perms.canManage && (
          <Group gap="xs">
            <Button size="xs" leftSection={<IconUserPlus size={14} />} onClick={() => link.open(true)}>{linkLabel}</Button>
            <Button size="xs" variant="default" onClick={() => assign.open({})}>Görev Ata</Button>
            <Button size="xs" variant="default" onClick={() => assign.open({ historical: true })}>Geçmiş Görev Ekle</Button>
          </Group>
        )}
      </Group>
      <Text size="xs" c="dimmed">{isUni ? 'Üniversite mensupluğu' : 'Temsilcilik mensupluğu'} resmî dernek üyeliğinden ayrıdır; bağlama işlemi üyelik, aidat veya borç kaydı oluşturmaz.</Text>
      {p.hiddenCount > 0 && <Alert color="gray" p="xs" icon={<IconInfoCircle size={16} />}>Yetki kapsamınız dışındaki {p.hiddenCount} kayıt gösterilmiyor.</Alert>}

      {isUni && (
        <Paper withBorder p="md" radius="md">
          <Group justify="space-between" mb="xs"><Title order={5}>Eğitim Bilgileri</Title>
            {perms.canManage && p.personnelVisible && <Button size="xs" variant="light" leftSection={<IconPlus size={14} />} onClick={() => edu.open({})}>Eğitim Ekle</Button>}</Group>
          {!p.personnelVisible ? <Text size="sm" c="dimmed">Eğitim bilgilerini görme yetkiniz yok.</Text> : p.educations.length === 0 ? <Text size="sm" c="dimmed">Kayıt yok.</Text> : (
            <Table verticalSpacing={4}><Table.Tbody>{p.educations.map((e) => (
              <Table.Tr key={e.id}>
                <Table.Td><Text size="sm" fw={500}>{e.institutionName}</Text><Text size="xs" c="dimmed">{[e.provinceName, e.hasOrganization ? null : 'teşkilatı yok'].filter(Boolean).join(' · ')}</Text></Table.Td>
                <Table.Td><Text size="sm">{[e.faculty, e.department].filter(Boolean).join(' / ') || '-'}</Text></Table.Td>
                <Table.Td><Text size="sm">{e.status === 'studying' && e.grade ? `${e.grade}. sınıf` : ''}</Text></Table.Td>
                <Table.Td><Badge size="sm" variant="light" color={e.status === 'graduated' ? 'grape' : e.status === 'studying' ? 'green' : 'gray'}>{e.statusLabel}{e.graduationDate ? ` · ${formatPartial(e.graduationDate)}` : ''}</Badge></Table.Td>
                <Table.Td w={170} ta="right">{perms.canManage && (
                  <Group gap={4} justify="flex-end">
                    {e.status === 'studying' && <Button size="compact-xs" variant="light" color="grape" onClick={() => edu.open({ education: e, graduate: true })}>Mezun Et</Button>}
                    <Button size="compact-xs" variant="subtle" onClick={() => edu.open({ education: e })}>Düzenle</Button>
                  </Group>)}</Table.Td>
              </Table.Tr>))}</Table.Tbody></Table>
          )}
        </Paper>
      )}

      <Paper withBorder p="md" radius="md">
        <Title order={5} mb="xs">{isUni ? 'Teşkilat ve Birim Bağlılıkları' : 'Temsilcilik Bağlılıkları'}</Title>
        {p.memberships.length === 0 ? <Text size="sm" c="dimmed">Kayıt yok.</Text> : (
          <Table verticalSpacing={4}><Table.Tbody>{[...activeMs, ...pastMs].map((m) => {
            const dms = p.departmentMemberships.filter((d) => d.orgUnitId === m.orgUnitId && (m.status !== 'active' || d.status === 'active'));
            const u = units.find((x) => x.id === m.orgUnitId);
            return (
              <Table.Tr key={m.id}>
                <Table.Td><Anchor component={Link} to={u?.branchId ? `/branches/${u.branchId}` : `/university-units/${m.orgUnitId}`} size="sm" fw={500}>{m.orgUnitName}</Anchor>
                  <Text size="xs" c="dimmed">{m.levelLabel}</Text></Table.Td>
                <Table.Td><Text size="sm">{dms.map((d) => `${d.departmentName}${d.isPrimary ? ' (ana)' : ''}${d.status !== 'active' ? ` · ${d.rangeLabel}` : ''}`).join(', ') || '-'}</Text></Table.Td>
                <Table.Td><Text size="sm">{m.rangeLabel}</Text>{m.endReason && <Text size="xs" c="dimmed">{m.endReason}</Text>}</Table.Td>
                <Table.Td><StatusBadge status={m.status} /></Table.Td>
                <Table.Td w={40}>{canIn(m.orgUnitId) && (
                  <Menu position="bottom-end" withinPortal>
                    <Menu.Target><ActionIcon variant="subtle" color="gray" aria-label="İşlemler"><IconDots size={16} /></ActionIcon></Menu.Target>
                    <Menu.Dropdown>
                      {m.status === 'active' && <Menu.Item onClick={() => dept.open({ unitId: m.orgUnitId })}>Birime bağla</Menu.Item>}
                      {dms.filter((d) => d.status === 'active').map((d) => <Menu.Item key={d.id} onClick={() => dept.open({ unitId: m.orgUnitId, replace: d })}>Birim değiştir ({d.departmentName})</Menu.Item>)}
                      {dms.filter((d) => d.status === 'active').map((d) => <Menu.Item key={`e${d.id}`} color="red" onClick={() => end.open({ kind: 'dept', record: d })}>Birimden ayır ({d.departmentName})</Menu.Item>)}
                      <Menu.Item onClick={() => edit.open({ kind: 'membership', record: m })}>Tarih düzenle</Menu.Item>
                      <Menu.Item onClick={() => alumni.open({ unitId: m.orgUnitId })}>Geçmiş Dönem Grubuna Al</Menu.Item>
                      {m.status === 'active' && <Menu.Item color="red" onClick={() => end.open({ kind: 'membership', record: m })}>Mensupluğu bitir</Menu.Item>}
                    </Menu.Dropdown>
                  </Menu>)}</Table.Td>
              </Table.Tr>
            );
          })}</Table.Tbody></Table>
        )}
      </Paper>

      <SimpleGrid cols={{ base: 1, lg: 2 }} spacing="md">
        <Paper withBorder p="md" radius="md">
          <Title order={5} mb="xs">Mevcut Görev</Title>
          {activeAs.length === 0 ? <Text size="sm" c="dimmed">Aktif görev yok.</Text> : activeAs.map((a) => (
            <Group key={a.id} justify="space-between" wrap="nowrap" mb={4}>
              <div><Text size="sm" fw={500}>{a.titleName}</Text><Text size="xs" c="dimmed">{[a.orgUnitName, a.departmentName, a.periodName, `${formatPartial(a.startDate)} – devam`].filter(Boolean).join(' · ')}</Text></div>
              {asgMenu(a)}
            </Group>
          ))}
        </Paper>
        <Paper withBorder p="md" radius="md">
          <Title order={5} mb="xs">Görev Geçmişi</Title>
          {pastAs.length === 0 ? <Text size="sm" c="dimmed">Kayıt yok.</Text> : pastAs.map((a) => (
            <Group key={a.id} justify="space-between" wrap="nowrap" mb={4}>
              <div><Text size="sm">{a.label}</Text><Text size="xs" c="dimmed">{a.rangeLabel}{a.dateUncertain ? ' · tarih kesin değil' : ''}{a.previousMemberName ? ` · devralınan: ${a.previousMemberName}` : ''}</Text></div>
              {asgMenu(a)}
            </Group>
          ))}
        </Paper>
      </SimpleGrid>

      {(p.alumni.length > 0 || (isUni && p.isGraduated)) && (
        <Paper withBorder p="md" radius="md">
          <Title order={5} mb="xs">{isUni ? 'Mezuniyet ve Geçmiş Dönem' : 'Geçmiş Dönem'}</Title>
          {isUni && p.educations.filter((e) => e.status === 'graduated').map((e) => <Text key={e.id} size="sm">Mezun: {e.institutionName}{e.department ? ` · ${e.department}` : ''} ({formatPartial(e.graduationDate)})</Text>)}
          {p.alumni.map((x) => <Text key={x.id} size="sm">Geçmiş Dönem Grubu: {x.orgUnitName} · {x.periodName}{x.note ? ` · ${x.note}` : ''}</Text>)}
        </Paper>
      )}

      {p.referencesVisible && <ReferencesPanel domain={domain} memberId={memberId} memberName={memberName} received={p.referencesReceived} given={p.referencesGiven} canManage={perms.canReferences} />}

      <LinkMemberModal opened={link.opened} onClose={link.close} domain={domain} options={options} presetMember={{ id: memberId, name: memberName }} title={linkLabel} />
      <AssignModal opened={assign.opened} onClose={assign.close} domain={domain} options={options} presetMember={{ id: memberId, name: memberName }} historicalDefault={assign.value?.historical} />
      {isUni && <EducationModal opened={edu.opened} onClose={edu.close} options={options} memberId={memberId} education={edu.value?.education} graduate={edu.value?.graduate} />}
      <EndModal opened={end.opened} onClose={end.close} domain={domain} kind={end.value?.kind ?? 'assignment'} record={end.value?.record ?? null} />
      <EditDatesModal opened={edit.opened} onClose={edit.close} domain={domain} options={options} kind={edit.value?.kind ?? 'assignment'} record={edit.value?.record ?? null} />
      <HandoverModal opened={handover.opened} onClose={handover.close} domain={domain} options={options} assignment={handover.value} heading={handover.value?.titleRole === 'head' ? 'Başkan Devri' : 'Görev Devri'} />
      <DeptMemberModal opened={dept.opened} onClose={dept.close} domain={domain} options={options} unitId={dept.value?.unitId} presetMember={{ id: memberId, name: memberName }} replace={dept.value?.replace} />
      <AlumniTransferModal opened={alumni.opened} onClose={alumni.close} domain={domain} options={options} unitId={alumni.value?.unitId} memberIds={[memberId]} />
    </Stack>
  );
}

function useQueryOptions(domain: OrgDomain) {
  const svc = useOrganizationService(domain);
  return useQuery({ queryKey: ['orgOptions', domain], queryFn: () => svc.options(), staleTime: 60000 });
}

// ================================================================== Bağlı teşkilatlar
export function ChildUnitsPanel({ units, domain }: { units: OrgUnit[]; domain: OrgDomain }) {
  return (
    <Table striped withTableBorder>
      <Table.Thead><Table.Tr><Table.Th>Teşkilat</Table.Th><Table.Th>Düzey</Table.Th><Table.Th>Başkan</Table.Th><Table.Th ta="right">Mensup</Table.Th><Table.Th ta="right">Görevli</Table.Th><Table.Th ta="right">Bağlı</Table.Th></Table.Tr></Table.Thead>
      <Table.Tbody>
        {units.length === 0 && <Table.Tr><Table.Td colSpan={6}><Text size="sm" c="dimmed">Bağlı teşkilat yok.</Text></Table.Td></Table.Tr>}
        {units.map((u) => (
          <Table.Tr key={u.id}>
            <Table.Td><Anchor component={Link} to={u.branchId ? `/branches/${u.branchId}` : `/${domain === 'university' ? 'university-units' : 'branch-units'}/${u.id}`} fw={500} size="sm">{u.name}</Anchor>
              {!u.isActive && <Badge ml={6} size="xs" color="gray">pasif</Badge>}</Table.Td>
            <Table.Td><Badge size="sm" variant="light" color={levelColor[u.level]}>{u.levelLabel}</Badge></Table.Td>
            <Table.Td>{u.headName ?? <Text span size="sm" c="dimmed">Boş</Text>}</Table.Td>
            <Table.Td ta="right">{u.activeMemberCount}</Table.Td><Table.Td ta="right">{u.activeAssignmentCount}</Table.Td><Table.Td ta="right">{u.childCount}</Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}
