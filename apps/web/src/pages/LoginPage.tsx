import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { Alert, Button, Card, Form, Input, Typography } from 'antd';
import { LockOutlined, ShopOutlined, UserOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { LoginInput } from '@magic/shared';
import { useAuth } from '../auth/AuthContext';
import { Logo } from '../components/Logo';
import { ApiError } from '../api/client';
import { brand } from '../theme';

const LAST_TENANT_KEY = 'magic.lastTenantCode';

export function LoginPage() {
  const { t } = useTranslation();
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const onFinish = async (values: LoginInput) => {
    setError(null);
    setLoading(true);
    try {
      await login(values);
      // كود الشركة فقط يُحفظ لتسهيل الدخول التالي (ليس بيانات سرية)
      localStorage.setItem(LAST_TENANT_KEY, values.tenantCode);
      navigate((location.state as { from?: string } | null)?.from ?? '/', { replace: true });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'حدث خطأ غير متوقع');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="magic-login-bg">
      <Card
        style={{
          width: '100%',
          maxWidth: 420,
          borderColor: brand.gold,
          boxShadow: '0 20px 60px rgba(0,0,0,.45)',
        }}
        styles={{ body: { padding: 32 } }}
      >
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
          <Logo size={52} dark={false} />
        </div>
        <Typography.Paragraph type="secondary" style={{ textAlign: 'center' }}>
          {t('app.tagline')}
        </Typography.Paragraph>
        <div className="magic-gold-line" style={{ margin: '8px 0 24px' }} />
        <Typography.Title level={4} style={{ textAlign: 'center', marginTop: 0 }}>
          {t('login.title')}
        </Typography.Title>

        {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} />}

        <Form<LoginInput>
          layout="vertical"
          size="large"
          onFinish={onFinish}
          initialValues={{ tenantCode: localStorage.getItem(LAST_TENANT_KEY) ?? '' }}
          requiredMark={false}
        >
          <Form.Item
            name="tenantCode"
            label={t('login.tenantCode')}
            rules={[{ required: true, message: 'أدخل كود الشركة' }]}
          >
            <Input
              prefix={<ShopOutlined />}
              dir="ltr"
              autoComplete="organization"
              autoCapitalize="off"
            />
          </Form.Item>
          <Form.Item
            name="username"
            label={t('login.username')}
            rules={[{ required: true, message: 'أدخل اسم المستخدم' }]}
          >
            <Input
              prefix={<UserOutlined />}
              dir="ltr"
              autoComplete="username"
              autoCapitalize="off"
            />
          </Form.Item>
          <Form.Item
            name="password"
            label={t('login.password')}
            rules={[{ required: true, message: 'أدخل كلمة المرور' }]}
          >
            <Input.Password prefix={<LockOutlined />} dir="ltr" autoComplete="current-password" />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={loading}>
            {t('login.submit')}
          </Button>
        </Form>
      </Card>
    </div>
  );
}
