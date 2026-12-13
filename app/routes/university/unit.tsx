import { useParams } from 'react-router';
import { UnitWorkspace } from '~/components/organization/OrgPages';

/** İl Üniversiteler Teşkilatı veya Üniversite Teşkilatı çalışma alanı. */
export default function UniversityUnit() {
  const { id } = useParams();
  return <UnitWorkspace key={id} domain="university" unitId={Number(id)} />;
}
