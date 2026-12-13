import { DutyReportPage, SCOPES } from '~/components/reports/DutyReportPage';

export function meta() { return [{ title: SCOPES.member.title }]; }

/** Rapor Yönetimi → Üye Rapor (görev raporu, MongoDB dutyReports). */
export default function MemberReport() {
  return <DutyReportPage scope="member" />;
}
