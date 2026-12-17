import { createApi } from './api';
import { useAuthStore } from '~/authContext';

/** Üye paneli finans görünümü (api/MemberFinance/me): yalnızca giriş yapan üyenin kayıtları. */
export interface MemberSelfRecord {
  id: number; recordType: 'income' | 'expense'; date: string; categoryName?: string | null; documentNo?: string | null;
  amount: number; description?: string | null; duesYear?: number | null; duesMonth?: number | null;
}
export interface MemberSelfOpenItem {
  id: number; direction: 'receivable' | 'payable'; itemType: string; status: 'open' | 'partial' | 'closed' | 'cancelled'; isOverdue: boolean;
  categoryName?: string | null; recordDate: string; dueDate?: string | null; documentNo?: string | null; amount: number; settledAmount: number;
  remaining: number; duesYear?: number | null; duesMonth?: number | null; description?: string | null;
}
export interface MemberSelfFinance {
  memberId: number; fullName: string; totalIncome: number; totalExpense: number; receivableRemaining: number; payableRemaining: number; overdue: number;
  incomes: MemberSelfRecord[]; expenses: MemberSelfRecord[]; receivables: MemberSelfOpenItem[]; payables: MemberSelfOpenItem[];
}

export function useMemberFinanceService() {
  const { getCurrentToken, logout } = useAuthStore();
  const api = createApi(getCurrentToken() ?? undefined, logout);
  return {
    /** Üye no sunucuda oturumdan çözülür; istemci üye no göndermez. */
    me: async (from?: string, to?: string) =>
      (await api.get('/MemberFinance/me', { params: { ...(from ? { from } : {}), ...(to ? { to } : {}) } })).data.data as MemberSelfFinance,
  };
}
