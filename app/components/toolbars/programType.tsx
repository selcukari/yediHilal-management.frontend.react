import { Select } from '@mantine/core';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
  import { useProgramTypeService } from '../../services/programTypeService';
import { getCacheSure } from '../common/cacheSure';

interface ProgramTypeProps {
  onProgramTypeChange: (val: string | null) => void;
}

export function ProgramType({ onProgramTypeChange }: ProgramTypeProps) {
  const [programType, setProgramType] = useState<string | null>("");
  
  const service = useProgramTypeService(import.meta.env.VITE_APP_API_USER_CONTROLLER);

  const { data: programTypes = [] } = useQuery({
    queryKey: ["programTypes"],
    queryFn: async () => {
      const response = await service.getProgramTypes();
      return (response ?? []).map((c: any) => ({
        value: String(c.id),
        label: c.name,
      }));
    },
    staleTime: getCacheSure.week,
    gcTime: getCacheSure.week,
  });

  const handleChange = (value: string | null) => {
    onProgramTypeChange(value);
    setProgramType(value);
  };

  return (
    <Select
      label="Program Türü" placeholder="program türü Seçiniz" data={programTypes} value={programType}
      maxDropdownHeight={200} nothingFoundMessage="program türü bulunamadı..." clearable
      onChange={handleChange}
    />
  );
}