import type { LineType, SaveItem, SaveWarehouse, TrackingType } from '~/services/stockManagementService';

/**
 * Stok ve Depo Yönetimi form doğrulamaları. Kurallar backend'deki InventoryValidation.cs ile aynıdır;
 * API yine de her isteği kendisi doğrular (stok bakiyesi, yetki ve kayıt varlığı yalnızca API'de kontrol edilir).
 */
export const LIMITS = {
  warehouseName: 150, warehouseCode: 20, address: 500, personName: 200, description: 500,
  locationName: 100, locationCode: 30, itemCode: 50, itemName: 200, itemDescription: 1000, categoryName: 150,
  org: 200, title: 200, phone: 30, activity: 300, purpose: 500, note: 1000, reason: 500,
  serialNo: 100, condition: 200, accessories: 300, lineNote: 500, maxLines: 500, maxShelfLevels: 50, maxShelfBins: 50,
  maxQuantity: 1_000_000_000,
} as const;

/** Tam sayı ile sayılan birimler: ondalıklı miktar girilemez. */
export const COUNT_UNITS = ['Adet', 'Paket', 'Koli', 'Kutu', 'Takım', 'Çift', 'Rulo', 'Şişe', 'Top'];
export const isCountUnit = (unit?: string | null) => !!unit && COUNT_UNITS.some((u) => u.toLocaleLowerCase('tr-TR') === unit.toLocaleLowerCase('tr-TR'));

const CODE_RX = /^[A-Z0-9ÇĞİÖŞÜ._/-]+$/;
const PHONE_RX = /^\+?[0-9 ()-]{7,20}$/;
const t = (s?: string | null) => (s ?? '').trim();

/** Alan → hata mesajı. Boş nesne: hata yok. */
export type FieldErrors = Record<string, string>;
export const hasErrors = (e: FieldErrors) => Object.keys(e).length > 0;
export const errorList = (e: FieldErrors) => Array.from(new Set(Object.values(e)));

export const required = (v: string | null | undefined, label: string) => (t(v) ? null : `${label} zorunludur.`);
export const maxLen = (v: string | null | undefined, n: number, label: string) => (t(v).length > n ? `${label} en fazla ${n} karakter olabilir.` : null);
const first = (...xs: (string | null | undefined)[]) => xs.find((x) => !!x) ?? null;
const put = (e: FieldErrors, key: string, msg: string | null) => { if (msg && !e[key]) e[key] = msg; };

export function quantityError(q: number | '' | null | undefined, unit?: string | null): string | null {
  if (q === '' || q == null || Number.isNaN(q)) return 'Miktar girin.';
  if (q <= 0) return 'Miktar sıfırdan büyük olmalıdır.';
  if (q > LIMITS.maxQuantity) return 'Miktar çok büyük.';
  if (Math.round(q * 1000) / 1000 !== q) return 'En fazla 3 ondalık basamak girilebilir.';
  if (isCountUnit(unit) && !Number.isInteger(q)) return `'${unit}' biriminde miktar tam sayı olmalıdır.`;
  return null;
}

export const codeError = (code: string, label: string, max: number) =>
  first(maxLen(code, max, label), t(code) && !CODE_RX.test(t(code).toLocaleUpperCase('tr-TR')) ? `${label} yalnızca harf, rakam ve . _ / - içerebilir (boşluk olmadan).` : null);

export const phoneError = (phone?: string | null) => (t(phone) && !PHONE_RX.test(t(phone)) ? 'Telefon numarası geçersiz (rakam, boşluk, +, -, parantez; 7-20 karakter).' : null);

/** YYYY-MM-DD karşılaştırması (Türkiye tarihi). */
export function dateError(date: string | null | undefined, today: string | null | undefined, label = 'Tarih'): string | null {
  if (!date) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < '2000-01-01') return `${label} geçersiz.`;
  if (today && date > today.slice(0, 10)) return `${label} bugünden ileri olamaz.`;
  return null;
}

