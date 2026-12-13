import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  App,
  Button,
  Card,
  Checkbox,
  Col,
  Drawer,
  Form,
  Input,
  Popconfirm,
  Row,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { DeleteOutlined, EditOutlined, LockOutlined, PlusOutlined } from '@ant-design/icons';
import { PERMISSION_GROUPS } from '@magic/shared';
import { api } from '../api/client';
import { useNotifyError, type RoleDto } from '../api/hooks';
import { Can, useAuth } from '../auth/AuthContext';

interface RoleForm {
  name: string;
  description?: string;
  permissions: string[];
}

export function RolesPage() {
  const qc = useQueryClient();
  const { message } = App.useApp();
  const notifyError = useNotifyError();
  const { user } = useAuth();
  const [editing, setEditing] = useState<RoleDto | 'new' | null>(null);
  const [form] = Form.useForm<RoleForm>();

  const roles = useQuery({ queryKey: ['roles'], queryFn: () => api<RoleDto[]>('/roles') });

  const save = useMutation({
    mutationFn: (v: RoleForm) =>
      editing === 'new'
        ? api('/roles', { method: 'POST', body: v })
        : api(`/roles/${(editing as RoleDto).id}`, { method: 'PATCH', body: v }),
    onSuccess: () => {
      void message.success('تم الحفظ بنجاح');
      setEditing(null);
      void qc.invalidateQueries({ queryKey: ['roles'] });
    },
    onError: notifyError,
  });

  const remove = useMutation({
    mutationFn: (id: string) => api(`/roles/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void message.success('تم الحذف');
      void qc.invalidateQueries({ queryKey: ['roles'] });
    },
    onError: notifyError,
  });

  const open = (r: RoleDto | 'new') => {
    setEditing(r);
    form.resetFields();
    form.setFieldsValue(
      r === 'new'
        ? { permissions: [] }
        : { name: r.name, description: r.description ?? undefined, permissions: r.permissions },
    );
  };

  // غير المالك يرى صلاحياته فقط قابلة للتحديد (الخادم يفرض ذلك أيضًا)
  const canGrant = (code: string) =>
    !!user && (user.isOwner || user.permissions.includes(code as never));

  return (
    <>
      <div className="magic-page-header">
        <h2>الأدوار والصلاحيات</h2>
        <Can perm="roles.manage">
          <Button type="primary" icon={<PlusOutlined />} onClick={() => open('new')}>
            دور جديد
          </Button>
        </Can>
      </div>

      <Table<RoleDto>
        rowKey="id"
        loading={roles.isLoading}
        dataSource={roles.data}
        pagination={false}
        scroll={{ x: 600 }}
        columns={[
          {
            title: 'الدور',
            dataIndex: 'name',
            render: (v: string, r) => (
              <Space>
                {v}
                {r.isSystem && (
                  <Tag color="gold" icon={<LockOutlined />}>
                    نظامي
                  </Tag>
                )}
              </Space>
            ),
          },
          { title: 'الوصف', dataIndex: 'description', render: (v: string | null) => v ?? '—' },
          {
            title: 'عدد الصلاحيات',
            dataIndex: 'permissions',
            render: (p: string[], r) => (r.isSystem ? 'الكل' : p.length),
          },
          { title: 'المستخدمون', dataIndex: 'userCount' },
          {
            title: 'إجراءات',
            key: 'a',
            render: (_, r) =>
              r.isSystem ? (
                <Typography.Text type="secondary">لا يُعدَّل</Typography.Text>
              ) : (
                <Can perm="roles.manage">
                  <Space>
                    <Button size="small" icon={<EditOutlined />} onClick={() => open(r)}>
                      تعديل
                    </Button>
                    <Popconfirm
                      title="هل أنت متأكد من حذف الدور؟"
                      okText="نعم"
                      cancelText="لا"
                      onConfirm={() => remove.mutate(r.id)}
                    >
                      <Button
                        size="small"
                        danger
                        icon={<DeleteOutlined />}
                        disabled={r.userCount > 0}
                      >
                        حذف
                      </Button>
                    </Popconfirm>
                  </Space>
                </Can>
              ),
          },
        ]}
      />

      <Drawer
        title={editing === 'new' ? 'دور جديد' : 'تعديل دور'}
        open={!!editing}
        onClose={() => setEditing(null)}
        size={640}
        destroyOnHidden
        extra={
          <Button type="primary" loading={save.isPending} onClick={() => form.submit()}>
            حفظ
          </Button>
        }
      >
        <Form form={form} layout="vertical" onFinish={(v) => save.mutate(v)}>
          <Form.Item name="name" label="اسم الدور" rules={[{ required: true, message: 'مطلوب' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="description" label="الوصف">
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item name="permissions" label="الصلاحيات">
            <Checkbox.Group style={{ width: '100%' }}>
              <Row gutter={[12, 12]}>
                {PERMISSION_GROUPS.map((g) => (
                  <Col xs={24} md={12} key={g.key}>
                    <Card size="small" title={g.label}>
                      <Space orientation="vertical">
                        {g.permissions.map((p) => (
                          <Checkbox key={p.code} value={p.code} disabled={!canGrant(p.code)}>
                            {p.label}
                          </Checkbox>
                        ))}
                      </Space>
                    </Card>
                  </Col>
                ))}
              </Row>
            </Checkbox.Group>
          </Form.Item>
        </Form>
      </Drawer>
    </>
  );
}
