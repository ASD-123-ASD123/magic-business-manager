import { Suspense, useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import {
  Avatar,
  Button,
  Drawer,
  Dropdown,
  Grid,
  Layout,
  Menu,
  Space,
  Tag,
  Typography,
  type MenuProps,
} from 'antd';
import {
  AuditOutlined,
  BankOutlined,
  ApartmentOutlined,
  BarChartOutlined,
  DashboardOutlined,
  LogoutOutlined,
  MenuOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  ShopOutlined,
  ShoppingCartOutlined,
  TeamOutlined,
  UserOutlined,
  InboxOutlined,
  IdcardOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { PermissionCode } from '@magic/shared';
import { useAuth } from '../auth/AuthContext';
import { Logo } from '../components/Logo';
import { brand } from '../theme';

const { Header, Sider, Content } = Layout;

interface NavItem {
  key: string;
  label: string;
  icon: React.ReactNode;
  perm?: PermissionCode;
  soon?: boolean;
}

export function AppLayout() {
  const { t } = useTranslation();
  const { user, can, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const screens = Grid.useBreakpoint();
  const isMobile = !screens.lg;
  const [drawerOpen, setDrawerOpen] = useState(false);

  const items = useMemo<MenuProps['items']>(() => {
    const soon = (key: string, label: string, icon: React.ReactNode): NavItem => ({
      key,
      label,
      icon,
      soon: true,
    });
    const modules: NavItem[] = [
      soon('sales', t('nav.sales'), <ShoppingCartOutlined />),
      soon('purchases', t('nav.purchases'), <ShopOutlined />),
      soon('inventory', t('nav.inventory'), <InboxOutlined />),
      soon('treasury', t('nav.treasury'), <BankOutlined />),
      soon('hr', t('nav.hr'), <IdcardOutlined />),
      soon('reports', t('nav.reports'), <BarChartOutlined />),
    ];
    const adminAll: NavItem[] = [
      { key: '/users', label: t('nav.users'), icon: <TeamOutlined />, perm: 'users.view' },
      {
        key: '/roles',
        label: t('nav.roles'),
        icon: <SafetyCertificateOutlined />,
        perm: 'roles.view',
      },
      {
        key: '/branches',
        label: t('nav.branches'),
        icon: <ApartmentOutlined />,
        perm: 'branches.view',
      },
      {
        key: '/company',
        label: t('nav.company'),
        icon: <SettingOutlined />,
        perm: 'company.settings.view',
      },
      { key: '/audit', label: t('nav.audit'), icon: <AuditOutlined />, perm: 'audit.view' },
    ];
    const admin = adminAll.filter((i) => !i.perm || can(i.perm));

    const toItem = (i: NavItem) => ({
      key: i.key,
      icon: i.icon,
      disabled: i.soon,
      label: i.soon ? (
        <Space>
          {i.label}
          <Tag color="gold" style={{ marginInlineStart: 4 }}>
            {t('nav.comingSoon')}
          </Tag>
        </Space>
      ) : (
        i.label
      ),
    });

    return [
      { key: '/', icon: <DashboardOutlined />, label: t('nav.dashboard') },
      ...modules.map(toItem),
      ...(admin.length
        ? [
            {
              type: 'group' as const,
              key: 'admin',
              label: t('nav.administration'),
              children: admin.map(toItem),
            },
          ]
        : []),
    ];
  }, [t, can]);

  const selected = '/' + (location.pathname.split('/')[1] ?? '');
  const onMenu: MenuProps['onClick'] = ({ key }) => {
    if (key.startsWith('/')) navigate(key);
    setDrawerOpen(false);
  };

  const menu = (
    <Menu
      theme="dark"
      mode="inline"
      selectedKeys={[selected]}
      items={items}
      onClick={onMenu}
      style={{ borderInlineEnd: 0 }}
    />
  );

  const userMenu: MenuProps['items'] = [
    {
      key: 'profile',
      icon: <UserOutlined />,
      label: t('nav.profile'),
      onClick: () => navigate('/profile'),
    },
    { type: 'divider' },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      danger: true,
      label: t('nav.logout'),
      onClick: () => void logout().then(() => navigate('/login')),
    },
  ];

  return (
    <Layout style={{ minHeight: '100%' }}>
      {!isMobile && (
        <Sider
          width={250}
          style={{ position: 'sticky', top: 0, height: '100vh', overflow: 'auto' }}
        >
          <div style={{ padding: '18px 16px' }}>
            <Logo size={38} />
          </div>
          <div className="magic-gold-line" style={{ marginBottom: 8 }} />
          {menu}
        </Sider>
      )}
      <Drawer
        open={isMobile && drawerOpen}
        onClose={() => setDrawerOpen(false)}
        placement="right"
        size={270}
        styles={{
          body: { padding: 0, background: brand.black },
          header: { background: brand.black, borderBottom: 0 },
        }}
        title={<Logo size={32} />}
        closable={false}
      >
        {menu}
      </Drawer>
      <Layout>
        <Header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingInline: isMobile ? 12 : 24,
            position: 'sticky',
            top: 0,
            zIndex: 10,
            borderBottom: `2px solid ${brand.gold}`,
          }}
        >
          <Space size="middle">
            {isMobile && (
              <Button
                type="text"
                aria-label="القائمة"
                icon={<MenuOutlined style={{ color: brand.gold, fontSize: 20 }} />}
                onClick={() => setDrawerOpen(true)}
              />
            )}
            {isMobile ? (
              <Logo size={30} showText={false} />
            ) : (
              <Typography.Text style={{ color: '#E8E8E8', fontWeight: 600 }}>
                {user?.tenant.name}
              </Typography.Text>
            )}
          </Space>
          <Dropdown menu={{ items: userMenu }} trigger={['click']} placement="bottomLeft">
            <Space style={{ cursor: 'pointer' }}>
              <Avatar style={{ background: brand.gold, color: brand.black, fontWeight: 700 }}>
                {user?.fullName.slice(0, 1)}
              </Avatar>
              {!isMobile && <span style={{ color: '#E8E8E8' }}>{user?.fullName}</span>}
            </Space>
          </Dropdown>
        </Header>
        <Content style={{ padding: isMobile ? 12 : 24 }}>
          <Suspense fallback={null}>
            <Outlet />
          </Suspense>
        </Content>
      </Layout>
    </Layout>
  );
}
