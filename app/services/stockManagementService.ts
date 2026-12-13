import { createApi } from './api';
import { useAuthStore } from '~/authContext';
import type { StockRequest, StockRequestCounts, ReviewStockRequest } from './stockRequestService';

// Backend: StockManagementController (Stok ve Depo Yönetimi). Tarihler "YYYY-MM-DD" (Türkiye tarihi).
export type TrackingType = 'consumable' | 'quantityLoan' | 'serialLoan';
export type LocationKind = 'room' | 'shelf' | 'level' | 'bin';
export type DocType = 'receipt' | 'issue' | 'return' | 'transfer' | 'adjustment' | 'opening' | 'reversal';
export type LineType = 'in' | 'loan' | 'consume' | 'loanReturn' | 'loanLost' | 'consumeReturn' | 'transfer' | 'adjustIn' | 'adjustOut' | 'toMaintenance' | 'fromMaintenance' | 'scrap';
export type Level = 'view' | 'operate' | 'correct' | 'none';

export interface Option { value: string; label: string }
/** Teslim alan / iade eden üye seçimi (Üye Yönetimi kayıtları). */
export interface StockMemberOption { id: number; fullName: string; provinceName?: string | null; isActive: boolean }
export interface WarehouseOption { id: number; name: string; code?: string | null; unitKey?: string | null; unitName?: string | null; isActive: boolean; level: Level }
export interface StockOptions {
  warehouses: WarehouseOption[]; categories: Option[]; units: string[]; orgUnits: Option[]; staff: Option[];
  permissions: string[]; userId: number; userName?: string | null; userTitle?: string | null; today: string; orgName: string;
}
export interface Warehouse {
  id: number; name: string; code?: string | null; unitKey?: string | null; unitName?: string | null; address?: string | null; responsibleUserId?: number | null;
  responsibleName?: string | null; description?: string | null; isActive: boolean; level: Level; locationCount: number; itemCount: number;
  available: number; maintenance: number; loaned: number; inTransit: number; createDate?: string | null;
}
export type SaveWarehouse = Pick<Warehouse, 'name' | 'code' | 'unitKey' | 'address' | 'responsibleUserId' | 'responsibleName' | 'description'>;
export interface LocationNode {
  id: number; warehouseId: number; parentId?: number | null; kind: LocationKind; kindLabel: string; name: string; code?: string | null; path: string;
  sortOrder: number; isActive: boolean; used: boolean; totalQuantity: number; ownQuantity: number; children: LocationNode[];
}
export interface WarehouseDetail { warehouse: Warehouse; tree: LocationNode[]; directQuantity: number; totalQuantity: number }
export interface StockItem {
  id: number; code: string; name: string; categoryId?: number | null; categoryName?: string | null; unit: string; trackingType: TrackingType; trackingLabel: string;
  description?: string | null; isActive: boolean; available: number; maintenance: number; loaned: number; inTransit: number; total: number;
}
export interface SaveItem { code: string; name: string; categoryId?: number | null; newCategoryName?: string | null; unit: string; trackingType: TrackingType; description?: string | null }
export interface StockRow {
  itemId: number; itemCode: string; itemName: string; categoryName?: string | null; unit: string; trackingType: TrackingType; trackingLabel: string;
  warehouseId: number; warehouseName: string; locationId?: number | null; locationPath: string; available: number; maintenance: number; loaned: number; inTransit: number; total: number;
}
export interface Serial {
  id: number; itemId: number; serialNo: string; status: string; statusLabel: string; warehouseId?: number | null; warehouseName?: string | null;
  locationId?: number | null; locationPath?: string | null; condition?: string | null; currentLoanId?: number | null; holderName?: string | null;
}
export interface LoanEvent { documentId: number; docNo?: string | null; date: string; lineType: LineType; label: string; quantity: number; targetText?: string | null; returnCondition?: string | null; reason?: string | null; reportId?: number | null; reversed: boolean }
export interface Loan {
  id: number; issueDocumentId: number; issueDocNo?: string | null; issueLineId: number; reportId?: number | null; itemId: number; itemCode: string; itemName: string; unit: string;
  trackingType: TrackingType; serialId?: number | null; serialNo?: string | null; quantity: number; returnedQuantity: number; lostQuantity: number; remaining: number;
  loanKind: 'temporary' | 'assignment'; loanKindLabel: string; recipientMemberId?: number | null; recipientName: string; recipientOrg?: string | null;
  unitKey?: string | null; unitName?: string | null; activity?: string | null; issueDate: string; dueDate?: string | null; isOverdue: boolean;
  status: string; displayStatus: 'open' | 'partial' | 'overdue' | 'closed'; statusLabel: string; sourceWarehouseId: number; sourceWarehouseName?: string | null;
  sourceLocationId?: number | null; sourceLocationPath?: string | null; closedAt?: string | null; events: LoanEvent[];
}
export interface ItemCard { item: StockItem; distribution: StockRow[]; serials: Serial[]; openLoans: Loan[]; movements: MovementLine[] }
export interface SaveLine {
  itemId: number; lineType: LineType; quantity: number; serialId?: number | null; serialIds?: number[]; serialNo?: string | null; serialNumbers?: string[];
  sourceWarehouseId?: number | null; sourceLocationId?: number | null; targetWarehouseId?: number | null; targetLocationId?: number | null;
  loanKind?: 'temporary' | 'assignment' | null; dueDate?: string | null; condition?: string | null; accessories?: string | null; note?: string | null;
  relatedLineId?: number | null; relatedLoanId?: number | null; returnCondition?: 'good' | 'damaged' | null; reason?: string | null;
}
export interface SaveDocument {
  docType: DocType; docDate?: string | null; warehouseId?: number | null; targetWarehouseId?: number | null; recipientKind?: 'member' | 'person' | 'unit' | null;
  recipientMemberId?: number | null; recipientName?: string | null; recipientOrg?: string | null; recipientTitle?: string | null; recipientPhone?: string | null;
  actualReceiverName?: string | null; unitKey?: string | null; activity?: string | null; purpose?: string | null; deliveredByUserId?: number | null;
  deliveredByName?: string | null; deliveredByTitle?: string | null; note?: string | null; transferMode?: 'direct' | 'shipment' | null; reason?: string | null;
  clientRequestId?: string | null; post: boolean; lines: SaveLine[];
  /** Onaylı ürün talebinden teslim: fiş kesinleşince talep "Teslim edildi" olur. */
  stockRequestId?: number | null;
}
export interface DocRef { id: number; docNo?: string | null }
export interface DocumentLine {
  id: number; lineNo: number; itemId: number; itemCode: string; itemName: string; trackingType: TrackingType; lineType: LineType; lineTypeLabel: string; quantity: number; unit: string;
  serialId?: number | null; serialNo?: string | null; sourceWarehouseId?: number | null; sourceLocationId?: number | null; sourceText?: string | null;
  targetWarehouseId?: number | null; targetLocationId?: number | null; targetText?: string | null; loanKind?: string | null; dueDate?: string | null;
  condition?: string | null; accessories?: string | null; note?: string | null; relatedLineId?: number | null; relatedDocNo?: string | null; relatedDocumentId?: number | null;
  relatedLoanId?: number | null; returnCondition?: string | null; reason?: string | null; loanId?: number | null; loanRemaining?: number | null;
}
export interface StockDocument {
  id: number; docType: DocType; docTypeLabel: string; status: 'draft' | 'posted' | 'reversed' | 'deleted'; statusLabel: string; docNo?: string | null; docDate: string;
  warehouseId?: number | null; warehouseName?: string | null; targetWarehouseId?: number | null; targetWarehouseName?: string | null;
  recipientKind?: string | null; recipientMemberId?: number | null; recipientName?: string | null; recipientOrg?: string | null; recipientTitle?: string | null;
  recipientPhone?: string | null; actualReceiverName?: string | null; unitKey?: string | null; unitName?: string | null; activity?: string | null; purpose?: string | null;
  deliveredByUserId?: number | null; deliveredByName?: string | null; deliveredByTitle?: string | null; note?: string | null; transferMode?: string | null;
  transferStatus?: string | null; receivedAt?: string | null; reversalOf?: DocRef | null; reversedBy?: DocRef | null; reason?: string | null;
  createdByName?: string | null; createdAt: string; postedAt?: string | null; postedByName?: string | null; reportId?: number | null; reportNo?: string | null;
  canReverse: boolean; canReceive: boolean; canEdit: boolean; lines: DocumentLine[];
  stockRequestId?: number | null; stockRequestNo?: string | null;
}
export interface DocumentListItem {
  id: number; docType: DocType; docTypeLabel: string; status: string; statusLabel: string; docNo?: string | null; docDate: string; warehouseName?: string | null;
  targetWarehouseName?: string | null; counterparty?: string | null; activity?: string | null; lineCount: number; itemSummary?: string | null;
  createdByName?: string | null; transferStatus?: string | null; reportId?: number | null;
}
export interface MemberStock { open: Loan[]; closed: Loan[]; documents: DocumentListItem[] }
export interface ConsumeLine {
  lineId: number; documentId: number; docNo?: string | null; docDate: string; itemId: number; itemCode: string; itemName: string; unit: string; issued: number; returned: number;
  returnable: number; recipientMemberId?: number | null; recipientName?: string | null; unitName?: string | null; activity?: string | null; sourceText?: string | null; sourceWarehouseId?: number | null;
}
export interface ConsumptionRow {
  itemId?: number | null; itemCode?: string | null; itemName?: string | null; unit?: string | null; warehouseId?: number | null; warehouseName?: string | null;
  unitKey?: string | null; unitName?: string | null; activity?: string | null; issued: number; returned: number; net: number;
}
export interface MovementLine {
  documentId: number; docNo?: string | null; docType: DocType; docTypeLabel: string; docDate: string; status: string; lineId: number; lineType: LineType; lineTypeLabel: string;
  itemId: number; itemCode: string; itemName: string; quantity: number; unit: string; serialNo?: string | null; fromText?: string | null; toText?: string | null;
  counterparty?: string | null; unitName?: string | null; activity?: string | null; userName?: string | null; postedAt?: string | null; reason?: string | null;
  reportId?: number | null; reversedByDocNo?: string | null; reversalOfDocNo?: string | null;
}
export interface HandoverReportListItem {
  id: number; documentId: number; reportNo: string; reportType: 'delivery' | 'return'; title: string; reportDate: string; deliveredByName?: string | null;
  recipientName?: string | null; warehouseName?: string | null; itemSummary?: string | null; isCancelled: boolean; cancelledByDocNo?: string | null;
}
export interface ReportSnapshotLine {
  no: number; item: string; code?: string | null; quantity: number; unit: string; operation: string; description?: string | null; source?: string | null;
  originalReportNo?: string | null; originalQuantity?: number | null; remainingQuantity?: number | null;
}
export interface ReportSnapshot {
  orgName: string; title: string; reportNo: string; reportType: 'delivery' | 'return'; date: string; warehouseText?: string | null; warehouseLabel: string;
  unitName?: string | null; activity?: string | null; purpose?: string | null; deliveredByName?: string | null; deliveredByTitle?: string | null;
  recipientName?: string | null; recipientOrgTitle?: string | null; actualReceiverName?: string | null; recipientMemberId?: number | null; showSource: boolean;
  lines: ReportSnapshotLine[]; relatedReportNos: string[]; statement: string; note?: string | null; recordedByName?: string | null; createdAt: string;
}
export interface HandoverReport extends HandoverReportListItem { snapshot: ReportSnapshot; createdAt: string }
export interface OpeningRow { rowNo: number; itemCode?: string; itemName?: string; unit?: string; trackingType?: string; category?: string; warehouseCode?: string; locationPath?: string; quantity?: string; serialNo?: string; note?: string }
export interface OpeningRowResult { rowNo: number; ok: boolean; errors: string[]; warnings: string[]; itemText?: string | null; placeText?: string | null; quantity: number }
export interface OpeningResult { rows: OpeningRowResult[]; validCount: number; errorCount: number; documentId?: number | null; docNo?: string | null }
export interface AccessScope { id: number; userId: number; userName?: string | null; warehouseId?: number | null; warehouseName?: string | null; unitKey?: string | null; unitName?: string | null; level: Level }