/** Liste filtrelerinde başlangıç > bitiş kontrolü. */
export const rangeError = (from?: string | null, to?: string | null) => (from && to && from > to ? 'Başlangıç tarihi bitiş tarihinden sonra olamaz.' : null);

export function reasonError(reason: string, requiredReason = true, label = 'Gerekçe'): string | null {
  if (requiredReason && !t(reason)) return `${label} zorunludur.`;
  if (requiredReason && t(reason).length < 3) return `${label} en az 3 karakter olmalıdır.`;
  return maxLen(reason, LIMITS.reason, label);
}

// ------------------------------------------------------------------ Tanımlar
export function validateWarehouse(f: Partial<SaveWarehouse> & { name: string; code?: string | null }): FieldErrors {
  const e: FieldErrors = {};
  put(e, 'name', first(required(f.name, 'Depo adı'), maxLen(f.name, LIMITS.warehouseName, 'Depo adı')));
  put(e, 'code', codeError(f.code ?? '', 'Kısa kod', LIMITS.warehouseCode));
  put(e, 'address', maxLen(f.address, LIMITS.address, 'Adres'));
  put(e, 'description', maxLen(f.description, LIMITS.description, 'Açıklama'));
  return e;
}

export function validateLocation(name: string, code: string): FieldErrors {
  const e: FieldErrors = {};
  put(e, 'name', first(required(name, 'Ad'), maxLen(name, LIMITS.locationName, 'Ad')));
  put(e, 'code', maxLen(code, LIMITS.locationCode, 'Kod'));
  return e;
}

export function validateShelf(name: string, plan: { name: string; bins: string[] }[]): FieldErrors {
  const e: FieldErrors = {};
  put(e, 'name', first(required(name, 'Raf adı'), maxLen(name, LIMITS.locationName, 'Raf adı')));
  if (plan.length > LIMITS.maxShelfLevels) put(e, 'levels', `Bir rafta en çok ${LIMITS.maxShelfLevels} kat olabilir.`);
  const levelNames = new Set<string>();
  plan.forEach((l, i) => {
    const ln = t(l.name) || `${i + 1}. Kat`;
    const key = ln.toLocaleLowerCase('tr-TR');
    if (levelNames.has(key)) put(e, `level.${i}`, `'${ln}' kat adı birden fazla kez kullanılmış.`);
    levelNames.add(key);
    if (ln.length > LIMITS.locationName) put(e, `level.${i}`, `${i + 1}. kat adı çok uzun.`);
    if (l.bins.length > LIMITS.maxShelfBins) put(e, `level.${i}`, `${ln}: bir katta en çok ${LIMITS.maxShelfBins} göz olabilir.`);
    const bins = new Set<string>();
    l.bins.forEach((b, j) => {
      const bn = (t(b) || `${i + 1}-${j + 1}`).toLocaleLowerCase('tr-TR');
      if (bins.has(bn)) put(e, `bin.${i}.${j}`, `${ln}: '${t(b)}' göz adı tekrar ediyor.`);
      bins.add(bn);
      if (t(b).length > LIMITS.locationName) put(e, `bin.${i}.${j}`, `${ln}: göz adı çok uzun.`);
    });
  });
  return e;
}

export function validateItem(f: SaveItem, units: string[]): FieldErrors {
  const e: FieldErrors = {};
  put(e, 'name', first(required(f.name, 'Ürün adı'), maxLen(f.name, LIMITS.itemName, 'Ürün adı')));
  put(e, 'code', first(required(f.code, 'Ürün kodu'), codeError(f.code, 'Ürün kodu', LIMITS.itemCode)));
  put(e, 'unit', first(required(f.unit, 'Ölçü birimi'), units.length && !units.includes(f.unit) ? 'Geçersiz ölçü birimi.' : null));
  if (!['consumable', 'quantityLoan', 'serialLoan'].includes(f.trackingType)) put(e, 'trackingType', 'Takip türü seçin.');
  if (f.categoryId && t(f.newCategoryName)) put(e, 'newCategory', 'Kategori seçin veya yeni kategori yazın; ikisi birlikte olamaz.');
  put(e, 'newCategory', maxLen(f.newCategoryName, LIMITS.categoryName, 'Yeni kategori adı'));
  put(e, 'description', maxLen(f.description, LIMITS.itemDescription, 'Açıklama'));
  return e;
}

