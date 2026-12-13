import { useMemo } from 'react';
import { Select, Text } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useStockService, fmtQty } from '~/services/stockManagementService';
import { useStockOptions, useStockLocations } from './useStockOptions';

export interface Place { warehouseId: number | null; locationId: number | null }
const key = (w: number, l?: number | null) => `${w}:${l ?? 0}`;
const parse = (v: string | null): Place => {
  if (!v) return { warehouseId: null, locationId: null };
  const [w, l] = v.split(':').map(Number);
  return { warehouseId: w, locationId: l || null };
};

/**
 * Hedef konum seçimi: depo → (isteğe bağlı) oda / raf / kat / göz. Kullanıcı yalnızca kullandığı ayrıntı seviyesini seçer.
 * Yalnızca kullanıcının işlem yetkisi olan etkin depolar ve etkin konumlar listelenir.
 */
export function PlaceSelect({ value, onChange, label = 'Konum', warehouseId, required, description, error, minLevel = 'operate', size, placeholder }: {
  value: Place; onChange: (p: Place) => void; label?: string; warehouseId?: number | null; required?: boolean; description?: React.ReactNode;
  error?: React.ReactNode; minLevel?: 'view' | 'operate'; size?: 'xs' | 'sm'; placeholder?: string;
}) {
  const opts = useStockOptions();
  const { locations } = useStockLocations();
  const data = useMemo(() => opts.warehouses
    .filter((w) => w.isActive && (warehouseId == null || w.id === warehouseId) && (minLevel === 'view' || ['operate', 'correct'].includes(w.level)))
    .map((w) => ({
      group: w.name,
      items: [
        { value: key(w.id), label: `${w.name} · doğrudan depo` },
        ...locations.filter((l) => l.warehouseId === w.id && l.isActive).map((l) => ({ value: key(w.id, l.id), label: `${w.name} / ${l.path}` })),
      ],
    })), [opts.warehouses, locations, warehouseId, minLevel]);
  return (
    <Select label={label} required={required} description={description} error={error} searchable size={size} data={data}
      placeholder={placeholder ?? 'Depo veya konum seçin'} nothingFoundMessage="Konum bulunamadı" maxDropdownHeight={320}
      value={value.warehouseId ? key(value.warehouseId, value.locationId) : null} onChange={(v) => onChange(parse(v))} comboboxProps={{ withinPortal: true }} />
  );
}

/**
 * Kaynak konum seçimi: seçilen malzemenin stoğu olan konumlar, kullanılabilir (veya bakımdaki) miktarıyla.
 */
export function SourceSelect({ itemId, value, onChange, label = 'Kaynak konum', bucket = 'available', required, error, size, warehouseId }: {
  itemId?: number | null; value: Place; onChange: (p: Place) => void; label?: string; bucket?: 'available' | 'maintenance'; required?: boolean;
  error?: React.ReactNode; size?: 'xs' | 'sm'; warehouseId?: number | null;
}) {
  const service = useStockService();
  const opts = useStockOptions();
  const q = useQuery({ queryKey: ['stockRows', 'source', itemId], queryFn: () => service.getStock({ itemId }), enabled: !!itemId, staleTime: 5000 });
  const rows = (q.data ?? []).filter((r) => (bucket === 'available' ? r.available : r.maintenance) > 0
    && opts.levelOf(r.warehouseId) >= 2 && (warehouseId == null || r.warehouseId === warehouseId));
  const data = rows.map((r) => ({
    value: key(r.warehouseId, r.locationId),
    label: `${r.warehouseName}${r.locationId ? ' / ' + r.locationPath : ' · doğrudan depo'} — ${fmtQty(bucket === 'available' ? r.available : r.maintenance)} ${r.unit}`,
  }));
  const current = value.warehouseId ? key(value.warehouseId, value.locationId) : null;
  return (
    <Select label={label} required={required} error={error} size={size} searchable data={data} disabled={!itemId}
      placeholder={!itemId ? 'Önce malzeme seçin' : q.isLoading ? 'Yükleniyor…' : rows.length ? 'Stoğu olan konumu seçin' : 'Kullanılabilir stok yok'}
      value={current && data.some((d) => d.value === current) ? current : null} onChange={(v) => onChange(parse(v))}
      nothingFoundMessage={<Text size="sm">Bu malzemenin yetkili depolarda {bucket === 'available' ? 'kullanılabilir' : 'bakımdaki'} stoğu yok</Text>}
      comboboxProps={{ withinPortal: true }} maxDropdownHeight={300} />
  );
}

/** Bir konumdaki kullanılabilir miktar (kaynak seçiminden sonra satırda gösterilir). */
export function useAvailableAt(itemId?: number | null, place?: Place, bucket: 'available' | 'maintenance' = 'available') {
  const service = useStockService();
  const q = useQuery({ queryKey: ['stockRows', 'source', itemId], queryFn: () => service.getStock({ itemId }), enabled: !!itemId, staleTime: 5000 });
  const row = (q.data ?? []).find((r) => r.warehouseId === place?.warehouseId && (r.locationId ?? null) === (place?.locationId ?? null));
  return row ? (bucket === 'available' ? row.available : row.maintenance) : 0;
}
