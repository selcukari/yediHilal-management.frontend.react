import { useCallback, useEffect, useState } from 'react';
import { useFinanceManagementService, apiErrorMessage, type FinanceAccount, type FinanceCategory, type FinanceParty } from '~/services/financeManagementService';
import { useProjectService } from '~/services/projectService';
import { useBranchService } from '~/services/branchService';
import { toast } from '~/utils/toastMessages';

export interface Option { value: string; label: string; }

/** Formlarda ve filtrelerde kullanılan seçim listeleri. Pasif kayıtlar da yüklenir ki eski işlemlerde adları görünsün. */
export function useFinanceLookups() {
  const service = useFinanceManagementService();
  const projectService = useProjectService(import.meta.env.VITE_APP_API_USER_CONTROLLER);
  const branchService = useBranchService(import.meta.env.VITE_APP_API_USER_CONTROLLER);
  const [categories, setCategories] = useState<FinanceCategory[]>([]);
  const [accounts, setAccounts] = useState<FinanceAccount[]>([]);
  const [parties, setParties] = useState<FinanceParty[]>([]);
  const [projects, setProjects] = useState<Option[]>([]);
  const [branches, setBranches] = useState<Option[]>([]);

  const reload = useCallback(async () => {
    try {
      const [c, a, p] = await Promise.all([service.getCategories(undefined, true), service.getAccounts(true), service.getParties(undefined, undefined, true)]);
      setCategories(c ?? []); setAccounts(a ?? []); setParties(p ?? []);
    } catch (e) {
      toast.error(apiErrorMessage(e));
    }
    // Proje ve şube listeleri mevcut servislerden; hata olursa boş kalır
    const pr = await projectService.getProjects();
    if (Array.isArray(pr)) setProjects(pr.map((x: any) => ({ value: String(x.id), label: x.name })));
    const br = await branchService.getBranches();
    if (Array.isArray(br)) setBranches(br.map((x: any) => ({ value: String(x.id), label: x.branchName })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { reload(); }, [reload]);

  // Hesap planı yüklendiyse gelir/gider ve kasa seçicileri yalnızca plandaki detay hesaplardan gelir (kodla sıralı).
  const codeKey = (c?: string | null) => (c ?? '').split('.').map((x) => x.padStart(6, '0')).join('.');
  const planCategories = categories.some((c) => c.ledgerAccountId);
  const planAccounts = accounts.some((a) => a.ledgerAccountId);
  const categoryOptions = (kind: 'income' | 'expense', includeId?: number | null): Option[] =>
    categories.filter((c) => c.kind === kind && ((c.isActive && (!planCategories || c.ledgerAccountId)) || c.id === includeId))
      .sort((x, y) => codeKey(x.ledgerCode).localeCompare(codeKey(y.ledgerCode)) || x.name.localeCompare(y.name, 'tr'))
      .map((c) => ({ value: String(c.id), label: (c.ledgerCode ? `${c.ledgerCode} · ` : c.parentName ? `${c.parentName} › ` : '') + c.name + (c.isActive ? '' : ' (pasif)') }));
  const accountOptions = (includeId?: number | null): Option[] =>
    accounts.filter((a) => (a.isActive && (!planAccounts || a.ledgerAccountId)) || a.id === includeId)
      .sort((x, y) => codeKey(x.ledgerCode).localeCompare(codeKey(y.ledgerCode)) || x.name.localeCompare(y.name, 'tr'))
      .map((a) => ({ value: String(a.id), label: (a.ledgerCode ? `${a.ledgerCode} · ` : '') + a.name + (a.isActive ? '' : ' (pasif)') }));
  const partyOptions = (includeIds: (number | null | undefined)[] = []): Option[] =>
    parties.filter((p) => p.isActive || includeIds.includes(p.id)).map((p) => ({ value: String(p.id), label: p.name + (p.isActive ? '' : ' (pasif)') }));

  return { categories, accounts, parties, projects, branches, reload, setParties, categoryOptions, accountOptions, partyOptions };
}