// ------------------------------------------------------------------ Fişler
export interface DocLineInput {
  key: string; itemId: number | null; lineType: LineType; quantity: number | ''; serialIds: string[]; serialNumbers: string[];
  source: { warehouseId: number | null; locationId: number | null }; target: { warehouseId: number | null; locationId: number | null };
  loanKind: 'temporary' | 'assignment'; dueDate: string; condition: string; accessories: string; note: string; reason: string;
}
export interface DocHeaderInput {
  docType: 'issue' | 'receipt' | 'transfer' | 'adjustment'; kind: 'member' | 'person' | 'unit'; memberId: number | null; name: string; org: string; title: string;
  phone: string; actual: string; activity: string; purpose: string; deliveredByTitle: string; note: string; date: string; reason: string;
}
export const needsSource = (lt: LineType) => ['loan', 'consume', 'transfer', 'adjustOut', 'toMaintenance', 'fromMaintenance', 'scrap'].includes(lt);
/** Hedefi zorunlu satır türleri (bakımdan çıkışta hedef boşsa aynı konuma döner). */
export const requiresTarget = (lt: LineType) => ['in', 'adjustIn', 'transfer'].includes(lt);

/**
 * Fiş formu. post=false (taslak) yalnızca biçim ve miktar kurallarını; post=true tamlığı da (teslim alan, depo, seri, iade tarihi, gerekçe) denetler.
 * availableOf: satırın kaynak konumundaki kullanılabilir miktar (bilinmiyorsa undefined).
 * Anahtarlar: header alanları ('recipient', 'actual', 'phone', 'date', ...) ve satırlar için `${line.key}.${alan}`.
 */
