import { useEffect, useMemo, useState } from 'react';
import {
  Modal, Stack, Group, Button, Select, Checkbox, Textarea, Text, Alert, SimpleGrid, TextInput, Autocomplete, SegmentedControl, List, Divider, Badge,
} from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { IconInfoCircle, IconAlertTriangle } from '@tabler/icons-react';
import {
  useOrganizationService, orgError, orgErrorData, type OrgDomain, type OrgOptions, type PersonChoice, type PersonSummary, type Assignment,
  type Membership, type DeptMembership, type Education, type ClosePreview,
} from '~/services/organizationService';
import { toast } from '~/utils/toastMessages';
import { PersonPicker } from './PersonPicker';
import { UserPicker, type UserChoice } from './UserPicker';
import { PartialDateInput, toPartialIso, todayTr, formatPartial, titlesFor, groupedUnitOptions, useOrgInvalidate } from './orgCommon';

const choicePayload = (c: PersonChoice | null) => (c?.memberId ? { memberId: c.memberId } : c?.newPerson ? { newPerson: { ...c.newPerson, phone: c.newPerson.phone || undefined } } : {});

function useSubmit(onDone: () => void) {
  const invalidate = useOrgInvalidate();
  const [busy, setBusy] = useState(false);
  const [dups, setDups] = useState<PersonSummary[] | null>(null);
  const run = async (fn: () => Promise<any>, ok: string) => {
    setBusy(true);
    try { await fn(); toast.success(ok); setDups(null); invalidate(); onDone(); }
    catch (e) {
      const data = orgErrorData(e);
      if (data?.candidates) setDups(data.candidates);
      toast.error(orgError(e));
    } finally { setBusy(false); }
  };
  return { busy, run, dups, setDups };
}

function PeriodSelect({ options, value, onChange, label = 'Dönem' }: { options?: OrgOptions; value: string | null; onChange: (v: string | null) => void; label?: string }) {
  return <Select label={label} clearable placeholder="Seçilmedi" data={(options?.periods ?? []).map((p) => ({ value: String(p.id), label: `${p.name}${p.orgUnitName ? ` (${p.orgUnitName})` : ''}` }))} value={value} onChange={onChange} />;
}

function useUnitDepartments(domain: OrgDomain, unitId?: number | null) {
  const svc = useOrganizationService(domain);
  return useQuery({ queryKey: ['orgUnitDepartments', domain, unitId], queryFn: () => svc.unitDepartments(unitId!), enabled: !!unitId });
}

