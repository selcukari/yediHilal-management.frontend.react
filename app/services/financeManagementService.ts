import { createApi } from './api';
import { useAuthStore } from '~/authContext';

// ---- Tipler (backend: FinanceManagementController) ----
export type RecordType = 'income' | 'expense' | 'transfer';
export type RecordStatus = 'draft' | 'posted' | 'cancelled';
export type BalanceGroup = 'available' | 'pending' | 'other';
export type ReportEffect = 'normal' | 'financing' | 'carryOver';
export type LedgerKind = 'cashBank' | 'income' | 'expense';
export type OpenItemDirection = 'receivable' | 'payable';

export interface FinanceCategory {
  id: number; name: string; kind: 'income' | 'expense'; parentId?: number | null; parentName?: string | null;
  sortOrder: number; isActive: boolean; recordCount?: number;
  ledgerAccountId?: number | null; ledgerCode?: string | null; reportEffect?: ReportEffect; duesTracking?: boolean;
}
export interface FinanceAccountType {
  id: number; name: string; balanceGroup: BalanceGroup; sortOrder: number; isActive: boolean; accountCount?: number;
}
export interface FinanceAccount {
  id: number; name: string; accountTypeId: number; accountTypeName?: string | null; balanceGroup: BalanceGroup; branchId?: number | null; currency: string; iban?: string | null;
  openingDate: string; openingBalance: number; isActive: boolean; balance: number;
  ledgerAccountId?: number | null; ledgerCode?: string | null;
}
export interface FinanceParty {
  id: number; name: string; partyType: 'person' | 'company'; roles?: string | null; memberId?: number | null;
  linkedPartyId?: number | null; phone?: string | null; email?: string | null; taxNumber?: string | null; note?: string | null; isActive: boolean;
}
export interface FinancePeriod {
  id: number; name: string; periodType: 'fiscalYear' | 'report'; startDate: string; endDate: string;
  isClosed: boolean; closedAt?: string | null; reopenReason?: string | null;
}
export interface FinanceRecordListItem {
  id: number; recordType: RecordType; status: RecordStatus; transactionDate: string; documentDate?: string | null;
  documentNo?: string | null; categoryId?: number | null; categoryName?: string | null; accountId: number; accountName?: string | null;
  targetAccountId?: number | null; targetAccountName?: string | null; partyId?: number | null; partyName?: string | null;
  referrerPartyId?: number | null; referrerName?: string | null; branchId?: number | null; projectId?: number | null;
  fundName?: string | null; tag?: string | null; duesYear?: number | null; duesMonth?: number | null; amount: number;
  description?: string | null; createdAt: string; categoryCode?: string | null; memberId?: number | null;
}
export interface FinanceMovement { id: number; accountId: number; accountName?: string; movementDate: string; amount: number; movementKind: string; reversesMovementId?: number | null; }
export interface FinanceHistory { action: string; userId: number; changes?: string | null; reason?: string | null; createdAt: string; }
export interface FinanceRecordDetail extends FinanceRecordListItem {
  onlinePaymentCode?: string | null; copiedFromRecordId?: number | null; createdByUserId: number;
  postedAt?: string | null; cancelledAt?: string | null; cancelReason?: string | null;
  movements: FinanceMovement[]; history: FinanceHistory[]; allocations?: FinanceAllocation[];
}
export interface PagedResult<T> { items: T[]; totalCount: number; page: number; pageSize: number; pageTotal: number; filteredTotal: number; }
export interface TypeBalance { accountTypeId: number; accountTypeName: string; balanceGroup: BalanceGroup; balance: number; accountCount: number; }
export interface CategoryTotal { categoryId?: number | null; categoryName: string; total: number; count: number; }
export interface FinanceOverview {
  from: string; to: string; totalIncome: number; totalExpense: number; net: number; availableBalance: number;
  pendingBalance: number; otherBalance: number; balancesByType: TypeBalance[]; draftCount: number; accounts: FinanceAccount[];
  incomeByCategory: CategoryTotal[]; expenseByCategory: CategoryTotal[];
  financingIn: number; financingOut: number; carryOverIn: number; carryOverOut: number;
  openReceivable: number; openPayable: number; overdueReceivable: number;
}
export interface StatementLine {
  movementId: number; recordId: number; date: string; recordType: string; movementKind: string; documentNo?: string | null;
  categoryName?: string | null; partyName?: string | null; description?: string | null; amountIn: number; amountOut: number; runningBalance: number;
}
export interface AccountStatement {
  account: FinanceAccount; from: string; to: string; openingBalance: number; totalIn: number; totalOut: number; closingBalance: number; lines: StatementLine[];
}
export interface RecordQuery {
  recordType?: RecordType; status?: RecordStatus | ''; from?: string; to?: string; categoryId?: number; accountId?: number;
  partyId?: number; memberId?: number; branchId?: number; projectId?: number; fundName?: string; search?: string; minAmount?: number; maxAmount?: number;
  page?: number; pageSize?: number; sortBy?: string; sortDir?: 'asc' | 'desc';
}
export interface SaveRecordRequest {
  recordType: RecordType; transactionDate: string; documentDate?: string | null; documentNo?: string | null; categoryId?: number | null;
  accountId: number; targetAccountId?: number | null; partyId?: number | null; referrerPartyId?: number | null; branchId?: number | null;
  memberId?: number | null; referrerMemberId?: number | null;
  projectId?: number | null; fundName?: string | null; tag?: string | null; amount: number; description?: string | null;
  duesYear?: number | null; duesMonth?: number | null; onlinePaymentCode?: string | null; idempotencyKey?: string; post: boolean;
}

