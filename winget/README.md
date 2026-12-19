# Masar in winget

Notes for the maintainer. The package is `mhmdrfx.Masar`.

**Status:** version 1.0.0 passed Microsoft's automatic checks and waits for a moderator in [microsoft/winget-pkgs#476844](https://github.com/microsoft/winget-pkgs/pull/476844). `manifests/` holds a copy of what was submitted. Keep the v1.0.0 release on GitHub, because the package downloads its installer from there.

## After the package is accepted

1. Update the winget section in `README.md` and `README.ar.md`.
2. Submit each new version in one of two ways:
   - **Automatically:** add a repository secret named `WINGET_TOKEN`, holding a classic GitHub token with only the `public_repo` scope. The release workflow then submits every new release.
   - **By hand:** install `Microsoft.WingetCreate` with winget, then run:

     ```powershell
     wingetcreate update mhmdrfx.Masar --version 1.1.0 --urls https://github.com/mhmdrfx/Masar/releases/download/v1.1.0/Masar-Setup.exe --submit
     ```

<div dir="rtl">

## بالعربية

**الحالة:** اجتازت النسخة 1.0.0 فحوص مايكروسوفت الآلية، وهي بانتظار موافقة مشرف في [الطلب 476844](https://github.com/microsoft/winget-pkgs/pull/476844). لا تحذف إصدار 1.0.0 من GitHub، لأن الحزمة تنزّل المثبّت منه.

**بعد القبول:** حدّث قسم winget في ملفي README، ثم أرسل كل إصدار جديد بإحدى الطريقتين:

- **تلقائيًا:** أضف إلى المستودع سرًا باسم `WINGET_TOKEN` فيه رمز GitHub من النوع classic بصلاحية `public_repo` فقط.
- **يدويًا:** استخدم أمر `wingetcreate update` الموجود أعلاه.

</div>
