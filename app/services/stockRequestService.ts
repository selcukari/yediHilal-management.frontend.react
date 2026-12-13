import { createApi } from './api';
import { useAuthStore } from '~/authContext';

// Ürün talepleri. Talep eden: StockRequestController (temsilcilik / üniversite paneli "Ürün Taleplerim").
// Değerlendirme: StockManagementController /requests (Stok ve Depo Yönetimi → Gelen Talepler).
export type StockRequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled' | 'delivered';
export type StockRequestChannel = 'branch' | 'university' | 'user';

export interface StockRequestLine {
  id: number; lineNo: number; itemId?: number | null; itemCode?: string | null; itemName: string; unit: string; trackingType?: string | null;
  requestedQuantity: number; approvedQuantity?: number | null; note?: string | null; adminNote?: string | null; available?: number | null;
  /** Talep / onay miktarı kullanılabilir stoktan fazla. */
  overStock?: boolean;
}
export interface StockRequest {
  id: number; requestNo?: string | null; status: StockRequestStatus; statusLabel: string; channel: StockRequestChannel; channelLabel: string;
  requestedByUserId?: number | null; requestedByMemberId?: number | null; requesterName: string; provinceName?: string | null; contactPhone?: string | null;
  activity?: string | null; purpose?: string | null; neededBy?: string | null; note?: string | null; warehouseId?: number | null; warehouseName?: string | null;
  adminNote?: string | null; reviewedByName?: string | null; reviewedAt?: string | null; issueDocumentId?: number | null; issueDocNo?: string | null; deliveredAt?: string | null;
  createdAt: string; updatedAt?: string | null; lineCount: number; itemSummary: string; canEdit: boolean; lines: StockRequestLine[];
  /** Stoktan fazla talep / onay uyarıları (engellemez). */
  stockWarnings?: string[];
}
export interface SaveStockRequestLine { itemId?: number | null; itemName?: string | null; unit?: string | null; quantity: number; note?: string | null }
export interface SaveStockRequest {
  channel?: StockRequestChannel | null; contactPhone?: string | null; activity?: string | null; purpose?: string | null; neededBy?: string | null; note?: string | null;
  lines: SaveStockRequestLine[];
}
export interface ReviewStockRequestLine { id?: number | null; itemId?: number | null; itemName?: string | null; unit?: string | null; requestedQuantity: number; approvedQuantity?: number | null; adminNote?: string | null }
export interface ReviewStockRequest { status: 'pending' | 'approved' | 'rejected'; adminNote?: string | null; warehouseId?: number | null; neededBy?: string | null; lines: ReviewStockRequestLine[] }
export interface StockRequestCatalogItem { id: number; code: string; name: string; unit: string; categoryName?: string | null; trackingLabel: string; available: number }
export interface StockRequestCatalog { items: StockRequestCatalogItem[]; units: string[]; today: string }
export interface StockRequestCounts { pending: number; approved: number; delivered: number; rejected: number; cancelled: number }

export const requestStatusColor: Record<StockRequestStatus, string> = { pending: 'yellow', approved: 'blue', rejected: 'red', cancelled: 'gray', delivered: 'green' };
export const requestStatusLabels: Record<StockRequestStatus, string> = { pending: 'Onay bekliyor', approved: 'Onaylandı', rejected: 'Reddedildi', cancelled: 'İptal edildi', delivered: 'Teslim edildi' };

/** Oturumdaki panelin talep kanalı (temsilcilik / üniversite / yönetim). */
export const requestChannelOf = (userType?: string | null): StockRequestChannel =>
  userType === 'universityBranchLogin' ? 'university' : userType === 'branchLogin' ? 'branch' : 'user';

const clean = (p: Record<string, any>) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== null && v !== ''));

/** Talep eden tarafı: yalnızca kendi talepleri. */
export function useStockRequestService() {
  const { getCurrentToken, logout } = useAuthStore();
  const api = createApi(getCurrentToken() ?? undefined, logout);
  const base = '/StockRequest';
  return {
    getCatalog: async (search?: string) => (await api.get(`${base}/catalog`, { params: clean({ search }) })).data.data as StockRequestCatalog,
    getMine: async (status?: string | null) => (await api.get(base, { params: clean({ status }) })).data.data as StockRequest[],
    get: async (id: number) => (await api.get(`${base}/${id}`)).data.data as StockRequest,
    create: async (data: SaveStockRequest) => (await api.post(base, data)).data.data as StockRequest,
    update: async (id: number, data: SaveStockRequest) => (await api.put(`${base}/${id}`, data)).data.data as StockRequest,
    cancel: async (id: number) => (await api.post(`${base}/${id}/cancel`, {})).data.data as StockRequest,
  };
}