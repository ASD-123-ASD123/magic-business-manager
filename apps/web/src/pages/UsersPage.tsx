import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  App,
  Button,
  Drawer,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
} from 'antd';
import { EditOutlined, KeyOutlined, PlusOutlined, CrownOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { api } from '../api/client';
import {
  useNotifyError,
  type BranchDto,
  type Paged,
  type RoleDto,
  type UserDto,
} from '../api/hooks';
import { Can, useAuth } from '../auth/AuthContext';

interface UserForm {
  username: string;
  fullName: string;
  email?: string;
  phone?: string;
  password?: string;
  isActive?: boolean;
  roleIds: string[];
  branchIds: string[];
}

export function UsersPage() {
  const qc = useQueryClient();
  const { message } = App.useApp();
  const notifyError = useNotifyError();
  const { user: me, can } = useAuth();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<UserDto | 'new' | null>(null);
  const [resetFor, setResetFor] = useState<UserDto | null>(null);
  const [form] = Form.useForm<UserForm>();
  const [resetForm] = Form.useForm<{ newPassword: string }>();

  const users = useQuery({
    queryKey: ['users', page, search],
    queryFn: () => api<Paged<UserDto>>('/users', { query: { page, pageSize: 20, search } }),
  });
  const roles = useQuery({
    queryKey: ['roles'],
    queryFn: () => api<RoleDto[]>('/roles'),
    enabled: can('roles.view'),
  });
  const branches = useQuery({
    queryKey: ['branches'],
    queryFn: () => api<BranchDto[]>('/branches'),
    enabled: can('branches.view'),
  });

  const save = useMutation({
    mutationFn: (v: UserForm) =>
      editing === 'new'
        ? api('/users', { method: 'POST', body: v })
        : api(`/users/${(editing as UserDto).id}`, {
            method: 'PATCH',
            body: {
              fullName: v.fullName,
              email: v.email || null,
              phone: v.phone,
              isActive: v.isActive,
              roleIds: v.roleIds,
              branchIds: v.branchIds,
            },
          }),
    onSuccess: () => {
      void message.success('تم الحفظ بنجاح');
      setEditing(null);
      void qc.invalidateQueries({ queryKey: ['users'] });
    },
    onError: notifyError,
  });

  const reset = useMutation({
    mutationFn: (v: { newPassword: string }) =>
      api(`/users/${resetFor!.id}/reset-password`, { method: 'POST', body: v }),
    onSuccess: () => {
      void message.success('تم تغيير كلمة المرور وإنهاء جلسات المستخدم');
      setResetFor(null);
    },
    onError: notifyError,
  });

  const openEdit = (u: UserDto | 'new') => {
    setEditing(u);
    form.resetFields();
    if (u !== 'new') {
      form.setFieldsValue({
        username: u.username,
        fullName: u.fullName,
        email: u.email ?? undefined,
        phone: u.phone ?? undefined,
        isActive: u.isActive,
        roleIds: u.roles.map((r) => r.id),
        branchIds: u.branches.map((b) => b.id),
      });
    } else {
      form.setFieldsValue({ roleIds: [], branchIds: [] });
    }
  };

  return (
    <>
      <div className="magic-page-header">
        <h2>المستخدمون</h2>
        <Space wrap>
          <Input.Search
            placeholder="بحث بالاسم أو اسم المستخدم"
            allowClear
            onSearch={(v) => {
              setSearch(v);
              setPage(1);
            }}
            style={{ width: 260 }}
          />
          <Can perm="users.create">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => openEdit('new')}>
              مستخدم جديد
            </Button>
          </Can>
        </Space>
      </div>

      <Table<UserDto>
        rowKey="id"
        loading={users.isLoading}
        dataSource={users.data?.items}
        scroll={{ x: 800 }}
        pagination={{
          current: page,
          pageSize: 20,
          total: users.data?.total,
          onChange: setPage,
          showSizeChanger: false,
        }}
        columns={[
          {
            title: 'الاسم',
            dataIndex: 'fullName',
            render: (v: string, u) => (
              <Space>
                {v}
                {u.isOwner && (
                  <Tooltip title="المالك">
                    <CrownOutlined style={{ color: '#C9A227' }} />
                  </Tooltip>
                )}
              </Space>
            ),
          },
          {
            title: 'اسم المستخدم',
            dataIndex: 'username',
            render: (v: string) => <span dir="ltr">{v}</span>,
          },
          {
            title: 'الأدوار',
            dataIndex: 'roles',
            render: (r: UserDto['roles']) =>
              r.map((x) => (
                <Tag key={x.id} color={x.isSystem ? 'gold' : undefined}>
                  {x.name}
                </Tag>
              )),
          },
          {
            title: 'الفروع',
            dataIndex: 'branches',
            render: (b: UserDto['branches']) => b.map((x) => <Tag key={x.id}>{x.name}</Tag>),
          },
          {
            title: 'الحالة',
            dataIndex: 'isActive',
            render: (v: boolean, u) =>
              !v ? (
                <Tag color="red">معطّل</Tag>
              ) : u.lockedUntil && dayjs(u.lockedUntil).isAfter(dayjs()) ? (
                <Tag color="orange">مقفل مؤقتًا</Tag>
              ) : (
                <Tag color="green">نشط</Tag>
              ),
          },
          {
            title: 'آخر دخول',
            dataIndex: 'lastLoginAt',
            render: (v: string | null) => (v ? dayjs(v).format('YYYY/MM/DD HH:mm') : '—'),
          },
          {
            title: 'إجراءات',
            key: 'actions',
            render: (_, u) => (
              <Space>
                <Can perm="users.update">
                  <Button
                    size="small"
                    icon={<EditOutlined />}
                    onClick={() => openEdit(u)}
                    disabled={u.isOwner && !me?.isOwner}
                  >
                    تعديل
                  </Button>
                </Can>
                <Can perm="users.reset_password">
                  <Button
                    size="small"
                    icon={<KeyOutlined />}
                    onClick={() => {
                      resetForm.resetFields();
                      setResetFor(u);
                    }}
                    disabled={u.isOwner && !me?.isOwner}
                  >
                    كلمة المرور
                  </Button>
                </Can>
              </Space>
            ),
          },
        ]}
      />

      <Drawer
        title={editing === 'new' ? 'مستخدم جديد' : 'تعديل مستخدم'}
        open={!!editing}
        onClose={() => setEditing(null)}
        size={480}
        destroyOnHidden
        extra={
          <Button type="primary" loading={save.isPending} onClick={() => form.submit()}>
            حفظ
          </Button>
        }
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={(v) => save.mutate(v)}
          requiredMark="optional"
        >
          <Form.Item
            name="fullName"
            label="الاسم الكامل"
            rules={[{ required: true, message: 'مطلوب' }]}
          >
            <Input />
          </Form.Item>
          <Form.Item
            name="username"
            label="اسم المستخدم"
            rules={[
              {
                required: true,
                pattern: /^[a-zA-Z0-9._-]{3,50}$/,
                message: 'حروف إنجليزية وأرقام (3-50)',
              },
            ]}
          >
            <Input dir="ltr" disabled={editing !== 'new'} />
          </Form.Item>
          {editing === 'new' && (
            <Form.Item
              name="password"
              label="كلمة المرور"
              rules={[{ required: true, min: 8, message: '8 أحرف على الأقل' }]}
              extra="حروف وأرقام، 8 أحرف على الأقل"
            >
              <Input.Password dir="ltr" autoComplete="new-password" />
            </Form.Item>
          )}
          <Form.Item
            name="email"
            label="البريد الإلكتروني"
            rules={[{ type: 'email', message: 'بريد غير صالح' }]}
          >
            <Input dir="ltr" />
          </Form.Item>
          <Form.Item name="phone" label="الهاتف">
            <Input dir="ltr" />
          </Form.Item>
          <Form.Item name="roleIds" label="الأدوار">
            <Select
              mode="multiple"
              loading={roles.isLoading}
              options={roles.data?.map((r) => ({ value: r.id, label: r.name }))}
              optionFilterProp="label"
            />
          </Form.Item>
          <Form.Item name="branchIds" label="الفروع المسموح بها">
            <Select
              mode="multiple"
              loading={branches.isLoading}
              options={branches.data?.map((b) => ({ value: b.id, label: `${b.name} (${b.code})` }))}
              optionFilterProp="label"
            />
          </Form.Item>
          {editing !== 'new' && (
            <Form.Item name="isActive" label="الحساب نشط" valuePropName="checked">
              <Switch disabled={editing !== null && editing.id === me?.id} />
            </Form.Item>
          )}
        </Form>
      </Drawer>

      <Modal
        title={`إعادة تعيين كلمة مرور: ${resetFor?.fullName ?? ''}`}
        open={!!resetFor}
        onCancel={() => setResetFor(null)}
        onOk={() => resetForm.submit()}
        okText="حفظ"
        cancelText="إلغاء"
        confirmLoading={reset.isPending}
        destroyOnHidden
      >
        <Form form={resetForm} layout="vertical" onFinish={(v) => reset.mutate(v)}>
          <Form.Item
            name="newPassword"
            label="كلمة المرور الجديدة"
            rules={[{ required: true, min: 8, message: '8 أحرف على الأقل' }]}
          >
            <Input.Password dir="ltr" autoComplete="new-password" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