export function validateDocument(h: DocHeaderInput, lines: DocLineInput[], post: boolean, today: string,
  itemOf: (id: number) => { name: string; unit: string; trackingType: TrackingType; isActive: boolean } | undefined,
  availableOf?: (l: DocLineInput) => number | undefined): FieldErrors {
  const e: FieldErrors = {};
  put(e, 'date', dateError(h.date, today, 'Fiş tarihi'));
  put(e, 'note', maxLen(h.note, LIMITS.note, 'Fiş notu'));
  put(e, 'reason', maxLen(h.reason, LIMITS.reason, 'Gerekçe'));
  if (h.docType === 'issue') {
    if (post && h.kind === 'member' && !h.memberId) put(e, 'recipient', 'Teslim alan üyeyi seçin.');
    if (post && h.kind !== 'member' && !t(h.name)) put(e, 'recipient', h.kind === 'unit' ? 'Kurum / birim adını yazın.' : 'Teslim alanın adını yazın.');
    put(e, 'recipient', maxLen(h.name, LIMITS.personName, 'Teslim alan'));
    if (post && h.kind === 'unit' && !t(h.actual)) put(e, 'actual', 'Kurum adına teslimi fiilen alan kişiyi yazın.');
    put(e, 'actual', maxLen(h.actual, LIMITS.personName, 'Teslimi fiilen alan'));
    put(e, 'org', maxLen(h.org, LIMITS.org, 'Kurum'));
    put(e, 'title', maxLen(h.title, LIMITS.title, 'Görev / unvan'));
    put(e, 'phone', first(maxLen(h.phone, LIMITS.phone, 'Telefon'), phoneError(h.phone)));
    put(e, 'activity', maxLen(h.activity, LIMITS.activity, 'Faaliyet'));
    put(e, 'purpose', maxLen(h.purpose, LIMITS.purpose, 'Kullanım amacı'));
    put(e, 'deliveredByTitle', maxLen(h.deliveredByTitle, LIMITS.title, 'Teslim edenin görevi'));
  }
  const filled = lines.filter((l) => l.itemId);
  if (filled.length === 0) put(e, 'lines', 'En az bir ürün satırı girin.');
  if (filled.length > LIMITS.maxLines) put(e, 'lines', `Bir fişte en çok ${LIMITS.maxLines} satır olabilir.`);
  const serialIds = new Set<string>();
  const serialNos = new Set<string>();
  const docDate = h.date || today;
  // Aynı kaynaktan aynı malzeme için toplam çıkış (satırlar ayrı ayrı uygun olsa da toplam stoğu aşmasın)
  const outTotals = new Map<string, number>();
  lines.forEach((l, i) => {
    const k = (f: string) => `${l.key}.${f}`;
    const n = `${i + 1}. satır`;
    if (!l.itemId) { if (lines.length > 1 || post) put(e, k('item'), `${n}: malzeme seçin.`); return; }
    const it = itemOf(l.itemId);
    if (!it) { put(e, k('item'), `${n}: malzeme bulunamadı.`); return; }
    if (!it.isActive && h.docType !== 'adjustment') put(e, k('item'), `${n}: ${it.name} pasif; fişe eklenemez.`);
    const serial = it.trackingType === 'serialLoan';
    const src = needsSource(l.lineType);
    if (serial) {
      if (src) {
        if (post && l.serialIds.length === 0) put(e, k('serial'), `${n}: cihaz seri numarasını seçin.`);
        l.serialIds.forEach((s) => { if (serialIds.has(s)) put(e, k('serial'), `${n}: aynı cihaz fişte birden fazla kez seçilmiş.`); serialIds.add(s); });
      } else {
        if (post && l.serialNumbers.length === 0) put(e, k('serial'), `${n}: her cihazın seri numarasını girin.`);
        l.serialNumbers.forEach((s) => {
          const key = t(s).toLocaleUpperCase('tr-TR');
          if (key.length > LIMITS.serialNo) put(e, k('serial'), `${n}: seri numarası en fazla ${LIMITS.serialNo} karakter olabilir.`);
          if (serialNos.has(key)) put(e, k('serial'), `${n}: '${t(s)}' seri numarası tekrar ediyor.`);
          serialNos.add(key);
        });
      }
    } else {
      const qe = quantityError(l.quantity, it.unit);
      if (qe) put(e, k('quantity'), `${n}: ${qe}`);
      else if (src && l.source.warehouseId && availableOf) {
        const placeKey = `${l.itemId}|${l.source.warehouseId}|${l.source.locationId ?? 0}|${['fromMaintenance', 'scrap'].includes(l.lineType) ? 'm' : 'a'}`;
        const total = (outTotals.get(placeKey) ?? 0) + Number(l.quantity);
        outTotals.set(placeKey, total);
        const avail = availableOf(l);
        if (avail !== undefined && total > avail) put(e, k('quantity'), `${n}: kaynak konumdaki miktarı aşıyor (mevcut ${avail.toLocaleString('tr-TR')} ${it.unit}).`);
      }
    }
    put(e, k('condition'), maxLen(l.condition, LIMITS.condition, `${n} kondisyon`));
    put(e, k('accessories'), maxLen(l.accessories, LIMITS.accessories, `${n} aksesuar`));
    put(e, k('note'), maxLen(l.note, LIMITS.lineNote, `${n} satır notu`));
    put(e, k('reason'), maxLen(l.reason, LIMITS.reason, `${n} gerekçe`));
    if (l.lineType === 'loan') {
      if (it.trackingType === 'consumable') put(e, k('item'), `${n}: sarf malzemesi emanet verilemez.`);
      if (post && l.loanKind === 'temporary' && !l.dueDate) put(e, k('dueDate'), `${n}: emanet için iade tarihi zorunludur.`);
      if (l.dueDate && l.dueDate < docDate) put(e, k('dueDate'), `${n}: iade tarihi teslim tarihinden önce olamaz.`);
    }
    if (l.lineType === 'consume' && it.trackingType !== 'consumable') put(e, k('item'), `${n}: emanet türündeki malzemede sarf çıkışı yapılamaz.`);
    if (!post) return;
    if (src && !l.source.warehouseId) put(e, k('source'), `${n}: kaynak konumu seçin.`);
    if (requiresTarget(l.lineType) && !l.target.warehouseId) put(e, k('target'), `${n}: ${l.lineType === 'transfer' ? 'hedef' : 'giriş'} konumunu seçin.`);
    if (l.lineType === 'transfer' && l.source.warehouseId && l.source.warehouseId === l.target.warehouseId && (l.source.locationId ?? null) === (l.target.locationId ?? null))
      put(e, k('target'), `${n}: kaynak ve hedef konum aynı.`);
    if (['adjustIn', 'adjustOut', 'scrap'].includes(l.lineType) && !t(l.reason) && !t(h.reason)) put(e, k('reason'), `${n}: gerekçe zorunludur.`);
  });
  return e;
}

