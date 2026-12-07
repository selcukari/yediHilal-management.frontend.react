import { useState, useMemo, useEffect } from 'react';
import { IconSearch, IconCalendar, IconDownload, IconFilter } from '@tabler/icons-react';
import {
  Container, Grid, TextInput, Stack, Group, Title, Text, Paper, Table,
  Button, Badge, LoadingOverlay, Pagination, Menu,
} from '@mantine/core';
import { useQuery } from "@tanstack/react-query";
import { DatePickerInput } from '@mantine/dates';
import 'dayjs/locale/tr';
import { calculateColumnWidthUser } from '../../utils/repor/calculateColumnWidth';
import { type PdfConfig, type PdfTableColumn, PdfHelperService } from '../../utils/repor/exportToPdf';
import { toast } from '../../utils/toastMessages';
import { useMemberReportService } from '../../services/memberReportService';
import { dateFormatStrings } from '../../utils/dateFormatStrings';
import { formatDate } from '../../utils/formatDate';

type DateValue = Date | string | null;

type FilterModels = {
  searchText: string;
  dateRange: [DateValue, DateValue];
};

interface Column {
  field: string;
  header: string;
}

interface UserReportItem {
  id: number;
  fullName: string;
  branchName: string;
  duty: string; // Görev
  createDate: Date;
}

const ITEMS_PER_PAGE = 10;

// Mantine sürümüne göre Date ya da string gelebilir
const toDate = (value: DateValue): Date | null => {
  if (!value) return null;
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
};

const formatTr = (date: Date) =>
  isNaN(date.getTime()) ? '-' : date.toLocaleDateString('tr-TR');

