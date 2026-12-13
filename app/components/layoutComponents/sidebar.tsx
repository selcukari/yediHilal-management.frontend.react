import { useEffect, useState } from 'react';
import {
  NavLink, Flex, Text, Stack, Divider, Group, ScrollArea, AppShell,
} from '@mantine/core';
import {
  IconUser, IconMail, IconLibrary, IconUsers, IconSettings, IconMessage, IconExternalLink, IconFileCheck, IconCar, IconCoin, IconBubbleText,
  IconChevronRight, IconClipboardList, IconPhoneCall, IconBuilding, IconCalendarTime, IconSettingsAutomation, IconChevronDown, IconBuildings,
  IconReport, IconSchool,
} from '@tabler/icons-react';
import { useNavigate, useLocation } from 'react-router';
import { useAuthStore } from '~/authContext';
import { toast } from '../../utils/toastMessages';

interface SidebarProps {
  active: string;
  setActive: (key: string) => void;
}

interface MenuItem {
  icon?: any;
  label: string;
  key: string;
  link: string;
  children?: MenuItem[];
}

const menuItems: MenuItem[] = [
  { icon: IconUsers, label: 'Üye Yönetimi', key: 'member', link: '/' },
  { label: 'Finans Yönetimi', key: 'finance', link: '/financeManagements',
    children: [
      { icon: IconCoin, label: 'Genel Bakış', key: 'finance-overview', link: '/finance-overview' },
      // { label: 'Gelirler', key: 'finance-incomes', link: '/finance-incomes' },
      // { label: 'Giderler', key: 'finance-expenses', link: '/finance-expenses' },
      // { label: 'Kasalar ve Transferler', key: 'finance-accounts', link: '/finance-accounts' },
      // { label: 'Borç / Alacak', key: 'finance-openitems', link: '/finance-openitems' },
      // { label: 'Hesap Planı', key: 'finance-ledger', link: '/finance-ledger' },
      // { label: 'Finans Ayarları', key: 'finance-settings', link: '/finance-settings' },
      { label: 'Banka Hareketleri (eski)', key: 'finance', link: '/finances' },
      { icon: IconPhoneCall, label: 'Arama Takip', key: 'phoneCallTracking', link: '/phoneCallTrackings' },
    ], 
  },
  {
    icon: IconFileCheck,
    label: 'Proje Yönetimi',
    key: 'project',
    link: '/projects',
  },
  { icon: IconBuildings, label: 'Temsilcilik Yönetimi', key: 'branchManagement', link: '/branchManagements',
    children: [
      { label: 'Temsilcilikler', key: 'branch', link: '/branches' },
      { label: 'Temsilcilik Ayarları', key: 'branch-settings', link: '/branch-settings' },
    ],
  },
  // Üniversite Birimi: Genel Merkez → İl Üniversiteler Teşkilatı → Üniversite Teşkilatı (eski üniversite kayıtları Teşkilat Yapısı'ndan açılır)
  { icon: IconSchool, label: 'Üniversite Birimi', key: 'universityManagement', link: '/universityManagements',
    children: [
      { label: 'Genel Merkez', key: 'university-hq', link: '/university-hq' },
      { label: 'Mevcut Yönetim', key: 'university-management', link: '/university-management' },
      { label: 'Mensuplar', key: 'university-members', link: '/university-members' },
      { label: 'Mezunlar', key: 'university-alumni', link: '/university-alumni' },
      { label: 'Teşkilat Yapısı', key: 'university-structure', link: '/university-structure' },
      { label: 'Birimler', key: 'university-departments', link: '/university-departments' },
    ],
  },
  { icon: IconBubbleText, label: 'İletişim', key: 'communication', link: '/communications',
    children: [
      { icon: IconMail, label: 'Gön. Mail Lis.', key: 'mail', link: '/communication-mails' },
      { icon: IconMessage, label: 'Gön. Sms Lis.', key: 'sms', link: '/communication-sms' },
      {
        icon: IconSettingsAutomation,
        label: 'Otomatik Mesaj Yönetimi',
        key: 'automaticMessageManagenet',
        link: '/automaticMessageManagenets',
        children: [
          { label: 'Otomatik Sms/WhatsApp Yön.', key: 'automaticSmsManagement', link: '/communication-automaticSmsManagement' },
          { label: 'Otomatik Mail Yön.', key: 'automaticMailManagement', link: '/communication-automaticMailManagement' },
        ],
      },
    ]
  },
  {
    icon: IconBuilding, label: 'İdari Yönetim', key: 'administrativeManagement', link: '/administrativeManagements',
    children: [
      { icon: IconCalendarTime, label: 'Toplantı', key: 'meeting', link: '/meetings'},
      {icon: IconLibrary, label: 'Evrak Takip', key: 'documentTracking', link: '/documentTrackings'},
      { icon: IconCar, label: 'Araç Yönetimi', key: 'vehicleManagement', link: '/vehicleManagements',
        children: [{ label: 'Emanet Araçlar', key: 'vehicleDeposits', link: '/vehicleDeposits' }, { label: 'Araçlar', key: 'vehicles', link: '/vehicles' }, ],
      },
      // Stok ve Depo Yönetimi (StockManagementController)
      { icon: IconClipboardList, label: 'Stok ve Depo Yönetimi', key: 'stock', link: '/stock-warehouses',
        children: [
          { label: 'Gelen Talepler', key: 'stock-requests', link: '/stock-requests' },
          { label: 'Depolar', key: 'stock-warehouses', link: '/stock-warehouses' },
          { label: 'Malzemeler', key: 'stock-items', link: '/stock-items' },
          { label: 'Stok Durumu', key: 'stock-status', link: '/stock-status' },
          { label: 'Stok Hareketleri', key: 'stock-movements', link: '/stock-movements' },
          { label: 'Emanet ve Zimmetler', key: 'stock-loans', link: '/stock-loans' },
          { label: 'Teslim Tutanakları', key: 'stock-reports', link: '/stock-reports' },
          { label: 'Sarf Raporları', key: 'stock-consumption', link: '/stock-consumption' },
        ],
      },
    ]
  },
  { icon: IconUser, label: 'Kullanıcı Yönetimi', key: 'user', link: '/users' },
  {
    icon: IconReport,
    label: 'Rapor Yönetimi',
    key: 'report',
    link: '/reports',
    children: [
      { label: 'Temcilcilik Rapor', key: 'reportBranch', link: '/reportBranches',
        children: [{ label: 'Görevli Rapor', key: 'report-officer', link: '/report-officer' }, { label: 'Başkan Rapor', key: 'report-head', link: '/report-head' }, ],
      },
      { label: 'Üniversite Rapor', key: 'reportUniversityBranch', link: '/reportUniversityBranches',
        children: [{ label: 'Görevli Rapor', key: 'report-uni-officer', link: '/report-uni-officer' },{ label: 'Başkan Rapor', key: 'report-uni-head', link: '/report-uni-head' }, ],
      },
      { label: 'Üye Rapor', key: 'report-member', link: '/report-member' }, { label: 'Kullanıcı Rapor', key: 'report-user', link: '/report-user' }
    ],
  },
  { icon: IconSettings, label: 'Ayarlar', key: 'setting', link: '/settings',
    children: [
      { label: 'Üye Görevler', key: 'userDuty', link: '/settings-userDuty' },
      { label: 'Toplantı Türleri', key: 'meetingType', link: '/settings-meetingType' },
    ],
  },
  {
    icon: IconExternalLink,
    label: 'Kayıt/Form Oluştur',
    key: 'memberCreate',
    link: '/memberCreate',
  },
];