// ------------------------------------------------------------------ Mensup Ekle / Kişi Ekle
export function LinkMemberModal({ opened, onClose, domain, options, unitId, presetMember, title }: {
  opened: boolean; onClose: () => void; domain: OrgDomain; options?: OrgOptions; unitId?: number | null; presetMember?: { id: number; name: string } | null; title?: string;
}) {
  const svc = useOrganizationService(domain);
  const [person, setPerson] = useState<PersonChoice | null>(null);
  const [unit, setUnit] = useState<string | null>(null);
  const [start, setStart] = useState(todayTr());
  const [end, setEnd] = useState('');
  const [historical, setHistorical] = useState(false);
  const [period, setPeriod] = useState<string | null>(null);
  const [dept, setDept] = useState<string | null>(null);
  const [primary, setPrimary] = useState(true);
  const [edu, setEdu] = useState({ institution: '', faculty: '', department: '', grade: '', startDate: '' });
  const { busy, run, dups } = useSubmit(onClose);
  useEffect(() => {
    if (opened) { setPerson(presetMember ? { memberId: presetMember.id, label: presetMember.name } : null); setUnit(unitId ? String(unitId) : null); setStart(todayTr()); setEnd(''); setHistorical(false); setPeriod(null); setDept(null); setEdu({ institution: '', faculty: '', department: '', grade: '', startDate: '' }); }
  }, [opened]);
  const selectedUnit = Number(unit) || null;
  const { data: depts } = useUnitDepartments(domain, selectedUnit);
  const insts = options?.institutions ?? [];
  const submit = () => run(() => {
    const instMatch = insts.find((i) => i.label.toLocaleLowerCase('tr') === edu.institution.trim().toLocaleLowerCase('tr'));
    return svc.link({
      ...choicePayload(person), orgUnitId: selectedUnit, startDate: toPartialIso(start), endDate: historical ? toPartialIso(end) : undefined, historical,
      periodId: period ? Number(period) : undefined, orgUnitDepartmentId: !historical && dept ? Number(dept) : undefined, isPrimaryDepartment: primary,
      education: domain === 'university' && edu.institution.trim() ? {
        institutionId: instMatch ? Number(instMatch.value) : undefined, institutionName: instMatch ? undefined : edu.institution.trim(),
        faculty: edu.faculty, department: edu.department, grade: edu.grade, startDate: toPartialIso(edu.startDate), status: 'studying',
      } : undefined,
    });
  }, 'Mensup bağlandı.');
  return (
    <Modal opened={opened} onClose={onClose} title={title ?? (domain === 'university' ? 'Mensup Ekle' : 'Kişi Ekle')} size="lg">
      <Stack gap="sm">
        <PersonPicker domain={domain} value={person} onChange={setPerson} canCreate={!!options?.permissions.canManage} duplicates={dups} />
        {!unitId && <Select label="Teşkilat" required searchable data={groupedUnitOptions(options?.units ?? [], (u) => u.isActive)} value={unit} onChange={(v) => { setUnit(v); setDept(null); }} />}
        <Checkbox label="Geçmiş mensupluk kaydı (bitmiş ilişki)" checked={historical} onChange={(e) => setHistorical(e.currentTarget.checked)} />
        <SimpleGrid cols={{ base: 1, sm: historical ? 3 : 2 }} spacing="sm">
          <PartialDateInput label="Başlangıç" value={start} onChange={(e) => setStart(e.currentTarget.value)} />
          {historical && <PartialDateInput label="Bitiş" value={end} onChange={(e) => setEnd(e.currentTarget.value)} />}
          <PeriodSelect options={options} value={period} onChange={setPeriod} />
        </SimpleGrid>
        {!historical && selectedUnit && (
          <Group align="flex-end" grow>
            <Select label="Birim (isteğe bağlı)" clearable placeholder="Birime bağlanmadan" data={(depts ?? []).filter((d) => d.status === 'active').map((d) => ({ value: String(d.id), label: d.departmentName }))} value={dept} onChange={setDept} />
            {dept && <Checkbox label="Ana birim" checked={primary} onChange={(e) => setPrimary(e.currentTarget.checked)} mb={8} />}
          </Group>
        )}
        {domain === 'university' && (
          <>
            <Divider label="Eğitim (isteğe bağlı)" labelPosition="left" />
            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
              <Autocomplete label="Üniversite" placeholder="Listede yoksa adını yazın" data={insts.map((i) => i.label)} value={edu.institution} onChange={(v) => setEdu({ ...edu, institution: v })} />
              <TextInput label="Fakülte" value={edu.faculty} onChange={(e) => setEdu({ ...edu, faculty: e.currentTarget.value })} />
              <TextInput label="Bölüm" value={edu.department} onChange={(e) => setEdu({ ...edu, department: e.currentTarget.value })} />
              <TextInput label="Sınıf" value={edu.grade} onChange={(e) => setEdu({ ...edu, grade: e.currentTarget.value })} />
            </SimpleGrid>
          </>
        )}
        <Alert color="gray" icon={<IconInfoCircle size={16} />} p="xs">Mensupluk resmî dernek üyeliği, aidat veya borç oluşturmaz. Resmî üyelik Üye Yönetimi süreçleriyle yönetilir.</Alert>
        <Group justify="flex-end"><Button variant="default" onClick={onClose}>Vazgeç</Button><Button loading={busy} disabled={!person || !selectedUnit} onClick={submit}>Kaydet</Button></Group>
      </Stack>
    </Modal>
  );
}

