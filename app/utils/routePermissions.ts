import { matchPath } from 'react-router';

/**
 * Panel bazlı sayfa yetkileri — TEK KAYNAK.
 * Sidebar menü tıklaması ve ProtectedRoute (URL'i elle yazma) bu dosyayı kullanır.
 *
 * modules: bu modül anahtarlarından BİRİ kullanıcının moduleRoles listesinde varsa sayfa açılır.
 *          null → giriş yapmış olmak yeterli.
 */
type RouteRule = { paths: string[]; modules: string[] | null };

type PanelConfig = {
  rules: RouteRule[];
  /** Yetkisiz sayfada önce gidilecek yer */
  home: string;
  /** Yönetici rolü: tüm sayfalar açık */
  adminRoleIds: number[];
  /**
   * true  → sadece bu panelin listesindeki sayfalar açılabilir (beyaz liste);
   *         uygulamanın diğer sayfaları (ör. üye panelinden /finance-overview) kapalıdır.
   * false → listede olmayan yollar serbest.
   */
  strict: boolean;
};

const UNIVERSITY = ['universityBranch', 'universityView', 'universityPersonnel'];
const BRANCH = ['branch', 'branchView', 'branchPersonnel'];
const STOCK = ['stock', 'stockView', 'stockOperate', 'stockCorrect'];

// Yönetim paneli (userLogin) — layoutComponents/sidebar.tsx menüsü
const USER_LOGIN_RULES: RouteRule[] = [
  { paths: ['/', '/members/:id'], modules: ['member'] },
  { paths: ['/users'], modules: ['user'] },

  // Finans
  { paths: ['/finances', '/member-finance'], modules: ['finance'] },
  {
    paths: ['/finance-overview', '/finance-incomes', '/finance-expenses', '/finance-accounts',
      '/finance-settings', '/finance-ledger', '/finance-openitems'],
    modules: ['finance-overview'],
  },
  { paths: ['/phoneCallTrackings'], modules: ['phoneCallTracking'] },

  { paths: ['/projects'], modules: ['project'] },

  // Temsilcilik
  { paths: ['/branches', '/branches/:id', '/branch-settings'], modules: BRANCH },

  // Üniversite Birimi
  {
    paths: ['/university-hq', '/university-management', '/university-members', '/university-alumni',
      '/university-structure', '/university-departments', '/university-units/:id'],
    modules: UNIVERSITY,
  },
  { paths: ['/university-branches'], modules: [...UNIVERSITY, 'universityBranch-user'] },

  // İletişim
  { paths: ['/communication-mails'], modules: ['mail'] },
  { paths: ['/communication-sms'], modules: ['sms'] },
  { paths: ['/communication-automaticSmsManagement'], modules: ['automaticSmsManagement'] },
  { paths: ['/communication-automaticMailManagement'], modules: ['automaticMailManagement'] },

  // İdari Yönetim
  { paths: ['/meetings'], modules: ['meeting'] },
  { paths: ['/documentTrackings'], modules: ['documentTracking'] },
  { paths: ['/vehicles'], modules: ['vehicles'] },
  { paths: ['/vehicleDeposits'], modules: ['vehicleDeposits'] },

  // Stok ve Depo
  {
    paths: ['/stock-requests', '/stock-warehouses', '/stock-warehouses/:id', '/stock-items', '/stock-items/:id',
      '/stock-status', '/stock-movements', '/stock-documents/:id', '/stock-loans', '/stock-reports', '/stock-consumption'],
    modules: STOCK,
  },
  { paths: ['/requestStocks'], modules: ['stockRequest'] },

  // Raporlar
  { paths: ['/report-branch', '/report-university', '/report-member', '/report-user'], modules: ['report'] },

  // Ayarlar
  { paths: ['/settings-userDuty'], modules: ['userDuty'] },
  { paths: ['/settings-meetingType'], modules: ['meetingType'] },

  // Duyurular
  { paths: ['/announcements'], modules: ['announcement'] },
];

// Temsilcilik paneli (branchLogin) — branchLayoutComponents/sidebar.tsx menüsü
// Üye Yönetimi ve Temsilcilik Yönetimi bu panelde HER ZAMAN açık (modules: null)
const BRANCH_LOGIN_RULES: RouteRule[] = [
  { paths: ['/', '/members/:id'], modules: null },
  { paths: ['/users'], modules: null },

  { paths: ['/branches', '/branches/:id'], modules: null },
  { paths: ['/projects'], modules: ['project'] },
  { paths: ['/meetings'], modules: ['meeting'] },
  { paths: ['/requestStocks'], modules: ['stockRequest', 'requestStock'] },
  { paths: ['/users'], modules: ['user'] },
  { paths: ['/announcements'], modules: ['announcement'] },
];

