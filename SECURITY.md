# Security Policy

[العربية](#سياسة-الأمان)

## Supported versions

Only the [latest release](https://github.com/mhmdrfx/Masar/releases/latest) receives security fixes. Please update before you report a problem.

## Report a vulnerability

Do not open a public issue. [Send a private report](https://github.com/mhmdrfx/Masar/security/advisories/new) with:

- the version, shown in Settings under About;
- the steps that reproduce the problem;
- what an attacker could do with it.

You can expect a first reply within 48 hours. A fix goes out as a new release, and the report is published afterwards.

## How Masar protects you

- It runs without administrator rights.
- Updates come only from this repository over HTTPS, and start only after their SHA-256 checksum is verified.
- Text received from the network is escaped before it enters a report.
- It has no telemetry. The [README](README.md#privacy) lists every service it contacts.

The installer is not digitally signed yet. The [README](README.md#install) explains how to check it.

---

<div dir="rtl">

# سياسة الأمان

## الإصدارات المدعومة

تصل الإصلاحات الأمنية إلى [أحدث إصدار](https://github.com/mhmdrfx/Masar/releases/latest) فقط. حدّث البرنامج قبل الإبلاغ عن مشكلة.

## الإبلاغ عن ثغرة

لا تفتح بلاغًا عامًا. [أرسل بلاغًا خاصًا](https://github.com/mhmdrfx/Masar/security/advisories/new) يتضمن:

- رقم الإصدار، وتجده في الإعدادات تحت «عن البرنامج».
- الخطوات التي تُظهر المشكلة.
- ما يمكن للمهاجم فعله بها.

ستصلك أول إجابة خلال 48 ساعة. يصدر الإصلاح في إصدار جديد، ثم يُنشر البلاغ بعد ذلك.

## كيف يحميك مسار؟

- يعمل دون صلاحية المسؤول.
- تأتي التحديثات من هذا المستودع فقط عبر HTTPS، ولا تبدأ إلا بعد التحقق من بصمتها (SHA-256).
- يُعقَّم النص القادم من الشبكة قبل دخوله إلى أي تقرير.
- لا يحتوي على أي تتبع. ويذكر [README](README.ar.md#الخصوصية) كل خدمة يتصل بها.

المثبّت غير موقّع رقميًا حتى الآن، ويشرح [README](README.ar.md#التثبيت) طريقة التحقق منه.

</div>
