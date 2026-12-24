import { MultiSelect } from '@mantine/core';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTransactionFinanceService } from '../../services/transactionFinanceService';
import { getCacheSure } from '../common/cacheSure';

interface PaymentTypeProps {
  onPaymentTypeChange: (vals: string[] | null) => void;
}

export function PaymentType({ onPaymentTypeChange }: PaymentTypeProps) {
  const [paymentType, setPaymentType] = useState<string[] | undefined>(undefined);
  
  const service = useTransactionFinanceService(import.meta.env.VITE_APP_API_FINANCE_CONTROLLER);

  const { data: paymentTypes = [] } = useQuery({
    queryKey: ["paymentTypes"],
    queryFn: async () => {
      const response = await service.getPaymentTypes();

      return (response ?? []).map((c: any) => ({
        value: String(c.id),
        label: c.name,
      }));
    },
    staleTime: getCacheSure.week,
    gcTime: getCacheSure.week,
  });

  const handleChange = (values: string[]) => {
    
    onPaymentTypeChange(values); 
    setPaymentType(values);
  };

  return (
    <MultiSelect
      label="Ödeme Tipi"
      placeholder="Ödeme Tipi Seçiniz"
      data={paymentTypes}
      value={paymentType}
      searchable
      clearable
      maxDropdownHeight={200}
      nothingFoundMessage="Ödeme tipi bulunamadı..."
      onChange={handleChange}
    />
  );
}