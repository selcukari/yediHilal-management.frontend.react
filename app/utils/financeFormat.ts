import dayjs from 'dayjs';
import type { BalanceGroup, RecordStatus, RecordType } from '~/services/financeManagementService';

const moneyFmt = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', minimumFractionDigits: 2 });
export const formatMoney = (v: number | null | undefined) => moneyFmt.format(Number(v ?? 0));
export const formatDay = (v?: string | null) => (v ? dayjs(v).format('DD.MM.YYYY') : '-');
export const toApiDate = (v?: string | Date | null) => (v ? dayjs(v).format('YYYY-MM-DD') : undefined);
export const today = () => dayjs().format('YYYY-MM-DD');

export const recordTypeLabel: Record<RecordType, string> = { income: 'Gelir', expense: 'Gider', transfer: 'Transfer' };
export const statusLabel: Record<RecordStatus, string> = { draft: 'Taslak', posted: 'Kesinleşmiş', cancelled: 'İptal' };
export const statusColor: Record<RecordStatus, string> = { draft: 'gray', posted: 'green', cancelled: 'red' };
export const balanceGroupLabel: Record<BalanceGroup, string> = { available: 'Kullanılabilir bakiye', pending: 'Bekleyen (POS, çek)', other: 'Ayrı izlenen' };
export const balanceGroupColor: Record<BalanceGroup, string> = { available: 'blue', pending: 'orange', other: 'grape' };
export const balanceGroupOptions = (Object.keys(balanceGroupLabel) as BalanceGroup[]).map((value) => ({ value, label: balanceGroupLabel[value] }));
export const movementKindLabel: Record<string, string> = {
  income: 'Giriş', expense: 'Çıkış', transferOut: 'Transfer çıkışı', transferIn: 'Transfer girişi', reversal: 'İptal (ters kayıt)', opening: 'Açılış',
};
export const historyActionLabel: Record<string, string> = {
  created: 'Oluşturuldu', updated: 'Düzenlendi', posted: 'Kesinleştirildi', cancelled: 'İptal edildi', copied: 'Kopyalandı', deleted: 'Silindi',
};
export const partyRoleOptions = [
  { value: 'member', label: 'Üye' }, { value: 'donor', label: 'Bağışçı' }, { value: 'supplier', label: 'Tedarikçi' },
  { value: 'referrer', label: 'Referans' }, { value: 'employee', label: 'Personel' }, { value: 'other', label: 'Diğer' },
];
export const monthOptions = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
  .map((label, i) => ({ value: String(i + 1), label }));
export const duesLabel = (y?: number | null, m?: number | null) => (y && m ? `${monthOptions[m - 1].label} ${y}` : '-');

/** Çift gönderimi önlemek için form başına benzersiz anahtar. */
export const newIdempotencyKey = () =>
  (typeof crypto !== 'undefined' && 'randomUUID' in crypto) ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

// ---- Hesap planı / borç-alacak / üye finansı
export const ledgerKindLabel: Record<string, string> = { cashBank: 'Kasa/Banka', income: 'Gelir', expense: 'Gider' };
export const ledgerKindColor: Record<string, string> = { cashBank: 'blue', income: 'teal', expense: 'red' };
export const natureLabel: Record<string, string> = { group: 'Grup', detail: 'Detay' };
export const reportEffectLabel: Record<string, string> = {
  normal: 'Normal', financing: 'Finansman (gelir/gider sayılmaz)', carryOver: 'Önceki yıldan devir (gelir/gider sayılmaz)',
};
export const directionLabel: Record<string, string> = { receivable: 'Alacak (bize borçlu)', payable: 'Borç (biz borçluyuz)' };
export const directionColor: Record<string, string> = { receivable: 'teal', payable: 'orange' };
export const itemTypeLabel: Record<string, string> = {
  dues: 'Aidat tahakkuku', supplierDebt: 'Tedarikçi borcu', memberDebt: 'Üyeye borç', advance: 'Avans', pledge: 'Bağış taahhüdü', loan: 'Borç para', other: 'Diğer',
};
export const itemTypeOptions = (direction: 'receivable' | 'payable') =>
  (direction === 'receivable' ? ['dues', 'pledge', 'advance', 'loan', 'other'] : ['supplierDebt', 'memberDebt', 'loan', 'advance', 'other'])
    .map((value) => ({ value, label: itemTypeLabel[value] }));
export const itemStatusLabel: Record<string, string> = { open: 'Ödenmedi', partial: 'Kısmi', closed: 'Ödendi', cancelled: 'İptal' };
export const itemStatusColor: Record<string, string> = { open: 'red', partial: 'yellow', closed: 'green', cancelled: 'gray' };
export const duesStatusLabel: Record<string, string> = { unpaid: 'Ödenmedi', partial: 'Kısmi', paid: 'Ödendi', inProgress: 'Dönem devam ediyor' };
export const duesStatusColor: Record<string, string> = { unpaid: 'red', partial: 'yellow', paid: 'green', inProgress: 'blue' };
export const statementLineLabel: Record<string, string> = {
  accrual: 'Aidat / borç tahakkuku', collection: 'Tahsilat', memberDebt: 'Üyeye borç kaydı', payment: 'Üyeye ödeme', donation: 'Bağış', other: 'Diğer',
};
/** Hesap kodunu sayısal parçalara göre sıralamak için anahtar (100.2 < 100.10). */
export const codeSortKey = (c?: string | null) => (c ?? '').split('.').map((x) => x.padStart(6, '0')).join('.');

/**
 * Ekranlarda finans düğmelerini göstermek için (asıl kontrol sunucudadır).
 * Kural sunucuyla aynı: 'finance' modül yetkisi veya roleId 2/3 dışında bir yönetici rolü. Üye girişleri hariç.
 */
export const canUseFinance = (user: any): boolean => {
  if (!user) return false;
  const modules = String(user.moduleRoles ?? '');
  if (/(^|[^a-z-])finance($|[^a-z-])/i.test(modules)) return true;
  const role = Number(user.roleId);
  return Number.isFinite(role) && role > 0 && role !== 2 && role !== 3;
};
