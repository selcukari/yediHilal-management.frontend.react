import { createApi } from './api';
import { useAuthStore } from '~/authContext';

/**
 * Teşkilat altyapısı (backend: OrganizationController). Üniversite Birimi = 'university', Temsilcilikler = 'branch'.
 * Kişi kimliği Üye Yönetimi'ndeki üye kaydıdır (memberId). Yetki ve teşkilat kapsamı sunucuda uygulanır.
 */
export type OrgDomain = 'university' | 'branch';

export interface OrgPermissions {
  domain: OrgDomain; canView: boolean; canManage: boolean; canPersonnel: boolean; canReferences: boolean; canExport: boolean;
  canAdmin: boolean; canFinance: boolean; canMemberCard: boolean; allUnits: boolean; unitIds: number[];
}
export interface OrgOption { value: string; label: string; group?: string | null; isActive?: boolean }
export interface OrgUnit {
  id: number; domain: OrgDomain; level: string; levelLabel: string; name: string; displayName: string; parentId?: number | null; parentName?: string | null;
  provinceId?: number | null; provinceName?: string | null; universityBranchId?: number | null; branchId?: number | null; institutionId?: number | null;
  institutionName?: string | null; description?: string | null; sortOrder: number; isActive: boolean; childCount: number; activeMemberCount: number;
  activeAssignmentCount: number; headName?: string | null; headMemberId?: number | null; inScope: boolean;
}
export interface Department { id: number; domain: OrgDomain; name: string; description?: string | null; sortOrder: number; isArchived: boolean; openCount: number; activeMemberCount: number; activeAssignmentCount: number }
export interface UnitDepartment { id: number; orgUnitId: number; orgUnitName: string; departmentId: number; departmentName: string; status: string; openedOn?: string | null; note?: string | null; sortOrder: number; activeMemberCount: number; headNames: string[]; departmentArchived: boolean }
export interface Title { id: number; domain: OrgDomain; name: string; levels: string[]; scope: 'org' | 'department' | 'any'; departmentId?: number | null; departmentName?: string | null; role: 'head' | 'deputy' | 'member'; capacity?: number | null; sortOrder: number; isActive: boolean; activeCount: number }
export interface Period { id: number; domain: OrgDomain; name: string; startDate?: string | null; endDate?: string | null; orgUnitId?: number | null; orgUnitName?: string | null; isActive: boolean; rangeLabel: string }
export interface Assignment {
  id: number; domain: OrgDomain; memberId: number; memberName: string; userId?: number | null; orgUnitId: number; orgUnitName: string; orgLevel: string; levelLabel: string;
  orgUnitDepartmentId?: number | null; departmentName?: string | null; titleId: number; titleName: string; titleRole: string; titleCapacity?: number | null;
  periodId?: number | null; periodName?: string | null; status: 'active' | 'ended'; startDate?: string | null; endDate?: string | null; rangeLabel: string;
  note?: string | null; previousAssignmentId?: number | null; previousMemberName?: string | null; source?: string | null; label: string; dateUncertain: boolean;
}
export interface Membership {
  id: number; domain: OrgDomain; memberId: number; memberName: string; orgUnitId: number; orgUnitName: string; orgLevel: string; levelLabel: string;
  status: 'active' | 'ended'; startDate?: string | null; endDate?: string | null; rangeLabel: string; periodId?: number | null; periodName?: string | null;
  note?: string | null; endReason?: string | null; source?: string | null;
}
export interface DeptMembership {
  id: number; domain: OrgDomain; memberId: number; memberName: string; orgUnitDepartmentId: number; departmentId: number; departmentName: string;
  orgUnitId: number; orgUnitName: string; isPrimary: boolean; status: 'active' | 'ended'; startDate?: string | null; endDate?: string | null; rangeLabel: string; note?: string | null;
}
export interface Education {
  id: number; memberId: number; institutionId: number; institutionName: string; provinceId?: number | null; provinceName?: string | null; faculty?: string | null;
  department?: string | null; grade?: string | null; startDate?: string | null; status: 'studying' | 'graduated' | 'left'; statusLabel: string;
  graduationDate?: string | null; note?: string | null; hasOrganization: boolean;
}
export interface AlumniEntry { id: number; memberId: number; orgUnitId: number; orgUnitName: string; periodId: number; periodName: string; note?: string | null; createdAt: string }
export interface Reference {
  id: number; memberId: number; memberName: string; referrerMemberId?: number | null; referrerName: string; referrerContact?: string | null;
  referenceDate?: string | null; description?: string | null; context: string; contextLabel: string; orgUnitName?: string | null; createdByName?: string | null;
  createdAt: string; source?: string | null; otherVisible: boolean;
}
/** Üniversite Birimi görev ataması: Kullanıcılar (users) arama sonucu. */
export interface AssignableUser {
  id: number; fullName: string; email?: string | null; phone?: string | null; provinceName?: string | null; contactMasked: boolean;
  /** Başka üniversite teşkilatındaki etkin görevleri (yeni atamada sona erer). */
  activeAssignments: string[];
}
export interface PersonSummary {
  id: number; fullName: string; phone?: string | null; email?: string | null; provinceName?: string | null; birthYear?: string | null; isActive: boolean;
  isOfficialMember: boolean; officialStatus: string; typeNames?: string | null; relations?: string | null; contactMasked: boolean; canOpenCard: boolean;
}
export interface PersonProfile {
  person: PersonSummary; domain: OrgDomain; permissions: OrgPermissions; personnelVisible: boolean; educations: Education[]; memberships: Membership[];
  departmentMemberships: DeptMembership[]; assignments: Assignment[]; alumni: AlumniEntry[]; referencesReceived: Reference[]; referencesGiven: Reference[];
  referencesVisible: boolean; hiddenCount: number; isGraduated: boolean;
}
export interface CadreRow { titleId: number; titleName: string; role: string; assignment?: Assignment | null; vacant: boolean }
export interface CadreDepartment { unitDepartmentId: number; departmentId: number; name: string; status: string; rows: CadreRow[]; team: DeptMembership[] }
export interface Cadre {
  unit: OrgUnit; mode: 'current' | 'period' | 'date'; periodId?: number | null; periodName?: string | null; date?: string | null;
  leadership: CadreRow[]; departments: CadreDepartment[]; periodAssignments: Assignment[]; periodMemberships: Membership[]; children: OrgUnit[];
}
export interface PeopleRow {
  memberId: number; fullName: string; phone?: string | null; email?: string | null; provinceId?: number | null; provinceName?: string | null;
  isOfficialMember: boolean; officialStatus: string; institutionName?: string | null; institutionProvince?: string | null; faculty?: string | null;
  department?: string | null; grade?: string | null; orgNames: string; primaryDepartment?: string | null; departments: string; currentTitles: string;
  membershipStatus: string; joinDate?: string | null; leftDate?: string | null; isGraduated: boolean; graduationYear?: string | null;
  inPastGroup: boolean; pastGroups: string; pastTitles: string;
}
export interface Paged<T> { items: T[]; total: number; page: number; pageSize: number; counts: Record<string, number> }
export interface OrgOptions {
  permissions: OrgPermissions; units: OrgUnit[]; departments: Department[]; titles: Title[]; periods: Period[];
  institutions: OrgOption[]; provinces: OrgOption[]; hqUnitId?: number | null;
}
export interface AuditRow { id: number; action: string; actionLabel: string; entityType: string; entityId?: number | null; orgUnitName?: string | null; memberName?: string | null; summary?: string | null; userName?: string | null; createdAt: string }
export interface IdentityReview {
  id: number; domain: OrgDomain; sourceType: string; sourceTypeLabel: string; orgUnitId: number; orgUnitName: string; sourceName?: string | null;
  sourcePhone?: string | null; sourceEmail?: string | null; sourceTitle?: string | null; sourceRange?: string | null; sourceActive: boolean;
  status: 'pending' | 'linked' | 'ignored'; matchRule?: string | null; resolvedMemberId?: number | null; resolvedMemberName?: string | null;
  candidates: PersonSummary[]; createdAt: string;
}
export interface MigrationResult { unitsCreated: number; headsLinked: number; officersLinked: number; pendingReviews: number; alreadyProcessed: number; ignored: number; notes: string[] }
export interface Scope { id: number; userId: number; userName: string; domain: OrgDomain; orgUnitId?: number | null; orgUnitName?: string | null; provinceId?: number | null; provinceName?: string | null }
export interface ClosePreview { memberships: Membership[]; departmentMemberships: DeptMembership[]; assignments: Assignment[] }
export interface UnitSummary { orgUnitId: number; branchId?: number | null; universityBranchId?: number | null; presidentName?: string | null; presidentPhone?: string | null; presidentMemberId?: number | null; presidentSince?: string | null; activeMemberCount: number; officerCount: number }
export interface BranchOverview {
  branchId: number; orgUnitId: number; branchName: string; provinceName?: string | null; districtName?: string | null; address?: string | null; phone?: string | null;
  email?: string | null; socialMedias?: string | null; openingDate?: string | null; isRent: boolean; rentalPrice?: number | null; leaseAgreementDate?: string | null;
  isActive: boolean; createDate?: string | null; fileUrls?: string | null; parentLabel: string; president?: Assignment | null; legacyHeadName?: string | null;
  legacyHeadPhone?: string | null; legacyHeadUserId?: number | null; legacyHeadPending: boolean; officialMemberCount: number; activeMemberCount: number;
  officerCount: number; pastMemberCount: number;
}
export interface AlumniPreviewPerson { memberId: number; fullName: string; alreadyInGroup: boolean; periodAssignments: Assignment[]; openMemberships: Membership[]; openDepartmentMemberships: DeptMembership[]; openAssignments: Assignment[] }

