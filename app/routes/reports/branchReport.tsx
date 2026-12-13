import { DutyReportPage, SCOPES } from '~/components/reports/DutyReportPage';

export function meta() { return [{ title: SCOPES.branch.title }]; }

/** Rapor Yönetimi → Temsilcilik Rapor (görev raporu, MongoDB dutyReports). */
export default function BranchReport() {
  return <DutyReportPage scope="branch" />;
}
