import { useMutation } from '@tanstack/react-query';
import { App, Button, Card, Col, Descriptions, Form, Input, Row, Tag } from 'antd';
import type { ChangePasswordInput } from '@magic/shared';
import { api } from '../api/client';
import { useNotifyError } from '../api/hooks';
import { useAuth } from '../auth/AuthContext';

export function ProfilePage() {
  const { user } = useAuth();
  const { message } = App.useApp();
  const notifyError = useNotifyError();
  const [form] = Form.useForm<ChangePasswordInput & { confirm: string }>();

  const change = useMutation({
    mutationFn: (v: ChangePasswordInput) =>
      api('/auth/change-password', { method: 'POST', body: v }),
    onSuccess: () => {
      void message.success('تم تغيير كلمة المرور وإنهاء جلساتك على الأجهزة الأخرى');
      form.resetFields();
    },
    onError: notifyError,
  });

  if (!user) return null;
  return (
    <>
      <div className="magic-page-header">
        <h2>حسابي</h2>
      </div>
      <Row gutter={16}>
        <Col xs={24} lg={12}>
          <Card title="بياناتي" style={{ marginBottom: 16 }}>
            <Descriptions column={1} size="small">
              <Descriptions.Item label="الاسم">{user.fullName}</Descriptions.Item>
              <Descriptions.Item label="اسم المستخدم">
                <span dir="ltr">{user.username}</span>
              </Descriptions.Item>
              <Descriptions.Item label="الشركة">{user.tenant.name}</Descriptions.Item>
              <Descriptions.Item label="النوع">
                {user.isOwner ? <Tag color="gold">المالك</Tag> : <Tag>مستخدم</Tag>}
              </Descriptions.Item>
            </Descriptions>
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card title="تغيير كلمة المرور">
            <Form
              form={form}
              layout="vertical"
              onFinish={({ currentPassword, newPassword }) =>
                change.mutate({ currentPassword, newPassword })
              }
            >
              <Form.Item
                name="currentPassword"
                label="كلمة المرور الحالية"
                rules={[{ required: true, message: 'مطلوب' }]}
              >
                <Input.Password dir="ltr" autoComplete="current-password" />
              </Form.Item>
              <Form.Item
                name="newPassword"
                label="كلمة المرور الجديدة"
                rules={[{ required: true, min: 8, message: '8 أحرف على الأقل' }]}
              >
                <Input.Password dir="ltr" autoComplete="new-password" />
              </Form.Item>
              <Form.Item
                name="confirm"
                label="تأكيد كلمة المرور"
                dependencies={['newPassword']}
                rules={[
                  { required: true, message: 'مطلوب' },
                  ({ getFieldValue }) => ({
                    validator: (_, v) =>
                      v === getFieldValue('newPassword')
                        ? Promise.resolve()
                        : Promise.reject(new Error('غير متطابقة')),
                  }),
                ]}
              >
                <Input.Password dir="ltr" autoComplete="new-password" />
              </Form.Item>
              <Button type="primary" htmlType="submit" loading={change.isPending}>
                تغيير
              </Button>
            </Form>
          </Card>
        </Col>
      </Row>
    </>
  );
}
