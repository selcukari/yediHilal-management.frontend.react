import { DutyReportPage, SCOPES } from '~/components/reports/DutyReportPage';

export function meta() { return [{ title: SCOPES.user.title }]; }

/** Rapor Yönetimi → Kullanıcı Rapor (görev raporu, MongoDB dutyReports). */
export default function UserReport() {
  return <DutyReportPage scope="user" />;
}