// ------------------------------------------------------------------ Görev Ata
export function AssignModal({ opened, onClose, domain, options, unitId, unitDepartmentId, presetMember, titleId, historicalDefault, periodId, heading }: {
  opened: boolean; onClose: () => void; domain: OrgDomain; options?: OrgOptions; unitId?: number | null; unitDepartmentId?: number | null;
  presetMember?: { id: number; name: string } | null; titleId?: number | null; historicalDefault?: boolean; periodId?: number | null; heading?: string;
}) {
  const svc = useOrganizationService(domain);
  // Üniversite Birimi ve Temsilcilik: başkan / yardımcı / tüm unvanlarda kişi Kullanıcılar'dan seçilir (üye araması ve yeni kişi kaydı yok)
  const byUser = domain === 'university' || domain === 'branch';
  const [person, setPerson] = useState<PersonChoice | null>(null);
  const [user, setUser] = useState<UserChoice | null>(null);
  const [unit, setUnit] = useState<string | null>(null);
  const [dept, setDept] = useState<string | null>(null);
  const [title, setTitle] = useState<string | null>(null);
  const [period, setPeriod] = useState<string | null>(null);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [note, setNote] = useState('');
  const [historical, setHistorical] = useState(false);
  const { busy, run, dups } = useSubmit(onClose);
  useEffect(() => {
    if (opened) {
      setPerson(presetMember ? { memberId: presetMember.id, label: presetMember.name } : null); setUser(null); setUnit(unitId ? String(unitId) : null);
      setDept(unitDepartmentId ? String(unitDepartmentId) : null); setTitle(titleId ? String(titleId) : null); setPeriod(periodId ? String(periodId) : null);
      setHistorical(!!historicalDefault); setStart(historicalDefault ? '' : todayTr()); setEnd(''); setNote('');
    }
  }, [opened]);
  const selectedUnit = (options?.units ?? []).find((u) => u.id === Number(unit)) ?? null;
  const { data: depts } = useUnitDepartments(domain, selectedUnit?.id);
  const deptRow = (depts ?? []).find((d) => d.id === Number(dept));
  const titleOpts = titlesFor(options?.titles ?? [], selectedUnit, deptRow?.departmentId ?? null, historical);
  const t = (options?.titles ?? []).find((x) => x.id === Number(title));
  const submit = () => run(() => svc.assign({
    ...(byUser ? { userId: user?.userId } : choicePayload(person)), orgUnitId: selectedUnit?.id, orgUnitDepartmentId: dept ? Number(dept) : undefined, titleId: Number(title),
    periodId: period ? Number(period) : undefined, startDate: toPartialIso(start), endDate: toPartialIso(end), note, historical,
  }), historical ? 'Geçmiş görev kaydedildi.' : 'Görev atandı.');
  return (
    <Modal opened={opened} onClose={onClose} title={heading ?? (historical ? 'Geçmiş Görev Ekle' : 'Görev Ata')} size="lg">
      <Stack gap="sm">
        {byUser
          ? <UserPicker domain={domain} value={user} onChange={setUser} currentUnitName={selectedUnit?.displayName} />
          : <PersonPicker domain={domain} value={person} onChange={setPerson} canCreate={!!options?.permissions.canManage} duplicates={dups} />}
        {!unitId && <Select label="Teşkilat" required searchable data={groupedUnitOptions(options?.units ?? [])} value={unit} onChange={(v) => { setUnit(v); setDept(null); setTitle(null); }} />}
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
          <Select label="Bağlı birim" clearable placeholder={t?.scope === 'department' ? 'Birim seçin (zorunlu)' : 'Teşkilat geneli'} disabled={!selectedUnit}
            data={(depts ?? []).filter((d) => d.status === 'active' || historical).map((d) => ({ value: String(d.id), label: d.departmentName }))} value={dept} onChange={(v) => { setDept(v); setTitle(null); }} />
          <Select label="Görev unvanı" required searchable disabled={!selectedUnit} data={titleOpts.map((x) => ({ value: String(x.id), label: x.name + (x.capacity === 1 ? ' (tek kişilik)' : '') }))}
            value={title} onChange={setTitle} nothingFoundMessage="Bu düzeyde uygun unvan yok (Birimler > Görev Unvanları)" />
        </SimpleGrid>
        <Checkbox label="Geçmiş görev kaydı (güncel kadroyu değiştirmez; yalnızca dönem veya yıl biliniyorsa o kadarı girilir)" checked={historical}
          onChange={(e) => { setHistorical(e.currentTarget.checked); if (e.currentTarget.checked) setStart(''); else setStart(todayTr()); }} />
        <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="sm">
          <PeriodSelect options={options} value={period} onChange={setPeriod} />
          <PartialDateInput label="Başlangıç tarihi" requireDay={!historical} required={!historical} value={start} onChange={(e) => setStart(e.currentTarget.value)} />
          <PartialDateInput label="Bitiş tarihi (varsa)" requireDay={!historical} value={end} onChange={(e) => setEnd(e.currentTarget.value)} />
        </SimpleGrid>
        <Textarea label="Atama / görevlendirme açıklaması" autosize minRows={2} value={note} onChange={(e) => setNote(e.currentTarget.value)} />
        <Text size="xs" c="dimmed">Kişinin bu teşkilatla mensupluğu yoksa aynı işlemde açılır.</Text>
        <Group justify="flex-end"><Button variant="default" onClick={onClose}>Vazgeç</Button>
          <Button loading={busy} disabled={(byUser ? !user : !person) || !selectedUnit || !title} onClick={submit}>{historical ? 'Geçmiş Görevi Kaydet' : 'Görev Ata'}</Button></Group>
      </Stack>
    </Modal>
  );
}

