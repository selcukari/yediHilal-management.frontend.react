import { useEffect } from 'react';
import { MultiSelect } from '@mantine/core';
import type { UseFormReturnType } from '@mantine/form';
import { useQuery } from '@tanstack/react-query';
import { useMemberTypeService } from '../../services/memberTypeService';
import { getCacheSure } from '../common/cacheSure';

interface MemberType {
  id: number | string;
  name: string;
}

interface MemberTypeSelectProps {
  form: UseFormReturnType<any>;
  required?: boolean;
  disabled?: boolean;
  /** Virgülle ayrılmış id listesi, örn: "1,3,5" */
  valueId?: string | null;
}

export function MemberTypeSelect({
  form,
  required = false,
  disabled = false,
  valueId,
}: MemberTypeSelectProps) {
  const service = useMemberTypeService(import.meta.env.VITE_APP_API_USER_CONTROLLER);

  const { data: memberTypes = [], isLoading, isError } = useQuery({
    queryKey: ['memberTypes'],
    queryFn: async () => {
      const response = await service.getMemberTypes();

      return (response ?? []).map((type: MemberType) => ({
        value: String(type.id),
        label: type.name,
      }));
    },
    staleTime: getCacheSure.week,
    gcTime: getCacheSure.week,
  });

  // Dışarıdan gelen değeri forma aktar
  useEffect(() => {
    if (valueId != null) {
      form.setFieldValue('typeIds', valueId);
    }
    // form her render'da değiştiği için bilinçli olarak eklenmedi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valueId]);

  // Form değeri string ("1,2"), MultiSelect ise array bekliyor
  const selectedValues: string[] = form.values.typeIds
    ? String(form.values.typeIds).split(',').filter(Boolean)
    : [];

  const handleChange = (values: string[]) => {
    form.setFieldValue('typeIds', values.join(','));
  };

  return (
    <MultiSelect
      label="Üye Tipi"
      placeholder={isLoading ? 'Yükleniyor...' : 'Üye tipi seçiniz'}
      data={memberTypes}
      value={isLoading ? [] : selectedValues}
      onChange={handleChange}
      error={form.errors.typeIds}
      withAsterisk={required}
      disabled={disabled || isLoading}
      searchable
      clearable
      maxDropdownHeight={200}
      nothingFoundMessage={
        isError ? 'Üye tipleri yüklenemedi.' : 'Üye tipi bulunamadı.'
      }
    />
  );
}