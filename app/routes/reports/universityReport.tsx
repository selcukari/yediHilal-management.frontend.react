import { DutyReportPage, SCOPES } from '~/components/reports/DutyReportPage';

export function meta() { return [{ title: SCOPES.university.title }]; }

/** Rapor Yönetimi → Üniversite Rapor (görev raporu, MongoDB dutyReports). */
export default function UniversityReport() {
  return <DutyReportPage scope="university" />;
}
