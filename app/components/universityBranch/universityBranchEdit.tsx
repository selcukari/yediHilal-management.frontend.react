import { Link } from 'react-router';
import { Alert as OrgAlert, Anchor } from '@mantine/core';
import { forwardRef, useImperativeHandle, useState, useRef, useEffect, useMemo } from 'react';
import { useDisclosure } from '@mantine/hooks';
import { last, clone, omit } from 'ramda';
import { Modal, TextInput, Button, Stack,ActionIcon, Tooltip, Group, Textarea, Title, Table, Paper, Grid, Flex, Select } from '@mantine/core';
import { useForm } from '@mantine/form';
import { IconCancel, IconCheck, IconTrash, IconPlus } from '@tabler/icons-react';
import { isEquals } from '~/utils/isEquals';
import { DistrictSelect } from '../addOrEdit/districtSelect';
import { ProvinceSelect } from '../addOrEdit/provinceSelect';
import ConfirmModal, { type ConfirmModalRef } from '../confirmModal';
import { useUserService } from '../../services/userService';
import { useUniversityBranchService } from '../../services/universityBranchService';
import { toast } from '../../utils/toastMessages';
import { FileUpload } from '../fileInput';
import SancaktarAdd, { type SancaktarAddDialogControllerRef } from './sancaktarAdd';
import { dateFormatStrings } from '../../utils/dateFormatStrings';
import { formatDate } from '../../utils/formatDate';
import { useAuthStore } from '~/authContext';
import { useSignalR } from '../../context/SignalRContext';

export type UniversityBranchEditDialogControllerRef = {
  openDialog: (value: FormValues) => void;
  close: () => void;
};

interface UniversityBranchAddProps {
  onSaveSuccess?: () => void; // Yeni prop
}

type SancaktarDataGorevatama = {
  memberId: string;
  memberFullName: string;
  memberPhone?: string | null;
  userDutyName: string;
  userDutyId: string;
  isActive: string;
  actions?: any
  createDate: string;
  finisDate: string;
}

type FormValues = {
  id: number;
  universityName: string;
  provinceId: string | null;
  districtId: string | null;
  branchHeadId: string | null;
  email?: string | null;
  socialMedias?: string | null;
  isActive: boolean;
  branchSancaktars?: string | null;
  files?: any[];
};
type GetUserData = {
  id: string;
  fullName: string;
  phone?: string;
  countryCode?: string;
}
interface TableHeader {
  field: keyof SancaktarDataGorevatama;
  header: string;
}