// ------------------------------------------------------------------ Görev devri
export function HandoverModal({ opened, onClose, domain, options, assignment, heading }: { opened: boolean; onClose: () => void; domain: OrgDomain; options?: OrgOptions; assignment: Assignment | null; heading?: string }) {
  const svc = useOrganizationService(domain);
  const byUser = domain === 'university' || domain === 'branch';
  const [person, setPerson] = useState<PersonChoice | null>(null);
  const [user, setUser] = useState<UserChoice | null>(null);
  const [date, setDate] = useState(todayTr());
  const [period, setPeriod] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const { busy, run, dups } = useSubmit(onClose);
  useEffect(() => { if (opened) { setPerson(null); setUser(null); setDate(todayTr()); setPeriod(assignment?.periodId ? String(assignment.periodId) : null); setNote(''); } }, [opened]);
  if (!assignment) return null;
  return (
    <Modal opened={opened} onClose={onClose} title={heading ?? 'Görev Devri'} size="lg">
      <Stack gap="sm">
        <Alert color="blue" icon={<IconInfoCircle size={16} />} p="xs">
          <Text size="sm"><b>{assignment.titleName}</b> · {assignment.orgUnitName}{assignment.departmentName ? ` · ${assignment.departmentName}` : ''}</Text>
          <Text size="sm">Mevcut görevli: <b>{assignment.memberName}</b> ({assignment.rangeLabel}). Devir tarihinde görevi kapanır, yeni görevli aynı işlemde atanır.</Text>
        </Alert>
        {byUser
          ? <UserPicker domain={domain} value={user} onChange={setUser} label="Yeni görevli (kullanıcı)" excludeIds={assignment.userId ? [assignment.userId] : undefined} currentUnitName={assignment.orgUnitName} />
          : <PersonPicker domain={domain} value={person} onChange={setPerson} canCreate={!!options?.permissions.canManage} label="Yeni görevli" duplicates={dups} excludeIds={[assignment.memberId]} />}
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
          <PartialDateInput label="Devir tarihi" requireDay required value={date} onChange={(e) => setDate(e.currentTarget.value)} />
          <PeriodSelect options={options} value={period} onChange={setPeriod} label="Yeni görevin dönemi" />
        </SimpleGrid>
        <Textarea label="Açıklama" autosize minRows={2} value={note} onChange={(e) => setNote(e.currentTarget.value)} />
        <Group justify="flex-end"><Button variant="default" onClick={onClose}>Vazgeç</Button>
          <Button loading={busy} disabled={byUser ? !user : !person} onClick={() => run(() => svc.handover(assignment.id, { ...(byUser ? { newUserId: user?.userId } : person?.memberId ? { newMemberId: person.memberId } : { newPerson: person?.newPerson }), date: toPartialIso(date), periodId: period ? Number(period) : undefined, note }), 'Görev devredildi.')}>Devri Kaydet</Button></Group>
      </Stack>
    </Modal>
  );
}

// ------------------------------------------------------------------ Bitirme (mensupluk, görev, birim bağlılığı)
export function EndModal({ opened, onClose, domain, kind, record }: {
  opened: boolean; onClose: () => void; domain: OrgDomain; kind: 'membership' | 'assignment' | 'dept'; record: Membership | Assignment | DeptMembership | null;
}) {
  const svc = useOrganizationService(domain);
  const [date, setDate] = useState(todayTr());
  const [reason, setReason] = useState('');
  const [closeRelated, setCloseRelated] = useState(false);
  const { busy, run } = useSubmit(onClose);
  const { data: preview } = useQuery<ClosePreview>({ queryKey: ['orgClosePreview', domain, record?.id], queryFn: () => svc.closePreview(record!.id), enabled: opened && kind === 'membership' && !!record });
  useEffect(() => { if (opened) { setDate(todayTr()); setReason(''); setCloseRelated(false); } }, [opened]);
  if (!record) return null;
  const related = (preview?.assignments.length ?? 0) + (preview?.departmentMemberships.length ?? 0);
  const label = kind === 'membership' ? `${(record as Membership).orgUnitName} mensupluğu` : kind === 'assignment' ? `${(record as Assignment).titleName} görevi` : `${(record as DeptMembership).departmentName} birim bağlılığı`;
  const submit = () => run(() => kind === 'membership' ? svc.endMembership(record.id, { endDate: toPartialIso(date), reason, closeRelated })
    : kind === 'assignment' ? svc.endAssignment(record.id, { endDate: toPartialIso(date), reason }) : svc.endDeptMembership(record.id, { endDate: toPartialIso(date), reason }), 'Kayıt kapatıldı; geçmişte korunuyor.');
  return (
    <Modal opened={opened} onClose={onClose} title="Bitiş tarihiyle kapat">
      <Stack gap="sm">
        <Text size="sm"><b>{record.memberName}</b> · {label}</Text>
        <PartialDateInput label="Bitiş tarihi" value={date} onChange={(e) => setDate(e.currentTarget.value)} />
        <TextInput label="Açıklama / ayrılma nedeni" value={reason} onChange={(e) => setReason(e.currentTarget.value)} />
        {kind === 'membership' && related > 0 && (
          <Alert color="yellow" icon={<IconAlertTriangle size={16} />} title="Açık görev ve birim bağlılıkları">
            <List size="sm">
              {preview!.assignments.map((a) => <List.Item key={`a${a.id}`}>{a.titleName}{a.departmentName ? ` · ${a.departmentName}` : ''} ({a.rangeLabel})</List.Item>)}
              {preview!.departmentMemberships.map((d) => <List.Item key={`d${d.id}`}>{d.departmentName} ekibi ({d.rangeLabel})</List.Item>)}
            </List>
            <Checkbox mt="xs" label="Bu kayıtları da aynı tarihte kapat" checked={closeRelated} onChange={(e) => setCloseRelated(e.currentTarget.checked)} />
          </Alert>
        )}
        <Text size="xs" c="dimmed">Kayıt silinmez; geçmiş mensupluk ve görevler özlük kartında görünmeye devam eder.</Text>
        <Group justify="flex-end"><Button variant="default" onClick={onClose}>Vazgeç</Button>
          <Button color="red" loading={busy} disabled={kind === 'membership' && related > 0 && !closeRelated} onClick={submit}>Kapat</Button></Group>
      </Stack>
    </Modal>
  );
}