// ---- Hesap planı
export interface LedgerAccount {
  id: number; code: string; name: string; accountKind: LedgerKind; nature: 'group' | 'detail'; parentId?: number | null; parentCode?: string | null;
  depth: number; duesTracking: boolean; fromPreviousYear: boolean; carryOverAccountId?: number | null; carryOverCode?: string | null;
  reportEffect: ReportEffect; isActive: boolean; categoryId?: number | null; financeAccountId?: number | null; total: number; childCount: number; inUse: boolean;
}
export interface SaveLedgerRequest {
  code: string; name: string; accountKind: LedgerKind; nature: 'group' | 'detail'; parentId?: number | null; duesTracking: boolean;
  fromPreviousYear: boolean; carryOverAccountId?: number | null; reportEffect?: ReportEffect | null; isActive: boolean; accountTypeId?: number | null;
}
export interface LedgerImportRow {
  rowNo: number; codeB?: string | null; codeC?: string | null; codeD?: string | null; accountType?: string | null; name?: string | null;
  nature?: string | null; duesTracking?: string | null; fromPreviousYear?: string | null; carryOverCode?: string | null;
}
export interface LedgerImportRowResult {
  rowNo: number; code?: string | null; name?: string | null; accountKind?: string | null; nature?: string | null; parentCode?: string | null;
  reportEffect?: string | null; action: 'add' | 'match' | 'conflict' | 'error'; messages: string[]; mirror?: string | null;
}
export interface LedgerImportResult {
  applied: boolean; totalRows: number; groupCount: number; detailCount: number; added: number; matched: number; updated: number; review: number;
  errors: number; warnings: number; categoriesCreated: number; cashAccountsCreated: number; cashAccountsLinked: number; categoriesLinked: number;
  rows: LedgerImportRowResult[];
}

// ---- Üye
export interface MemberOption { id: number; fullName: string; phone?: string | null; provinceName?: string | null; isActive: boolean; }
export interface DuesRow { year: number; month: number; accrued: number; collected: number; remaining: number; status: 'unpaid' | 'partial' | 'paid' | 'inProgress'; openItemIds: number[]; }
export interface MemberStatementLine {
  date: string; lineType: 'accrual' | 'collection' | 'memberDebt' | 'payment' | 'donation' | 'other'; recordId?: number | null; openItemId?: number | null;
  categoryName?: string | null; description?: string | null; documentNo?: string | null; debit: number; credit: number; info: number; balance: number;
}
export interface MemberFinance {
  member: MemberOption; partyId?: number | null; memberOwes: number; associationOwes: number; overdue: number;
  lastCollectionDate?: string | null; lastCollectionAmount?: number | null; dues: DuesRow[]; donations: FinanceRecordListItem[];
  openItems: OpenItem[]; statement: MemberStatementLine[];
}

