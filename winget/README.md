# Masar in winget

Notes for the maintainer. The package is `mhmdrfx.Masar`.

**Status:** [microsoft/winget-pkgs#476844](https://github.com/microsoft/winget-pkgs/pull/476844) was opened for version 1.0.0, whose release no longer exists. It must be updated to the 1.1.0 files in `manifests/`. Do not delete or replace the v1.1.0 release: the package downloads its installer from there and checks its SHA-256.

## After the package is accepted

1. Update the winget section in `README.md` and `README.ar.md`.
2. Submit each new version in one of two ways:
   - **Automatically:** add a repository secret named `WINGET_TOKEN`, holding a classic GitHub token with only the `public_repo` scope. The release workflow then submits every new release.
   - **By hand:** install `Microsoft.WingetCreate` with winget, then run:

     ```powershell
     wingetcreate update mhmdrfx.Masar --version 1.2.0 --urls https://github.com/mhmdrfx/Masar/releases/download/v1.2.0/Masar-Setup.exe --submit
     ```

<div dir="rtl">

## بالعربية

**الحالة:** فُتح [الطلب 476844](https://github.com/microsoft/winget-pkgs/pull/476844) للنسخة 1.0.0، وإصدارها لم يعد موجودًا. يجب تحديثه إلى ملفات 1.1.0 الموجودة في `manifests/`. لا تحذف إصدار 1.1.0 من GitHub ولا تستبدل ملفه، لأن الحزمة تنزّل المثبّت منه وتفحص بصمته.

**بعد القبول:** حدّث قسم winget في ملفي README، ثم أرسل كل إصدار جديد بإحدى الطريقتين:

- **تلقائيًا:** أضف إلى المستودع سرًا باسم `WINGET_TOKEN` فيه رمز GitHub من النوع classic بصلاحية `public_repo` فقط.
- **يدويًا:** استخدم أمر `wingetcreate update` الموجود أعلاه.

</div>
