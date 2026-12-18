import { useMemo } from 'react';
import { useAuthStore } from '~/authContext';

/** Oturumdaki giriş türleri (SessionUser.userType, api/User/me). */
export const LOGIN_TYPES = {
  user: 'userLogin',
  branch: 'branchLogin',
  university: 'universiteLogin',
  member: 'memberLogin',
} as const;

export type LoginType = (typeof LOGIN_TYPES)[keyof typeof LOGIN_TYPES];

/** Yönetim tarafı kullanıcı girişleri (üye girişi hariç). */
const USER_LOGINS: string[] = [LOGIN_TYPES.user, LOGIN_TYPES.branch, LOGIN_TYPES.university];
/** Kapsamı kendi temsilciliği / üniversite birimiyle sınırlı girişler. */
const SCOPED_LOGINS: string[] = [LOGIN_TYPES.branch, LOGIN_TYPES.university];

export interface UserAccess {
  /** Yönetim, temsilcilik veya üniversite girişi (üye girişi değil). */
  general: boolean;
  /** Yönetim tarafı giriş ve roleId 1 (admin). */
  admin: boolean;
  /** Temsilcilik veya üniversite girişi. */
  branchAndUniversity: boolean;
}

/** currentUser'dan ekran yetki bayraklarını üretir. Bileşen dışında da (loader, yardımcı fonksiyon) kullanılabilir. */
export function getUserAccess(currentUser: { userType?: string | null; roleId?: number | null } | null | undefined): UserAccess {
  const type = currentUser?.userType ?? '';
  const general = USER_LOGINS.includes(type);
  return {
    general,
    admin: general && [1,2].includes(currentUser?.roleId ?? 0),
    branchAndUniversity: SCOPED_LOGINS.includes(type),
  };
}

/** Bileşenlerde kullanım: const isUser = useUserAccess(); */
export function useUserAccess(): UserAccess {
  const { currentUser } = useAuthStore();
  return useMemo(() => getUserAccess(currentUser), [currentUser]);
}