// ---- Borç / alacak
export interface FinanceAllocation { id: number; recordId: number; openItemId: number; amount: number; isCancelled: boolean; transactionDate: string; accountName?: string | null; recordStatus: string; }
export interface OpenItem {
  id: number; direction: OpenItemDirection; itemType: string; status: 'open' | 'partial' | 'closed' | 'cancelled'; isOverdue: boolean;
  partyId: number; partyName?: string | null; memberId?: number | null; categoryId: number; categoryName?: string | null;
  recordDate: string; dueDate?: string | null; documentNo?: string | null; amount: number; settledAmount: number; remaining: number;
  duesYear?: number | null; duesMonth?: number | null; branchId?: number | null; projectId?: number | null; fundName?: string | null;
  description?: string | null; createdAt: string; cancelReason?: string | null; allocations: FinanceAllocation[];
}
export interface SaveOpenItemRequest {
  direction: OpenItemDirection; itemType: string; partyId?: number | null; memberId?: number | null; categoryId: number; recordDate: string;
  dueDate?: string | null; documentNo?: string | null; amount: number; duesYear?: number | null; duesMonth?: number | null; branchId?: number | null;
  projectId?: number | null; fundName?: string | null; description?: string | null; idempotencyKey?: string;
}
export interface OpenItemQuery {
  direction?: OpenItemDirection; status?: string; partyId?: number; memberId?: number; categoryId?: number; itemType?: string; from?: string; to?: string; search?: string;
}
export interface SettleRequest {
  accountId: number; transactionDate: string; amount: number; documentNo?: string | null; description?: string | null;
  allocations: { openItemId: number; amount: number }[]; idempotencyKey?: string;
}

/** Backend Response<T> hatasını okunur mesaja çevirir. */
export function apiErrorMessage(error: any): string {
  if (error?.errors?.length) return error.errors.join(' ');
  if (typeof error === 'string') return error;
  return error?.message ?? 'Beklenmedik bir hata oluştu.';
}

const clean = (params: Record<string, any>) =>
  Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''));

