import * as XLSX from 'xlsx';
import type { LocationNode, OpeningRow, StockItem, StockOptions } from '~/services/stockManagementService';

export interface Col<T> { header: string; value: (r: T) => string | number | null | undefined; width?: number }

/** Listeyi Excel (.xlsx) olarak indirir. */
export function exportExcel<T>(fileName: string, sheet: string, cols: Col<T>[], rows: T[]) {
  const data = [cols.map((c) => c.header), ...rows.map((r) => cols.map((c) => c.value(r) ?? ''))];
  const ws = XLSX.utils.aoa_to_sheet(data);
  ws['!cols'] = cols.map((c) => ({ wch: c.width ?? Math.max(10, c.header.length + 2) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheet.slice(0, 31));
  XLSX.writeFile(wb, fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`);
}

export const OPENING_HEADERS = ['Ürün Kodu', 'Ürün Adı', 'Birim', 'Takip Türü', 'Kategori', 'Depo Kodu', 'Konum', 'Miktar', 'Seri No', 'Not'];

/** Açılış stoğu şablonu: doldurulacak sayfa + depo/konum ve malzeme kodları sayfaları. */
export function downloadOpeningTemplate(opts: StockOptions, items: StockItem[], locations: LocationNode[]) {
  const wb = XLSX.utils.book_new();
  const example = [
    OPENING_HEADERS,
    ['SND', 'Sandalye', 'Adet', 'Adet Bazlı Emanet', 'Mobilya', opts.warehouses[0]?.code ?? 'GM', 'Etkinlik Odası / A Rafı', 30, '', 'Örnek satır, silebilirsiniz'],
    ['PRJ', 'Projektör', 'Adet', 'Seri Numaralı Emanet', 'Elektronik', opts.warehouses[0]?.code ?? 'GM', '', 1, 'SN-0001', 'Örnek satır: seri numaralı ürünlerde her cihaz ayrı satır'],
  ];
  const ws = XLSX.utils.aoa_to_sheet(example);
  ws['!cols'] = [12, 26, 8, 22, 14, 12, 32, 10, 14, 30].map((wch) => ({ wch }));
  XLSX.utils.book_append_sheet(wb, ws, 'Açılış Stoğu');
  const places = [['Depo Kodu', 'Depo', 'Konum (Konum sütununa yazılacak)', 'Tür'],
    ...opts.warehouses.filter((w) => w.isActive).flatMap((w) => [
      [w.code ?? w.name, w.name, '(boş bırakın: doğrudan depo)', 'Depo'],
      ...locations.filter((l) => l.warehouseId === w.id && l.isActive).map((l) => [w.code ?? w.name, w.name, l.path, l.kindLabel]),
    ])];
  const ws2 = XLSX.utils.aoa_to_sheet(places); ws2['!cols'] = [{ wch: 12 }, { wch: 26 }, { wch: 40 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(wb, ws2, 'Depolar ve Konumlar');
  const mats = [['Ürün Kodu', 'Ürün Adı', 'Birim', 'Takip Türü', 'Kategori'], ...items.filter((i) => i.isActive).map((i) => [i.code, i.name, i.unit, i.trackingLabel, i.categoryName ?? ''])];
  const ws3 = XLSX.utils.aoa_to_sheet(mats); ws3['!cols'] = [{ wch: 12 }, { wch: 30 }, { wch: 8 }, { wch: 22 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, ws3, 'Malzemeler');
  const help = [['Açıklama'], ['Her satır bir ürünün bir konumdaki açılış miktarıdır.'], ['Ürün Kodu kayıtlı değilse Ürün Adı, Birim ve Takip Türü ile yeni malzeme kartı açılır.'],
    ['Takip Türü: Sarf, Adet Bazlı Emanet, Seri Numaralı Emanet'], ['Konum boşsa stok doğrudan depoya girer. Alt konumlar "Oda / Raf / Kat / Göz" biçiminde yazılır.'],
    ['Seri numaralı ürünlerde her cihaz ayrı satırdır ve Miktar 1 olmalıdır.'], ['İçe aktarmadan önce hatalar satır numarasıyla gösterilir; hatalı dosya kaydedilmez.']];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(help), 'Nasıl Doldurulur');
  XLSX.writeFile(wb, 'acilis-stogu-sablonu.xlsx');
}

const norm = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ').trim();

/** Açılış stoğu dosyasını okur (ilk sayfa). Satır numarası Excel'deki satırdır. */
export async function parseOpeningFile(file: File): Promise<OpeningRow[]> {
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, raw: false, defval: '' });
  if (!rows.length) return [];
  const head = (rows[0] as any[]).map((h) => norm(String(h)));
  const idx = (name: string) => head.indexOf(norm(name));
  const col = OPENING_HEADERS.map(idx);
  if (col[0] < 0 || col[5] < 0 || col[7] < 0) throw new Error('Şablon başlıkları bulunamadı. "Ürün Kodu", "Depo Kodu" ve "Miktar" sütunları zorunludur.');
  const get = (r: any[], i: number) => (i >= 0 ? String(r[i] ?? '').trim() : '');
  return rows.slice(1).map((r, i) => ({ r, rowNo: i + 2 }))
    .filter(({ r }) => (r as any[]).some((c) => String(c ?? '').trim() !== '') && !get(r, col[9]).startsWith('Örnek satır'))
    .map(({ r, rowNo }) => ({
      rowNo, itemCode: get(r, col[0]), itemName: get(r, col[1]), unit: get(r, col[2]), trackingType: get(r, col[3]), category: get(r, col[4]),
      warehouseCode: get(r, col[5]), locationPath: get(r, col[6]), quantity: get(r, col[7]), serialNo: get(r, col[8]), note: get(r, col[9]),
    }));
}
