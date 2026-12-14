import { useState, useRef, useMemo, useEffect } from 'react';
import { IconSearch, IconFilter, IconEdit, IconTrash, IconPlus, IconCalendar, IconPhoneCall, IconId } from '@tabler/icons-react';
import { Link } from 'react-router';
import {
  Container, Grid, TextInput, Switch, Stack, Group, Title, Text, Button, Paper, Table, Badge,
  ActionIcon, LoadingOverlay, Flex, Tooltip } from '@mantine/core';
import { DatePickerInput } from '@mantine/dates';
import { useDisclosure } from '@mantine/hooks';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Country, ProgramType, Province, MemberType, MenuActionButton } from '../components'
import MemberAdd, { type MemberAddDialogControllerRef } from '../components/members/memberAdd';
import MemberEdit, { type MemberEditDialogControllerRef } from '../components/members/memberEdit';
import PhoneCallTrackingSend, { type PhoneCallTrackingSendDialogControllerRef } from '../components/members/phoneCallTrackingSend';
import ConfirmModalMessage, { type ConfirmModalMessageRef } from '../components/confirmModalMessage';
import { MemberChatBotAi } from '../components/members/memberChatBot';
import { useMemberService } from '../services/memberService';
import { toast } from '../utils/toastMessages';
import { formatDate } from '../utils/formatDate';
import { useAuthStore } from '~/authContext';
import { dateFormatStrings } from '../utils/dateFormatStrings';
import { type PdfTableColumn } from '../utils/repor/exportToPdf';
import { calculateColumnWidthMember } from '../utils/repor/calculateColumnWidth';
import { type ColumnDefinition, type ValueData } from '../utils/repor/exportToExcel';
import { DayRenderer } from '../components';
import { MemberChatBotFilterAi } from '~/components/llmWithSearch';

type filterModels = {
  countryId?: string | null;
  provinceIds?: string[] | null;
  typeIds?: string[] | null;
  searchText?: string;
  dateRange: [string | null, string | null];
  programTypeId?: string | null;
  isActive: boolean;
}

interface Column {
  field: string;
  header: string;
}

/** Temsilcilik / üniversite başkanı üye tipi: Görevli */
const DUTY_MEMBER_TYPE_ID = '10';

/** Admin olmayan girişte (temsilcilik / üniversite) üye listesinin zorunlu kısıtları: kendi ülkesi, ili ve Görevli üye tipi. */
function restrictedFilter(user: any, dutyMemberTypeId: string): Partial<filterModels> {
  if (!user || user.userType === 'userLogin') return {};
  return {
    typeIds: [dutyMemberTypeId],
    countryId: user.countryId?.toString() || null,
    provinceIds: user.provinceId ? [user.provinceId.toString()] : null,
  };
}

