import { useState, useRef, useMemo } from 'react';
import { IconSearch, IconEdit, IconTrash, IconPlus, IconCalendar } from '@tabler/icons-react';
import {
  Container, Grid, TextInput, Flex, ActionIcon, Stack, Group, Title, Text, Paper, Table, LoadingOverlay, Button,
  Tooltip } from '@mantine/core';
import { omit } from 'ramda';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'; // ✨ React Query kancaları eklendi
import { DatePickerInput } from '@mantine/dates';
import { useDisclosure } from '@mantine/hooks';
import DocumentTrackingAdd, { type DocumentTrackingAddDialogControllerRef } from '../components/documentTracking/documentTrackingAdd';
import DocumentTrackingEdit, { type DocumentTrackingEditDialogControllerRef } from '../components/documentTracking/documentTrackingEdit';
import { useDocumentTrackingService } from '../services/documentTrackingService';
import { toast } from '../utils/toastMessages';
import { formatDate } from '../utils/formatDate';
import { DayRenderer } from '../components';
import { dateFormatStrings } from '../utils/dateFormatStrings';
import { MenuActionButton } from '../components'
import { type ColumnDefinition, type ValueData } from '../utils/repor/exportToExcel';
import { type PdfTableColumn } from '../utils/repor/exportToPdf';
import { calculateColumnWidthMember } from '../utils/repor/calculateColumnWidth';
interface Column {
  field: keyof DocumentTrackingType;
  header: string;
}

interface DocumentTrackingType { 
  id: number;
  name: string;
  responsibleId: string;
  responsibleFullName: string;
  responsiblePhone: string;
  fileUrls: string;
  createDate?: string | null;
  updateDate?: string | null;
  note: string | null;
  isActive: boolean;
  actions?: any
}

