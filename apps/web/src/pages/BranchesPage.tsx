import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { App, Button, Col, Drawer, Form, Input, Row, Switch, Table, Tag } from 'antd';
import { EditOutlined, PlusOutlined } from '@ant-design/icons';
import { api } from '../api/client';
import { useNotifyError, type BranchDto } from '../api/hooks';
import { Can } from '../auth/AuthContext';

export function BranchesPage() {
  const qc = useQueryClient();
  const { message } = App.useApp();
  const notifyError = useNotifyError();
  const [editing, setEditing] = useState<BranchDto | 'new' | null>(null);
  const [form] = Form.useForm<Omit<BranchDto, 'id'>>();

  const branches = useQuery({
    queryKey: ['branches'],
    queryFn: () => api<BranchDto[]>('/branches'),
  });
  const save = useMutation({
    mutationFn: (v: Omit<BranchDto, 'id'>) =>
      editing === 'new'
        ? api('/branches', { method: 'POST', body: v })
        : api(`/branches/${(editing as BranchDto).id}`, { method: 'PATCH', body: v }),
    onSuccess: () => {
      void message.success('تم الحفظ بنجاح');
      setEditing(null);
      void qc.invalidateQueries({ queryKey: ['branches'] });
    },
    onError: notifyError,
  });

  const open = (b: BranchDto | 'new') => {
    setEditing(b);
    form.resetFields();
    form.setFieldsValue(b === 'new' ? { isActive: true } : b);
  };

  return (
    <>
      <div className="magic-page-header">
        <h2>الفروع</h2>
        <Can perm="branches.manage">
          <Button type="primary" icon={<PlusOutlined />} onClick={() => open('new')}>
            فرع جديد
          </Button>
        </Can>
      </div>
      <Table<BranchDto>
        rowKey="id"
        loading={branches.isLoading}
        dataSource={branches.data}
        pagination={false}
        scroll={{ x: 700 }}
        columns={[
          { title: 'الكود', dataIndex: 'code', render: (v: string) => <span dir="ltr">{v}</span> },
          { title: 'الاسم', dataIndex: 'name' },
          { title: 'المحافظة', dataIndex: 'governorate', render: (v) => v ?? '—' },
          { title: 'المدينة', dataIndex: 'city', render: (v) => v ?? '—' },
          {
            title: 'الهاتف',
            dataIndex: 'phone',
            render: (v) => (v ? <span dir="ltr">{v}</span> : '—'),
          },
          {
            title: 'الحالة',
            dataIndex: 'isActive',
            render: (v: boolean) =>
              v ? <Tag color="green">نشط</Tag> : <Tag color="red">معطّل</Tag>,
          },
          {
            title: 'إجراءات',
            key: 'a',
            render: (_, b) => (
              <Can perm="branches.manage">
                <Button size="small" icon={<EditOutlined />} onClick={() => open(b)}>
                  تعديل
                </Button>
              </Can>
            ),
          },
        ]}
      />
      <Drawer
        title={editing === 'new' ? 'فرع جديد' : 'تعديل فرع'}
        open={!!editing}
        onClose={() => setEditing(null)}
        size={520}
        destroyOnHidden
        extra={
          <Button type="primary" loading={save.isPending} onClick={() => form.submit()}>
            حفظ
          </Button>
        }
      >
        <Form form={form} layout="vertical" onFinish={(v) => save.mutate(v)}>
          <Row gutter={12}>
            <Col span={10}>
              <Form.Item
                name="code"
                label="كود الفرع"
                rules={[
                  {
                    required: true,
                    pattern: /^[A-Za-z0-9-]{1,20}$/,
                    message: 'حروف إنجليزية وأرقام',
                  },
                ]}
              >
                <Input dir="ltr" />
              </Form.Item>
            </Col>
            <Col span={14}>
              <Form.Item
                name="name"
                label="اسم الفرع"
                rules={[{ required: true, message: 'مطلوب' }]}
              >
                <Input />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="phone" label="الهاتف">
            <Input dir="ltr" />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="governorate" label="المحافظة">
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="city" label="المدينة / الحي">
                <Input />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={16}>
              <Form.Item name="street" label="الشارع">
                <Input />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="buildingNumber" label="رقم المبنى">
                <Input />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="isActive" label="الفرع نشط" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Drawer>
    </>
  );
}
