import { Card, Col, Row, Statistic, Tag, Typography } from 'antd';
import {
  ApartmentOutlined,
  BankOutlined,
  BarChartOutlined,
  IdcardOutlined,
  InboxOutlined,
  ShopOutlined,
  ShoppingCartOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { useAuth } from '../auth/AuthContext';
import { brand } from '../theme';

const upcoming = [
  { icon: <ShoppingCartOutlined />, title: 'المبيعات ونقطة البيع', phase: 3 },
  { icon: <ShopOutlined />, title: 'المشتريات', phase: 2 },
  { icon: <InboxOutlined />, title: 'المخازن والجرد', phase: 2 },
  { icon: <BankOutlined />, title: 'الخزينة والبنوك', phase: 4 },
  { icon: <IdcardOutlined />, title: 'الموظفون والرواتب', phase: 6 },
  { icon: <BarChartOutlined />, title: 'التقارير والأرباح', phase: 7 },
];

export function DashboardPage() {
  const { user } = useAuth();
  return (
    <>
      <Card
        style={{ background: brand.black, borderColor: brand.gold, marginBottom: 16 }}
        styles={{ body: { padding: 24 } }}
      >
        <Typography.Title level={3} style={{ color: brand.gold, margin: 0 }}>
          أهلًا {user?.fullName}
        </Typography.Title>
        <Typography.Text style={{ color: '#D9D9D9' }}>
          {user?.tenant.name} — العملة: {user?.tenant.defaultCurrency}
        </Typography.Text>
      </Card>

      <Row gutter={[16, 16]}>
        <Col xs={12} md={6}>
          <Card>
            <Statistic
              title="صلاحياتك"
              value={user?.permissions.length ?? 0}
              prefix={<TeamOutlined />}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card>
            <Statistic
              title="فروعك"
              value={user?.branchIds.length ?? 0}
              prefix={<ApartmentOutlined />}
            />
          </Card>
        </Col>
      </Row>

      <Typography.Title level={5} style={{ marginTop: 24 }}>
        الوحدات القادمة
      </Typography.Title>
      <Row gutter={[16, 16]}>
        {upcoming.map((m) => (
          <Col key={m.title} xs={12} md={8} xl={4}>
            <Card hoverable={false} style={{ textAlign: 'center', height: '100%' }}>
              <div style={{ fontSize: 28, color: brand.gold }}>{m.icon}</div>
              <div style={{ fontWeight: 600, marginTop: 8 }}>{m.title}</div>
              <Tag style={{ marginTop: 8 }}>المرحلة {m.phase}</Tag>
            </Card>
          </Col>
        ))}
      </Row>
    </>
  );
}