// ------------------------------------------------------------------ Tarih / dönem düzeltme
export function EditDatesModal({ opened, onClose, domain, options, kind, record }: {
  opened: boolean; onClose: () => void; domain: OrgDomain; options?: OrgOptions; kind: 'membership' | 'assignment' | 'dept'; record: any | null;
}) {
  const svc = useOrganizationService(domain);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [period, setPeriod] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [primary, setPrimary] = useState(false);
  const { busy, run } = useSubmit(onClose);
  useEffect(() => { if (opened && record) { setStart(formatPartial(record.startDate)); setEnd(formatPartial(record.endDate)); setPeriod(record.periodId ? String(record.periodId) : null); setNote(record.note ?? ''); setPrimary(!!record.isPrimary); } }, [opened, record]);
  if (!record) return null;
  const data = { startDate: toPartialIso(start), endDate: toPartialIso(end), periodId: period ? Number(period) : undefined, note, isPrimary: kind === 'dept' ? primary : undefined };
  return (
    <Modal opened={opened} onClose={onClose} title="Kaydı düzenle">
      <Stack gap="sm">
        <Text size="sm"><b>{record.memberName}</b> · {record.titleName ?? record.departmentName ?? record.orgUnitName}</Text>
        <SimpleGrid cols={2} spacing="sm">
          <PartialDateInput label="Başlangıç" value={start} onChange={(e) => setStart(e.currentTarget.value)} />
          <PartialDateInput label="Bitiş" disabled={record.status === 'active'} value={end} onChange={(e) => setEnd(e.currentTarget.value)} />
        </SimpleGrid>
        {kind !== 'dept' && <PeriodSelect options={options} value={period} onChange={setPeriod} />}
        {kind === 'dept' && record.status === 'active' && <Checkbox label="Ana birim" checked={primary} onChange={(e) => setPrimary(e.currentTarget.checked)} />}
        {kind !== 'dept' && <Textarea label="Açıklama" autosize value={note} onChange={(e) => setNote(e.currentTarget.value)} />}
        <Text size="xs" c="dimmed">Tarih değişikliği işlem geçmişine kaydedilir.</Text>
        <Group justify="flex-end"><Button variant="default" onClick={onClose}>Vazgeç</Button>
          <Button loading={busy} onClick={() => run(() => kind === 'membership' ? svc.updateMembership(record.id, data) : kind === 'assignment' ? svc.updateAssignment(record.id, data) : svc.updateDeptMembership(record.id, data), 'Kaydedildi.')}>Kaydet</Button></Group>
      </Stack>
    </Modal>
  );
}

