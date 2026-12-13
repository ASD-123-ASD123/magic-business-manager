import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  App,
  Button,
  Card,
  Col,
  Descriptions,
  Form,
  Input,
  Row,
  Select,
  Skeleton,
  Tag,
} from 'antd';
import { SUPPORTED_CURRENCIES, type UpdateCompanyInput } from '@magic/shared';
import { api } from '../api/client';
import { useNotifyError } from '../api/hooks';
import { useAuth } from '../auth/AuthContext';

interface CompanyDto extends Required<UpdateCompanyInput> {
  id: string;
  code: string;
  status: 'TRIAL' | 'ACTIVE' | 'SUSPENDED';
  planCode: string;
}

const statusTag = {
  TRIAL: <Tag color="blue">تجريبي</Tag>,
  ACTIVE: <Tag color="green">مفعّل</Tag>,
  SUSPENDED: <Tag color="red">موقوف</Tag>,
};

export function CompanyPage() {
  const qc = useQueryClient();
  const { message } = App.useApp();
  const notifyError = useNotifyError();
  const { can, reload } = useAuth();
  const [form] = Form.useForm<UpdateCompanyInput>();
  const editable = can('company.settings.update');

  const company = useQuery({ queryKey: ['company'], queryFn: () => api<CompanyDto>('/company') });
  useEffect(() => {
    if (company.data) form.setFieldsValue(company.data);
  }, [company.data, form]);

  const save = useMutation({
    mutationFn: (v: UpdateCompanyInput) =>
      api<CompanyDto>('/company', { method: 'PATCH', body: v }),
    onSuccess: () => {
      void message.success('تم الحفظ بنجاح');
      void qc.invalidateQueries({ queryKey: ['company'] });
      void reload();
    },
    onError: notifyError,
  });

  if (company.isLoading || !company.data) return <Skeleton active />;
  const c = company.data;

  return (
    <>
      <div className="magic-page-header">
        <h2>بيانات الشركة</h2>
        {editable && (
          <Button type="primary" loading={save.isPending} onClick={() => form.submit()}>
            حفظ
          </Button>
        )}
      </div>

      <Card style={{ marginBottom: 16 }}>
        <Descriptions size="small" column={{ xs: 1, md: 3 }}>
          <Descriptions.Item label="كود الشركة">
            <span dir="ltr">{c.code}</span>
          </Descriptions.Item>
          <Descriptions.Item label="حالة الاشتراك">{statusTag[c.status]}</Descriptions.Item>
          <Descriptions.Item label="الباقة">{c.planCode}</Descriptions.Item>
        </Descriptions>
      </Card>

      <Form form={form} layout="vertical" disabled={!editable} onFinish={(v) => save.mutate(v)}>
        <Row gutter={16}>
          <Col xs={24} lg={12}>
            <Card title="البيانات الأساسية" style={{ marginBottom: 16 }}>
              <Form.Item
                name="name"
                label="اسم الشركة"
                rules={[{ required: true, message: 'مطلوب' }]}
              >
                <Input />
              </Form.Item>
              <Form.Item name="legalName" label="الاسم القانوني">
                <Input />
              </Form.Item>
              <Form.Item name="phone" label="الهاتف">
                <Input dir="ltr" />
              </Form.Item>
              <Form.Item
                name="email"
                label="البريد الإلكتروني"
                rules={[{ type: 'email', message: 'بريد غير صالح' }]}
              >
                <Input dir="ltr" />
              </Form.Item>
              <Form.Item name="address" label="العنوان">
                <Input.TextArea rows={2} />
              </Form.Item>
            </Card>
          </Col>
          <Col xs={24} lg={12}>
            <Card title="البيانات الضريبية (الفاتورة الإلكترونية)" style={{ marginBottom: 16 }}>
              <Form.Item
                name="taxRegistrationNumber"
                label="رقم التسجيل الضريبي"
                rules={[{ pattern: /^\d{9}$/, message: '9 أرقام' }]}
              >
                <Input dir="ltr" maxLength={9} />
              </Form.Item>
              <Form.Item name="commercialRegister" label="السجل التجاري">
                <Input dir="ltr" />
              </Form.Item>
              <Form.Item name="etaActivityCode" label="كود النشاط">
                <Input dir="ltr" />
              </Form.Item>
            </Card>
            <Card title="الإعدادات الإقليمية">
              <Form.Item name="defaultCurrency" label="العملة الافتراضية">
                <Select options={SUPPORTED_CURRENCIES.map((x) => ({ value: x, label: x }))} />
              </Form.Item>
              <Form.Item name="timezone" label="المنطقة الزمنية">
                <Input dir="ltr" />
              </Form.Item>
            </Card>
          </Col>
        </Row>
      </Form>
    </>
  );
}
