import { createApi } from './api';
import { useAuthStore } from '~/authContext';
import { parseModules } from '~/utils/routePermissions';

// Duyurular (AnnouncementController).
// Üye paneli: listeleme + il filtresi. Diğer paneller: "announcement" modülü ile yönetim; güncelleme / silme ekleyen kişi veya admin.
export const ANNOUNCEMENT_MODULE = 'announcement';

export interface Announcement {
  id: number;
  title: string;
  provinceId: number;
  provinceName?: string | null;
  link: string;
  /** Türkiye saatiyle yyyy-MM-ddTHH:mm */
  announcementDate: string;
  /** Tarih / saat geçti: hiçbir değişiklik yapılamaz, listede gri görünür. */
  isExpired: boolean;
  createdByUserId: number;
  createdByName: string;
  createdAt: string;
  updatedAt?: string | null;
  /** Oturumdaki kişi güncelleyip silebilir mi (ekleyen / admin ve tarihi geçmemiş; sunucu belirler). */
  canEdit: boolean;
}

export interface SaveAnnouncement {
  title: string;
  provinceId: number | null;
  link: string;
  /** yyyy-MM-ddTHH:mm */
  announcementDate: string;
}

export interface AnnouncementOption { value: number; label: string }

/** Ekleme yetkisi (ekrandaki butonlar için; asıl kontrol sunucuda). */
export const canManageAnnouncements = (user: any): boolean =>
  !!user && user.userType !== 'memberLogin' && user.principalType !== 'member'
  && (user.fullAccess === true || parseModules(user.moduleRoles).has(ANNOUNCEMENT_MODULE));

const pad = (n: number) => String(n).padStart(2, '0');

/** DateTimePicker değeri (Date veya "YYYY-MM-DD HH:mm:ss") → "YYYY-MM-DDTHH:mm" */
export const toApiDateTime = (v: any): string | null => {
  if (!v) return null;
  if (v instanceof Date) return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}T${pad(v.getHours())}:${pad(v.getMinutes())}`;
  const s = String(v).trim().replace(' ', 'T');
  return s.length >= 16 ? s.slice(0, 16) : s.length === 10 ? `${s}T00:00` : null;
};

/** "YYYY-MM-DDTHH:mm" → "DD.MM.YYYY HH:mm" */
export const formatAnnouncementDate = (d?: string | null): string => {
  if (!d) return '-';
  const [date, time = ''] = d.replace(' ', 'T').split('T');
  const [y, m, day] = date.split('-');
  return y && m && day ? `${day}.${m}.${y} ${time.slice(0, 5)}`.trim() : d;
};

/** Sunucu hata mesajı (Response.errors) */
export const announcementError = (e: any, fallback = 'Bir hata oluştu!'): string =>
  e?.errors?.[0] ?? e?.Errors?.[0] ?? e?.message ?? fallback;

export function useAnnouncementService() {
  const { getCurrentToken, logout } = useAuthStore();
  const api = createApi(getCurrentToken() ?? undefined, logout);
  const base = '/announcement';
  return {
    list: async (provinceId?: number | null) =>
      (await api.get(base, { params: provinceId ? { provinceId } : {} })).data.data as Announcement[],
    provinces: async () => (await api.get(`${base}/provinces`)).data.data as AnnouncementOption[],
    create: async (data: SaveAnnouncement) => (await api.post(base, data)).data.data as Announcement,
    update: async (id: number, data: SaveAnnouncement) => (await api.put(`${base}/${id}`, data)).data.data as Announcement,
    remove: async (id: number) => (await api.delete(`${base}/${id}`)).data.data as boolean,
  };
}
