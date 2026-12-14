// All packages except `@mantine/hooks` require styles imports
import '@mantine/core/styles.css';
import '@mantine/notifications/styles.css';
import '@mantine/tiptap/styles.css';
import '@mantine/dates/styles.css';
import 'dayjs/locale/tr';
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ColorSchemeScript, MantineProvider, mantineHtmlProps, createTheme } from '@mantine/core';
import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration, useLocation } from "react-router";
import { useEffect } from 'react';
import { useNavigate } from "react-router";
import { Notifications } from '@mantine/notifications';
import { useAuthStore } from './authContext';
import { Layout as AppLayout, MemberLayout, BranchLayout, UniversityBranchLayout } from './components';
import { CustomLayout } from './components';
import ProtectedRoute from './protectedRoute'
import type { Route } from "./+types/root";
import { Container, Title, Text, Button, Group, Stack, Code, Alert, LoadingOverlay } from '@mantine/core';
import { IconAlertCircle, IconHome } from '@tabler/icons-react';
import "./app.css";
import { SignalRProvider } from './context/SignalRContext';
import { theme } from './theme';

export const links: Route.LinksFunction = () => [
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  {
    rel: "preconnect",
    href: "https://fonts.gstatic.com",
    crossOrigin: "anonymous",
  },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&display=swap",
  },
];

// React Query Client konfigürasyonu
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Oturum / yetki hatalarında (401, 403) tekrar deneme yapılmaz
      retry: (failureCount, error: any) => failureCount < 1 && error?.status !== 401 && error?.status !== 403,
      refetchOnWindowFocus: false,
      staleTime: 1000 * 60 * 5, // 5 dakika
    },
    mutations: {
      retry: 1,
    },
  },
});

/**
 * React Router v7'de Layout hem uygulamayı (App) hem de ErrorBoundary'yi sarar.
 * <html>, <head>, <body> ve MantineProvider SADECE burada olmalı.
 */
export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr" {...mantineHtmlProps}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <ColorSchemeScript defaultColorScheme="light"/>
        <Meta />
        <Links />
      </head>
      <body>
        <MantineProvider theme={theme} defaultColorScheme="light">
          {children}
        </MantineProvider>
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

const PUBLIC_PATHS = ['/memberCreate', '/privacyPolicy'];
const LOGIN_PATHS = ['/loginSelection', '/userLogin', '/memberLogin', '/branchLogin', '/universiteLogin'];

function AppContent() {
  const location = useLocation();
  const navigate = useNavigate();
  const { currentUser, isLoggedIn, authChecked, initializeAuth } = useAuthStore();

  // State + effect yerine doğrudan türetilen değer (path değişince de güncel kalır)
  const showRoleLayout = !PUBLIC_PATHS.includes(location.pathname);

  // Oturum sunucudan alınır (HttpOnly çerez → GET api/User/me); localStorage kullanılmaz
  useEffect(() => {
    initializeAuth();
  }, [initializeAuth]);

  useEffect(() => {
    // Oturum kontrolü bitmeden yönlendirme yapılmaz (sayfa yenilemede giriş ekranı yanıp sönmesin)
    if (!authChecked) return;
    if (!isLoggedIn && !PUBLIC_PATHS.includes(location.pathname) && !LOGIN_PATHS.includes(location.pathname)) {
      navigate('/loginSelection', { replace: true });
    }
  }, [authChecked, isLoggedIn, navigate, location.pathname]);

  // Oturum kapandığında (çıkış / 401) önbellekteki veriler silinir; başka kullanıcı girişinde eski veri görünmez
  useEffect(() => {
    if (authChecked && !isLoggedIn) queryClient.clear();
  }, [authChecked, isLoggedIn]);

  // Oturum yoksa korumalı sayfa hiç çizilmez: sayfa ve bileşenleri istek atmaz, giriş ekranına yönlendirme yapılır
  const loggedOutOnProtectedPage = authChecked && !isLoggedIn && showRoleLayout && !LOGIN_PATHS.includes(location.pathname);

  if ((!authChecked && showRoleLayout) || loggedOutOnProtectedPage) {
    return <LoadingOverlay visible zIndex={1000} overlayProps={{ radius: 'sm', blur: 2 }} loaderProps={{ color: 'pink', type: 'bars' }} />;
  }

  // Layout seçimi için fonksiyon
  const renderLayout = () => {
    if (!isLoggedIn) {
      return (
        <CustomLayout>
          <Outlet />
        </CustomLayout>
      );
    }

    switch (currentUser?.userType) {
      case "userLogin":
        return (
          <AppLayout>
            <ProtectedRoute>
              <Outlet />
            </ProtectedRoute>
          </AppLayout>
        );
      case "memberLogin":
        return (
          <MemberLayout>
            <ProtectedRoute>
              <Outlet />
            </ProtectedRoute>
          </MemberLayout>
        );
      case "branchLogin":
        return (
          <BranchLayout>
            <ProtectedRoute>
              <Outlet />
            </ProtectedRoute>
          </BranchLayout>
        );
      case "universiteLogin":
        return (
          <UniversityBranchLayout>
            <ProtectedRoute>
              <Outlet />
            </ProtectedRoute>
          </UniversityBranchLayout>
        );
      default:
        return (
          <CustomLayout>
            <Outlet />
          </CustomLayout>
        );
    }
  };

  return (
    <>
      <Notifications position="top-right" />
      {showRoleLayout ? renderLayout() : (
        <CustomLayout>
          <Outlet />
        </CustomLayout>
      )}
    </>
  );
}

