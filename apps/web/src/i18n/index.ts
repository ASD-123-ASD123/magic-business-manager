import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { ar } from './ar';

/** العربية افتراضيًا؛ لإضافة لغة: ملف ترجمة جديد + تسجيله هنا + اتجاه الصفحة. */
void i18n.use(initReactI18next).init({
  resources: { ar: { translation: ar } },
  lng: 'ar',
  fallbackLng: 'ar',
  interpolation: { escapeValue: false },
});

export default i18n;
