import {
  Container, Paper, TextInput, PasswordInput, Button, Title, Text,
  LoadingOverlay } from '@mantine/core';
import { useForm } from '@mantine/form';
import { useDisclosure } from '@mantine/hooks';
import { useNavigate } from 'react-router';
import { useAuthStore } from '../../authContext';
import { toast } from '~/utils/toastMessages';
import { useOrganizationService } from '~/services/organizationService';

export default function UserLogin() {
  const { login, loading: authLoading } = useAuthStore();
  const navigate = useNavigate();
  const [visible, { open, close }] = useDisclosure(false);
  const orgSvc = useOrganizationService('branch');

  // Temsilcilik'te görevli kullanıcı doğrudan görevli olduğu temsilciliğe yönlenir (yalnızca oraya erişebilir)
  const goHome = async () => {
    try {
      const unit = (await orgSvc.myUnits())?.find((u) => u.branchId);
      if (unit?.branchId) { navigate(`/branches/${unit.branchId}`); return; }
    } catch { /* görev yoksa eski akış */ }
    navigate("/");
  };

  const form = useForm({
    initialValues: {
      email: 'besow53889@elobits.com',
      password: '1234567',
    },
    validate: {
      email: (value) => (/^\S+@\S+$/.test(value) ? null : 'Geçerli bir e-posta girin'),
    },
  });

  const handleSubmit = async (values: typeof form.values) => {
    const branchDutyId = "19"; // sube/temsilci baskanı görevi id'si
    try {
      open()
      const response = await login(values.email, values.password, "branchLogin", branchDutyId, "branchLogin");

      if (response == true && !response?.data) {
        close()
        setTimeout(() => {
          goHome();
        }, 200);
      } else {
        close()
         toast.info(`${response?.errors?.length > 0 ? response.errors[0] : 'Giriş başarısız. E-posta ve şifrenizi kontrol edin.'}`);
      }

    } catch (error: any) {
      close()
      toast.error('Giriş başarısız. E-posta ve şifrenizi kontrol edin.');
    }
  };

  return (
    <Container size={420} my={40}>
      <LoadingOverlay
        visible={visible}
        zIndex={1000}
        overlayProps={{ radius: 'sm', blur: 2 }}
        loaderProps={{ color: 'pink', type: 'bars' }}
      />
      <Title ta="center" mb="md">Giriş Yap</Title>
      <Text size="sm" ta="center" mb="xl">
        Devam etmek için e-posta ve şifrenizi giriniz
      </Text>

      <Paper withBorder shadow="md" p={30} radius="md">
        <form onSubmit={form.onSubmit(handleSubmit)}>
          <TextInput
            label="E-posta"
            placeholder="ornek@site.com"
            required
            {...form.getInputProps('email')}
          />

          <PasswordInput
            label="Şifre"
            placeholder="Şifreniz"
            required
            mt="md"
            {...form.getInputProps('password')}
          />

          <Button 
            fullWidth 
            mt="xl" 
            type="submit" 
            loading={authLoading}
            disabled={authLoading}
          >
            Giriş Yap
          </Button>
        </form>
      </Paper>
    </Container>
  );
}