// ------------------------------------------------------------------ İade
export interface ReturnPick { on: boolean; qty: number | ''; cond: 'good' | 'damaged' | 'lost'; reason: string }
export function validateReturn(args: {
  loans: { id: number; itemName: string; unit: string; remaining: number; serialNo?: string | null; owner: string }[];
  consumes: { lineId: number; itemName: string; unit: string; returnable: number; owner: string }[];
  picks: Record<string, ReturnPick>; target: { warehouseId: number | null }; date: string; today: string; actual: string; title: string; note: string;
}): FieldErrors {
  const e: FieldErrors = {};
  put(e, 'date', dateError(args.date, args.today, 'İade tarihi'));
  put(e, 'actual', maxLen(args.actual, LIMITS.personName, 'İadeyi getiren'));
  put(e, 'title', maxLen(args.title, LIMITS.title, 'Görevi'));
  put(e, 'note', maxLen(args.note, LIMITS.note, 'Not'));
  let count = 0; let needTarget = false;
  const owners = new Set<string>();
  for (const l of args.loans) {
    const p = args.picks[`L${l.id}`]; if (!p?.on) continue;
    count++; owners.add(l.owner);
    if (p.cond !== 'lost') needTarget = true;
    if (!l.serialNo) {
      const qe = quantityError(p.qty, l.unit);
      if (qe) put(e, `L${l.id}`, `${l.itemName}: ${qe}`);
      else if (Number(p.qty) > l.remaining) put(e, `L${l.id}`, `${l.itemName}: açık miktar ${l.remaining.toLocaleString('tr-TR')}; daha fazlası iade alınamaz.`);
    }
    if (p.cond === 'lost') put(e, `L${l.id}.reason`, reasonError(p.reason, true, `${l.itemName}: kayıp gerekçesi`));
    else put(e, `L${l.id}.reason`, maxLen(p.reason, LIMITS.reason, `${l.itemName}: gerekçe`));
  }
  for (const c of args.consumes) {
    const p = args.picks[`C${c.lineId}`]; if (!p?.on) continue;
    count++; owners.add(c.owner); needTarget = true;
    const qe = quantityError(p.qty, c.unit);
    if (qe) put(e, `C${c.lineId}`, `${c.itemName}: ${qe}`);
    else if (Number(p.qty) > c.returnable) put(e, `C${c.lineId}`, `${c.itemName}: en çok ${c.returnable.toLocaleString('tr-TR')} ${c.unit} iade alınabilir.`);
  }
  if (count === 0) put(e, 'lines', 'İade alınacak en az bir satır seçin.');
  if (owners.size > 1) put(e, 'lines', 'Bir iade fişinde yalnızca aynı kişiye / kuruma ait satırlar olabilir. Farklı kişiler için ayrı iade alın.');
  if (needTarget && !args.target.warehouseId) put(e, 'target', 'İade alınacak depo / konumu seçin.');
  return e;
}

// ------------------------------------------------------------------ Ürün talepleri (InventoryValidation.Request / Review ile aynı)
export const MAX_REQUEST_LINES = 100;
export interface RequestLineInput { key: string; mode: 'catalog' | 'manual'; itemId: number | null; itemName: string; unit: string; quantity: number | ''; note: string }