// Recursive function to find all menu items including nested children
const findAllMenuItems = (items: MenuItem[]): MenuItem[] => {
  const allItems: MenuItem[] = [];
  
  items.forEach(item => {
    allItems.push(item);
    if (item.children) {
      allItems.push(...findAllMenuItems(item.children));
    }
  });
  
  return allItems;
};

// Recursive function to find parent keys for a given key
const findParentKeys = (items: MenuItem[], targetKey: string, parentKeys: string[] = []): string[] => {
  for (const item of items) {
    if (item.key === targetKey) {
      return parentKeys;
    }
    
    if (item.children) {
      const found = findParentKeys(item.children, targetKey, [...parentKeys, item.key]);
      if (found.length > 0) {
        return found;
      }
    }
  }
  
  return [];
};

// Recursive NavLink component for nested menus
const RecursiveNavLink = ({ 
  item, 
  active, 
  openedItems, 
  setOpenedItems, 
  handleMenuItemClick,
  level = 0 
}: { 
  item: MenuItem;
  active: string;
  openedItems: string[];
  setOpenedItems: (items: string[]) => void;
  handleMenuItemClick: (key: string, link: string, hasChildren: boolean) => void;
  level?: number;
}) => {
  const hasChildren = !!item.children && item.children.length > 0;
  const isActive = item.key === active || (item.children && item.children.some(child => child.key === active));
  const isOpened = openedItems.includes(item.key);

  const handleClick = () => {
    handleMenuItemClick(item.key, item.link, hasChildren);
  };

  return (
    <NavLink
      active={isActive}
      label={item.label}
      leftSection={item.icon ? <item.icon size="1rem" stroke={1.5} /> : undefined}
      rightSection={
        hasChildren ? (
          isOpened ? 
            <IconChevronDown size="0.8rem" stroke={1.5} /> : 
            <IconChevronRight size="0.8rem" stroke={1.5} />
        ) : undefined
      }
      onClick={handleClick}
      opened={isOpened}
      variant="filled"
      childrenOffset={28}
    >
      {hasChildren && isOpened && (
        item?.children?.map((child) => (
          <RecursiveNavLink
            key={child.key}
            item={child}
            active={active}
            openedItems={openedItems}
            setOpenedItems={setOpenedItems}
            handleMenuItemClick={handleMenuItemClick}
            level={level + 1}
          />
        ))
      )}
    </NavLink>
  );
};

