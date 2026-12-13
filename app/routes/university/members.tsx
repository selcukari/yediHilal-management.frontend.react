import { Container, Stack } from '@mantine/core';
import { PageTitle, NoAccess } from '~/components/organization/OrgPages';
import { PeopleTable } from '~/components/organization/OrgPanels';
import { useOrgOptions } from '~/components/organization/orgCommon';

/** Mensuplar: her kişi tek satır; teşkilat, birim, görev, il, üniversite, katılım tarihi filtreleri. */
export default function UniversityMembers() {
  const { data: options, error } = useOrgOptions('university');
  return (
    <Container size="xl">
      <Stack gap="md">
        <PageTitle title="Mensuplar" sub="Üniversite mensupları ortak kişi kaydından gelir; mensupluk resmî dernek üyeliğinden ayrıdır." />
        {error ? <NoAccess error={error} /> : <PeopleTable domain="university" options={options} showOrgFilters />}
      </Stack>
    </Container>
  );
}
