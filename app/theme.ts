import { createTheme, rem, type MantineColorsTuple } from '@mantine/core';

/**
 * Merkezi tema (tek kaynak).
 * - Ana (primary) buton: arka plan #FFC20F, yazı/ikon #000009. Hover, active, focus ve disabled durumları
 *   yalnızca burada ve app.css'teki "Ana buton durumları" kuralında tanımlanır; sayfalarda renk verilmez.
 * - Yazı tipi: sistem fontları (dış font indirilmez).
 * - Açık/koyu mod: Mantine color scheme (Profil menüsündeki anahtar), tercih localStorage'da kalır.
 * - Tablo, modal, tooltip ve form etiketi varsayılanları aşağıdaki defaultProps ile tek yerden gelir.
 */
export const BRAND = '#FFC20F';
export const BRAND_HOVER = '#E6AE00';
export const BRAND_ACTIVE = '#CC9A00';
export const BRAND_TEXT = '#000009';

// brand[6] = #FFC20F (Mantine dolu butonlar 6. tonu kullanır)
const brand: MantineColorsTuple = [
  '#fff9e1', '#fff1cc', '#ffe39b', '#ffd464', '#ffc838', '#ffc21b', '#ffc20f', '#e3aa00', '#ca9700', '#af8100',
];

export const SYSTEM_FONT = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif, "Apple Color Emoji", "Segoe UI Emoji"';

export const theme = createTheme({
  primaryColor: 'brand',
  primaryShade: { light: 6, dark: 6 },
  colors: { brand },
  fontFamily: SYSTEM_FONT,
  headings: { fontFamily: SYSTEM_FONT, fontWeight: '650' },
  defaultRadius: 'md',
  cursorType: 'pointer',
  focusRing: 'auto',
  components: {
    Button: {
      vars: (_theme: any, props: any) => {
        const isPrimary = (!props.color || props.color === 'brand') && (!props.variant || props.variant === 'filled');
        return isPrimary
          ? { root: { '--button-bg': BRAND, '--button-hover': BRAND_HOVER, '--button-color': BRAND_TEXT } }
          : { root: {} };
      },
    },
    ActionIcon: {
      vars: (_theme: any, props: any) => {
        const isPrimary = (!props.color || props.color === 'brand') && props.variant === 'filled';
        return isPrimary ? { root: { '--ai-bg': BRAND, '--ai-hover': BRAND_HOVER, '--ai-color': BRAND_TEXT } } : { root: {} };
      },
    },
    // Sarı zemin üzerinde okunaklı kalması için seçili kontrol işaretleri koyu
    Checkbox: { defaultProps: { iconColor: BRAND_TEXT } },
    Radio: { defaultProps: { iconColor: BRAND_TEXT } },
    // Ana renk sarı olduğu için metin bağlantıları okunaklı mavi
    Anchor: { defaultProps: { c: 'blue.7' } },
    Modal: { defaultProps: { radius: 'md', overlayProps: { backgroundOpacity: 0.45, blur: 2 } } },
    Drawer: { defaultProps: { overlayProps: { backgroundOpacity: 0.35 } } },
    Table: { defaultProps: { highlightOnHover: true, verticalSpacing: 'xs', horizontalSpacing: 'sm' } },
    Tooltip: { defaultProps: { withArrow: true, openDelay: 300 } },
    Badge: { defaultProps: { radius: 'sm' } },
    InputWrapper: { styles: { label: { marginBottom: rem(4), fontWeight: 500 } } },
  },
});
