# LIBYA — THE LEGACY

موقع تعريفي/تاريخي عن مدن ليبيا وشخصياتها وحكامها، مع تسجيل مستخدمين ولوحة مدير لمراجعة رسائل التواصل.

## المتطلبات
- Node.js 20 أو أحدث
- npm

## التشغيل على Windows
1. فك ضغط الملف.
2. افتح PowerShell داخل مجلد `LIBYA_THE_LEGACY_FULL`.
3. نفّذ:

```powershell
npm install
Copy-Item .env.example .env
notepad .env
```

4. داخل `.env` غيّر `SESSION_SECRET` إلى قيمة عشوائية طويلة، وحدد `ADMIN_EMAIL` و`ADMIN_PASSWORD` (12 حرفاً على الأقل).
5. للتشغيل المحلي اترك `NODE_ENV=development` و`COOKIE_SECURE=false`.
6. شغّل:

```powershell
npm start
```

7. افتح `http://localhost:3000`.

## لوحة المدير
أول تشغيل ينشئ حساب المدير تلقائياً من `ADMIN_EMAIL` و`ADMIN_PASSWORD` الموجودين في `.env`. افتح الموقع وسجّل الدخول بنفس البريد وكلمة المرور.

## ملاحظات مهمة قبل النشر
- لا ترفع ملف `.env` أو مجلد `data` إلى مستودع عام.
- عند النشر خلف HTTPS استخدم `NODE_ENV=production` و`COOKIE_SECURE=true` ومفتاح جلسة قوي.
- قاعدة البيانات SQLite مناسبة كبداية لاستضافة واحدة مع قرص دائم؛ تأكد من إعداد persistent disk/volume حتى لا تضيع البيانات عند إعادة النشر.
- صور Wikimedia الحالية روابط خارجية أولية؛ يجب اختبار كل صورة وتدقيق ترخيصها وبياناتها قبل إطلاق الموقع.
- النصوص التاريخية مختصرة وتحتاج مراجعة مصادر موثوقة وتدقيقاً تاريخياً، خصوصاً التواريخ والأوصاف.
- هذا المشروع لا يتضمن حالياً محرر محتوى للمدير؛ لوحة المدير الحالية مخصصة لعرض رسائل التواصل وحذفها.
- أضف حماية CSRF ومراجعة أمنية واختبارات قبل استخدامه على نطاق عام.

## بنية المشروع

```text
LIBYA_THE_LEGACY_FULL/
├── public/
│   ├── index.html
│   ├── styles.css
│   ├── data.js
│   └── app.js
├── data/                 # تُنشأ فيها قاعدة البيانات والجلسات
├── .env.example
├── .gitignore
├── package.json
├── server.js
└── README_AR.md
```
