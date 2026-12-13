import { create } from 'zustand';
import dayjs from 'dayjs';

/** Üst çubuktaki işlem yılı ve tarih aralığı. Tüm finans ekranları bunu kullanır. */
interface FinanceFilterState {
  periodId: number | null;
  from: string;
  to: string;
  setPeriod: (periodId: number | null, from: string, to: string) => void;
  setRange: (from: string, to: string) => void;
}

const KEY = 'financeFilter';
const initial = (() => {
  const fallback = { periodId: null as number | null, from: dayjs().startOf('year').format('YYYY-MM-DD'), to: dayjs().endOf('year').format('YYYY-MM-DD') };
  if (typeof window === 'undefined') return fallback;
  try { return { ...fallback, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return fallback; }
})();

const persist = (s: { periodId: number | null; from: string; to: string }) => {
  if (typeof window !== 'undefined') localStorage.setItem(KEY, JSON.stringify(s));
};

export const useFinanceFilter = create<FinanceFilterState>((set) => ({
  ...initial,
  setPeriod: (periodId, from, to) => { persist({ periodId, from, to }); set({ periodId, from, to }); },
  setRange: (from, to) => { persist({ periodId: null, from, to }); set({ periodId: null, from, to }); },
}));