/** Talep eden formu (Ürün Taleplerim). Anahtarlar: başlık alanları ve `${line.key}.${alan}`. */
export function validateRequest(h: { activity: string; purpose: string; neededBy: string; phone: string; note: string }, lines: RequestLineInput[], today: string,
  unitOf: (l: RequestLineInput) => string | undefined, availableOf?: (l: RequestLineInput) => number | undefined): FieldErrors {
  const e: FieldErrors = {};
  if (!t(h.activity) && !t(h.purpose)) put(e, 'purpose', 'Faaliyet veya kullanım amacını yazın.');
  put(e, 'activity', maxLen(h.activity, LIMITS.activity, 'Faaliyet'));
  put(e, 'purpose', maxLen(h.purpose, LIMITS.purpose, 'Kullanım amacı'));
  put(e, 'note', maxLen(h.note, LIMITS.note, 'Not'));
  put(e, 'phone', first(maxLen(h.phone, LIMITS.phone, 'Telefon'), phoneError(h.phone)));
  if (h.neededBy) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(h.neededBy)) put(e, 'neededBy', 'İhtiyaç tarihi geçersiz.');
    else if (today && h.neededBy < today) put(e, 'neededBy', 'İhtiyaç tarihi bugünden önce olamaz.');
  }
  if (lines.length === 0) put(e, 'lines', 'En az bir ürün ekleyin.');
  if (lines.length > MAX_REQUEST_LINES) put(e, 'lines', `Bir talepte en çok ${MAX_REQUEST_LINES} satır olabilir.`);
  const seen = new Set<string>();
  lines.forEach((l, i) => {
    const k = (f: string) => `${l.key}.${f}`;
    const n = `${i + 1}. satır`;
    if (l.mode === 'catalog' && !l.itemId) put(e, k('item'), `${n}: ürün seçin (listede yoksa "Listede yok" seçeneğiyle yazın).`);
    if (l.mode === 'manual') put(e, k('item'), first(required(l.itemName, `${n}: ürün adı`), maxLen(l.itemName, LIMITS.itemName, `${n}: ürün adı`)));
    const qe = quantityError(l.quantity, unitOf(l));
    if (qe) put(e, k('quantity'), `${n}: ${qe}`);
    // Stoktan fazla talep edilemez (katalog ürünü; API ile aynı kural)
    else if (l.mode === 'catalog' && availableOf) put(e, k('quantity'), stockLimitError(l.quantity, availableOf(l), unitOf(l) ?? 'Adet', `${n}`, 'talep edilen'));
    put(e, k('note'), maxLen(l.note, LIMITS.lineNote, `${n} açıklama`));
    const key = l.mode === 'catalog' ? (l.itemId ? `#${l.itemId}` : '') : t(l.itemName).toLocaleLowerCase('tr-TR');
    if (key && seen.has(key)) put(e, k('item'), `${n}: aynı ürün birden fazla satırda; miktarı tek satırda birleştirin.`);
    if (key) seen.add(key);
  });
  return e;
}

export interface ReviewLineInput { key: string; id?: number | null; itemId: number | null; itemName: string; unit: string; requestedQuantity: number | ''; approvedQuantity: number | ''; adminNote: string }

