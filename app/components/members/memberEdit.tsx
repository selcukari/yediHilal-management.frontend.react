import { forwardRef, useEffect, useImperativeHandle, useState, useMemo, useRef } from 'react';
import { useDisclosure } from '@mantine/hooks';
import { omit } from 'ramda';
import { Modal, TextInput, Button, Stack, Flex, Grid, PasswordInput, Text, Group, Switch, Textarea } from '@mantine/core';
import { useForm } from '@mantine/form';
import FinanceModal from './finans';
import { IconCancel, IconCheck, IconMoneybagPlus, IconChevronRight, IconCalendar } from '@tabler/icons-react';
import { isEquals } from '~/utils/isEquals';
import { DateTimePicker } from '@mantine/dates';
import { ReferansMemberSelect } from '../addOrEdit/referansMemberSelect';
import ConfirmModal, { type ConfirmModalRef } from '../confirmModal';
import { CountrySelect } from '../addOrEdit/countrySelect';
import { ProvinceSelect } from '../addOrEdit/provinceSelect';
import { useMemberService } from '../../services/memberService';
import { toast } from '../../utils/toastMessages';
import { MemberTypeSelect } from '../addOrEdit/memberTypeSelect';
import { useAuthStore } from '~/authContext';
import { DayRenderer } from '../../components';
import { useSignalR } from '../../context/SignalRContext';
import { canUseFinance } from '~/utils/financeFormat';

export type MemberEditDialogControllerRef = {
  openDialog: (value: FormValues) => void;
  close: () => void;
};

interface MemberEditProps {
  onSaveSuccess?: () => void; // Yeni prop
}

type FormValues = {
  id: number;
  fullName: string;
  identificationNumber: string;
  email: string;
  password?: string;
  countryCode: string;
  phone: string;
  dateOfBirth: string;
  referenceId: string;
  typeIds: string;
  isActive: boolean;
  sancaktarGorev?: string;
  isSms: boolean;
  isMail: boolean;
  countryId: string;
  provinceId: string;
  createdDate?: string | null;
  updateDate?: string;
  deleteMessageTitle?: string;
};