export interface NewPerson { fullName: string; countryCode?: string; phone?: string; email?: string; provinceId?: number | null; dateOfBirth?: string; identificationNumber?: string; confirmNoDuplicate?: boolean }
/** Kişi seçimi: mevcut ortak kayıt veya aynı akışta oluşturulacak yeni kişi. */
export interface PersonChoice { memberId?: number; newPerson?: NewPerson; label: string }

/** Mantine Select, "group" anahtarı taşıyan öğeyi grup sanır: seçenekler yalnız value/label ile verilir. */
const plain = (list?: OrgOption[] | null): OrgOption[] => (list ?? []).map((o) => ({ value: o.value, label: o.label, isActive: o.isActive }));
const clean = (params: Record<string, any>) => Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''));

export function useOrganizationService(domain: OrgDomain) {
  const { getCurrentToken, logout } = useAuthStore();
  const api = createApi(getCurrentToken() ?? undefined, logout);
  const b = `/Organization/${domain}`;
  const d = async <T,>(p: Promise<any>) => (await p).data.data as T;
  return {
    domain,
    options: async () => { const o = await d<OrgOptions>(api.get(`${b}/options`)); return { ...o, institutions: plain(o.institutions), provinces: plain(o.provinces) }; },
    summaries: () => d<UnitSummary[]>(api.get(`${b}/summaries`)),
    units: () => d<OrgUnit[]>(api.get(`${b}/units`)),
    unit: (id: number) => d<OrgUnit>(api.get(`${b}/units/${id}`)),
    saveUnit: (data: any, id?: number) => d<OrgUnit>(id ? api.put(`${b}/units/${id}`, data) : api.post(`${b}/units`, data)),
    unitDepartments: (id: number, includeArchived = false) => d<UnitDepartment[]>(api.get(`${b}/units/${id}/departments`, { params: { includeArchived } })),
    openDepartment: (unitId: number, data: { departmentId: number; openedOn?: string; note?: string }) => d<UnitDepartment>(api.post(`${b}/units/${unitId}/departments`, data)),
    archiveUnitDepartment: (id: number, data: any) => d<ClosePreview>(api.post(`${b}/unit-departments/${id}/archive`, data)),
    cadre: (q: { orgUnitId: number; periodId?: number | null; date?: string | null; departmentId?: number | null }) => d<Cadre>(api.get(`${b}/cadre`, { params: clean(q) })),
    departments: (includeArchived = true) => d<Department[]>(api.get(`${b}/departments`, { params: { includeArchived } })),
    saveDepartment: (data: any, id?: number) => d<Department>(id ? api.put(`${b}/departments/${id}`, data) : api.post(`${b}/departments`, data)),
    reorderDepartments: (ids: number[]) => d<Department[]>(api.post(`${b}/departments/reorder`, { ids })),
    archiveDepartment: (id: number, data: any) => d<ClosePreview>(api.post(`${b}/departments/${id}/archive`, data)),
    restoreDepartment: (id: number) => d<Department>(api.post(`${b}/departments/${id}/restore`, {})),
    titles: (includeInactive = true) => d<Title[]>(api.get(`${b}/titles`, { params: { includeInactive } })),
    saveTitle: (data: any, id?: number) => d<Title>(id ? api.put(`${b}/titles/${id}`, data) : api.post(`${b}/titles`, data)),
    periods: () => d<Period[]>(api.get(`${b}/periods`)),
    savePeriod: (data: any, id?: number) => d<Period>(id ? api.put(`${b}/periods/${id}`, data) : api.post(`${b}/periods`, data)),
    people: (q: Record<string, any>) => d<Paged<PeopleRow>>(api.get(`${b}/people`, { params: clean(q) })),
    search: (q: string) => d<PersonSummary[]>(api.get(`${b}/persons/search`, { params: { q } })),
    searchUsers: (q: string) => d<AssignableUser[]>(api.get(`${b}/users/search`, { params: { q } })),
    myUnits: () => d<OrgUnit[]>(api.get(`${b}/my-units`)),
    profile: (memberId: number) => d<PersonProfile>(api.get(`${b}/persons/${memberId}/profile`)),
    link: (data: any) => d<Membership>(api.post(`${b}/memberships`, data)),
    closePreview: (id: number) => d<ClosePreview>(api.get(`${b}/memberships/${id}/close-preview`)),
    endMembership: (id: number, data: any) => d<Membership>(api.post(`${b}/memberships/${id}/end`, data)),
    updateMembership: (id: number, data: any) => d<Membership>(api.put(`${b}/memberships/${id}`, data)),
    addDeptMembership: (data: any) => d<DeptMembership>(api.post(`${b}/department-memberships`, data)),
    endDeptMembership: (id: number, data: any) => d<DeptMembership>(api.post(`${b}/department-memberships/${id}/end`, data)),
    updateDeptMembership: (id: number, data: any) => d<DeptMembership>(api.put(`${b}/department-memberships/${id}`, data)),
    assign: (data: any) => d<Assignment>(api.post(`${b}/assignments`, data)),
    handover: (id: number, data: any) => d<Assignment>(api.post(`${b}/assignments/${id}/handover`, data)),
    endAssignment: (id: number, data: any) => d<Assignment>(api.post(`${b}/assignments/${id}/end`, data)),
    updateAssignment: (id: number, data: any) => d<Assignment>(api.put(`${b}/assignments/${id}`, data)),
    saveEducation: (memberId: number, data: any, id?: number) => d<Education>(id ? api.put(`/Organization/university/persons/${memberId}/educations/${id}`, data) : api.post(`/Organization/university/persons/${memberId}/educations`, data)),
    graduate: (memberId: number, id: number, graduationDate: string) => d<Education>(api.post(`/Organization/university/persons/${memberId}/educations/${id}/graduate`, { endDate: graduationDate })),
    alumni: (q: Record<string, any>) => d<Paged<PeopleRow>>(api.get(`${b}/alumni`, { params: clean(q) })),
    alumniPreview: (data: any) => d<AlumniPreviewPerson[]>(api.post(`${b}/alumni/preview`, data)),
    alumniTransfer: (data: any) => d<{ added: number; alreadyInGroup: number; closedMemberships: number; closedAssignments: number; closedDepartmentMemberships: number; addedAssignments: number }>(api.post(`${b}/alumni`, data)),
    references: (memberId: number) => d<{ received: Reference[]; given: Reference[] }>(api.get(`${b}/persons/${memberId}/references`)),
    addReference: (data: any) => d<Reference>(api.post(`${b}/references`, data)),
    removeReference: (id: number) => d<boolean>(api.delete(`${b}/references/${id}`)),
    audit: (q: { orgUnitId?: number; memberId?: number }) => d<AuditRow[]>(api.get(`${b}/audit`, { params: clean(q) })),
    scopes: () => d<Scope[]>(api.get(`${b}/scopes`)),
    scopeUsers: async () => plain(await d<OrgOption[]>(api.get(`${b}/scope-users`))),
    addScope: (data: any) => d<Scope[]>(api.post(`${b}/scopes`, data)),
    removeScope: (id: number) => d<Scope[]>(api.delete(`${b}/scopes/${id}`)),
    runMigration: () => d<MigrationResult>(api.post(`${b}/migration/run`, {})),
    reviews: (status = 'pending') => d<IdentityReview[]>(api.get(`${b}/reviews`, { params: { status } })),
    resolveReview: (id: number, data: { action: 'link' | 'create' | 'ignore'; memberId?: number }) => d<IdentityReview>(api.post(`${b}/reviews/${id}/resolve`, data)),
    branchOverview: (branchId: number) => d<BranchOverview>(api.get(`/Organization/branch/branches/${branchId}/overview`)),
    officialTypes: async () => plain(await d<OrgOption[]>(api.get(`/Organization/official-types`))),
    setOfficialTypes: (typeIds: number[]) => d<OrgOption[]>(api.put(`/Organization/official-types`, { typeIds })),
  };
}
export type OrgService = ReturnType<typeof useOrganizationService>;

/** Sunucu hata metni ve (409'da) benzer kişi adayları. */
export const orgError = (e: any): string => e?.errors?.[0] ?? e?.response?.data?.errors?.[0] ?? e?.message ?? 'Beklenmedik bir hata oluştu.';
export const orgErrorData = (e: any): any => e?.data ?? e?.response?.data?.data ?? null;
