import { Anchor, Text } from '@mantine/core';

/** Tüm giriş tiplerinin footer'ında kullanılan ortak telif satırı. */
export function FooterCopyright() {
  return (
    <Text fz={{ base: "xs", sm: "sm" }} c="dimmed" lh={1.35}>
      {'© 2026 Sefine - YediHilal Yönetim Sistemi. Tüm hakları saklıdır. <selcuk.ari/> X '}
      <Anchor href="http://mimnunlabs.com/" target="_blank" rel="noopener noreferrer" size="sm" inherit>
        mimnunlabs
      </Anchor>
      {' ❤️ sevgiyle geliştirildi.'}
    </Text>
  );
}