export default function Member() {
  const { isLoggedIn, currentUser } = useAuthStore();
  const queryClient = useQueryClient();
  const [isDisabledDeleteAction, setDisabledDeleteAction]= useState(false);
  const [isDisabledAramaTakipAction, setDisabledAramaTakipAction]= useState(false);
  const [selectedCountry, setSelectedCountry] = useState<string | null | undefined>(null);
  const [filterModel, setFilterModel] = useState<filterModels>(() => ({
    isActive: true, countryId: '1', dateRange: [null, null],
    ...restrictedFilter(currentUser, DUTY_MEMBER_TYPE_ID), // temsilcilik / üniversite girişinde ilk istekten itibaren kısıtlı
  }));
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null); // Silinecek öğenin ID'sini tut
  const [selectedCountryName, setSelectedCountryName] = useState<string>('Türkiye'); // Yeni state
  const [selectedMemberTypeName, setSelectedMemberTypeName] = useState<string[]>([]);
  const [selectedProvinceNames, setSelectedProvinceNames] = useState<string[]>([]); // Yeni state
  const dutyMemberTypeId = DUTY_MEMBER_TYPE_ID;
  const [visible, { open, close }] = useDisclosure(false);
  
  const [rowHeaders, setRowHeaders] = useState([
    { field: 'id', header: 'Id' },
    { field: 'fullName', header: 'Ad Soyad' },
    { field: 'typeNames', header: 'Üye Tipi' },
    { field: 'phoneWithCountryCode', header: 'Telefon' },
    { field: 'email', header: 'Mail' },
    { field: 'isSms', header: 'Sms' },
    { field: 'isMail', header: 'Mail' },
    { field: 'identificationNumber', header: 'Kimlik' },
    { field: 'referenceFullName', header: 'Referans İsmi' },
    { field: 'referencePhone', header: 'Referans Telefon' },
    { field: 'programTypeName', header: 'Program Türü' },
    { field: 'dateOfBirth', header: 'Doğum Yılı' },
    { field: 'countryName', header: 'Ülke' },
    { field: 'provinceName', header: 'İl' },
    { field: 'createdDate', header: 'İlk Kayıt' },
    { field: 'updateDate', header: 'Güncelleme' },
    { field: 'actions', header: 'İşlemler' },
  ]);

  const memberAddRef = useRef<MemberAddDialogControllerRef>(null);
  const memberEditRef = useRef<MemberEditDialogControllerRef>(null);
  const phoneCallTrackingRef = useRef<PhoneCallTrackingSendDialogControllerRef>(null);
  const confirmModalMessageRef = useRef<ConfirmModalMessageRef>(null);

  const service = useMemberService(import.meta.env.VITE_APP_API_BASE_CONTROLLER);

  const isUserAdmin = currentUser?.userType === 'userLogin';

  // Oturum sonradan yüklenirse / değişirse kısıtlı alanlar filtreye yeniden yazılır (render sırasında state değiştirilmez)
  useEffect(() => {
    if (!currentUser || isUserAdmin) return;
    setFilterModel((prev) => ({ ...prev, ...restrictedFilter(currentUser, dutyMemberTypeId) }));
  }, [currentUser, isUserAdmin, dutyMemberTypeId]);

  useEffect(() => {
    if(currentUser && isUserAdmin &&  (currentUser?.roleId == 1 || currentUser?.moduleRoles?.includes('finance'))) {
      setDisabledAramaTakipAction(true);
    }
  }, [currentUser]);

  const renderBoolean = (value: boolean) => {
    return (
      <Badge color={value ? 'green' : 'red'}>
        {value ? 'Evet' : 'Hayır'}
      </Badge>
    );
  };

  const handleEdit = (item: any) => {
    memberEditRef.current?.openDialog({
      id: item.id,
      fullName: item.fullName,
      identificationNumber: item.identificationNumber,
      email: item.email,
      password: '', // şifre sunucudan gelmez; boş bırakılırsa değişmez
      countryCode: item.countryCode,
      phone: item.phone,
      dateOfBirth: item.dateOfBirth ? item.dateOfBirth.toString() : '',
      isActive: item.isActive,
      typeIds: item.typeIds.toString(),
      isSms: item.isSms,
      isMail: item.isMail,
      sancaktarGorev: item.sancaktarGorev ?? "",
      referenceId: item.referenceId ? item.referenceId.toString() : '',
      countryId: item.countryId.toString(),
      provinceId: item.provinceId?.toString(),
      deleteMessageTitle: item.deleteMessageTitle?.toString(),
      createdDate: item.createdDate,
      updateDate: item.updateDate,
    });
  };

  const handleDelete = (id: number) => {
    setSelectedItemId(id);
    confirmModalMessageRef.current?.open()
  };

  const onMemberTypeChange = (memberTypeValues: string[] | null, memberTypeNames?: string[] | null): void => {
    setSelectedMemberTypeName(memberTypeNames || []);

    setFilterModel((prev) => ({
      ...prev,
      typeIds: memberTypeValues,
    }));
  };

  const onCountrySelected = (countryValue: string | null, countryName?: string): void => {
    setSelectedCountryName(countryName || '');
    setSelectedCountry(countryValue);
    setSelectedProvinceNames([]);

    setFilterModel((prev) => ({
      ...prev,
      provinceIds: [],
      countryId: countryValue,
    }));
  }

  const onProvinceChange = (provinceValues: string[] | null, provinceNames?: string[]): void => {
    setSelectedProvinceNames(provinceNames || []);

    setFilterModel((prev) => ({
      ...prev,
      provinceIds: provinceValues,
    }));
  };

  // TanStack Query Entegrasyonu
  const membersKey = ['members', currentUser?.userType ?? null, currentUser?.id ?? null, filterModel.isActive];
  const { data: resultData = [], isLoading, refetch } = useQuery({
    // Anahtar oturum sahibini de içerir: admin ile çekilen liste üniversite / temsilcilik girişinde önbellekten gösterilmez
    queryKey: membersKey,
    queryFn: async () => {
      // Admin değilse ülke / il / üye tipi her istekte oturumdan zorlanır (bileşenler filtreyi temizlese bile)
      const model = isUserAdmin ? filterModel : { ...filterModel, ...restrictedFilter(currentUser, dutyMemberTypeId) };
      const params = {
        ...model,
        provinceIds: (model.provinceIds && model.provinceIds?.length > 0) ? model.provinceIds?.join(",") : undefined,
        typeIds: (model.typeIds && model.typeIds?.length > 0) ? model.typeIds?.join(",") : undefined,
        searchText: (model.searchText && model.searchText.length > 3 ? model.searchText.trim() : undefined),
        programTypeId: model.programTypeId ? parseInt(model.programTypeId) : null 
      };

      const getMembers = await service.members(params);
      
      if (getMembers && getMembers.length > 0) {
        return getMembers.map((item: any) => ({
          ...item,
          createdDate: formatDate(item.createdDate, dateFormatStrings.dateTimeFormatWithoutSecond),
          updateDate: formatDate(item.updateDate, dateFormatStrings.dateTimeFormatWithoutSecond),
          phoneWithCountryCode: (item.countryCode && item.phone) ? `${item.countryCode}${item.phone}` : undefined
        }));
      }
      
      return [];
    },
    enabled: isLoggedIn && !!currentUser, // Oturum bilgisi yüklenince tetiklenir
    staleTime: 60 * 60 * 1000, // 60 dakika boyunca veriyi taze kabul et
  });


  const handleSaveSuccess = () => {
    refetch();
  };

  const handleAiFilterApply = (data: any[]) => {
    if (data && Array.isArray(data) && data.length > 0) {
       const filteredData = data.map((item: any) => ({
         ...item,
         createdDate: formatDate(item.createdDate, dateFormatStrings.dateTimeFormatWithoutSecond),
         updateDate: formatDate(item.updateDate, dateFormatStrings.dateTimeFormatWithoutSecond),
         phoneWithCountryCode: (item.countryCode && item.phone) ? `${item.countryCode}${item.phone}` : undefined
       }));

      queryClient.setQueryData(membersKey, filteredData);
    } else {
      toast.info('Arama sonucunda üye bulunamadı.');
    }
  };

   const rowsTable = resultData.map((item: any) => (
    <Table.Tr key={item.id}>
      {rowHeaders.map((header) => {
        if (header.field === 'actions') {
          return (
            <Table.Td key={header.field}>
              <Group gap="xs">
                <Tooltip label="Emanet ve Teşkilat Bilgileri">
                <ActionIcon component={Link} to={`/members/${item.id}`} variant="light" color="teal">
                  <IconId size={16} />
                </ActionIcon>
                </Tooltip>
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
                  disabled={isDisabledDeleteAction}
                  onClick={() => handleDelete(item.id)}
                >
                  <IconTrash size={16} />
                </ActionIcon>
                </Tooltip>
              </Group>
            </Table.Td>
          );
        }

        if (header.field === 'isSms' || header.field === 'isMail') {
          return (
            <Table.Td key={header.field}>
              {renderBoolean(item[header.field])}
            </Table.Td>
          );
        }

        if (header.field === 'referencePhone') {
          return (
            <Table.Td key={header.field}>
              {item["referenceFullName"] ? `${item["referenceCountryCode"]}${item[header.field]}`: "-"}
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

  const confirmModalMessageHandleConfirm = async (messageText: string) => {
    // Burada silme işlemini yap
    if (selectedItemId) {
      const result = await service.deleteMember(selectedItemId, messageText);

      if (result) {
        toast.success('Üye başarıyla silindi!');
        refetch(); // Verileri yeniden çek
      } else {
        toast.error('Üye silinirken hata oluştu!');
      }
    }
    
    confirmModalMessageRef.current?.close();
    setSelectedItemId(null); // ID'yi temizle
  };

  const confirmModalMessageHandleCancel = () => {
    confirmModalMessageRef.current?.close();
    setSelectedItemId(null); // ID'yi temizle
    toast.info('İşlem iptal edildi.');
  };

   // useMemo hook'u ile sütunları önbelleğe alıyoruz
  const pdfTableColumns = useMemo((): PdfTableColumn[] => {

    const newCols: Column[] = rowHeaders.filter(col =>
      col.field != 'updateDate' && col.field != 'countryCode' && col.field != 'programTypeName' && col.field != 'actions');

    return newCols.map(col => ({
      key: col.field,
      title: col.header,
      // İsteğe bağlı olarak genişlik ayarları ekleyebilirsiniz
      width: calculateColumnWidthMember(col.field) // Özel genişlik hesaplama fonksiyonu
    }));
  }, [rowHeaders]);


 // useMemo hook'u ile sütunları önbelleğe alıyoruz
  const excelTableColumns = useMemo((): ColumnDefinition[] => {

    const newCols: Column[] = rowHeaders.filter(col =>
      col.field != 'updateDate' && col.field != 'countryCode' && col.field != 'actions' && col.field != 'programTypeName');

    return newCols.map(col => ({
      key: col.field as keyof ValueData,
      header: col.header,
      // İsteğe bağlı olarak genişlik ayarları ekleyebilirsiniz
    }));
  }, [rowHeaders]);

  const reportTitle = (): string => {
    const isActiveText = filterModel.isActive ? 'Aktif' : 'Pasif';

    if (selectedProvinceNames?.length > 0 && selectedMemberTypeName?.length > 0) {
      const provinceNames = selectedProvinceNames.join(",") 

      return `${selectedCountryName}/${selectedMemberTypeName}/${provinceNames}/${isActiveText} Üye Raporu`;
    }

    if (selectedProvinceNames?.length > 0 && !selectedMemberTypeName) {
      const provinceNames = selectedProvinceNames.join(",")

      return `${selectedCountryName}/Tüm Üye Tipler/${provinceNames}/${isActiveText} Üye Raporu`;
    }

    if (selectedProvinceNames?.length < 1 && selectedMemberTypeName) {

      return `${selectedCountryName}/${selectedMemberTypeName}/Tüm İller/${isActiveText} Üye Raporu`;
    }

    return `${selectedCountryName}/Tüm Üye Tipler/Tüm İller/${isActiveText} Üye Raporu`;
  };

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
              <Title order={2}>Üye Sayfası</Title>
              <Text size="sm" c="dimmed">
                Toolbar Filtreleme Alanı
              </Text>
            </div>
            <Button variant="filled" visibleFrom="xs" leftSection={<IconPlus size={14} />}
              onClick={() => memberAddRef.current?.open()}
            >Yeni Ekle</Button>
            {/* Mobile için sadece icon buton */}
            <Button 
              variant="filled" 
              onClick={() => memberAddRef.current?.open()}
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
                <Grid.Col span={{ base: 12, sm: 6, md: 3}}>
                  <Country onCountryChange={onCountrySelected} isDisabled={!isUserAdmin}
                    valueId={currentUser?.countryId?.toString() as string}/>
                </Grid.Col>

                <Grid.Col span={{ base: 12, sm: 6, md: 3}}>
                  <Province onProvinceChange={onProvinceChange} countryId={selectedCountry} isDisabled={!isUserAdmin}
                    valueId={isUserAdmin ? undefined : currentUser?.provinceId?.toString() as string}/>
                </Grid.Col>
                <Grid.Col span={{ base: 12, sm: 6, md: 3}}>
                  <ProgramType
                    onProgramTypeChange={(value) => setFilterModel(prev => ({
                      ...prev,
                      programTypeId: value
                    }))}
                  ></ProgramType>
                </Grid.Col>

                <Grid.Col span={{ base: 12, sm: 6, md: 3}}>
                  <TextInput
                    label="Ad soyad, telefon ve kimlik ara"
                    placeholder="text giriniz"
                    leftSection={<IconSearch size={18} />}
                    onChange={(event) => setFilterModel(prev => ({
                      ...prev,
                      searchText: event.currentTarget?.value}))}
                  />
                </Grid.Col>
                <Grid.Col span={{ base: 12, sm: 6, md: 3}}>
                  <DatePickerInput type="range" label="Tarih aralığını seç" placeholder="tarih aralığını seç" leftSection={<IconCalendar size={18} stroke={1.5} />} leftSectionPointerEvents="none"
                    clearable locale="tr" renderDay={DayRenderer}
                    onChange={(value) => setFilterModel(prev => ({
                      ...prev,
                      dateRange: value}))}
                  />
                </Grid.Col>
                <Grid.Col span={{ base: 12, sm: 6, md: 3}}>
                  <MemberType
                    onMemberTypeChange={onMemberTypeChange} isDisabled={!isUserAdmin}
                    valueId={isUserAdmin ? undefined : [dutyMemberTypeId]}
                  ></MemberType>
                </Grid.Col>

                <Grid.Col span={{ base: 12, sm: 6, md: 2}}>
                  <Flex
                    mih={50}
                    gap="md"
                    justify="flex-start"
                    align="flex-end"
                    direction="row"
                    wrap="wrap"
                  >
                    <Switch 
                      label="Üye Durumu" 
                      checked={filterModel.isActive}
                      onChange={(event) => {
                        setFilterModel(prev => ({
                        ...prev,
                        isActive: event.currentTarget?.checked
                      }))}}
                    />
                  </Flex>
                </Grid.Col>
                <Grid.Col span={{ base: 6, sm: 3, md: 2}}>
                  <Flex
                    mih={50}
                    gap="md"
                    justify="flex-start"
                    align="flex-end"
                    direction="row"
                    wrap="wrap"
                  >
                    <Button
                      leftSection={<IconFilter size={14} />}
                      onClick={() => refetch()}>
                      Filtrele
                    </Button>
                  </Flex>
                </Grid.Col>
                <Grid.Col span={{ base: 6, sm: 3, md: 2}}>
                  <Flex
                    mih={50}
                    gap="md"
                    justify="flex-start"
                    align="flex-end"
                    direction="row"
                    wrap="wrap"
                  >
                    <MenuActionButton
                    reportTitle={reportTitle()}
                    excelColumns={excelTableColumns}
                    valueData={resultData}
                    pdfColumns={pdfTableColumns}
                    type={2}
                    isSmsDisabled={true}
                    // isWhatsAppDisabled={true}
                    />
                  </Flex>
                </Grid.Col>
                {isDisabledAramaTakipAction && 
                <Grid.Col span={{ base: 6, sm: 3, md: 2}}>
                  <Flex  mih={50}  gap="md"  justify="flex-start"  align="flex-end"  direction="row"  wrap="wrap">
                    <Button leftSection={<IconPhoneCall size={14} />} onClick={() => phoneCallTrackingRef.current?.open()}>
                      Arama Takip Olş.
                    </Button>
                  </Flex>
                </Grid.Col>}
              </Grid>
            </Paper>
          </div>

          {/* Örnek Tablo */}
          <Paper shadow="xs" p="lg" withBorder>
            <Stack gap="md">
              <Title order={4}>Son Üyeler({rowsTable?.length || 0})</Title>
              <Table.ScrollContainer minWidth={200} maxHeight={700}>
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
        {/* Dialoglar */}
        <ConfirmModalMessage ref={confirmModalMessageRef}
          onConfirm={confirmModalMessageHandleConfirm} onCancel={confirmModalMessageHandleCancel} />
        <MemberAdd ref={memberAddRef} onSaveSuccess={handleSaveSuccess} />
        <MemberEdit ref={memberEditRef} onSaveSuccess={handleSaveSuccess} />
        <PhoneCallTrackingSend ref={phoneCallTrackingRef} onSaveSuccess={handleSaveSuccess} />
        { isUserAdmin && (
          <MemberChatBotAi onSaveSuccess={handleSaveSuccess} />
        )}
        { isUserAdmin && (
          <MemberChatBotFilterAi onFilterApply={handleAiFilterApply} />
        )}
      </Container>
  );
}