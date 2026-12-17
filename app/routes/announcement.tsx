import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActionIcon, Anchor, Badge, Button, Container, Grid, Group, LoadingOverlay, Paper, Select, Stack, Table, Text, TextInput, Title, Tooltip,
} from '@mantine/core';
import { IconEdit, IconExternalLink, IconLock, IconPlus, IconSearch, IconTrash } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '~/authContext';
import AnnouncementFormModal, { type AnnouncementFormModalRef } from '../components/announcement/announcementFormModal';
import ConfirmModal, { type ConfirmModalRef } from '../components/confirmModal';
import {
  useAnnouncementService, canManageAnnouncements, announcementError, formatAnnouncementDate, type Announcement,
} from '../services/announcementService';
import { toast } from '../utils/toastMessages';

/**
 * Duyurular
 * - Üye paneli: liste + il filtresi + başlık araması
 * - Diğer paneller ("announcement" modülü): ekleme; güncelleme / silme yalnızca ekleyen kişi (admin tam yetki)
 * - Tarihi / saati geçen duyuru kilitlidir (admin dahil değişiklik yok) ve gri gösterilir
 */
export default function AnnouncementPage() {
  const { currentUser } = useAuthStore();
  const canManage = canManageAnnouncements(currentUser);
  const service = useAnnouncementService();
  const queryClient = useQueryClient();

  // Süre kontrolü tarayıcı saatiyle yapılır: 30 sn'de bir yalnızca ekran yenilenir, istek atılmaz.
  // (Asıl kilit backend'dedir; saat yanlış olsa bile tarihi geçen duyuru değiştirilemez.)
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const [provinceId, setProvinceId] = useState<string | null>(null);
  const [searchText, setSearchText] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Announcement | null>(null);
  const formRef = useRef<AnnouncementFormModalRef>(null);
  const confirmRef = useRef<ConfirmModalRef>(null);

  const { data: provinces = [] } = useQuery({
    queryKey: ['announcementProvinces'],
    queryFn: service.provinces,
    staleTime: 1000 * 60 * 60 * 24,
  });

  const { data: items = [], isLoading, isError, error } = useQuery({
    queryKey: ['announcements', provinceId],
    queryFn: () => service.list(provinceId ? Number(provinceId) : null),
    // Sayfa açıkken sunucuya kendiliğinden istek atılmaz (sekmeye dönünce / bağlantı gelince de)
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => service.remove(id),
    onSuccess: () => {
      toast.success('Duyuru silindi.');
      queryClient.invalidateQueries({ queryKey: ['announcements'] });
    },
    onError: (e: any) => toast.warning(announcementError(e)),
  });

  const provinceOptions = useMemo(
    () => provinces.map((p) => ({ value: String(p.value), label: p.label })),
    [provinces],
  );

  // Başlık araması tarayıcıda yapılır (sunucuya ek istek gitmez); Türkçe büyük/küçük harf duyarsız (İ/ı)
  const filteredItems = useMemo(() => {
    const q = searchText.trim().toLocaleLowerCase('tr');
    if (!q) return items;
    return items.filter((x) => x.title.toLocaleLowerCase('tr').includes(q));
  }, [items, searchText]);

  /** Sunucu "süresi geçti" dediyse veya tarih / saat tarayıcıda geçtiyse */
  const isExpired = (a: Announcement) => {
    if (a.isExpired) return true;
    const t = new Date(`${a.announcementDate.replace(' ', 'T').slice(0, 16)}:00`).getTime();
    return !isNaN(t) && t <= now;
  };
  const canEdit = (a: Announcement) => a.canEdit && !isExpired(a);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['announcements'] });

  // Tarihi geçen satır: gri arka plan + soluk yazı
  const expiredRowStyle = { backgroundColor: 'var(--mantine-color-gray-1)', color: 'var(--mantine-color-gray-6)' };

  const rows = filteredItems.map((item) => {
    const expired = isExpired(item);
    return (
    <Table.Tr key={item.id} style={expired ? expiredRowStyle : undefined}>
      <Table.Td>
        <Group gap={6} wrap="nowrap">
          <span>{item.title}</span>
          {expired && <Badge size="xs" color="gray" variant="filled">Süresi geçti</Badge>}
        </Group>
      </Table.Td>
      <Table.Td>{item.provinceName ?? '-'}</Table.Td>
      <Table.Td style={{ whiteSpace: 'nowrap' }}>{formatAnnouncementDate(item.announcementDate)}</Table.Td>
      <Table.Td>
        <Anchor href={item.link} target="_blank" rel="noopener noreferrer" size="sm" c={expired ? 'gray.6' : undefined}>
          <Group gap={4} wrap="nowrap"><IconExternalLink size={14} /> Aç</Group>
        </Anchor>
      </Table.Td>
      <Table.Td>{item.createdByName || '-'}</Table.Td>
      {canManage && (
        <Table.Td>
          {canEdit(item) ? (
            <Group gap="xs" wrap="nowrap">
              <Tooltip label="Güncelle">
                <ActionIcon variant="light" color="blue" onClick={() => formRef.current?.open(item)}>
                  <IconEdit size={16} />
                </ActionIcon>
              </Tooltip>
              <Tooltip label="Sil">
                <ActionIcon
                  variant="light"
                  color="red"
                  loading={deleteMutation.isPending && deleteTarget?.id === item.id}
                  onClick={() => { setDeleteTarget(item); confirmRef.current?.open(); }}
                >
                  <IconTrash size={16} />
                </ActionIcon>
              </Tooltip>
            </Group>
          ) : expired ? (
            <Tooltip label="Tarihi geçmiş duyuruda değişiklik yapılamaz">
              <IconLock size={16} color="var(--mantine-color-gray-6)" />
            </Tooltip>
          ) : (
            <Text size="xs" c="dimmed">-</Text>
          )}
        </Table.Td>
      )}
    </Table.Tr>
    );
  });

  return (
    <Container size="xl">
      <LoadingOverlay visible={isLoading} zIndex={1000} overlayProps={{ radius: 'sm', blur: 2 }} loaderProps={{ color: 'pink', type: 'bars' }} />
      <Stack gap="lg">
        <Group justify="space-between" align="center">
          <div>
            <Title order={2}>Duyurular</Title>
            <Text size="sm" c="dimmed">{canManage ? 'Duyuru ekleme, güncelleme ve silme' : 'İl bazlı duyuru listesi'}</Text>
          </div>
          {canManage && (
            <>
              <Button visibleFrom="xs" leftSection={<IconPlus size={14} />} onClick={() => formRef.current?.open()}>Yeni Duyuru</Button>
              <Button hiddenFrom="xs" p="xs" onClick={() => formRef.current?.open()}><IconPlus size={18} /></Button>
            </>
          )}
        </Group>

        <Paper shadow="xs" p="lg" withBorder>
          <Grid>
            <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
              <Select
                label="İl"
                placeholder="Tüm iller"
                data={provinceOptions}
                value={provinceId}
                onChange={setProvinceId}
                searchable
                clearable
                nothingFoundMessage="İl bulunamadı"
                maxDropdownHeight={250}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
              <TextInput
                label="Başlık Ara"
                placeholder="Duyuru başlığı giriniz"
                leftSection={<IconSearch size={18} />}
                value={searchText}
                onChange={(e) => setSearchText(e.currentTarget.value)}
              />
            </Grid.Col>
          </Grid>
        </Paper>

        <Paper shadow="xs" p="lg" withBorder>
          <Stack gap="md">
            <Title order={4}>Duyurular ({filteredItems.length}{searchText.trim() ? ` / ${items.length}` : ''})</Title>
            {isError ? (
              <Text c="red" size="sm">{announcementError(error, 'Duyurular yüklenemedi.')}</Text>
            ) : (
              <Table.ScrollContainer minWidth={700} maxHeight={700}>
                <Table striped highlightOnHover withColumnBorders>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Başlık</Table.Th>
                      <Table.Th>İl</Table.Th>
                      <Table.Th>Tarih / Saat</Table.Th>
                      <Table.Th>Link</Table.Th>
                      <Table.Th>Ekleyen</Table.Th>
                      {canManage && <Table.Th>İşlemler</Table.Th>}
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {rows.length > 0 ? rows : (
                      <Table.Tr>
                        <Table.Td colSpan={canManage ? 6 : 5}>
                          <Text ta="center" c="dimmed" size="sm">Duyuru bulunamadı.</Text>
                        </Table.Td>
                      </Table.Tr>
                    )}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
            )}
          </Stack>
        </Paper>
      </Stack>

      {canManage && <AnnouncementFormModal ref={formRef} provinces={provinces} onSaveSuccess={refresh} />}
      <ConfirmModal
        ref={confirmRef}
        headerTitle="Duyuru Sil"
        message={`"${deleteTarget?.title ?? ''}" duyurusu silinecek. Devam etmek istiyor musunuz?`}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
      />
    </Container>
  );
}