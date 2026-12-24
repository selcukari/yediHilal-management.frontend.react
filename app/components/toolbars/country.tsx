import { Select } from '@mantine/core';
import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useCountryService } from '../../services/countryService'
import { getCacheSure } from '../common/cacheSure';

interface CountryProps {
  isRequired?: boolean;
  isDisabled?: boolean;
  valueId?: string | null;
  onCountryChange: (val: string | null, name?: string) => void;
}

interface CountryOption {
  value: string;
  label: string;
}

interface CountryResponse {
  id: number;
  name: string;
}

export function Country({ isRequired = false, isDisabled = false, valueId,
  onCountryChange,
}: CountryProps) {
  const [county, setCountry] = useState<string | null>(null);
  const [error] = useState<string | null>(isRequired ? 'Ülke alanı gereklidir.' : null);
  
  const service = useCountryService(import.meta.env.VITE_APP_API_BASE_CONTROLLER);

  useEffect(() => {
    setCountry(valueId ? valueId : "1"); // turkiye default olarak seçili
  }, []);

  const { data: countries = []} = useQuery<CountryOption[], Error>({
    queryKey: ["countries"],
    queryFn: async (): Promise<CountryOption[]> => {
      const response = await service.getCountries();

      return (response ?? []).map((c: CountryResponse) => ({
        value: String(c.id),
        label: c.name,
      }));
    },
    staleTime: getCacheSure.week,
    gcTime: getCacheSure.week,
  });

  const handleChange = (value: string | null): void => {
    onCountryChange(value, value ? countries.find((c: CountryOption) => c.value == value)?.label : undefined);
    setCountry(value);
  };

  return (
    <Select
      label="Ülke"
      placeholder="Ülke Seçiniz"
      data={countries}
      value={county}
      searchable
      maxDropdownHeight={200}
      disabled={isDisabled}
      nothingFoundMessage="ülke bulunamadı..."
      onChange={handleChange}
      error={error}
      required={isRequired}
    />
  );
}