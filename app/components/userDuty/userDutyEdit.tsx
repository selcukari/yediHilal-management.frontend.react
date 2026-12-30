import { forwardRef, useImperativeHandle, useState, useRef, useEffect } from 'react';
import { useDisclosure } from '@mantine/hooks';
import { Modal, TextInput, Flex, Button, Stack, Grid, Switch } from '@mantine/core';
import { useForm } from '@mantine/form';
import { clone } from 'ramda';
import { IconCancel, IconCheck } from '@tabler/icons-react';
import { isEquals } from '~/utils/isEquals';
import ConfirmModal, { type ConfirmModalRef } from '../confirmModal';
import { useUserDutyService } from '../../services/userDutyService';
import { toast } from '../../utils/toastMessages';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSignalR } from '../../context/SignalRContext';

export type UserDutyEditDialogControllerRef = {
  openDialog: (value: FormValues) => void;
  close: () => void;
};

interface BranchDutyEditProps {
  onSaveSuccess?: () => void; // Yeni prop
}

type FormValues = {
  id: number;
  name: string;
};

const UserDutyEdit = forwardRef<UserDutyEditDialogControllerRef, BranchDutyEditProps>(({onSaveSuccess}, ref) => {
  const [opened, { open, close }] = useDisclosure(false);
  const [isDisabledSubmit, setIsDisabledSubmit] = useState(false);
  const service = useUserDutyService(import.meta.env.VITE_APP_API_USER_CONTROLLER);
  const connection = useSignalR();
  
  const confirmModalRef = useRef<ConfirmModalRef>(null);
  const queryClient = useQueryClient();

  const form = useForm<FormValues>({
    initialValues: {
      id: 0,
      name: '',
    },
    validate: {
      name: (value) => (value.trim().length < 5 ? 'Görev Adı en az 5 karakter olmalı' : null),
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


  const openDialog = (value: FormValues) => {

    if (value) {
      form.reset();
      // Önce initial values'ı set et
      form.setInitialValues(clone(value));

      form.setValues(value);

      // Sonra form values'larını set et
        // Formun başlangıç durumunu güncelle
      form.resetDirty(value);
      form.clearErrors();


      open();
    }
  }

  const updateUserDutyMutation = useMutation({
    mutationFn: async (userDutyData: FormValues) => {
      return await service.updateUserDuty({
        ...userDutyData,
        name: userDutyData.name.trim()
      });
    },
    onSuccess: (result: any) => {
      if (result === true) {

        queryClient.invalidateQueries({ queryKey: ["userDuties", "duties"] });

        if (onSaveSuccess) onSaveSuccess();
        close();
        form.reset();
      }
      else if (result?.data === false && result?.errors?.length > 0) {

      toast.warning(result.errors[0]);

    } else {
      toast.error('Bir hata oluştu!');
    }
    },
    onError: () => {
      toast.error('Bir hata oluştu!');
    }
  });

  const handleSubmit = async (values: FormValues) => {
    updateUserDutyMutation.mutate(values);
  };

  const confirmDialogHandleConfirm = () => {
    // Silme işlemini burada yapın
    confirmModalRef.current?.close();
    form.reset();
    close();
  };

  const confirmDialogHandleCancel = () => {
    toast.warning("İşlem iptal edildi.");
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

  useEffect(() => {
    if (form.isDirty()) {
      setIsDisabledSubmit(false);
       return;
    }
     setIsDisabledSubmit(true);
  }, [form.values]);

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
      title="Görev Düzenle"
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
            <Grid.Col span={6} offset={3}>
              <TextInput
                label="Görev Adı"
                placeholder="görev giriniz"
                value={form.values.name}
                required
                {...form.getInputProps('name')}
              />
          </Grid.Col>
          <Grid.Col span={6} offset={4}>
            <Button variant="filled" size="xs" radius="xs" mr={2} onClick={dialogClose} leftSection={<IconCancel size={14} />}color="red">
              İptal
            </Button>
            <Button type="submit" variant="filled" disabled={isDisabledSubmit || updateUserDutyMutation.isPending} size="xs"  leftSection={<IconCheck size={14} />} radius="xs">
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

export default UserDutyEdit;