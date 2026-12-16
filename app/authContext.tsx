import { create } from 'zustand';
import { createApi, setUnauthorizedHandler } from './services/api';

/**
 * Oturum yönetimi (güvenli sürüm)
 *
 * - Token tarayıcıda TUTULMAZ: giriş başarılıysa API token'ı HttpOnly çereze yazar; JavaScript bu çereze erişemez
 *   (XSS ile çalınamaz). Tarayıcı çerezi her API isteğinde kendisi gönderir (api.ts → withCredentials).
 * - Kullanıcı bilgisi (id, ad, roleId, moduleRoles, userType, il...) localStorage'da TUTULMAZ; yalnızca bellekte durur ve
 *   her açılışta sunucudan alınır: GET api/User/me. Böylece tarayıcıda değiştirilemez; değiştirilse bile sunucu kendi
 *   kayıtlarına göre yetki ve kapsam uygular.
 * - Şifre adres satırında gitmez: giriş POST + istek gövdesi.
 */

/** Sunucunun döndürdüğü oturum bilgisi (api/User/me). */
export interface SessionUser {
  id: number;
  fullName: string;
  email: string;
  /** userLogin | branchLogin | universiteLogin | memberLogin */
  userType: string;
  /** user | member */
  principalType: string;
  roleId: number;
  moduleRoles?: string | null;
  countryId?: number | null;
  provinceId?: number | null;
  phone?: string | null;
  countryCode?: string | null;
  fullAccess: boolean;
}

interface AuthState {
  /** SessionUser | null — mevcut ekranlarla uyum için gevşek tip (alanlar SessionUser ile aynı). */
  currentUser: any;
  /** Giriş / çıkış isteği sürüyor */
  loading: boolean;
  isLoggedIn: boolean;
  /** Oturum sunucudan kontrol edildi mi (ilk /me isteği bitti mi). Bitmeden giriş sayfasına yönlendirme yapılmaz. */
  authChecked: boolean;
  login: (email: string, password: string, loginType: string, dutyId?: string, userType?: string) => Promise<boolean|any>;
  memberLogin: (email: string, password: string) => Promise<boolean|any>;
  /** Kullanıcının "Çıkış yap" işlemi: oturum hemen kapanır, sunucuda çerez silinir (bir kez). */
  logout: (onLogout?: () => void) => Promise<void>;
  /** Oturum düştü (401): yalnızca yerelde kapatılır, sunucuya istek atılmaz. Birden fazla 401 tek işleme iner. */
  sessionExpired: () => void;
  /** Eski kodla uyumluluk: token artık çerezde, JavaScript'e verilmez → her zaman null. */
  getCurrentToken: () => string | null;
  /** Oturumu sunucudan yükler (GET api/User/me). Aynı anda birden fazla çağrı tek isteğe iner. */
  initializeAuth: (force?: boolean) => Promise<void>;
}

const api = createApi();
const controller = () => import.meta.env.VITE_APP_API_USER_CONTROLLER;

let pendingMe: Promise<void> | null = null;
let pendingLogout: Promise<void> | null = null;

const unwrap = (res: any) => res?.data?.data ?? res?.data?.Data ?? null;

export const useAuthStore = create<AuthState>((set, get) => ({
  currentUser: null,
  loading: false,
  isLoggedIn: false,
  authChecked: false,

  initializeAuth: (force = false) => {
    if (typeof window === 'undefined') return Promise.resolve();
    if (!force && get().authChecked) return Promise.resolve();
    if (pendingMe) return pendingMe;
    pendingMe = (async () => {
      try {
        const res = await api.get(`/${controller()}/me`);
        const user = unwrap(res) as SessionUser | null;
        set({ currentUser: user, isLoggedIn: !!user });
      } catch {
        // 401: oturum yok / süresi dolmuş
        set({ currentUser: null, isLoggedIn: false });
      } finally {
        set({ authChecked: true });
        pendingMe = null;
      }
    })();
    return pendingMe;
  },

  // loginType: ekranda kullanılan giriş türü (userLogin | branchLogin | universiteLogin)
  // userType : API'ye giden giriş türü (branchLogin | universiteLogin); yönetim girişinde boş
  login: async (email, password, _loginType, dutyId, userType) => {
    set({ loading: true });
    try {
      const res = await api.post(`/${controller()}/login`, {
        email: email.trim(),
        password,
        dutyId: dutyId || null,
        loginType: userType || null,
      });
      const user = unwrap(res) as SessionUser | null;
      if (!user) throw new Error('Kullanıcı bulunamadı veya şifre yanlış.');
      set({ currentUser: user, isLoggedIn: true, authChecked: true });
      return true;
    } catch (error: any) {
      set({ currentUser: null, isLoggedIn: false, authChecked: true });
      return error;
    } finally {
      set({ loading: false });
    }
  },

  memberLogin: async (email, password) => {
    set({ loading: true });
    try {
      const res = await api.post(`/${controller()}/memberLogin`, { email: email.trim(), password });
      const user = unwrap(res) as SessionUser | null;
      if (!user) throw new Error('Kullanıcı bulunamadı veya şifre yanlış.');
      set({ currentUser: user, isLoggedIn: true, authChecked: true });
      return true;
    } catch (error: any) {
      set({ currentUser: null, isLoggedIn: false, authChecked: true });
      return error;
    } finally {
      set({ loading: false });
    }
  },

  logout: (onLogout) => {
    // Aynı anda gelen çağrılar tek çıkışa iner (çift tıklama vb.)
    if (pendingLogout) return pendingLogout.then(() => onLogout?.());
    // Önce yerel oturum kapanır: sayfa hemen kaldırılır, açık ekranlar yeni istek atmaz
    set({ currentUser: null, isLoggedIn: false, authChecked: true });
    pendingLogout = (async () => {
      try {
        await api.post(`/${controller()}/logout`, {});
      } catch { /* çerez yine de süresi dolunca geçersiz olur */ }
      finally { pendingLogout = null; }
    })();
    return pendingLogout.then(() => onLogout?.());
  },

  sessionExpired: () => {
    // Zaten kapalıysa (ör. aynı anda dönen birden fazla 401) hiçbir şey yapma
    if (!get().isLoggedIn && !get().currentUser) return;
    set({ currentUser: null, isLoggedIn: false, authChecked: true });
  },

  getCurrentToken: () => null,
}));

// Tüm servislerdeki 401 yanıtları tek merkezden: sunucuya logout isteği atmadan oturumu kapat
setUnauthorizedHandler(() => useAuthStore.getState().sessionExpired());