export default function DocumentTracking() {
  const [searchText, setSearchText] = useState('');
  const [rangeDate, setRangeDate] = useState<[string | null, string | null]>([null, null] )
  const [visible, { open, close }] = useDisclosure(false);
  
  const [rowHeaders, setRowHeaders] = useState<Column[]>([
    { field: 'id', header: 'Id' },
    { field: 'name', header: 'Evrak Adı' },
    { field: 'responsibleFullName', header: 'Sorumlu' },
    { field: 'responsiblePhone', header: 'Sorumlu Telefon' },
    { field: 'fileUrls', header: 'Evraklar' },
    { field: 'note', header: 'Note' },
    { field: 'createDate', header: 'İlk Kayıt T.' },
    { field: 'updateDate', header: 'Güncelleme T.' },
    { field: 'actions', header: 'İşlemler' },
  ]);
  const documentTrackingAddRef = useRef<DocumentTrackingAddDialogControllerRef>(null);
  const documentTrackingEditRef = useRef<DocumentTrackingEditDialogControllerRef>(null);
  const queryClient = useQueryClient();
  const service = useDocumentTrackingService(import.meta.env.VITE_APP_API_USER_CONTROLLER);

  const {data: resultData = [], isLoading, isError, error} = useQuery({
    queryKey: ['documentTrackings'],
    queryFn: async () => {
      const getDocumentTrackings = await service.getDocumentTrackings();
      if (getDocumentTrackings && getDocumentTrackings.length > 0) {
        return getDocumentTrackings.map((documentTracking: DocumentTrackingType) => ({
          ...documentTracking,
          updateDate: documentTracking.updateDate ? formatDate(documentTracking.updateDate, dateFormatStrings.defaultDateFormat) : null,
          createDate: documentTracking.createDate ? formatDate(documentTracking.createDate, dateFormatStrings.dateTimeFormatWithoutSecond) : null,
        }));
      } else {
        toast.info(`${getDocumentTrackings?.errors?.length > 0 ? getDocumentTrackings.errors[0] : 'Evrak takibi verileri yüklenemedi!'}`);
        return [];
      }
    },
    staleTime: 1000 * 60 * 60 * 24, // Veriyi 1 gün güncel kabul et, gereksiz API isteklerini önle
  });

  // Filtrelenmiş veriler
  const filteredDocumentTrackings = useMemo(() => {
  if (!resultData) return [];

  return resultData.filter((branch: DocumentTrackingType) => {
    // metin arama kontrolü
    const matchesSearch = !searchText || branch.name?.toLowerCase().includes(searchText.trim().toLowerCase());

    // tarih aralığı kontrolü
    const [startDate, endDate] = rangeDate;

    if (!startDate || !endDate) return matchesSearch;

    const created = new Date(branch.createDate || "");
    const start = new Date(startDate);
    const end = new Date(endDate);

    // gün sonunu da dahil etmek için
    end.setHours(23, 59, 59, 999);

    const isInRange = created >= start && created <= end;

    return matchesSearch && isInRange;
  });
}, [resultData, searchText, rangeDate]);

  const handleEdit = (item: DocumentTrackingType) => {
    documentTrackingEditRef.current?.openDialog({
      ...omit(['actions', 'isActive', 'createDate', 'updateDate', 'responsibleId', 'responsibleFullName'], item),
    });
  };
  const getFileNameWithoutUUID = (url: string) => {
    try {
      const urlObj = new URL(url);
      const pathParts = urlObj.pathname.split('/');
      const fileNameWithExtension = pathParts[pathParts.length - 1];
      const fileName = fileNameWithExtension.replace(/\.[^/.]+$/, "");
      
      // UUID'den önceki kısmı al (son _'ya kadar)
      const lastUnderscoreIndex = fileName.lastIndexOf('_');
      if (lastUnderscoreIndex !== -1) {
        return fileName.substring(0, lastUnderscoreIndex);
      }

      return fileName;
    } catch (error) {
      console.error('Geçersiz URL:', url);
      return null;
    }
  }

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      return await service.deleteDocumentTracking(id);
    },
    onMutate: () => {
      open(); // İşlem başladığında LoadingOverlay göster
    },
    onSuccess: (result) => {
      if (result === true) {
        toast.success('İşlem başarılı!');
        // ✨ Liste önbelleğini (cache) geçersiz kılıp otomatik güncel veriyi çektiriyoruz
        queryClient.invalidateQueries({ queryKey: ['documentTrackings'] });
      } else if (result?.data === false && result?.errors?.length > 0) {
        toast.warning(result.errors[0]);
      } else {
        toast.error('Bir hata oluştu!');
      }
    },
    onError: (error: any) => {
      toast.error(`Silme işleminde bir hata: ${error.message}`);
    },
    onSettled: () => {
      close(); // İşlem bittiğinde LoadingOverlay gizle
    }
  });

  const handleDelete = async (id: number) => {
    deleteMutation.mutate(id);
  };

  const rowsTable = filteredDocumentTrackings.map((item: DocumentTrackingType) => (
    <Table.Tr key={item.id}>
      {rowHeaders.map((header) => {
    
        if (header.field === 'fileUrls') {
          return (
            <Table.Td key={header.field}>
              {`${(item[header.field] || "")?.split(",").map((fileUrl: string) => getFileNameWithoutUUID(fileUrl)).join(",").substring(0,25)}`}
            </Table.Td>
          );
        }
        if (header.field === 'note') {
          return (
            <Table.Td key={header.field}>
              {(item[header.field] && (item[header.field] || "")?.substring(0,25))}
            </Table.Td>
          );
        }
        if (header.field === 'actions') {
          return (
            <Table.Td key={header.field}>
              <Group gap="xs">
                <Tooltip label="Güncelle">
                <ActionIcon 
                  variant="light" 
                  color="blue"
                  onClick={() => handleEdit(item)}
                >
                  <IconEdit size={16} />
                </ActionIcon>
                </Tooltip>
                <Tooltip label="Sil">
                <ActionIcon 
                  variant="light" 
                  color="red"
                  onClick={() => handleDelete(item.id)}
                >
                  <IconTrash size={16} />
                </ActionIcon>
                </Tooltip>
              </Group>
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

 

  const handleSaveSuccess = () => {
    queryClient.invalidateQueries({ queryKey: ['documentTrackings'] });
  };
  // useMemo hook'u ile sütunları önbelleğe alıyoruz
  const pdfTableColumns = useMemo((): PdfTableColumn[] => {

    const newCols: Column[] = rowHeaders.filter(col =>
      col.field != 'updateDate' && col.field != 'note' && col.field != 'actions' && col.field != 'fileUrls');

    return newCols.map(col => ({
      key: col.field,
      title: col.header,
      // İsteğe bağlı olarak genişlik ayarları ekleyebilirsiniz
      width: calculateColumnWidthMember(col.field) // Özel genişlik hesaplama fonksiyonu
    }));
  }, [rowHeaders]);
  const excelTableColumns = useMemo((): ColumnDefinition[] => {

    const newCols: Column[] = rowHeaders.filter(col =>
      col.field != 'updateDate' && col.field != 'note' && col.field != 'actions' && col.field != 'fileUrls');

    return newCols.map(col => ({
      key: col.field as keyof ValueData,
      header: col.header,
      // İsteğe bağlı olarak genişlik ayarları ekleyebilirsiniz
    }));
  }, [rowHeaders]);
  const reportTitle = (): string => {
    return "Evraklar Raporu"; 
  }
  
  return (
      <Container size="xl">
        <LoadingOverlay
          visible={visible}
          zIndex={1000}
          overlayProps={{ radius: 'sm', blur: 2 }}
          loaderProps={{ color: 'pink', type: 'bars' }}
        />
        <Stack gap="lg">
          {/* Sayfa Başlığı */}
          <Group justify="space-between" align="center">
            <div>
              <Title order={2}>Evraklar Sayfası</Title>
              <Text size="sm" c="dimmed">
                Toolbar Filtreleme Alanı
              </Text>
            </div>
            <Button variant="filled" visibleFrom="xs" leftSection={<IconPlus size={14} />} onClick={() => documentTrackingAddRef.current?.open()}>Yeni Ekle</Button>
            {/* Mobile için sadece icon buton */}
            <Button 
              variant="filled" 
              onClick={() => documentTrackingAddRef.current?.open()}
              hiddenFrom="xs"
              p="xs"
            >
              <IconPlus size={18} />
            </Button>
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
                <Grid.Col span={{ base: 12, sm: 6, md: 4}}>
                  <TextInput
                    label="Evrak Ara"
                    placeholder="text giriniz"
                    leftSection={<IconSearch size={18} />}
                    value={searchText}
                    onChange={(event) => setSearchText(event.currentTarget.value)}
                  />
                </Grid.Col>
                <Grid.Col span={{ base: 12, sm: 6, md: 3}}>
                  <DatePickerInput type="range" label="Tarih aralığını seç" placeholder="tarih aralığını seç" leftSection={<IconCalendar size={18} stroke={1.5} />} leftSectionPointerEvents="none"
                    clearable locale="tr" renderDay={DayRenderer}
                    onChange={(value) => setRangeDate(value)}
                  />
                </Grid.Col>
                <Grid.Col span={{ base: 12, sm: 6, md: 2}}>
                  <Flex
                  mih={50}
                  gap="md"
                  justify="flex-end"
                  align="flex-end"
                  direction="row"
                  wrap="wrap">
                    <MenuActionButton
                    reportTitle={reportTitle()}
                    excelColumns={excelTableColumns}
                    valueData={filteredDocumentTrackings}
                    pdfColumns={pdfTableColumns}
                    type={2}
                    isMailDisabled={true}
                    isSmsDisabled={true}
                    isWhatsAppDisabled={true}
                    />
                  </Flex>
                </Grid.Col>
              </Grid>
            </Paper>
          </div>

          {/* Örnek Tablo */}
          <Paper shadow="xs" p="lg" withBorder>
            <Stack gap="md">
              <Title order={4}>Son Evraklar({rowsTable?.length || 0})</Title>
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
        <DocumentTrackingAdd ref={documentTrackingAddRef} onSaveSuccess={handleSaveSuccess} />
        <DocumentTrackingEdit ref={documentTrackingEditRef} onSaveSuccess={handleSaveSuccess} />
      </Container>
  );
}