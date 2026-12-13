-- =====================================================================
-- عزل بيانات الشركات (Multi-Tenant Isolation) — الطبقة الحاسمة
-- راجع docs/02-security-tenancy-auth-rbac.md
--
-- كل استعلام من التطبيق يعمل داخل معاملة تضبط:
--   SELECT set_config('app.tenant_id', '<uuid>', true);
-- وسياسات RLS تقصر كل قراءة وكتابة على هذه الشركة فقط.
-- بدون ضبط السياق: لا صفوف تظهر ولا إدخال يُقبل (Fail Closed).
-- =====================================================================

-- الشركة الحالية من سياق المعاملة؛ NULL إذا لم يُضبط
CREATE OR REPLACE FUNCTION app_current_tenant() RETURNS uuid
  LANGUAGE sql STABLE PARALLEL SAFE
AS $$ SELECT NULLIF(current_setting('app.tenant_id', true), '')::uuid $$;

-- ---------- صلاحيات دور التطبيق (أقل صلاحية ممكنة) ----------
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO magic_app;
GRANT EXECUTE ON FUNCTION app_current_tenant() TO magic_app;

-- tenants: قراءة فقط + تعديل بيانات الشركة الوصفية. لا يستطيع التطبيق تغيير
-- الكود أو الحالة أو الباقة (هذا لمدير المنصة فقط)، ولا الإنشاء ولا الحذف.
GRANT SELECT ON tenants TO magic_app;
GRANT UPDATE (name, legal_name, tax_registration_number, commercial_register, eta_activity_code,
              phone, email, address, default_currency, locale, timezone, updated_at)
  ON tenants TO magic_app;

-- المستخدمون والفروع: لا حذف (تعطيل فقط)
GRANT SELECT, INSERT, UPDATE ON branches, users TO magic_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON roles, role_permissions, user_roles, user_branches TO magic_app;
GRANT SELECT, INSERT, UPDATE ON user_sessions TO magic_app;
-- سجل التدقيق: إضافة وقراءة فقط — لا تعديل ولا حذف حتى من التطبيق
GRANT SELECT, INSERT ON audit_logs TO magic_app;

-- ---------- tenants: RLS خاص ----------
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenants FORCE ROW LEVEL SECURITY;
-- القراءة مسموحة (لازمة للتحقق من كود الشركة عند الدخول)
CREATE POLICY tenants_read ON tenants FOR SELECT USING (true);
-- التعديل لشركة السياق فقط
CREATE POLICY tenants_update_own ON tenants FOR UPDATE
  USING (id = app_current_tenant()) WITH CHECK (id = app_current_tenant());

-- ---------- كل الجداول الخاصة بالشركات ----------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['branches','users','roles','role_permissions','user_roles',
                           'user_branches','user_sessions','audit_logs']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (tenant_id = app_current_tenant()) WITH CHECK (tenant_id = app_current_tenant())',
      t);
  END LOOP;
END $$;