// ------------------------------------------------------------------ Birime bağla / birim değiştir
export function DeptMemberModal({ opened, onClose, domain, options, unitId, unitDepartmentId, presetMember, replace }: {
  opened: boolean; onClose: () => void; domain: OrgDomain; options?: OrgOptions; unitId?: number | null; unitDepartmentId?: number | null;
  presetMember?: { id: number; name: string } | null; replace?: DeptMembership | null;
}) {
  const svc = useOrganizationService(domain);
  const [person, setPerson] = useState<PersonChoice | null>(null);
  const [unit, setUnit] = useState<string | null>(null);
  const [dept, setDept] = useState<string | null>(null);
  const [primary, setPrimary] = useState(false);
  const [start, setStart] = useState(todayTr());
  const { busy, run, dups } = useSubmit(onClose);
  useEffect(() => {
    if (opened) {
      const pm = replace ? { id: replace.memberId, name: replace.memberName } : presetMember;
      setPerson(pm ? { memberId: pm.id, label: pm.name } : null); setUnit(String(replace?.orgUnitId ?? unitId ?? '') || null);
      setDept(unitDepartmentId ? String(unitDepartmentId) : null); setPrimary(!!replace?.isPrimary); setStart(todayTr());
    }
  }, [opened]);
  const { data: depts } = useUnitDepartments(domain, Number(unit) || null);
  return (
    <Modal opened={opened} onClose={onClose} title={replace ? 'Birim değiştir' : 'Birime bağla'} size="lg">
      <Stack gap="sm">
        {replace && <Alert color="blue" p="xs" icon={<IconInfoCircle size={16} />}>{replace.memberName}: {replace.departmentName} bağlılığı seçilen tarihte kapanır, yeni birim bağlılığı açılır.</Alert>}
        {!replace && <PersonPicker domain={domain} value={person} onChange={setPerson} canCreate={!!options?.permissions.canManage} duplicates={dups} />}
        {!unitId && !replace && <Select label="Teşkilat" required searchable data={groupedUnitOptions(options?.units ?? [], (u) => u.isActive)} value={unit} onChange={(v) => { setUnit(v); setDept(null); }} />}
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
          <Select label={replace ? 'Yeni birim' : 'Birim'} required data={(depts ?? []).filter((d) => d.status === 'active' && d.id !== replace?.orgUnitDepartmentId).map((d) => ({ value: String(d.id), label: d.departmentName }))}
            value={dept} onChange={setDept} nothingFoundMessage="Bu teşkilatta açık birim yok" />
          <PartialDateInput label="Başlangıç" value={start} onChange={(e) => setStart(e.currentTarget.value)} />
        </SimpleGrid>
        <Checkbox label="Ana birim olarak işaretle" checked={primary} onChange={(e) => setPrimary(e.currentTarget.checked)} />
        <Text size="xs" c="dimmed">Birim bağlılığı görev ataması değildir; unvan gerekmez. Mensupluk yoksa aynı işlemde açılır.</Text>
        <Group justify="flex-end"><Button variant="default" onClick={onClose}>Vazgeç</Button>
          <Button loading={busy} disabled={!person || !dept} onClick={() => run(() => svc.addDeptMembership({
            ...choicePayload(person), orgUnitDepartmentId: Number(dept), isPrimary: primary, startDate: toPartialIso(start), replaceDepartmentMembershipId: replace?.id,
          }), replace ? 'Birim değiştirildi.' : 'Birime bağlandı.')}>Kaydet</Button></Group>
      </Stack>
    </Modal>
  );
}

// ------------------------------------------------------------------ Teşkilatta birim aç
export function OpenDepartmentModal({ opened, onClose, domain, options, unitId }: { opened: boolean; onClose: () => void; domain: OrgDomain; options?: OrgOptions; unitId: number }) {
  const svc = useOrganizationService(domain);
  const [dep, setDep] = useState<string | null>(null);
  const [openedOn, setOpenedOn] = useState(todayTr());
  const [note, setNote] = useState('');
  const { busy, run } = useSubmit(onClose);
  const { data: existing } = useUnitDepartments(domain, unitId);
  useEffect(() => { if (opened) { setDep(null); setOpenedOn(todayTr()); setNote(''); } }, [opened]);
  const openIds = new Set((existing ?? []).filter((d) => d.status === 'active').map((d) => d.departmentId));
  return (
    <Modal opened={opened} onClose={onClose} title="Birim Ekle">
      <Stack gap="sm">
        <Select label="Birim" required data={(options?.departments ?? []).filter((d) => !d.isArchived).map((d) => ({ value: String(d.id), label: d.name + (openIds.has(d.id) ? ' (açık)' : ''), disabled: openIds.has(d.id) }))}
          value={dep} onChange={setDep} description="Birim tanımları Birimler ekranından yönetilir. Aynı birim bir teşkilatta iki kez açılamaz." />
        <PartialDateInput label="Açılış tarihi" value={openedOn} onChange={(e) => setOpenedOn(e.currentTarget.value)} />
        <TextInput label="Not" value={note} onChange={(e) => setNote(e.currentTarget.value)} />
        <Group justify="flex-end"><Button variant="default" onClick={onClose}>Vazgeç</Button>
          <Button loading={busy} disabled={!dep} onClick={() => run(() => svc.openDepartment(unitId, { departmentId: Number(dep), openedOn: toPartialIso(openedOn), note }), 'Birim açıldı.')}>Birimi Aç</Button></Group>
      </Stack>
    </Modal>
  );
}

