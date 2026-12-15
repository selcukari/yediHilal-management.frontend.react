import { useState, useEffect, useMemo } from 'react';
import { IconSearch, IconFilter } from '@tabler/icons-react';
import {
  Container, Grid, TextInput, Stack, Button, Flex, Group, Title, Text, Paper, Table, LoadingOverlay,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { useTransactionFinanceService } from '../services/transactionFinanceService';
import { toast } from '../utils/toastMessages';
import { formatDate } from '../utils/formatDate';
import {  PaymentType, PaymentTypeStatus } from '../components'
import { dateFormatStrings } from '../utils/dateFormatStrings';

import { useAuthStore } from '~/authContext';
interface Column {
  field: string;
  header: string;
}

interface FinanceCurrentBalanceType {
  currentBalance: number;
  updateDate: string;
}

export default function Mail() {
  const [resultData, setResultData] = useState<any[]>([]);
  const [financeCurrentBalance, setFinanceCurrentBalance] = useState<FinanceCurrentBalanceType | null>(null);
  const [searchText, setSearchText] = useState("");
  const [paymentTypeIds, setPaymentTypeIds] = useState<string[] | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<string | null>(null);
  const [paymentTypesData, setPaymentTypesData] = useState<any[]>([]);
  const [visible, { open, close }] = useDisclosure(false);
  
  const [rowHeaders, setRowHeaders] = useState<Column[]>([
    { field: 'id', header: 'Id' },
    { field: 'sender', header: 'Gönderen' },
    { field: 'receiver', header: 'Alıcı' },
    { field: 'amount', header: 'Miktar' },
    { field: 'transactionType', header: 'İşlem Türü' },
    { field: 'status', header: 'Durum' },
    { field: 'transactionDate', header: 'İşlem Tarihi' },
    { field: 'receiverAccount', header: 'Alıcı Hesabı' },
    { field: 'transactionReference', header: 'işlem Referansı' },
    { field: 'paymentType', header: 'Ödeme Türü' },
    { field: 'description', header: 'Açıklama' },
    { field: 'processedAt', header: 'işlenme tarihi' },
    { field: 'createDate', header: 'Kayıt Tarihi' },
  ]);

  const { isLoggedIn } = useAuthStore();
  const service = useTransactionFinanceService(import.meta.env.VITE_APP_API_FINANCE_CONTROLLER);

  // Filtrelenmiş veriler
  const filteredUsers = useMemo(() => {
    if (!searchText) return resultData;
    
    return resultData.filter(finance =>
      finance.sender.toLowerCase().includes(searchText.trim().toLowerCase()) ||
      finance.description.toLowerCase().includes(searchText.trim().toLowerCase())
    );
  }, [resultData, searchText]);

  const mockDataPaymentTypeStatus =[
    {value: "failed", label: "Hata"},
    {value: "pending", label: "Bekliyor"},
    {value: "completed", label: "Ödendi"}
  ];

  useEffect(() => {
    if (isLoggedIn) {
      setTimeout(() => {
        fetchTransactionFinance();
        getPaymentTypes();
      }, 1000);
    }
  }, []);

  const getPaymentTypes = async () => {
    const response = await service.getPaymentTypes();

    return setPaymentTypesData((response ?? []).map((c: any) => ({
      value: String(c.id),
      label: c.name,
    })));
  };

  const onPaymentTypeChange = (paymentTypeValues: string[] | null): void => setPaymentTypeIds(paymentTypeValues);

  const onPaymentTypeStatusChange = (statusValues: string | null): void => {
    setPaymentStatus(statusValues)
  };

  const rowsTable = filteredUsers.map((item, index) => (
    <Table.Tr key={`${item.id}-${index}`}>
      {rowHeaders.map((header) => {
       if (header.field === 'paymentType') {
          return (
            <Table.Td key={header.field}>
              {item[header.field] ? `${paymentTypesData.find(i => i.value == item[header.field])?.label}`: "-"}
            </Table.Td>
          );
        }
        return (
          <Table.Td key={header.field}>
            {item[header.field] || '-'}
          </Table.Td>
        );
      })}
    </Table.Tr>
  ));

  const fetchTransactionFinance = async () => {
     open();

     try {
      const filterModel = {
        paymentTypeIds: (paymentTypeIds && paymentTypeIds?.length > 0) ? paymentTypeIds?.join(",") : undefined,
        status: paymentStatus || undefined
      };

      const getFinances = await service.getFinances(filterModel);
      const getFinanceCurrentBalance: FinanceCurrentBalanceType = await service.getFinanceCurrentBalance();
      if (getFinances && getFinances.length > 0) {
        setResultData(getFinances.map((finance: any) => ({
          id: finance.id,
          sender: finance.sender,
          receiver: finance.receiver,
          amount: finance.amount,
          transactionType: finance.transactionType,
          status: mockDataPaymentTypeStatus.find((s) => s.value === finance.status)?.label || 'Bilinmiyor',
          transactionDate: formatDate(finance.transactionDate, dateFormatStrings.dateTimeFormatWithoutSecond),
          receiverAccount: finance.receiverAccount,
          transactionReference: finance.transactionReference,
          paymentType: finance.paymentType,
          description: finance.description,
          processedAt: formatDate(finance.processedAt, dateFormatStrings.dateTimeFormatWithoutSecond),
          createDate: formatDate(finance.createDate, dateFormatStrings.dateTimeFormatWithoutSecond),
        })));

        setFinanceCurrentBalance(getFinanceCurrentBalance);
       
      } else {
        toast.info(`${getFinances?.errors?.length > 0 ? getFinances.errors[0] : 'Hiçbir veri yok!'}`);

        setResultData([]);
        setFinanceCurrentBalance(null);
      }
        close();
    } catch (error: any) {
      toast.error(`Mail yüklenirken hata: ${error.message}`);
      close();
    }
  };

  return (
      <Container size="xl">
        <LoadingOverlay visible={visible} zIndex={1000} overlayProps={{ radius: 'sm', blur: 2 }} loaderProps={{ color: 'pink', type: 'bars' }}/>
        <Stack gap="lg">
          {/* Sayfa Başlığı */}
          <Flex mih={50} gap="md" justify="center" align="center" direction="row" wrap="wrap">
              <div>
                <Group align="center" gap="xs">
                  <Title order={2}>{`Güncel Bakiye: ${Intl.NumberFormat('tr-TR').format(financeCurrentBalance?.currentBalance ?? 1)}`}
                  </Title>
                  <Text size="sm" c="dimmed">₺</Text>
                </Group>
                <Text size="sm" c="dimmed">
                  {`Son Güncelleme Tarihi: ${formatDate(financeCurrentBalance?.updateDate, dateFormatStrings.dateTimeFormatWithoutSecond)}`}
                </Text>
              </div>
          </Flex>
          <Group justify="space-between" align="center">
            <div>
              <Title order={2}>Finans Sayfası</Title>
              <Text size="sm" c="dimmed">
                Toolbar Filtreleme Alanı
              </Text>
            </div>
          </Group>

          {/* İçerik Kartları */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
              gap: '1rem',
            }}
          >
            <Paper shadow="xs" p="lg" withBorder>
              <Grid>

                <Grid.Col span={4}>
                  <TextInput
                    label="Alıcı veya Açıklama Ara"
                    placeholder="text giriniz"
                    leftSection={<IconSearch size={18} />}
                    value={searchText}
                    onChange={(event) => setSearchText(event.currentTarget.value)}
                  />
                </Grid.Col>
                <Grid.Col span={3}>
                  <PaymentType
                    onPaymentTypeChange={onPaymentTypeChange}
                  ></PaymentType>
                </Grid.Col>
                <Grid.Col span={3}>
                  <PaymentTypeStatus
                    onPaymentTypeStatusChange={onPaymentTypeStatusChange}
                  ></PaymentTypeStatus>
                </Grid.Col>
                <Grid.Col span={2}>
                  <Flex mih={50} gap="md" justify="flex-end" align="flex-end" direction="row" wrap="wrap">
                    <Button
                      leftSection={<IconFilter size={14} />}
                      onClick={fetchTransactionFinance}>
                      Filtrele
                    </Button>
                  </Flex>
                </Grid.Col>
              </Grid>
            </Paper>
          </div>

          {/* Örnek Tablo */}
          <Paper shadow="xs" p="lg" withBorder>
            <Stack gap="md">
              <Title order={4}>Son İşlemler({rowsTable?.length || 0})</Title>
              <Table.ScrollContainer minWidth={400} maxHeight={700}>
                <Table striped highlightOnHover withColumnBorders>
                  <Table.Thead>
                    <Table.Tr>
                      {rowHeaders.map((header) => (
                        <Table.Th key={header.field}>{header.header}</Table.Th>
                      ))}
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>{rowsTable}</Table.Tbody>
                </Table>
              </Table.ScrollContainer>
            </Stack>
          </Paper>
        </Stack>
      </Container>
  );
}