/** Gelen Talepler: güncelle / onayla / reddet. */
export function validateReview(status: 'pending' | 'approved' | 'rejected', adminNote: string, lines: ReviewLineInput[],
  itemOf: (id: number) => { name: string; unit: string; isActive: boolean } | undefined, availableOf?: (itemId: number) => number | undefined): FieldErrors {
  const e: FieldErrors = {};
  put(e, 'adminNote', maxLen(adminNote, LIMITS.note, 'Değerlendirme notu'));
  if (status === 'rejected' && t(adminNote).length < 3) put(e, 'adminNote', 'Reddetme gerekçesini yazın (en az 3 karakter); talep eden bu notu görür.');
  if (lines.length === 0) put(e, 'lines', 'Talepte en az bir satır olmalıdır.');
  let total = 0;
  const seen = new Set<string>();
  lines.forEach((l, i) => {
    const k = (f: string) => `${l.key}.${f}`;
    const it = l.itemId ? itemOf(l.itemId) : undefined;
    const unit = it?.unit ?? l.unit;
    const n = `${i + 1}. satır (${it?.name ?? (t(l.itemName) || 'ürün')})`;
    if (!l.itemId && !t(l.itemName)) put(e, k('item'), `${i + 1}. satır: ürün seçin veya adını yazın.`);
    const rq = quantityError(l.requestedQuantity, unit);
    if (rq) put(e, k('requested'), `${n} talep: ${rq}`);
    if (l.approvedQuantity !== '' && l.approvedQuantity > 0) {
      const aq = quantityError(l.approvedQuantity, unit);
      if (aq) put(e, k('approved'), `${n} onay: ${aq}`);
    }
    if (status === 'approved') {
      if (l.approvedQuantity === '') put(e, k('approved'), `${n}: onay miktarını girin (verilmeyecekse 0).`);
      else if (l.approvedQuantity > 0 && !l.itemId) put(e, k('item'), `${n}: onaylanan satırı katalogdaki bir malzemeyle eşleyin (teslim fişi için gerekli).`);
      else if (l.approvedQuantity > 0 && it && !it.isActive) put(e, k('item'), `${n}: malzeme pasif; teslim edilemez.`);
      total += l.approvedQuantity === '' ? 0 : l.approvedQuantity;
    }
    // Stoktan fazla onaylanamaz / güncellenemez (onay miktarı yoksa talep miktarı); reddetmede kontrol edilmez
    if (status !== 'rejected' && l.itemId && availableOf) {
      const approvedGiven = l.approvedQuantity !== '';
      const q = approvedGiven ? l.approvedQuantity : l.requestedQuantity;
      put(e, k(approvedGiven ? 'approved' : 'requested'), stockLimitError(q, availableOf(l.itemId), unit, n, approvedGiven ? 'onaylanan' : 'talep edilen'));
    }
    put(e, k('adminNote'), maxLen(l.adminNote, LIMITS.lineNote, `${n} not`));
    const key = l.itemId ? `#${l.itemId}` : t(l.itemName).toLocaleLowerCase('tr-TR');
    if (key && seen.has(key)) put(e, k('item'), `${n}: aynı malzeme birden fazla satırda; tek satırda birleştirin.`);
    if (key) seen.add(key);
  });
  if (status === 'approved' && lines.length && total <= 0) put(e, 'lines', 'Onay için en az bir satırda sıfırdan büyük onay miktarı olmalı; hiçbiri verilmeyecekse talebi reddedin.');
  return e;
}

// ------------------------------------------------------------------ Stok uyarısı (engellemez; API stockWarnings ile aynı metin)
/** Miktar kullanılabilir stoktan fazlaysa uyarı metni, değilse null. available bilinmiyorsa (katalog dışı ürün) null. */
export function stockShortage(qty: number | '' | null | undefined, available: number | null | undefined, unit: string, name?: string): string | null {
  if (qty === '' || qty == null || available == null || qty <= 0 || qty <= available) return null;
  const n = (x: number) => x.toLocaleString('tr-TR', { maximumFractionDigits: 3 });
  const head = name ? `${name}: ` : '';
  return available <= 0 ? `${head}stokta hiç yok (istenen ${n(qty)} ${unit}).` : `${head}stokta ${n(available)} ${unit} var; ${n(qty - available)} ${unit} fazla.`;
}

/** Stok sınırı hatası (InventoryService.StockLimit ile aynı metin). available bilinmiyorsa null. */
export function stockLimitError(qty: number | '' | null | undefined, available: number | null | undefined, unit: string, label: string, what: string): string | null {
  if (qty === '' || qty == null || available == null || qty <= 0 || qty <= available) return null;
  const n = (x: number) => x.toLocaleString('tr-TR', { maximumFractionDigits: 3 });
  return available <= 0 ? `${label}: stokta yok; ${what} miktar ${n(qty)} ${unit}.` : `${label}: ${what} miktar (${n(qty)} ${unit}) stoktaki miktardan fazla. En çok ${n(available)} ${unit} olabilir.`;
}