// Üniversite paneli (universiteLogin) — universityBranchLayoutComponents/sidebar.tsx menüsü
// Üye Yönetimi ve Üniversite Yönetimi bu panelde HER ZAMAN açık (modules: null)
const UNIVERSITY_LOGIN_RULES: RouteRule[] = [
  { paths: ['/', '/members/:id'], modules: null },
  { paths: ['/university-units/:id'], modules: null },
  { paths: ['/projects'], modules: ['project'] },
  { paths: ['/meetings'], modules: ['meeting'] },
  { paths: ['/requestStocks'], modules: ['stockRequest', 'requestStock'] },
  { paths: ['/users'], modules: ['user'] },
  { paths: ['/announcements'], modules: ['announcement'] },
];

// Üye paneli (memberLogin) — memberLayoutComponents/sidebar.tsx menüsü (modül kontrolü yok)
const MEMBER_LOGIN_RULES: RouteRule[] = [
  { paths: ['/member-for-memberUser'], modules: null },
  //{ paths: ['/finances'], modules: null },
  // Finans Bilgilerim: yalnızca üyenin kendi gelir / gider / alacak / borç kayıtları
  { paths: ['/my-finance'], modules: null },
  // Duyurular: üyeler için yetki yok, herkes görür (yalnızca liste + il filtresi)
  { paths: ['/announcements'], modules: null },
];

const PANELS: Record<string, PanelConfig> = {
  userLogin: { rules: USER_LOGIN_RULES, home: '/', adminRoleIds: [1], strict: false },
  branchLogin: { rules: BRANCH_LOGIN_RULES, home: '/branches', adminRoleIds: [], strict: true },
  universiteLogin: { rules: UNIVERSITY_LOGIN_RULES, home: '/university-branches', adminRoleIds: [], strict: true },
  memberLogin: { rules: MEMBER_LOGIN_RULES, home: '/member-for-memberUser', adminRoleIds: [], strict: true },
};

/** Uygulamadaki tüm korumalı sayfalar (strict panellerde "başka panelin sayfası mı?" kontrolü için) */
const ALL_PROTECTED_PATHS = Object.values(PANELS).flatMap((p) => p.rules.flatMap((r) => r.paths));

/**
 * moduleRoles "member,user,finance" formatında. Tam eşleşme yapılır:
 * eski `moduleRoles.includes(key)` alt-metin aradığı için ör. "universityBranch-user" yetkisi "/users"u da açıyordu.
 */
export const parseModules = (moduleRoles?: string | null): Set<string> =>
  new Set(String(moduleRoles ?? '').split(',').map((x) => x.trim()).filter(Boolean));

const matches = (pattern: string, pathname: string) => !!matchPath({ path: pattern, end: true }, pathname);

const findRule = (rules: RouteRule[], pathname: string): RouteRule | undefined =>
  rules.find((rule) => rule.paths.some((pattern) => matches(pattern, pathname)));

/** Bu kullanıcının paneli yetki kontrolüne tabi mi? */
export const hasPanelRules = (user: any): boolean => !!user && !!PANELS[user.userType];

/** Kullanıcı bu yola girebilir mi? */
export function canAccessPath(pathname: string, user: any): boolean {
  if (!user) return false;

  const panel = PANELS[user.userType];
  if (!panel) return true; // tanımsız panel → mevcut davranış (kontrol yok)

  if (panel.adminRoleIds.includes(Number(user.roleId))) return true;

  const rule = findRule(panel.rules, pathname);
  if (!rule) {
    // Listede yok: strict panelde başka bir panelin sayfasıysa kapalı, hiç bilinmeyen yol (404) ise serbest
    if (panel.strict && ALL_PROTECTED_PATHS.some((p) => matches(p, pathname))) return false;
    return true;
  }

  if (rule.modules === null) return true;

  const modules = parseModules(user.moduleRoles);
  return rule.modules.some((m) => modules.has(m));
}

/** Yetkisiz sayfada gidilecek yer: önce panelin anasayfası, o da yasaksa kullanıcının açabildiği ilk sayfa. */
export function getFallbackPath(user: any): string | null {
  const panel = PANELS[user?.userType];
  if (!panel) return null;

  if (canAccessPath(panel.home, user)) return panel.home;

  for (const rule of panel.rules) {
    // Parametreli yollar (":id") hedef olamaz
    const target = rule.paths.find((p) => !p.includes(':') && p !== panel.home);
    if (target && canAccessPath(target, user)) return target;
  }
  return null;
}
