import { forwardRef, useEffect, useImperativeHandle, useState, useRef } from 'react';
import { useDisclosure } from '@mantine/hooks';
import { clone } from 'ramda';
import { Modal, TextInput, Button, Stack, Grid, Textarea, Select, Checkbox } from '@mantine/core';
import { useForm } from '@mantine/form';
import { DateTimePicker } from '@mantine/dates';
import { IconCancel, IconCheck, IconCalendar } from '@tabler/icons-react';
import { isEquals } from '~/utils/isEquals';
import ConfirmModal, { type ConfirmModalRef } from '../confirmModal';
import { useVehicleService } from '../../services/vehicleService';
import { useUserService } from '../../services/userService';
import { toast } from '../../utils/toastMessages';
import { useAuthStore } from '~/authContext';
import type { VehicleData } from '../../routes/vehicle/vehicle';
import { DayRenderer } from '../../components';
import { useSignalR } from '../../context/SignalRContext';

interface VehicleDepositEditProps {
  onSaveSuccess?: () => void; // Yeni prop
}

type GetVehicleData = {
  id: string;
  plate: string;
  mileage: number;
  fuelLevel: string;
}
type GetUserData = {
  id: string;
  fullName: string;
}

type FormValues = {
  id: number;
  // teslim tarihi
  returnDate?: string | null;
  vehicleId: string | null;
  givenToId: number;
  givenById: string | null;
  note: string | null;
  statu: boolean;
};
export type VehicleDepositEditDialogControllerRef = {
  openDialog: (value: FormValues) => void;
  close: () => void;
};

const VehicleDepositEdit = forwardRef<VehicleDepositEditDialogControllerRef, VehicleDepositEditProps>(({onSaveSuccess}, ref) => {
  const [isDisabledSubmit, setIsDisabledSubmit] = useState(false);
  const [opened, { open, close }] = useDisclosure(false);
  const [vehicleData, setVehicleData] = useState<GetVehicleData[]>([]);
  const [userData, setUserData] = useState<GetUserData[]>([]);
  const connection = useSignalR();

  const serviceUser = useUserService(import.meta.env.VITE_APP_API_USER_CONTROLLER);
  const serviceVehicle = useVehicleService(import.meta.env.VITE_APP_API_VEHICLE_CONTROLLER);
  const { currentUser } = useAuthStore();
  
  const confirmModalRef = useRef<ConfirmModalRef>(null);

  const form = useForm<FormValues>({
    initialValues: {
      id: 0,
      returnDate: '',
      vehicleId: "",
      givenToId: 0,
      givenById: "",
      note: '',
      statu: false,
    },
    validate: {
      vehicleId: (value) => value ? null: "Araç alanı zorunlu",
      givenById: (value) => value ? null: "Teslim eden alanı zorunlu",
       returnDate: (value) => {
        if (form.values.statu === true) {
          return value ? null : "Teslim tarihi zorunlu";
        }
        return null;
      }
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

  useEffect(() => {
    if (form.isDirty()) {
      setIsDisabledSubmit(false);

      return;
    }

    setIsDisabledSubmit(true);
  }, [form.values]);

  const handleSubmit = async (values: FormValues) => {
    setIsDisabledSubmit(true);
    const newVehicleDepositValue = {
      ...values,
      givenToId: currentUser?.id as number,
      vehicleId: values.vehicleId ? parseInt(values.vehicleId) : 0,
      givenById: values.givenById ? parseInt(values.givenById) : 0,
    }

    const result = await serviceVehicle.editVehicleDeposit(newVehicleDepositValue);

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
    if (result?.data === false && result?.errors?.length > 0) {

      toast.warning(result.errors[0]);

    } else {
      toast.error('Bir hata oluştu!');
    }
    setIsDisabledSubmit(false);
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

      form.reset();

      setTimeout(() => {
        fetchVehicle();
      }, 500);

      // Önce initial values'ı set et
      form.setInitialValues(clone(value));

      form.setValues(value);
      // Sonra form values'larını set et
      // Formun başlangıç durumunu güncelle
      form.resetDirty(value);
      form.clearErrors();

      open();
    }
  };

  useImperativeHandle(ref, () => ({
    openDialog,
    close,
  }));
  
  const fetchVehicle = async () => {
    try {
      const params = {
        countryId: "1", // turkiye
        isActive: true,
      }

      const getVehicles: VehicleData[] | null | any = await serviceVehicle.getVehicles();
      const getUsers = await serviceUser.users(params);
      
      if (getVehicles && getUsers && getVehicles.length > 0 && getUsers.length > 0) {
        setVehicleData(getVehicles.map(i => ({ id: i.id.toString(), plate: i.plate, mileage: i.mileage || 0, fuelLevel: i.fuelLevel || '1/2' })));
        setUserData(getUsers.map((i: any) => ({ id: i.id.toString(), fullName: i.fullName })));
      } else {
        toast.info(`${getVehicles?.errors?.length > 0 ? getVehicles.errors[0] : 'Araçlar yüklenemedi!'}`);
        setVehicleData([]);
        setUserData([]);
      }
    } catch (error: any) {
      toast.error(`Vehicles yüklenirken hata: ${error.message}`);
    } finally {
    }
  };

  return (<>
    <Modal
      opened={opened}
      onClose={() => {
        dialogClose();
      }}
      title="Güncelle Emanet Araç"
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
            <Grid.Col span={4}>
              <Select
                label="Araç"
                placeholder="araç Seçiniz"
                data={vehicleData.map(item => ({ value: item.id, label: item.plate }))}
                searchable clearable required maxDropdownHeight={200} disabled nothingFoundMessage="araç bulunamadı..."
                value={form.values.vehicleId}
              />
            </Grid.Col>
            <Grid.Col span={4}>
              <Select
                label="Araç Alan Kişi"
                placeholder="araç alan Seçiniz"
                data={userData.map(item => ({ value: item.id, label: item.fullName }))}
                searchable clearable required maxDropdownHeight={200} nothingFoundMessage="teslim alan bulunamadı..."
                value={form.values.givenById}
                onChange={(value) => form.setFieldValue('givenById', value)}
              />
            </Grid.Col>
          <Grid.Col span={4}>
            <DateTimePicker
              dropdownType="modal" label="Teslim Tarihi" placeholder="teslim tarihi" clearable renderDay={DayRenderer}
              minDate={new Date()} value={form.values.returnDate} leftSection={<IconCalendar size={18} stroke={1.5} />} leftSectionPointerEvents="none"
              onChange={(value) => form.setFieldValue('returnDate', value)} locale="tr" error={form.errors.returnDate}
            />
          </Grid.Col>
          <Grid.Col span={6}>
            <Checkbox 
              mt="xl"
              label="Araç teslim alındı olarak işaretle" 
              {...form.getInputProps('statu', { type: 'checkbox' })}
            />
          </Grid.Col>
          <Grid.Col span={6}>
            <Textarea
              mt="md" label="Note" placeholder="messaj..." withAsterisk
              value={form.values.note}
              {...form.getInputProps('note')}
            />
          </Grid.Col>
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
    <ConfirmModal 
      ref={confirmModalRef}
      onConfirm={confirmDialogHandleConfirm}
      onCancel={confirmDialogHandleCancel}
    />
  </>);
});

export default VehicleDepositEdit;