const MemberEdit = forwardRef<MemberEditDialogControllerRef, MemberEditProps>(({onSaveSuccess}, ref) => {
  const [opened, { open, close }] = useDisclosure(false);
  const [financeOpened, { open: openFinance, close: closeFinance }] = useDisclosure(false);
  const [isDisabledSelect, setIsDisabledSelect] = useState(false);
  const [isDisabledReference, setIsDisabledReference] = useState(false);
  const [isDisabledCountryCode, setIsDisabledCountryCode] = useState(false);
  const [isDisabledPhone, setIsDisabledPhone] = useState(false);
  const { currentUser } = useAuthStore();
  const connection = useSignalR();

  const service = useMemberService(import.meta.env.VITE_APP_API_BASE_CONTROLLER);
  
  const confirmModalRef = useRef<ConfirmModalRef>(null);

  const form = useForm<FormValues>({
    initialValues: {
      id: 0,
      fullName: '',
      identificationNumber: '',
      email: '',
      countryCode: '90',
      phone: '',
      password: '',
      dateOfBirth: '',
      referenceId: '',
      typeIds: '1',
      countryId: '1',
      provinceId: '',
      isActive: true,
      isSms: true,
      isMail: true,
      createdDate: "",
      updateDate: "",
      deleteMessageTitle: '',
    },
    validate: {
      fullName: (value) => (value.trim().length < 5 ? 'İsim en az 5 karakter olmalı' : null),
      identificationNumber: (value) => {
         if (!value?.trim()) return null;
        // Sadece rakam kontrolü
        if (!/^[0-9]+$/.test(value)) return 'Sadece rakam girebilirsiniz';

  
        return null; // Geçerli
      },
      email: (value) => {
        if (form.values.isMail) {
          return /^\S+@\S+$/.test(value) ? null : 'Geçersiz email adresi';
        }
        if (!value?.trim()) return null;

        return /^\S+@\S+$/.test(value) ? null : 'Geçersiz email adresi';
      },
      phone: (value) => {

        if (!form.values.referenceId) {

          return /^[0-9]+$/.test(value) ? null : 'Sadece rakam girebilirsiniz';
        }

        return null;
      },
      dateOfBirth: (value) => {
        if (!value) return undefined;

        return /^[0-9]+$/.test(value.toString()) ? null : 'Sadece rakam girebilirsiniz';
      },
      deleteMessageTitle: (value) => {

        if (!form.values.isActive) {

          return value && value.trim().length > 5 ? null : 'Mesaj en az 5 karakter olmalı.';
        }

        return null;
      },
      typeIds: (value) => (value ? null : 'Üye tipi alanı zorunlu'),
    },
  });

  useEffect(() => {

    if (!connection) return;

    connection.on('ReceiveValueUpdated', (data) => {
    
      // Toast veya state güncellemesi
      toast.success('İşlem başarılı! ' + data.valueName);
    });

    // Bileşen kapandığında (unmount) dinleyiciyi kaldırmazsanız memory leak oluşur ve mükerrer dinler.
    return () => connection.off('ReceiveValueUpdated');
  }, [connection]);

   const openDialog = (value: FormValues) => {

    if (value) {
      form.reset();
      // Önce initial values'ı set et
      form.setValues(value);

      form.setInitialValues((value));
      // Sonra form values'larını set et

      open();

    }
  }

  // Phone alanını izle ve değişiklik olduğunda isDisabledSelect'i güncelle
  useEffect(() => {
    const phoneValue = form.values.phone;
    setIsDisabledReference(!!phoneValue?.trim()); // Eğer phone değeri varsa true, yoksa false
  }, [form.values.phone]);

  // reference alanını izle ve değişiklik olduğunda setIsDisabledCountryCode, setIsDisabledPhone'i güncelle
  useEffect(() => {
    const referenceValue = form.values.referenceId;
    setIsDisabledCountryCode(!!referenceValue?.trim()); // Eğer reference değeri varsa true, yoksa false
    setIsDisabledPhone(!!referenceValue?.trim()); // Eğer reference değeri varsa true, yoksa false
  }, [form.values.referenceId]);

  const handleSubmit = async (values: FormValues) => {
    const typeIdVoluntarily = "1";
    setIsDisabledSelect(true);

    const newMemberValue = {
      ...omit(['updateDate'], values),
      fullName: values.fullName.trim(),
      deleteMessageTitle: (values.isActive ? undefined : (values.deleteMessageTitle ? values.deleteMessageTitle.trim() : undefined )),
      typeIds: values.typeIds ? values.typeIds : typeIdVoluntarily,
      createdDate: values.createdDate ? new Date(values.createdDate).toISOString() : null,
      provinceId: values.provinceId ? parseInt(values.provinceId) : undefined,
      countryId: values.countryId ? parseInt(values.countryId) : undefined,
      referenceId: values.referenceId ? parseInt(values.referenceId) : undefined,
    }

    const result = await service.updateMember(newMemberValue);
    if (result == true) {

      
      // onSaveSuccess event'ini tetikle
      if (onSaveSuccess) {
        onSaveSuccess();
      }
      form.reset();
      
      close();
      setIsDisabledSelect(false);

      return;
    }
    if (result?.data == false && result?.errors?.length > 0) {

      toast.warning(result.errors[0]);

    } else {
      toast.error('Bir hata oluştu!');
    }
    setIsDisabledSelect(false);
  };

  const isUserAdmin = useMemo(() => {
    return currentUser?.userType === 'userLogin';
  }, [currentUser]);

   // Ülke değiştiğinde ili sıfırla
  useEffect(() => {
    if (form.values.countryId != form.getInitialValues().countryId) {
      // Ülke değiştiğinde ili resetle
      form.setFieldValue('provinceId', "");
    }
  }, [form.values.countryId]);

  const confirmDialogHandleConfirm = () => {
    // Silme işlemini burada yapın
    confirmModalRef.current?.close();
    form.reset();
    close();
  };

  const confirmDialogHandleCancel = () => {
    console.log('İşlem iptal edildi');
  };

  const dialogClose = () => {
     if (!isEquals(form.getInitialValues(), form.getValues())) {

      confirmModalRef.current?.open();
    } else {
      // Eğer form boşsa direkt kapat
      form.reset();
      close();
    }
  }

  useImperativeHandle(ref, () => ({
    openDialog,
    close,
  }));

  return (<>
    <Modal
      opened={opened}
      onClose={() => {
        dialogClose();
      }}
      title="Üye Düzenle"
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
                label="Ad Soyad"
                placeholder="İsim giriniz"
                value={form.values.fullName}
                required
                {...form.getInputProps('fullName')}
              />
          </Grid.Col>

          <Grid.Col span={6}>
            <TextInput
              label="Kimlik"
              value={form.values.identificationNumber}
              placeholder="Kimlik numarası giriniz"
              {...form.getInputProps('identificationNumber')}
            />
          </Grid.Col>

          <Grid.Col span={6}>
            <MemberTypeSelect
              form={form}
              required={true}
              {...form.getInputProps('typeIds')}
            ></MemberTypeSelect>
          </Grid.Col>

          <Grid.Col span={6}>
            <CountrySelect
              form={form} disabled={!isUserAdmin}
            />
          </Grid.Col>

          <Grid.Col span={6}>
            <ProvinceSelect 
              form={form} 
              label="İl" 
              placeholder="İl Seçiniz"
              countryId={form.values.countryId} disabled={!isUserAdmin}
            />
          </Grid.Col>

          <Grid.Col span={2}>
            <TextInput label="Ülke Kodu" placeholder="Ülke kodu giriniz" value={form.values.countryCode} disabled={isDisabledCountryCode}
              type='number' {...form.getInputProps('countryCode')}
            />
          </Grid.Col>

          <Grid.Col span={4}>
            <TextInput
              label="Telefon" placeholder="505 555 5555" value={form.values.phone}
              disabled={isDisabledPhone}
              {...form.getInputProps('phone')}
            />
          </Grid.Col>

          <Grid.Col span={6}>
            <ReferansMemberSelect
              form={form}
              memberId={form.values.id?.toString()}
              countryId={form.values.countryId}
              isDisabled={isDisabledReference}
            />
          </Grid.Col>

          <Grid.Col span={6}>
            <TextInput
              label="Doğum Tarih" placeholder="yıl giriniz(2000)"
              value={form.values.dateOfBirth}
              type='number' {...form.getInputProps('dateOfBirth')}
            />
          </Grid.Col>

          <Grid.Col span={6}>
            <TextInput
              label="Email"
              placeholder="Email giriniz"
              value={form.values.email}
              {...form.getInputProps('email')}
            />
          </Grid.Col>
          <Grid.Col span={6}>
            <PasswordInput
              label="Yeni şifre"
              placeholder="Değiştirmek istemiyorsanız boş bırakın"
              mt="md"
              {...form.getInputProps('password')}
            />
          </Grid.Col>

          <Grid.Col span={6}>
            <fieldset style={{ border: '1px solid #e9ecef', borderRadius: '8px', padding: '16px' }}>
              <legend style={{ padding: '0 8px', fontWeight: 600 }}>Durum Ayarları</legend>
              <Group gap="lg">
                <Switch 
                  label="Üye Durumu" 
                  checked={form.values.isActive}
                  onChange={(event) => form.setFieldValue('isActive', event.currentTarget.checked)}
                />
                <Switch 
                  label="Sms Durumu" 
                  checked={form.values.isSms}
                  onChange={(event) => form.setFieldValue('isSms', event.currentTarget.checked)}
                />
                <Switch
                  label="Mail Durumu" 
                  checked={form.values.isMail}
                  onChange={(event) => form.setFieldValue('isMail', event.currentTarget.checked)}
                />
              </Group>
            </fieldset>
          </Grid.Col>

          <Grid.Col span={6}>
            <Textarea
              mt="md"
              label="Silme nedeni"
              placeholder="messaj..."
              withAsterisk
              disabled={form.values.isActive}
              {...form.getInputProps('deleteMessageTitle')}
            />
          </Grid.Col>
          <Grid.Col span={6}>
            <DateTimePicker dropdownType="modal" label="İlk Kayıt Tarihi" placeholder="kayıt tarihi" clearable
              value={form.values.createdDate} leftSection={<IconCalendar size={18} stroke={1.5} />} leftSectionPointerEvents="none"
              onChange={(value) => form.setFieldValue('createdDate', value)} locale="tr" renderDay={DayRenderer}
            />
           </Grid.Col>
          {form.values.sancaktarGorev && <Grid.Col span={6}>
            <Text>Şube/Teşkilat Görevi: {form.values.sancaktarGorev}</Text>
          </Grid.Col> }
          <Flex
              mih={50}
              gap="md"
              justify="center"
              align="flex-end"
              direction="row"
              wrap="wrap">
            {canUseFinance(currentUser) && form.values.id > 0 && <Grid.Col span={6}>
            <Button variant="filled" size="xl"
              onClick={openFinance} type="button"
              rightSection={<IconChevronRight size={20} />}  leftSection={<IconMoneybagPlus size={20} />} radius="xs">
              Finans
            </Button>
           </Grid.Col>}
           </Flex>
          <Grid.Col span={6} offset={4}>
            <Button variant="filled" size="xs" radius="xs" mr={2} onClick={dialogClose} leftSection={<IconCancel size={14} />}color="red">
              İptal
            </Button>
            <Button type="submit" variant="filled" disabled={isDisabledSelect} size="xs"  leftSection={<IconCheck size={14} />} radius="xs">
              Kaydet
            </Button>
          </Grid.Col>
          </Grid>
        </Stack>
      </form>
    </Modal>
      {/* confirm Dialog */}
    <ConfirmModal 
      ref={confirmModalRef}
      onConfirm={confirmDialogHandleConfirm}
      onCancel={confirmDialogHandleCancel}
    />
    <FinanceModal 
      opened={financeOpened} 
      onClose={closeFinance} 
      memberId={form.values.id}
      memberFullName={form.values.fullName}
    />
  </>);
});

export default MemberEdit;