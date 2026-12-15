import { useEffect, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router";
import { Center, LoadingOverlay, Stack, Text, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useAuthStore } from './authContext';
import { canAccessPath, getFallbackPath, hasPanelRules } from './utils/routePermissions';

const PUBLIC_PATHS = ["/memberCreate", "/privacyPolicy"];
const LOGIN_PATHS = ["/userLogin", "/memberLogin", "/branchLogin", "/universiteLogin"];

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isLoggedIn, loading, currentUser } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const pathname = location.pathname;

  // Yetki kontrolü tüm paneller için (yönetim, temsilcilik, üniversite, üye) — kurallar utils/routePermissions.ts
  const checkPermission = isLoggedIn && hasPanelRules(currentUser) && !PUBLIC_PATHS.includes(pathname);
  const hasAccess = !checkPermission || canAccessPath(pathname, currentUser);
  const fallbackPath = hasAccess ? null : getFallbackPath(currentUser);

  useEffect(() => {
    if (PUBLIC_PATHS.includes(pathname)) return;

    if (!isLoggedIn) {
      if (LOGIN_PATHS.includes(pathname)) return;
      navigate("/loginSelection", { replace: true });
      return;
    }

    // Yetkisiz URL: sayfa hiç çizilmeden anasayfaya (o da yasaksa ilk yetkili sayfaya) yönlendir
    if (!hasAccess && fallbackPath) {
      notifications.show({
        id: 'route-no-permission', // StrictMode / tekrar render'da çift uyarı olmasın
        title: 'Uyarı!',
        message: 'Bu sayfaya erişim yetkiniz bulunmamaktadır.',
        color: 'yellow',
      });
      navigate(fallbackPath, { replace: true }); // replace: geri tuşu yasak sayfaya döndürmez
    }
  }, [isLoggedIn, pathname, hasAccess, fallbackPath, navigate]);

  if (isLoggedIn) {
    if (!hasAccess) {
      // Hiçbir yetkili sayfa yoksa yönlendirecek yer de yok: bilgi ver
      if (!fallbackPath) {
        return (
          <Center mih={300}>
            <Stack align="center" gap="xs">
              <Title order={3}>Yetkiniz bulunmuyor</Title>
              <Text c="dimmed">Hesabınıza tanımlı bir modül yok. Lütfen yöneticinizle iletişime geçin.</Text>
            </Stack>
          </Center>
        );
      }
      // Yönlendirme effect'te yapılır; bu arada sayfa bileşeni MOUNT EDİLMEZ (API isteği atılmaz)
      return null;
    }
    return <>{children}</>;
  }

  if (loading) {
    return <LoadingOverlay
      visible={true}
      zIndex={1000}
      overlayProps={{ radius: 'sm', blur: 2 }}
      loaderProps={{ color: 'pink', type: 'bars' }}
    />;
  }

  return <>{children}</>;
}

export default ProtectedRoute;