// ------------------------------------------------------------------ Birim arşivleme (tanım veya teşkilattaki birim)
export function ArchiveModal({ opened, onClose, domain, options, kind, id, name, unitDepartments }: {
  opened: boolean; onClose: () => void; domain: OrgDomain; options?: OrgOptions; kind: 'definition' | 'opening'; id: number | null; name: string; unitDepartments?: { departmentId: number }[];
}) {
  const svc = useOrganizationService(domain);
  const [mode, setMode] = useState('close');
  const [target, setTarget] = useState<string | null>(null);
  const [date, setDate] = useState(todayTr());
  const { busy, run } = useSubmit(onClose);
  const { data: preview, isFetching } = useQuery<ClosePreview>({
    queryKey: ['orgArchivePreview', domain, kind, id], enabled: opened && !!id,
    queryFn: () => kind === 'definition' ? svc.archiveDepartment(id!, { confirm: false }) : svc.archiveUnitDepartment(id!, { confirm: false }),
  });
  useEffect(() => { if (opened) { setMode('close'); setTarget(null); setDate(todayTr()); } }, [opened]);
  const openCount = (preview?.assignments.length ?? 0) + (preview?.departmentMemberships.length ?? 0);
  return (
    <Modal opened={opened} onClose={onClose} title={kind === 'definition' ? `${name} birimini arşivle` : `${name} birimini kapat`} size="lg">
      <Stack gap="sm">
        <Text size="sm">Geçmiş bağlılıklar ve görevler korunur; birim yeni atamalara kapanır.</Text>
        {isFetching ? <Text size="sm" c="dimmed">Açık kayıtlar kontrol ediliyor…</Text> : openCount === 0 ? <Alert color="green" p="xs">Açık bağlılık veya görev yok.</Alert> : (
          <Alert color="yellow" icon={<IconAlertTriangle size={16} />} title={`${openCount} açık kayıt`}>
            <List size="sm">
              {preview!.assignments.map((a) => <List.Item key={`a${a.id}`}>{a.memberName} · {a.titleName} · {a.orgUnitName}</List.Item>)}
              {preview!.departmentMemberships.map((d) => <List.Item key={`d${d.id}`}>{d.memberName} · ekip · {d.orgUnitName}</List.Item>)}
            </List>
          </Alert>
        )}
        {openCount > 0 && (
          <>
            <SegmentedControl value={mode} onChange={setMode} data={[{ value: 'close', label: 'Tarihle kapat' }, { value: 'transfer', label: 'Başka birime aktar' }]} />
            {mode === 'transfer' && <Select label="Aktarılacak birim" required data={(options?.departments ?? []).filter((d) => !d.isArchived && d.name !== name).map((d) => ({ value: String(d.id), label: d.name }))} value={target} onChange={setTarget}
              description="Ekip üyeleri ve birime özgü olmayan unvanlar yeni birime aktarılır; birime özgü unvanlar kapanır." />}
          </>
        )}
        <PartialDateInput label="Kapanış tarihi" value={date} onChange={(e) => setDate(e.currentTarget.value)} />
        <Group justify="flex-end"><Button variant="default" onClick={onClose}>Vazgeç</Button>
          <Button color="red" loading={busy} disabled={mode === 'transfer' && !target} onClick={() => run(() => {
            const data = { mode, targetDepartmentId: target ? Number(target) : undefined, endDate: toPartialIso(date), confirm: true };
            return kind === 'definition' ? svc.archiveDepartment(id!, data) : svc.archiveUnitDepartment(id!, data);
          }, kind === 'definition' ? 'Birim arşivlendi.' : 'Birim kapatıldı.')}>Onayla</Button></Group>
      </Stack>
    </Modal>
  );
}

// ------------------------------------------------------------------ Eğitim
export function EducationModal({ opened, onClose, options, memberId, education, graduate }: {
  opened: boolean; onClose: () => void; options?: OrgOptions; memberId: number; education?: Education | null; graduate?: boolean;
}) {
  const svc = useOrganizationService('university');
  const [f, setF] = useState({ institution: '', faculty: '', department: '', grade: '', startDate: '', status: 'studying', graduationDate: '', note: '' });
  const { busy, run } = useSubmit(onClose);
  useEffect(() => {
    if (opened) setF({
      institution: education?.institutionName ?? '', faculty: education?.faculty ?? '', department: education?.department ?? '', grade: education?.grade ?? '',
      startDate: formatPartial(education?.startDate), status: graduate ? 'graduated' : education?.status ?? 'studying', graduationDate: formatPartial(education?.graduationDate), note: education?.note ?? '',
    });
  }, [opened]);
  const insts = options?.institutions ?? [];
  const submit = () => run(() => {
    if (graduate && education) return svc.graduate(memberId, education.id, toPartialIso(f.graduationDate) ?? '');
    const m = insts.find((i) => i.label.toLocaleLowerCase('tr') === f.institution.trim().toLocaleLowerCase('tr'));
    return svc.saveEducation(memberId, {
      institutionId: m ? Number(m.value) : undefined, institutionName: m ? undefined : f.institution.trim(), faculty: f.faculty, department: f.department, grade: f.grade,
      startDate: toPartialIso(f.startDate), status: f.status, graduationDate: toPartialIso(f.graduationDate), note: f.note,
    }, education?.id);
  }, graduate ? 'Mezuniyet kaydedildi.' : 'Eğitim kaydedildi.');
  return (
    <Modal opened={opened} onClose={onClose} title={graduate ? 'Mezuniyet Kaydet' : education ? 'Eğitim bilgisini düzenle' : 'Eğitim ekle'} size="lg">
      <Stack gap="sm">
        {graduate ? (
          <>
            <Text size="sm">{education?.institutionName}{education?.department ? ` · ${education.department}` : ''}</Text>
            <Alert color="gray" p="xs" icon={<IconInfoCircle size={16} />}>Yalnızca akademik mezuniyet işlenir. Geçmiş Dönem Grubu, mensupluk, görevler ve resmî üyelik değişmez.</Alert>
          </>
        ) : (
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
            <Autocomplete label="Üniversite" required description="Teşkilatı kurulmamış üniversite de yazılabilir" data={insts.map((i) => i.label)} value={f.institution} onChange={(v) => setF({ ...f, institution: v })} />
            <TextInput label="Fakülte" value={f.faculty} onChange={(e) => setF({ ...f, faculty: e.currentTarget.value })} />
            <TextInput label="Bölüm" value={f.department} onChange={(e) => setF({ ...f, department: e.currentTarget.value })} />
            <TextInput label="Sınıf" value={f.grade} onChange={(e) => setF({ ...f, grade: e.currentTarget.value })} />
            <PartialDateInput label="Başlangıç" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.currentTarget.value })} />
            <Select label="Durum" data={[{ value: 'studying', label: 'Öğrenci' }, { value: 'graduated', label: 'Mezun' }, { value: 'left', label: 'Ayrıldı' }]} value={f.status} onChange={(v) => setF({ ...f, status: v ?? 'studying' })} />
          </SimpleGrid>
        )}
        {(graduate || f.status === 'graduated') && <PartialDateInput label="Mezuniyet tarihi" required value={f.graduationDate} onChange={(e) => setF({ ...f, graduationDate: e.currentTarget.value })} />}
        <Group justify="flex-end"><Button variant="default" onClick={onClose}>Vazgeç</Button><Button loading={busy} onClick={submit}>Kaydet</Button></Group>
      </Stack>
    </Modal>
  );
}