export function Sidebar({ active, setActive }: SidebarProps) {
  const { isLoggedIn, currentUser } = useAuthStore();
  const [openedItems, setOpenedItems] = useState<string[]>([]);
  
  const navigate = useNavigate();
  const location = useLocation();

  // URL'e göre aktif menüyü belirle
  useEffect(() => {
    const currentPath = location.pathname;
    const allItems = findAllMenuItems(menuItems);
    const activeItem = allItems.find(item => item.link === currentPath);
    
    if (activeItem) {
      setActive(activeItem.key);
      
      // Aktif öğenin tüm parent'larını açık hale getir
      const parentKeys = findParentKeys(menuItems, activeItem.key);
      setOpenedItems(prev => {
        const newOpenedItems = [...prev];
        parentKeys.forEach(key => {
          if (!newOpenedItems.includes(key)) {
            newOpenedItems.push(key);
          }
        });
        return newOpenedItems;
      });
    }
  }, [location.pathname, setActive]);

  const handleMenuItemClick = (key: string, link: string, hasChildren: boolean = false) => {
    if (hasChildren) {
      // Alt menüyü aç/kapat
      setOpenedItems(prev => 
        prev.includes(key) 
          ? prev.filter(item => item !== key) 
          : [...prev, key]
      );
      return;
    }

    setActive(key);

    if(key == 'memberCreate') {
      navigate(link);
      return;
    }

    // Yeni stok ekranları: stok modül yetkilerinden biri yeterli (backend StockManagementController ile aynı anahtarlar)
    const stockScreens = ['stock-requests', 'stock-warehouses', 'stock-items', 'stock-status', 'stock-movements', 'stock-loans', 'stock-reports', 'stock-consumption'];
    // Üniversite Birimi ve Temsilcilik ekranları: alan yetkilerinden biri yeterli (backend OrganizationController ile aynı anahtarlar; teşkilat kapsamı sunucuda)
    const hasUniversity = key.startsWith('university-') && ['universityBranch', 'universityView', 'universityPersonnel'].some((k) => currentUser.moduleRoles?.includes(k));
    const hasBranch = (key === 'branch' || key === 'branch-settings') && ['branch', 'branchView', 'branchPersonnel'].some((k) => currentUser.moduleRoles?.includes(k));
    const hasStock = stockScreens.includes(key) && ['stock', 'stockView', 'stockOperate', 'stockCorrect'].some((k) => currentUser.moduleRoles?.includes(k));
    if(hasStock || hasUniversity || hasBranch || currentUser.moduleRoles?.includes(key)) {
      navigate(link);
      return;
    }

    if (![1].includes(currentUser?.roleId)) { // admin degilse ve yetkisi yoksa uyarı ver
      toast.warning('Bu işlem için yetkiniz bulunmamaktadır.');
      return;
    }
    navigate(link);
  };

  return (
    <AppShell.Navbar p="md">
      { isLoggedIn && <AppShell.Section grow component={ScrollArea}>
        <Stack gap="xs">
          <Flex
            gap="md"
            justify="center"
            align="flex-start"
            direction="row"
            wrap="wrap"
          >
            <Text size="xs" tt="uppercase" fw={700} c="dimmed" mb="sm" >
              Menü
            </Text>
          </Flex>
          
          {menuItems.map((item) => (
            <RecursiveNavLink
              key={item.key}
              item={item}
              active={active}
              openedItems={openedItems}
              setOpenedItems={setOpenedItems}
              handleMenuItemClick={handleMenuItemClick}
            />
          ))}
        </Stack>
      </AppShell.Section> }
      { isLoggedIn && <AppShell.Section>
        <Divider my="sm" />
        <Group justify="center">
          <Text size="xs" c="dimmed">{`v${import.meta.env.VITE_APP_VERSION}`}</Text>
        </Group>
      </AppShell.Section> }
    </AppShell.Navbar>
  );
}