const clean = (p: Record<string, any>) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== null && v !== ''));

export function useStockService() {
  const { getCurrentToken, logout } = useAuthStore();
  const api = createApi(getCurrentToken() ?? undefined, logout);
  const base = '/StockManagement';
  const get = async <T,>(u: string, p?: Record<string, any>): Promise<T> => (await api.get(base + u, { params: p ? clean(p) : undefined })).data.data;
  const post = async <T,>(u: string, b?: any): Promise<T> => (await api.post(base + u, b ?? {})).data.data;
  const put = async <T,>(u: string, b?: any): Promise<T> => (await api.put(base + u, b ?? {})).data.data;
  const del = async <T,>(u: string): Promise<T> => (await api.delete(base + u)).data.data;
  return {
    getOptions: () => get<StockOptions>('/options'),
    getWarehouses: (includeInactive = false) => get<Warehouse[]>('/warehouses', { includeInactive }),
    getWarehouse: (id: number) => get<WarehouseDetail>(`/warehouses/${id}`),
    saveWarehouse: (data: Partial<SaveWarehouse>, id?: number) => (id ? put<Warehouse>(`/warehouses/${id}`, data) : post<Warehouse>('/warehouses', data)),
    setWarehouseActive: (id: number, active: boolean, reason?: string) => post<boolean>(`/warehouses/${id}/${active ? 'activate' : 'deactivate'}`, { reason }),
    getLocations: (warehouseId?: number, includeInactive = false) => get<LocationNode[]>('/locations', { warehouseId, includeInactive }),
    saveLocation: (data: { warehouseId: number; parentId?: number | null; kind: LocationKind; name: string; code?: string | null; sortOrder?: number | null }, id?: number) =>
      (id ? put<LocationNode>(`/locations/${id}`, data) : post<LocationNode>('/locations', data)),
    setupShelf: (data: { warehouseId: number; parentId?: number | null; name: string; code?: string | null; levels: { name?: string; bins: string[] }[] }) => post<LocationNode>('/shelves', data),
    setLocationActive: (id: number, active: boolean, reason?: string) => post<boolean>(`/locations/${id}/${active ? 'activate' : 'deactivate'}`, { reason }),
    deleteLocation: (id: number) => del<boolean>(`/locations/${id}`),
    getItems: (q: { search?: string; categoryId?: number | null; trackingType?: string | null; includeInactive?: boolean } = {}) => get<StockItem[]>('/items', q),
    getItem: (id: number) => get<ItemCard>(`/items/${id}`),
    saveItem: (data: SaveItem, id?: number) => (id ? put<StockItem>(`/items/${id}`, data) : post<StockItem>('/items', data)),
    setItemActive: (id: number, value: boolean) => api.post(`${base}/items/${id}/active`, {}, { params: { value } }).then((r) => r.data.data as boolean),
    getSerials: (q: { itemId?: number; warehouseId?: number; locationId?: number; status?: string }) => get<Serial[]>('/serials', q),
    getStock: (q: { itemId?: number | null; categoryId?: number | null; warehouseId?: number | null; locationId?: number | null; directOnly?: boolean; trackingType?: string | null; search?: string }) => get<StockRow[]>('/stock', q),
    getDocuments: (q: { docType?: string | null; status?: string | null; search?: string; from?: string | null; to?: string | null; warehouseId?: number | null; itemId?: number | null; memberId?: number | null; inTransitOnly?: boolean }) =>
      get<DocumentListItem[]>('/documents', q),
    getDocument: (id: number) => get<StockDocument>(`/documents/${id}`),
    createDocument: (data: SaveDocument) => post<StockDocument>('/documents', data),
    updateDraft: (id: number, data: SaveDocument) => put<StockDocument>(`/documents/${id}`, data),
    postDocument: (id: number) => post<StockDocument>(`/documents/${id}/post`),
    deleteDraft: (id: number) => del<boolean>(`/documents/${id}`),
    receiveTransfer: (id: number) => post<StockDocument>(`/documents/${id}/receive`),
    reverseDocument: (id: number, reason: string) => post<StockDocument>(`/documents/${id}/reverse`, { reason }),
    getLoans: (q: { status?: string | null; search?: string; memberId?: number; unitKey?: string | null; activity?: string; issueFrom?: string | null; issueTo?: string | null; dueFrom?: string | null; dueTo?: string | null; warehouseId?: number | null; itemId?: number | null; loanKind?: string | null }) =>
      get<Loan[]>('/loans', q),
    getMemberStock: (memberId: number) => get<MemberStock>(`/members/${memberId}`),
    searchMembers: (q: string) => get<StockMemberOption[]>('/member-search', { q }),
    getMemberOption: async (id: number) => (await get<StockMemberOption[]>('/member-search', { id }))[0] ?? null,
    getConsumeLines: (q: { search?: string; itemId?: number | null; memberId?: number | null }) => get<ConsumeLine[]>('/consume-lines', q),
    getConsumption: (q: { from?: string | null; to?: string | null; itemId?: number | null; warehouseId?: number | null; unitKey?: string | null; activity?: string; groupBy?: string }) =>
      get<ConsumptionRow[]>('/reports/consumption', q),
    getMovements: (q: { itemId?: number | null; warehouseId?: number | null; locationId?: number | null; docType?: string | null; lineType?: string | null; from?: string | null; to?: string | null; search?: string; documentId?: number; take?: number }) =>
      get<MovementLine[]>('/movements', q),
    getReports: (q: { search?: string; deliveredBy?: string; recipient?: string; itemId?: number | null; warehouseId?: number | null; from?: string | null; to?: string | null; reportType?: string | null }) =>
      get<HandoverReportListItem[]>('/handover-reports', q),
    getReport: (id: number) => get<HandoverReport>(`/handover-reports/${id}`),
    importOpening: (data: { rows: OpeningRow[]; docDate?: string | null; clientRequestId?: string; commit: boolean }) => post<OpeningResult>('/import/opening', data),
    getScopes: () => get<AccessScope[]>('/access-scopes'),
    addScope: (data: { userId: number; warehouseId?: number | null; unitKey?: string | null; level: Level }) => post<AccessScope>('/access-scopes', data),
    deleteScope: (id: number) => del<boolean>(`/access-scopes/${id}`),
    // Gelen ürün talepleri (temsilcilik / üniversite panelinden)
    getRequests: (q: { status?: string | null; channel?: string | null; search?: string; from?: string | null; to?: string | null }) => get<StockRequest[]>('/requests', q),
    getRequestCounts: () => get<StockRequestCounts>('/requests/counts'),
    getRequest: (id: number) => get<StockRequest>(`/requests/${id}`),
    reviewRequest: (id: number, data: ReviewStockRequest) => put<StockRequest>(`/requests/${id}`, data),
  };
}