// ------------------------------------------------------------------ Referans ekle
export function ReferenceModal({ opened, onClose, domain, memberId, memberName }: { opened: boolean; onClose: () => void; domain: OrgDomain; memberId: number; memberName: string }) {
  const svc = useOrganizationService(domain);
  const [mode, setMode] = useState('member');
  const [person, setPerson] = useState<PersonChoice | null>(null);
  const [ext, setExt] = useState({ name: '', phone: '', email: '' });
  const [date, setDate] = useState(todayTr());
  const [desc, setDesc] = useState('');
  const { busy, run } = useSubmit(onClose);
  useEffect(() => { if (opened) { setMode('member'); setPerson(null); setExt({ name: '', phone: '', email: '' }); setDate(todayTr()); setDesc(''); } }, [opened]);
  return (
    <Modal opened={opened} onClose={onClose} title={`Referans ekle · ${memberName}`} size="lg">
      <Stack gap="sm">
        <SegmentedControl value={mode} onChange={setMode} data={[{ value: 'member', label: 'Kayıtlı kişi' }, { value: 'external', label: 'Sistem dışı kişi' }]} />
        {mode === 'member' ? <PersonPicker domain={domain} value={person} onChange={setPerson} canCreate={false} label="Referans veren" excludeIds={[memberId]} /> : (
          <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="sm">
            <TextInput label="Ad Soyad" required value={ext.name} onChange={(e) => setExt({ ...ext, name: e.currentTarget.value })} />
            <TextInput label="Telefon" value={ext.phone} onChange={(e) => setExt({ ...ext, phone: e.currentTarget.value })} />
            <TextInput label="E-posta" value={ext.email} onChange={(e) => setExt({ ...ext, email: e.currentTarget.value })} />
          </SimpleGrid>
        )}
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
          <PartialDateInput label="Referans tarihi" value={date} onChange={(e) => setDate(e.currentTarget.value)} />
          <TextInput label="Açıklama" value={desc} onChange={(e) => setDesc(e.currentTarget.value)} />
        </SimpleGrid>
        <Badge variant="light" color="gray">Kaydı oluşturan kullanıcı otomatik tutulur</Badge>
        <Group justify="flex-end"><Button variant="default" onClick={onClose}>Vazgeç</Button>
          <Button loading={busy} disabled={mode === 'member' ? !person?.memberId : ext.name.trim().length < 3} onClick={() => run(() => svc.addReference({
            memberId, context: domain, referenceDate: toPartialIso(date), description: desc,
            ...(mode === 'member' ? { referrerMemberId: person?.memberId } : { referrerName: ext.name, referrerPhone: ext.phone, referrerEmail: ext.email }),
          }), 'Referans eklendi.')}>Kaydet</Button></Group>
      </Stack>
    </Modal>
  );
}

export function useModalState<T>() {
  const [state, setState] = useState<T | null>(null);
  return useMemo(() => ({ value: state, open: (v: T) => setState(v), close: () => setState(null), opened: state !== null }), [state]);
}
