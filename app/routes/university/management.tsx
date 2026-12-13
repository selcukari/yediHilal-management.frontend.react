import { useEffect, useState } from 'react';
import { Container, Stack, Select, Skeleton, Title, Group } from '@mantine/core';
import { PageTitle, NoAccess } from '~/components/organization/OrgPages';
import { CadreView, ChildUnitsPanel } from '~/components/organization/OrgPanels';
import { useOrgOptions, groupedUnitOptions } from '~/components/organization/orgCommon';

/** Mevcut Yönetim: seçilen teşkilatın güncel kadrosu ve tüm teşkilatların başkanları. */
export default function UniversityManagement() {
  const { data: options, error } = useOrgOptions('university');
  const [unitId, setUnitId] = useState<string | null>(null);
  const [province, setProvince] = useState<string | null>(null);
  const [dept, setDept] = useState<string | null>(null);
  useEffect(() => {
    if (options && !unitId) {
      const first = options.units.find((u) => u.id === options.hqUnitId && u.inScope) ?? options.units.find((u) => u.inScope);
      if (first) setUnitId(String(first.id));
    }
  }, [options]);
  if (error) return <Container size="xl"><NoAccess error={error} /></Container>;
  const unit = options?.units.find((u) => u.id === Number(unitId));
  return (
    <Container size="xl">
      <Stack gap="md">
        <PageTitle title="Mevcut Yönetim" sub="Güncel kadro; geçmiş için Dönem veya Tarih görünümünü seçin." />
        <Group gap="sm" align="flex-end" wrap="wrap">
          <Select w={200} searchable clearable label="İl" data={options?.provinces ?? []} value={province} onChange={setProvince} />
          <Select w={340} searchable label="Teşkilat (Genel Merkez, il veya üniversite)" value={unitId} onChange={setUnitId}
            data={groupedUnitOptions(options?.units ?? [], (u) => !province || u.level === 'uni_hq' || u.provinceId === Number(province))} />
          <Select w={200} clearable label="Birim" data={(options?.departments ?? []).map((d) => ({ value: String(d.id), label: d.name }))} value={dept} onChange={setDept} />
        </Group>
        {!options ? <Skeleton h={200} /> : unit && <CadreView key={unit.id} domain="university" unit={unit} options={options} departmentId={dept ? Number(dept) : null} />}
        <Title order={4} mt="md">Tüm teşkilatların başkanları</Title>
        <ChildUnitsPanel domain="university" units={(options?.units ?? []).filter((u) => u.inScope && u.level !== 'uni_hq' && (!province || u.provinceId === Number(province)))} />
      </Stack>
    </Container>
  );
}