/** API hata listesi (doğrulama hataları errors[] içinde birden fazla gelebilir). */
export const stockApiErrors = (e: any): string[] => {
  const list: unknown = e?.errors ?? e?.response?.data?.errors;
  if (Array.isArray(list) && list.length) return list.map(String);
  if (typeof e === 'string') return [e];
  return [e?.message || 'Sunucuya ulaşılamadı veya beklenmedik bir hata oluştu.'];
};
/** Hataları satır satır birleştirir (FormErrors bileşeni satırlara böler). */
export const stockApiError = (e: any): string => stockApiErrors(e).join('\n');

export const fmtQty = (n?: number | null) => (n ?? 0).toLocaleString('tr-TR', { maximumFractionDigits: 3 });
export const trackingLabels: Record<TrackingType, string> = { consumable: 'Sarf', quantityLoan: 'Adet Bazlı Emanet', serialLoan: 'Seri Numaralı Emanet' };
export const trackingColor: Record<TrackingType, string> = { consumable: 'teal', quantityLoan: 'blue', serialLoan: 'grape' };
export const kindLabels: Record<LocationKind, string> = { room: 'Oda / Bölüm', shelf: 'Raf', level: 'Kat', bin: 'Göz' };
export const loanStatusColor: Record<string, string> = { open: 'blue', partial: 'yellow', overdue: 'red', closed: 'gray' };
export const docStatusColor: Record<string, string> = { draft: 'gray', posted: 'green', reversed: 'orange', deleted: 'gray' };
export const newRequestId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);
export const levelRank: Record<string, number> = { none: 0, view: 1, operate: 2, correct: 3 };
