# إصدار نَسَق لويندوز

المصدر هنا خاص. صفحة [Nasaq](https://github.com/TheLegand/Nasaq) العامة مخصّصة للتنزيلات والصور فقط. لا ترفع بيانات الاختبار أو ملفات تعريف المستخدم أو مفاتيح التوقيع.

## تجهيز إصدار جديد

1. استخدم ويندوز x64 مع Node.js 24 وحساب ويندوز الذي جهّز مفتاح الإصدار. شغّل `npm ci`.
2. ارفع رقم الإصدار باستخدام `npm version patch --no-git-tag-version` أو حدّد إصدارًا أعلى بصيغة X.Y.Z. أضف الملاحظات العربية بنفس الرقم في `scripts/release-notes.json`.
3. شغّل `npm run release` ثم `npm run test:desktop`. للتجربة الإضافية للمنبّه استخدم `node tests/desktop.cjs alarm`.
4. راجع المثبّت والملف الموقّع في `release-artifacts`. ارفع التغييرات إلى المستودع الخاص. راجع وجهة Git قبل الدفع.
5. أنشئ مسوّدة إصدار في المستودع العام وارفع الملفين فقط. مثال باستخدام GitHub CLI من PowerShell بعد تسجيل الدخول بحساب الناشر

```powershell
$v = (Get-Content -Raw package.json | ConvertFrom-Json).version
gh release create "v$v" "release-artifacts/Nasaq-Setup-$v.exe" "release-artifacts/update.json" --draft --repo TheLegand/Nasaq --title "Nasaq $v" --notes "Nasaq for Windows x64"
Get-FileHash "release-artifacts/Nasaq-Setup-$v.exe","release-artifacts/update.json" -Algorithm SHA256
gh release view "v$v" --repo TheLegand/Nasaq --json assets
```

6. حدّث وصف الإصدار وراجع الأسماء والأحجام والبصمات ثم انشر المسوّدة كأحدث إصدار مستقر. لا تعدّل الملفات بعد النشر. لإصلاح أي مشكلة انشر رقمًا أعلى.
7. بعد النشر، شغّل `node tests/live-update.cjs --download`. يفحص التطبيق المجمّع ونسخة تجريبية برقم أقدم في ملفين منفصلين، وينزّل المثبّت من GitHub ويتحقق منه من دون تشغيله.

## مفتاح التحديث

المفتاح الخاص محمي بـ Windows DPAPI لحساب المستخدم الحالي في `%LOCALAPPDATA%\Nasaq-Release\release-v1.dpapi`. احتفظ بنسخة احتياطية آمنة قابلة للاستعادة للحساب ومفاتيحه قبل نقل الجهاز. نسخ ملف DPAPI وحده إلى حساب آخر لا يكفي. لا تعِد تهيئة المفتاح. يتضمن التطبيق المفتاح العام فقط في `desktop/update-public.pem`. عند فقدان المفتاح الخاص، لن تقبل النسخ الحالية توقيعًا بمفتاح جديد وستحتاج إلى توزيع مثبّت موثوق يدويًا. توقيع بيانات التحديث مستقل عن شهادة Windows Authenticode.
