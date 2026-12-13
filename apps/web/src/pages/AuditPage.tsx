import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Input, Table, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { api } from '../api/client';
import type { Paged } from '../api/hooks';

interface AuditDto {
  id: string;
  action: string;
  entityType: string | null;
  entityId: string | null;
  before: unknown;
  after: unknown;
  ip: string | null;
  createdAt: string;
  user: { id: string; username: string; fullName: string } | null;
}

const actionLabels: Record<string, string> = {
  'auth.login': 'تسجيل دخول',
  'auth.login_failed': 'دخول فاشل',
  'auth.account_locked': 'قفل الحساب',
  'auth.logout': 'تسجيل خروج',
  'auth.password_changed': 'تغيير كلمة المرور',
  'auth.refresh_reuse_detected': 'اشتباه سرقة جلسة',
  'users.create': 'إضافة مستخدم',
  'users.update': 'تعديل مستخدم',
  'users.reset_password': 'إعادة تعيين كلمة مرور',
  'roles.create': 'إضافة دور',
  'roles.update': 'تعديل دور',
  'roles.delete': 'حذف دور',
  'branches.create': 'إضافة فرع',
  'branches.update': 'تعديل فرع',
  'company.update': 'تعديل بيانات الشركة',
  'tenant.provisioned': 'إنشاء الشركة',
};

const danger = new Set(['auth.login_failed', 'auth.account_locked', 'auth.refresh_reuse_detected']);

export function AuditPage() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const logs = useQuery({
    queryKey: ['audit', page, action],
    queryFn: () => api<Paged<AuditDto>>('/audit-logs', { query: { page, pageSize: 25, action } }),
  });

  return (
    <>
      <div className="magic-page-header">
        <h2>سجل التدقيق</h2>
        <Input.Search
          placeholder="تصفية بالعملية (مثال: auth أو users)"
          dir="ltr"
          allowClear
          style={{ width: 280 }}
          onSearch={(v) => {
            setAction(v);
            setPage(1);
          }}
        />
      </div>
      <Table<AuditDto>
        rowKey="id"
        loading={logs.isLoading}
        dataSource={logs.data?.items}
        scroll={{ x: 800 }}
        pagination={{
          current: page,
          pageSize: 25,
          total: logs.data?.total,
          onChange: setPage,
          showSizeChanger: false,
        }}
        expandable={{
          rowExpandable: (r) => !!(r.before || r.after),
          expandedRowRender: (r) => (
            <pre dir="ltr" style={{ margin: 0, fontSize: 12, maxHeight: 300, overflow: 'auto' }}>
              {JSON.stringify({ before: r.before, after: r.after }, null, 2)}
            </pre>
          ),
        }}
        columns={[
          {
            title: 'الوقت',
            dataIndex: 'createdAt',
            render: (v: string) => dayjs(v).format('YYYY/MM/DD HH:mm:ss'),
          },
          {
            title: 'العملية',
            dataIndex: 'action',
            render: (v: string) => (
              <Tag color={danger.has(v) ? 'red' : 'gold'}>{actionLabels[v] ?? v}</Tag>
            ),
          },
          {
            title: 'المستخدم',
            dataIndex: 'user',
            render: (u: AuditDto['user']) =>
              u?.fullName ?? <Typography.Text type="secondary">النظام</Typography.Text>,
          },
          { title: 'الكيان', dataIndex: 'entityType', render: (v: string | null) => v ?? '—' },
          {
            title: 'IP',
            dataIndex: 'ip',
            render: (v: string | null) => <span dir="ltr">{v ?? '—'}</span>,
          },
        ]}
      />
    </>
  );
}