export function useFinanceManagementService() {
  const { getCurrentToken, logout, currentUser } = useAuthStore();
  const controller = import.meta.env.VITE_APP_API_FINANCE_MANAGEMENT_CONTROLLER;
  const api = createApi(getCurrentToken() ?? undefined, logout);
  const userId: number = Number(currentUser?.id ?? 0);
  const base = `/${controller}`;
  // Hatalar çağırana fırlatılır; ekranlar apiErrorMessage ile gösterir.
  const get = async <T,>(url: string, params?: Record<string, any>): Promise<T> => (await api.get(base + url, { params: params ? clean(params) : undefined })).data.data;
  const post = async <T,>(url: string, body?: any): Promise<T> => (await api.post(base + url, body)).data.data;
  const put = async <T,>(url: string, body?: any): Promise<T> => (await api.put(base + url, body)).data.data;

  return {
    userId,
    getOverview: (from: string, to: string) => get<FinanceOverview>('/overview', { from, to }),

    getCategories: (kind?: 'income' | 'expense', includeInactive = false) => get<FinanceCategory[]>('/categories', { kind, includeInactive }),
    saveCategory: (data: Omit<FinanceCategory, 'id' | 'parentName' | 'recordCount'>, id?: number) =>
      id ? put<FinanceCategory>(`/categories/${id}`, data) : post<FinanceCategory>('/categories', data),
    deleteCategory: async (id: number) => (await api.delete(`${base}/categories/${id}`)).data.data as boolean,

    getAccountTypes: (includeInactive = false) => get<FinanceAccountType[]>('/accountTypes', { includeInactive }),
    saveAccountType: (data: Omit<FinanceAccountType, 'id' | 'accountCount'>, id?: number) =>
      id ? put<FinanceAccountType>(`/accountTypes/${id}`, data) : post<FinanceAccountType>('/accountTypes', data),
    deleteAccountType: async (id: number) => (await api.delete(`${base}/accountTypes/${id}`)).data.data as boolean,

    getAccounts: (includeInactive = false, asOf?: string) => get<FinanceAccount[]>('/accounts', { includeInactive, asOf }),
    saveAccount: (data: Omit<FinanceAccount, 'id' | 'balance' | 'accountTypeName' | 'balanceGroup'>, id?: number) =>
      id ? put<FinanceAccount>(`/accounts/${id}`, data) : post<FinanceAccount>('/accounts', data),
    getStatement: (id: number, from: string, to: string) => get<AccountStatement>(`/accounts/${id}/statement`, { from, to }),

    getParties: (search?: string, role?: string, includeInactive = false) => get<FinanceParty[]>('/parties', { search, role, includeInactive }),
    saveParty: (data: Omit<FinanceParty, 'id'>, id?: number) => (id ? put<FinanceParty>(`/parties/${id}`, data) : post<FinanceParty>('/parties', data)),

    getPeriods: () => get<FinancePeriod[]>('/periods'),
    savePeriod: (data: Pick<FinancePeriod, 'name' | 'periodType' | 'startDate' | 'endDate'>, id?: number) =>
      id ? put<FinancePeriod>(`/periods/${id}`, data) : post<FinancePeriod>('/periods', data),
    closePeriod: (id: number) => post<FinancePeriod>(`/periods/${id}/close`, { userId }),
    reopenPeriod: (id: number, reason: string) => post<FinancePeriod>(`/periods/${id}/reopen`, { userId, reason }),

    getRecords: (q: RecordQuery) => get<PagedResult<FinanceRecordListItem>>('/records', q),
    getRecord: (id: number) => get<FinanceRecordDetail>(`/records/${id}`),
    createRecord: (data: SaveRecordRequest) => post<FinanceRecordDetail>('/records', { ...data, userId }),
    updateRecord: (id: number, data: SaveRecordRequest) => put<FinanceRecordDetail>(`/records/${id}`, { ...data, userId }),
    postRecord: (id: number) => post<FinanceRecordDetail>(`/records/${id}/post`, { userId }),
    cancelRecord: (id: number, reason: string) => post<FinanceRecordDetail>(`/records/${id}/cancel`, { userId, reason }),
    copyRecord: (id: number) => post<FinanceRecordDetail>(`/records/${id}/copy`, { userId }),
    deleteRecord: async (id: number) => (await api.delete(`${base}/records/${id}`, { params: { userId } })).data.data as boolean,
    getLedger: (from?: string, to?: string) => get<LedgerAccount[]>('/ledger', { from, to }),
    saveLedger: (data: SaveLedgerRequest, id?: number) => (id ? put<LedgerAccount>(`/ledger/${id}`, data) : post<LedgerAccount>('/ledger', data)),
    deleteLedger: async (id: number) => (await api.delete(`${base}/ledger/${id}`)).data.data as boolean,
    importLedger: (rows: LedgerImportRow[], apply: boolean, updateConflicting = false, openingDate?: string) =>
      post<LedgerImportResult>('/ledger/import', { rows, apply, updateConflicting, openingDate, userId }),

    searchMembers: (search?: string, id?: number) => get<MemberOption[]>('/members', { search, id }),
    getMemberFinance: (memberId: number, from?: string, to?: string, lineType?: string) =>
      get<MemberFinance>(`/members/${memberId}/finance`, { from, to, lineType }),

    getOpenItems: (q: OpenItemQuery) => get<OpenItem[]>('/openItems', q),
    getOpenItem: (id: number) => get<OpenItem>(`/openItems/${id}`),
    createOpenItem: (data: SaveOpenItemRequest) => post<OpenItem>('/openItems', { ...data, userId }),
    cancelOpenItem: (id: number, reason: string) => post<OpenItem>(`/openItems/${id}/cancel`, { userId, reason }),
    settleOpenItems: (data: SettleRequest) => post<FinanceRecordDetail>('/openItems/settle', { ...data, userId }),
  };
}
