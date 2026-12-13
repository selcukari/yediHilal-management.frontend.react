import { Container, Stack } from '@mantine/core';
import { PageTitle, NoAccess, AlumniTable } from '~/components/organization/OrgPages';
import { useOrgOptions } from '~/components/organization/orgCommon';

/** Mezunlar (akademik mezuniyet) ve Geçmiş Dönem Mensupları (teşkilat dönem grubu) ayrı listelenir. */
export default function UniversityAlumni() {
  const { data: options, error } = useOrgOptions('university');
  return (
    <Container size="xl">
      <Stack gap="md">
        <PageTitle title="Mezunlar" sub="Akademik mezuniyet ile Geçmiş Dönem Grubu ayrı işlemlerdir; biri diğerini otomatik değiştirmez." />
        {error ? <NoAccess error={error} /> : <AlumniTable domain="university" options={options} />}
      </Stack>
    </Container>
  );
}