export default function App() {
  // MantineProvider artık Layout içinde; burada tekrar sarmıyoruz
  return (
    <QueryClientProvider client={queryClient}>
      <SignalRProvider>
        <AppContent />
      </SignalRProvider>
    </QueryClientProvider>
  );
}

// ErrorBoundary: <html>/<head>/<body>/MantineProvider YOK (Layout zaten sağlıyor)
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let title = "Oops!";
  let message = "Beklenmeyen bir hata oluştu.";
  let status = 500;
  let stack: string | undefined;

  if (isRouteErrorResponse(error)) {
    status = error.status;
    title = error.status === 404 ? "404 - Sayfa Bulunamadı" : "Hata";
    message =
      error.status === 404
        ? "Aradığınız sayfa bulunamadı. Sayfa taşınmış veya silinmiş olabilir."
        : error.statusText || message;
  } else if (import.meta.env.VITE_APP_IS_DEV && error && error instanceof Error) {
    message = error.message;
    stack = error.stack;
  }

  const is404 = status === 404;

  const goToHomeDefault = () => {
    // Kullanıcı bilgisi bellekte (sunucudan alınan oturum); localStorage'da tutulmuyor
    const user = useAuthStore.getState().currentUser;

    switch (user?.userType) {
      case "memberLogin":
        window.location.href = '/member-for-memberUser';
        return;
      default:
        window.location.href = '/';
        return;
    }
  };

  return (
    <div className="error-boundary">
      <Container size="md" py={80}>
        <Stack align="center" gap="xl">
          {is404 ? (
            <Alert
              color="red"
              title={title}
              icon={<IconAlertCircle size={24} />}
              w="100%"
              variant="filled"
            >
              <Text c="white" size="lg" fw={500}>
                {message}
              </Text>
            </Alert>
          ) : (
            <Alert
              color="orange"
              title={title}
              icon={<IconAlertCircle size={24} />}
              w="100%"
            >
              <Text size="lg" fw={500}>
                {message}
              </Text>
            </Alert>
          )}

          {is404 && (
            <div style={{ textAlign: 'center' }}>
              <Title
                c="red"
                size={120}
                style={{ fontWeight: 900, opacity: 0.7, lineHeight: 1 }}
              >
                404
              </Title>
              <Text size="xl" c="dimmed" fw={500}>
                Sayfa Bulunamadı
              </Text>
            </div>
          )}

          <Group>
            <Button
              size="lg"
              leftSection={<IconHome size={18} />}
              onClick={goToHomeDefault}
              variant={is404 ? "filled" : "light"}
              color={is404 ? "red" : "blue"}
            >
              Ana Sayfaya Dön
            </Button>
          </Group>

          {/* Geliştirme ortamında stack trace göster */}
          {import.meta.env.VITE_APP_IS_DEV && stack && (
            <details style={{ width: '100%' }}>
              <summary>Hata Detayları</summary>
              <Code block style={{ whiteSpace: 'pre-wrap', marginTop: '1rem' }}>
                {stack}
              </Code>
            </details>
          )}
        </Stack>
      </Container>
    </div>
  );
}