const BranchEdit = forwardRef<UniversityBranchEditDialogControllerRef, UniversityBranchAddProps>(({onSaveSuccess}, ref) => {
  const [isDisabledSubmit, setIsDisabledSubmit] = useState(false);
  const [opened, { open, close }] = useDisclosure(false);
  const [branchHeadUserData, setBranchHeadUserData] = useState<GetUserData[]>([]);
  const [sancaktarUserData, setSancaktarUserData] = useState<SancaktarDataGorevatama[]>([]);
  const [universityBranchHeadDutyId, setUniversityBranchHeadDutyIdDutyId] = useState<string>("20");
  const { currentUser } = useAuthStore();
  const connection = useSignalR();
  
  const service = useUniversityBranchService(import.meta.env.VITE_APP_API_USER_CONTROLLER);
  const serviceUser = useUserService(import.meta.env.VITE_APP_API_USER_CONTROLLER);

  const sancaktarAddRef = useRef<SancaktarAddDialogControllerRef>(null);
  const confirmModalRef = useRef<ConfirmModalRef>(null);

  const form = useForm<FormValues>({
    initialValues: {
      id: 0,
      universityName: '',
      provinceId: "",
      districtId: "",
      branchHeadId: "",
      email:"",
      socialMedias: "",
      branchSancaktars: "",
      isActive: true,
      files: []
    },
    validate: {
      universityName: (value) => (value.trim().length < 5 ? 'Temsilcilik Adı en az 5 karakter olmalı' : null),
    },
  });

  useEffect(() => {
    if (!connection) return;
  
    connection.on('ReceiveValueUpdated', (data) => {
      // Ekrana anlık olarak listeye ekliyoruz (Kullanıcı sayfayı yenilemeden görür)
      toast.success('İşlem başarılı! ' + data.valueName);
    });
  
    // Bileşen kapandığında (unmount) dinleyiciyi kaldırmazsanız memory leak oluşur ve mükerrer dinler.
      return () => connection.off('ReceiveValueUpdated');
  }, [connection]);

  const isUserAdmin = useMemo(() => {
    return currentUser?.userType === 'userLogin';
  }, [currentUser]);

  const handleSubmit = async (values: FormValues) => {
    setIsDisabledSubmit(true);
    // Dosya form değerlerinden al
    const files = form.values.files || [];
    
    const result = await service.updateUniversityBranch({
      ...omit(['isActive', 'provinceId', 'districtId'], values),
      files: files.length > 0 ? files : undefined,
      universityName: values.universityName.trim(),
      branchHeadId: values.branchHeadId as string,
      branchSancaktars: sancaktarUserData ? JSON.stringify(sancaktarUserData) : ""
    });

    if (result === true) {

      // onSaveSuccess event'ini tetikle
      if (onSaveSuccess) {
        onSaveSuccess();
      }
      
      close();
      form.reset();
      setIsDisabledSubmit(false);

      return;
    }
    else if (result?.data === false && result?.errors?.length > 0) {

      toast.warning(result.errors[0]);

    } else {
      toast.error('Bir hata oluştu!');
    }
    setIsDisabledSubmit(false);
  };

  const handleSaveSuccessForSancaktar = (sancaktarData: SancaktarDataGorevatama) => {

    setSancaktarUserData(prev => [
      ...prev,
      sancaktarData // eklemek istediğin nesne
    ]);

  };

  const confirmDialogHandleConfirm = () => {
    confirmModalRef.current?.close();
    close();
    form.reset();
  };

  const confirmDialogHandleCancel = () => {
    console.log('İşlem iptal edildi');
  };

  const dialogClose = () => {
     if (!isEquals(form.getInitialValues(), form.getValues())) {

      confirmModalRef.current?.open();
    } else {
      // Eğer form boşsa direkt kapat
      close();
      form.reset();
    }
  }
  const openDialog = (value: FormValues) => {
    if (value) {
      fetchUsers();
      form.setValues((value));

      setSancaktarUserData(value.branchSancaktars ? JSON.parse(value.branchSancaktars) : []);

      form.setInitialValues(clone(value));
      // Sonra form values'larını set et
      form.reset();

      open();
    }
  }
  const fetchUsers = async () => {
    try {
      const params = {
        countryId: "1",
        isActive: true,
      }
      const getUsers: any[] | null | any = await serviceUser.users(params);
      
      if (getUsers && getUsers.length > 0) {
        const newUsers = getUsers.map(u => ({
          ...u,
          duties: u.duties ? last(JSON.parse(u.duties as string)) : { ids: "", names: "" }
        }));

        setBranchHeadUserData(newUsers.filter(u => u.duties?.ids?.includes(universityBranchHeadDutyId))?.map((i: any) => ({ id: i.id.toString(), fullName: i.fullName })));
      } else {
        toast.info(`${getUsers?.errors?.length > 0 ? getUsers.errors[0] : 'Hiçbir veri yok!'}`);
        setBranchHeadUserData([]);
      }
    } catch (error: any) {
      toast.error(`User yüklenirken hata: ${error.message}`);
    }
  };

  useImperativeHandle(ref, () => ({
    openDialog,
    close,
  }));

  useEffect(() => {

  }, [sancaktarUserData])

  const handleDeleteSancaktar = (memberId: string) => {
    setSancaktarUserData(prev =>
      prev.map(item =>
        item.memberId == memberId
          ? { ...item, isActive: "0", finisDate: new Date().toISOString() }
          : item                      
      )
    );
  }

  const [rowSancaktarUserHeaders, setRowSancaktarUserHeaders] = useState<TableHeader[]>([
    { field: 'memberFullName', header: 'İsim' },
    { field: 'memberPhone', header: 'Telefon' }, 
    { field: 'userDutyName', header: 'Görev-Birim' },
    { field: 'createDate', header: 'Kayıt Tarih' },
    { field: 'actions', header: 'İşlemler' },
  ]);

  const rowsSancaktarUserTable = () => {
    return sancaktarUserData?.filter((i: SancaktarDataGorevatama) => i.isActive == "1")?.map((item, index) => (
      <Table.Tr key={`${item.memberId}-${index}`}>
        {rowSancaktarUserHeaders.map((header) => {
          if (header.field === 'memberPhone') {
            return (
              <Table.Td key={header.field}>
                {`${item["memberPhone"]}`}
              </Table.Td>
            );
          }
          if (header.field === 'createDate') {
            return (
              <Table.Td key={header.field}>
                {`${formatDate(item["createDate"], dateFormatStrings.dateTimeFormatWithoutSecond)}`}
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
                    color="red"
                    onClick={() => handleDeleteSancaktar(item.memberId)} hidden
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
    ))
  };

  return (<>
    <Modal
      opened={opened}
      onClose={() => {
        dialogClose();
      }}
      title="Üniversite Temsilcilik Güncelle"
      centered
      size="700"
      overlayProps={{
        backgroundOpacity: 0.55,
        blur: 3,
      }}
    >
      <form onSubmit={form.onSubmit(handleSubmit)}>
        <Stack gap="md">
          <Grid>
            <Grid.Col span={6}>
              <TextInput
                label="Üniversite Adı" placeholder="Üniversite adı giriniz" required
                value={form.values.universityName}
                {...form.getInputProps('universityName')}
              />
            </Grid.Col>
            <Grid.Col span={6}>
              <Select
                label="Sisteme giriş hesabı (eski başkan alanı)" description="Başkan, aktif Üniversite Başkanı görevinden okunur; burası yalnızca üniversite giriş hesabıdır." placeholder="Kullanıcı hesabı seçiniz" data={branchHeadUserData.map(item => ({ value: item.id, label: item.fullName }))}
                searchable clearable maxDropdownHeight={200} value={form.values.branchHeadId}
                nothingFoundMessage="Üniversite başkan alan bulunamadı..." required disabled={!isUserAdmin}
                onChange={(value) => form.setFieldValue('branchHeadId', value)}
              />
            </Grid.Col>
            <Grid.Col span={6}>
              <ProvinceSelect 
                form={form} required={true} label="İl" placeholder="İl Seçiniz" 
                countryId={"1"} disabled={true}
              />
            </Grid.Col>
            <Grid.Col span={6}>
            <DistrictSelect 
              form={form}
              // required={true}
              disabled={true}
              provinceId={form.values.provinceId ?? undefined}
            />
          </Grid.Col>
            <Grid.Col span={6}>
              <TextInput
                label="Email" placeholder="Email giriniz" type="email"
                value={form.values.email || ""}
                {...form.getInputProps('email')}
              />
          </Grid.Col>
          <Grid.Col span={6}>
            <Textarea
              mt="md" label="Sosyal Hesaplar" placeholder="hesaplar..."
              withAsterisk minRows={5}
              value={form.values.socialMedias}
              {...form.getInputProps('socialMedias')}
            />
          </Grid.Col>
          <Grid.Col span={6}>
            <FileUpload
              form={form}
              required={false} 
              />
          </Grid.Col>
          <Grid.Col span={12}>
            {/* Görevliler artık Yönetim ve Görevliler ekranından ortak kişi kaydıyla atanır; eski liste yalnızca okunur (veri geçişiyle aktarıldı). */}
            <OrgAlert color="blue" variant="light" title="Görev ve başkan atamaları taşındı">
              Başkan ve görevliler {'Üniversite Birimi > Mevcut Yönetim'} ekranından, Üye Yönetimi'ndeki kişi kaydı seçilerek atanır.
              Aşağıdaki eski görevli listesi yalnızca bilgi amaçlıdır. <Anchor component={Link} to={"/university-management"}>Yönetim ekranını aç</Anchor>
            </OrgAlert>
          </Grid.Col>
          {/* dagişen sancaktar baskana baglı olanlar listesi */}
          {(rowsSancaktarUserTable())?.length > 0 &&
          <Flex
            mih={50}
            gap="md"
            justify="center"
            align="center"
            direction="row"
            wrap="wrap">
            <Grid.Col span={12}>
            <Paper shadow="xs" p="lg" withBorder>
              <Stack gap="md">
                <Title order={2}>Üyeler</Title>
                <Table.ScrollContainer minWidth={500} maxHeight={700}>
                  <Table striped highlightOnHover withColumnBorders>
                    <Table.Thead>
                      <Table.Tr>
                        {rowSancaktarUserHeaders.map((header) => (
                          <Table.Th key={header.field}>{header.header}</Table.Th>
                        ))}
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>{rowsSancaktarUserTable()}</Table.Tbody>
                  </Table>
                </Table.ScrollContainer>
              </Stack>
            </Paper>
          </Grid.Col>
          </Flex>
          }
          <Grid.Col span={6} offset={4}>
            <Button variant="filled" size="xs" radius="xs" mr={2} onClick={dialogClose} leftSection={<IconCancel size={14} />}color="red">
              İptal
            </Button>
            <Button type="submit" variant="filled" size="xs" disabled={isDisabledSubmit}  leftSection={<IconCheck size={14} />} radius="xs">
              Kaydet
            </Button>
          </Grid.Col>
          </Grid>
        </Stack>
      </form>
    </Modal>
      {/* confirm Dialog */}
    <ConfirmModal ref={confirmModalRef} onConfirm={confirmDialogHandleConfirm} onCancel={confirmDialogHandleCancel}/>
    <SancaktarAdd  ref={sancaktarAddRef} onSaveSuccess={handleSaveSuccessForSancaktar}/>
  </>);
});

export default BranchEdit;