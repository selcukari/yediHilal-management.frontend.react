import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '~/authContext';
import { useStockService, stockApiError, levelRank, type StockOptions, type StockItem, type LocationNode } from '~/services/stockManagementService';

const empty: StockOptions = { warehouses: [], categories: [], units: [], orgUnits: [], staff: [], permissions: [], userId: 0, today: '', orgName: 'YEDİ HİLAL' };

/** Depolar (yetki seviyesiyle), kategoriler, birimler, görevliler ve kullanıcının stok yetkileri. */
export function useStockOptions() {
  const service = useStockService();
  const { isLoggedIn } = useAuthStore();
  const q = useQuery({ queryKey: ['stockOptions'], queryFn: () => service.getOptions(), enabled: isLoggedIn, staleTime: 60000, retry: false });
  const opts = q.data ?? empty;
  const can = (p: 'manage' | 'view' | 'operate' | 'correct') => opts.permissions.includes(p);
  const levelOf = (warehouseId?: number | null) => levelRank[opts.warehouses.find((w) => w.id === warehouseId)?.level ?? 'none'];
  const warehouseOptions = (minLevel: 'view' | 'operate' | 'correct' = 'view', activeOnly = true) =>
    opts.warehouses.filter((w) => levelRank[w.level] >= levelRank[minLevel] && (!activeOnly || w.isActive)).map((w) => ({ value: String(w.id), label: w.code ? `${w.name} (${w.code})` : w.name }));
  return { ...opts, can, levelOf, warehouseOptions, loading: q.isLoading, error: q.error ? stockApiError(q.error) : null, refetch: q.refetch };
}

export function useStockItems() {
  const service = useStockService();
  const { isLoggedIn } = useAuthStore();
  const q = useQuery({ queryKey: ['stockItems'], queryFn: () => service.getItems({}), enabled: isLoggedIn, staleTime: 30000 });
  return { items: (q.data ?? []) as StockItem[], refetch: q.refetch };
}

export function useStockLocations() {
  const service = useStockService();
  const { isLoggedIn } = useAuthStore();
  const q = useQuery({ queryKey: ['stockLocations'], queryFn: () => service.getLocations(), enabled: isLoggedIn, staleTime: 30000 });
  return { locations: (q.data ?? []) as LocationNode[], refetch: q.refetch };
}

/** Stok değiştiren işlemlerden sonra ortak önbellekleri tazeler. */
export function useStockInvalidate() {
  const qc = useQueryClient();
  return () => {
    ['stockItems', 'stockLocations', 'stockOptions', 'stockRows', 'stockWarehouse', 'stockWarehouses', 'stockDocs', 'stockLoans', 'stockItemCard', 'memberStock', 'stockMovements', 'stockReports', 'stockConsume', 'stockSerials']
      .forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  };
}
