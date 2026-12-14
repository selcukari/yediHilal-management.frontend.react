import axios from 'axios';

/**
 * API istemcisi.
 * - Kimlik doğrulama HttpOnly çerezle yapılır: withCredentials ile tarayıcı çerezi her istekte gönderir.
 *   (token parametresi eski kodla uyumluluk için duruyor; artık boş gelir.)
 * - X-Requested-With: sunucu, çerezle gelen değişiklik isteklerinde (POST/PUT/DELETE) bu başlığı zorunlu tutar (CSRF koruması).
 * - 401: oturum yok / süresi dolmuş → oturum yalnızca BİR KEZ yerelde kapatılır (sunucuya tekrar logout isteği atılmaz).
 */

/** Oturum düştüğünde (401) çağrılacak tek merkezi işleyici; authContext kaydeder. */
let unauthorizedHandler: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: (() => void) | null) => { unauthorizedHandler = fn; };

/** Oturum açma / kapama / kontrol istekleri 401 olsa da "oturum düştü" işlemi tetiklemez. */
const AUTH_ENDPOINTS = ['/login', '/memberLogin', '/logout', '/me'];
const isAuthEndpoint = (url?: string) => !!url && AUTH_ENDPOINTS.some((p) => url.split('?')[0].endsWith(p));

export const createApi = (token?: string, onUnauthorized?: () => void) => {
  const api = axios.create({
    baseURL: import.meta.env.VITE_APP_API,
    withCredentials: true,
    headers: { 'X-Requested-With': 'XMLHttpRequest' },
  });

  api.interceptors.request.use(
    (config) => {
      if (token) config.headers.Authorization = `Bearer ${token}`;
      return config;
    },
    (error) => Promise.reject(error)
  );

  api.interceptors.response.use(
    (response) => response,
    (error) => {
      const status: number | undefined = error.response?.status;
      const data = error.response?.data;

      if (status === 401 && !isAuthEndpoint(error.config?.url)) {
        // Merkezi işleyici varsa onu kullan (tek sefer, sunucuya istek atmadan); yoksa eski davranış
        if (unauthorizedHandler) unauthorizedHandler();
        else if (onUnauthorized) onUnauthorized();
      }

      // 401 / 403: durum kodu hataya eklenir (React Query bu isteği tekrar denemesin diye)
      if (status === 401 || status === 403) {
        const base = data && typeof data === 'object' ? data : { errors: data ? [String(data)] : [] };
        return Promise.reject({ ...base, status });
      }
      return Promise.reject(data);
    }
  );

  return api;
};