// --- Component ---
export default function UserReport() {
  // Her render'da yeniden oluşmasın
  const pdfHelperService = useMemo(() => new PdfHelperService(), []);

  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState<FilterModels>({
    searchText: '',
    dateRange: [null, null],
  });
  const [activePage, setActivePage] = useState(1);

  const rowHeaders: Column[] = useMemo(() => [
    { field: 'id', header: 'Id' },
    { field: 'fullName', header: 'Ad Soyad' },
    { field: 'branchName', header: 'Alan' },
    { field: 'duty', header: 'Görevi' },
    { field: 'createDate', header: 'Oluşturulma Tarihi' },
  ], []);

  const serviceReport = useMemberReportService(import.meta.env.VITE_APP_API_USER_CONTROLLER);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['userReport'],
    queryFn: () => serviceReport.getUserReport(),
  });

  // React Query v5'te onError yok; hatayı effect ile yakalıyoruz
  useEffect(() => {
    if (isError) {
      toast.error(`Kullanıcı raporu alınırken hata oluştu: ${(error as Error)?.message ?? ''}`);
    }
  }, [isError, error]);

  // Ayrı state'e gerek yok, doğrudan veriden okuyoruz
  const updateDateReport: string = data?.updateDate ?? '';

  const userReportData: UserReportItem[] = useMemo(
    () =>
      (data?.reportItems ?? []).map((item: any) => ({
        id: item.userId,
        fullName: item.userFullName ?? '',
        branchName: item.reportName ?? '',
        duty: item.dutyName ?? '',
        createDate: new Date(item.updateDate ?? ''),
      })),
    [data]
  );

  // Filtreleme
  const filteredData = useMemo(() => {
    const search = filters.searchText.trim().toLowerCase();
    const start = toDate(filters.dateRange?.[0]);
    const endRaw = toDate(filters.dateRange?.[1]);
    // Bitiş gününün tamamını kapsa
    const end = endRaw ? new Date(new Date(endRaw).setHours(23, 59, 59, 999)) : null;

    return userReportData.filter((item) => {
      const matchesSearch =
        !search ||
        item.fullName.toLowerCase().includes(search) ||
        item.branchName.toLowerCase().includes(search);

      const matchesDate =
        !start || !end || (item.createDate >= start && item.createDate <= end);

      return matchesSearch && matchesDate;
    });
  }, [filters, userReportData]);

  // Sayfalama
  const totalPages = Math.max(1, Math.ceil(filteredData.length / ITEMS_PER_PAGE));

  const paginatedData = useMemo(() => {
    const start = (activePage - 1) * ITEMS_PER_PAGE;
    return filteredData.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredData, activePage]);

  const handleFilterChange = <K extends keyof FilterModels>(key: K, value: FilterModels[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setActivePage(1); // Filtre değişince ilk sayfaya dön
  };

  const pdfTableColumns = useMemo((): PdfTableColumn[] => {
    return rowHeaders.map((col) => ({
      key: col.field,
      title: col.header,
      width: calculateColumnWidthUser(col.field),
    }));
  }, [rowHeaders]);

  const handleExport = (type: 'pdf') => {
    setLoading(true);

    try {
      const config: PdfConfig = {
        title: `YediHilal Kullanıcı Raporu`,
        fileName: `yediHilal-kullanici-raporu.pdf`,
        pageSize: 'a4',
        orientation: 'landscape',
        showCreationDate: true,
        showPagination: true,
        headerColor: '#3498db', // Mavi
        alternateRowColor: '#f8f9fa', // Açık gri
        textColor: '#2c3e50', // Koyu gri
      };

      const newData = filteredData.map((item) => ({
        ...item,
        createDate: formatTr(item.createDate),
      }));

      pdfHelperService.generatePdf(newData, pdfTableColumns, config);
      toast.success(`${type.toUpperCase()} raporu başarıyla oluşturuldu.`);
    } catch (e) {
      toast.error(`Rapor oluşturulurken hata oluştu: ${(e as Error)?.message ?? ''}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Container size="xl" py="lg">
      <LoadingOverlay
        visible={loading || isLoading}
        zIndex={1000}
        overlayProps={{ radius: 'sm', blur: 2 }}
        loaderProps={{ color: 'pink', type: 'bars' }}
      />

      <Stack gap="lg">
        {/* Başlık Alanı */}
        <Group justify="space-between" align="center">
          <div>
            <Title order={2}>Üye Raporları</Title>
            <Text size="sm" c="dimmed">
              Sistemdeki üyelerin durumlarını, şubelerini ve detaylarını raporlayın.
              {updateDateReport &&
                ` Son güncelleme: ${formatDate(updateDateReport, dateFormatStrings.dateTimeFormatWithoutSecond)}`}
            </Text>
          </div>
          <Menu shadow="md" width={200}>
            <Menu.Target>
              <Button leftSection={<IconDownload size={16} />} variant="filled" color="blue">
                Dışa Aktar
              </Button>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Label>Format Seçin</Menu.Label>
              <Menu.Item leftSection={<IconFilter size={14} />} onClick={() => handleExport('pdf')}>
                PDF Olarak İndir
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
        </Group>

        {/* Filtreleme Kartı */}
        <Paper shadow="xs" p="lg" withBorder>
          <Grid align="flex-end">
            <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
              <TextInput
                label="Arama"
                placeholder="İsim, şube vb. ara"
                leftSection={<IconSearch size={16} />}
                value={filters.searchText}
                onChange={(e) => handleFilterChange('searchText', e.currentTarget.value)}
              />
            </Grid.Col>

            <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
              <DatePickerInput
                type="range"
                label="Kayıt Tarihi Aralığı"
                placeholder="Tarih seçiniz"
                leftSection={<IconCalendar size={16} />}
                value={filters.dateRange as any}
                onChange={(val: any) => handleFilterChange('dateRange', val)}
                locale="tr"
                clearable
              />
            </Grid.Col>
          </Grid>
        </Paper>

        {/* Tablo Kartı */}
        <Paper shadow="xs" p="lg" withBorder>
          <Stack gap="md">
            <Group justify="space-between">
              <Title order={4}>Sonuçlar ({filteredData.length})</Title>
            </Group>

            <Table.ScrollContainer minWidth={800}>
              <Table striped highlightOnHover withTableBorder withColumnBorders>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>ID</Table.Th>
                    <Table.Th>Ad Soyad</Table.Th>
                    <Table.Th>Alan</Table.Th>
                    <Table.Th>Görevi</Table.Th>
                    <Table.Th>Kayıt Tarihi</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {paginatedData.length > 0 ? (
                    paginatedData.map((item, index) => (
                      <Table.Tr key={`${item.id}-${item.branchName}-${index}`}>
                        <Table.Td>{item.id}</Table.Td>
                        <Table.Td style={{ fontWeight: 500 }}>{item.fullName}</Table.Td>
                        <Table.Td>{item.branchName}</Table.Td>
                        <Table.Td>
                          <Badge variant="outline" color="blue">{item.duty}</Badge>
                        </Table.Td>
                        <Table.Td>{formatTr(item.createDate)}</Table.Td>
                      </Table.Tr>
                    ))
                  ) : (
                    <Table.Tr>
                      <Table.Td colSpan={5} align="center">
                        <Text c="dimmed" py="xl">
                          {isError ? 'Veriler alınamadı' : 'Kayıt bulunamadı'}
                        </Text>
                      </Table.Td>
                    </Table.Tr>
                  )}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>

            {/* Sayfalama */}
            <Group justify="flex-end" mt="md">
              <Pagination
                total={totalPages}
                value={activePage}
                onChange={setActivePage}
                color="pink"
              />
            </Group>
          </Stack>
        </Paper>
      </Stack>
    </Container>
  );
}