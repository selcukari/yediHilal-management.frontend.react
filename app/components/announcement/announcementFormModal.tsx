import { forwardRef, useImperativeHandle, useState } from 'react';
import { Button, Group, Modal, Select, Stack, TextInput } from '@mantine/core';
import { DateTimePicker } from '@mantine/dates';
import { IconCalendar } from '@tabler/icons-react';
import { useForm } from '@mantine/form';
import { useMutation } from '@tanstack/react-query';
import {
  useAnnouncementService, announcementError, toApiDateTime, type Announcement, type AnnouncementOption, type SaveAnnouncement,
} from '../../services/announcementService';
import { toast } from '../../utils/toastMessages';

export type AnnouncementFormModalRef = {
  /** Kayıt verilirse güncelleme, verilmezse ekleme */
  open: (item?: Announcement) => void;
  close: () => void;
};

interface Props {
  provinces: AnnouncementOption[];
  onSaveSuccess?: () => void;
}

interface FormValues {
  title: string;
  provinceId: string | null;
  link: string;
  /** DateTimePicker değeri: "YYYY-MM-DD HH:mm:ss" */
  announcementDate: string | null;
}

/** API değeri (YYYY-MM-DDTHH:mm) → DateTimePicker değeri */
const toPickerValue = (v: string) => `${v.replace('T', ' ').slice(0, 16)}:00`;

const isFuture = (v: string | null) => {
  const s = toApiDateTime(v);
  if (!s) return false;
  const d = new Date(`${s}:00`);
  return !isNaN(d.getTime()) && d.getTime() > Date.now();
};

const isHttpUrl = (v: string) => {
  try {
    const u = new URL(v.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
};

const AnnouncementFormModal = forwardRef<AnnouncementFormModalRef, Props>(({ provinces, onSaveSuccess }, ref) => {
  const [opened, setOpened] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const service = useAnnouncementService();

  const form = useForm<FormValues>({
    initialValues: { title: '', provinceId: null, link: '', announcementDate: null },
    validate: {
      title: (v) => (!v.trim() ? 'Başlık zorunludur' : v.trim().length > 300 ? 'En fazla 300 karakter' : null),
      provinceId: (v) => (!v ? 'İl zorunludur' : null),
      link: (v) => (!v.trim() ? 'Link zorunludur' : !isHttpUrl(v) ? 'http:// veya https:// ile başlayan geçerli bir adres giriniz' : null),
      announcementDate: (v) => (!v ? 'Tarih ve saat zorunludur' : !isFuture(v) ? 'Tarih ve saat şu andan ileri olmalıdır' : null),
    },
  });

  useImperativeHandle(ref, () => ({
    open: (item?: Announcement) => {
      form.reset();
      if (item) {
        setEditId(item.id);
        form.setValues({
          title: item.title,
          provinceId: String(item.provinceId),
          link: item.link,
          announcementDate: toPickerValue(item.announcementDate),
        });
      } else {
        setEditId(null);
      }
      setOpened(true);
    },
    close: () => setOpened(false),
  }));

  const mutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const data: SaveAnnouncement = {
        title: values.title.trim(),
        provinceId: values.provinceId ? Number(values.provinceId) : null,
        link: values.link.trim(),
        announcementDate: toApiDateTime(values.announcementDate) ?? '',
      };
      return editId ? service.update(editId, data) : service.create(data);
    },
    onSuccess: () => {
      toast.success(editId ? 'Duyuru güncellendi.' : 'Duyuru eklendi.');
      setOpened(false);
      onSaveSuccess?.();
    },
    onError: (e: any) => toast.warning(announcementError(e)),
  });

  return (
    <Modal
      opened={opened}
      onClose={() => !mutation.isPending && setOpened(false)}
      title={editId ? 'Duyuru Güncelle' : 'Yeni Duyuru'}
      centered
      size="lg"
    >
      <form onSubmit={form.onSubmit((values) => mutation.mutate(values))}>
        <Stack gap="sm">
          <TextInput label="Başlık" placeholder="Duyuru başlığı" required maxLength={300} {...form.getInputProps('title')} />
          <Select
            label="İl"
            placeholder="İl seçiniz"
            required
            searchable
            data={provinces.map((p) => ({ value: String(p.value), label: p.label }))}
            nothingFoundMessage="İl bulunamadı"
            maxDropdownHeight={250}
            {...form.getInputProps('provinceId')}
          />
          <TextInput label="Link" placeholder="https://..." required maxLength={1000} {...form.getInputProps('link')} />
          <DateTimePicker
            label="Tarih ve Saat"
            placeholder="Tarih ve saat seçiniz"
            description="Bu tarih / saat geçtikten sonra duyuruda değişiklik yapılamaz."
            required
            dropdownType="modal"
            valueFormat="DD.MM.YYYY HH:mm"
            locale="tr"
            minDate={new Date()}
            leftSection={<IconCalendar size={18} stroke={1.5} />}
            leftSectionPointerEvents="none"
            value={form.values.announcementDate as any}
            onChange={(v: any) => form.setFieldValue('announcementDate', v ? (v instanceof Date ? toPickerValue(toApiDateTime(v)!) : String(v)) : null)}
            error={form.errors.announcementDate}
          />
          <Group justify="flex-end" mt="md">
            <Button variant="default" onClick={() => setOpened(false)} disabled={mutation.isPending}>Vazgeç</Button>
            <Button type="submit" loading={mutation.isPending}>{editId ? 'Güncelle' : 'Kaydet'}</Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
});

AnnouncementFormModal.displayName = 'AnnouncementFormModal';
export default AnnouncementFormModal;
