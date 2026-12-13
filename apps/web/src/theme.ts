import type { ThemeConfig } from 'antd';

/** هوية MAGIC: أسود فاخر + ذهبي. كل ألوان الواجهة تُعرَّف هنا فقط. */
export const brand = {
  black: '#0B0B0B',
  ink: '#161616',
  charcoal: '#1F1F1F',
  gold: '#C9A227',
  goldLight: '#E6C65C',
  goldSoft: '#F6EBC8',
  paper: '#F7F5EF',
} as const;

export const theme: ThemeConfig = {
  token: {
    colorPrimary: brand.gold,
    colorLink: '#9A7A12',
    colorInfo: brand.gold,
    colorBgLayout: brand.paper,
    borderRadius: 10,
    fontFamily: "'Cairo', system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif",
    fontSize: 14,
  },
  components: {
    Layout: {
      siderBg: brand.black,
      headerBg: brand.black,
      triggerBg: brand.ink,
    },
    Menu: {
      darkItemBg: brand.black,
      darkSubMenuItemBg: brand.ink,
      darkItemSelectedBg: brand.gold,
      darkItemSelectedColor: brand.black,
      darkItemColor: '#D9D9D9',
      darkItemHoverColor: brand.goldLight,
    },
    Button: { primaryColor: brand.black, fontWeight: 600 },
    Table: { headerBg: '#F2EEE2' },
  },
};
