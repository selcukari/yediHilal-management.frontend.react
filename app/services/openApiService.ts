import { createApi } from './api';
import { useAuthStore } from '~/authContext';

interface ChatStreamParams {
  session_id: string;
  query: string;
}

/**
 * AI sohbet servisi.
 * istekler API'ye (McpTool controller) gider, API AI servisine bağlanır.
 *   POST api/McpTool/sessions/create → AI: sessions/create
 *   POST api/McpTool/chat            → AI: chat (akış / stream)
 * /memberCreate sayfasında kullanıldığı için giriş gerektirmez; sunucu kişi / IP başına dakikada 6 istek sınırı uygular.
 * user_id istemciden gönderilmez; oturum (session_id) yalnızca onu açan tarayıcıyla kullanılabilir.
 */
export function useOpenApiService() {
  const { getCurrentToken, logout } = useAuthStore();
  const api = createApi(getCurrentToken() ?? undefined, logout);
  const controller = import.meta.env.VITE_APP_API_LLM_CONTROLLER;
  const apiBase = import.meta.env.VITE_APP_API;

  /** Standart POST istekleri (API'deki McpTool uç noktaları). */
  const sendMessageOpenApi = async (endpoint: string, params: any) => {
    try {
      const res = await api.post(`/${controller}/${endpoint}`, params);
      return res.data;
    } catch (error: any) {
      console.error("API Hatası:", error);
      throw error;
    }
  };

  /**
   * Akışlı (stream) sohbet isteği. axios tarayıcıda akış okuyamadığı için fetch kullanılır;
   * çerez (credentials) ve CSRF başlığı (X-Requested-With) api.ts ile aynı şekilde gönderilir.
   * @param params { session_id, query }
   * @param onChunk Gelen her metin parçası için çalışacak callback
   * @param signal İstek iptali (AbortController) için
   */
  const streamChat = async (
    params: ChatStreamParams,
    onChunk: (chunk: string) => void,
    signal?: AbortSignal
  ) => {
    try {
      const token = getCurrentToken();
      const response = await fetch(`${apiBase}/${controller}/chat`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(params),
        signal,
      });

      if (!response.ok) {
        let message = `HTTP Hata! Durum: ${response.status}`;
        if (response.status === 429) message = "Çok fazla istek gönderildi. Lütfen bir dakika sonra tekrar deneyin.";
        try {
          const data = await response.json();
          if (data?.errors?.[0]) message = data.errors[0];
        } catch { /* gövde JSON değil */ }
        const err: any = new Error(message);
        err.status = response.status;
        throw err;
      }

      if (!response.body) {
        throw new Error("Yanıt gövdesi (body) okunamıyor.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        onChunk(decoder.decode(value, { stream: true })); // Gelen her parçayı React bileşenine ilet
      }
      const rest = decoder.decode();
      if (rest) onChunk(rest);
    } catch (error: any) {
      if (error.name === 'AbortError') {
        console.log("İstek kullanıcı tarafından durduruldu.");
      } else {
        console.error("Stream Hatası:", error);
        throw error;
      }
    }
  };

  /** Yeni bir sohbet oturumu oluşturur (kullanıcı sunucuda oturumdan belirlenir). */
  const createSession = async (title: string = "Yeni Sohbet") => {
    return await sendMessageOpenApi("sessions/create", { title });
  };

  return {
    sendMessageOpenApi,
    streamChat,
    createSession,
  };
}
