# إصدار نَسَق لويندوز

يضم مستودع [Nasaq](https://github.com/TheLegand/Nasaq) الكود العام وإصدارات ويندوز. يمكن لأي مساهم تنفيذ `npm ci` ثم `npm test` و`npm run package` و`npm run installer` على ويندوز x64 مع Node.js 24. تجنّب رفع ملفات تعريف المستخدم أو بيانات الاختبار الشخصية أو مفاتيح التوقيع.

الخطوات التالية تخصّ الناشر الرسمي. لا تُنفّذ بناء الإصدار بمفتاح خاص على كود غير مراجع، ولا تضع المفتاح في وظائف اختبار طلبات الدمج. أي تفرّع مستقل يحتاج إلى هوية تطبيق ومفتاح عام وقناة تحديث خاصة به.

## تجهيز إصدار جديد

1. استخدم ويندوز x64 مع Node.js 24 وحساب ويندوز الذي جهّز مفتاح الإصدار. شغّل `npm ci`.
2. ارفع رقم الإصدار باستخدام `npm version patch --no-git-tag-version` أو حدّد إصدارًا أعلى بصيغة X.Y.Z. أضف الملاحظات العربية بنفس الرقم في `scripts/release-notes.json`.
3. شغّل `npm run release` ثم `npm run test:desktop`. للتجربة الإضافية للمنبّه استخدم `node tests/desktop.cjs alarm`.
4. راجع المثبّت والملف الموقّع في `release-artifacts` باستخدام `npm run verify:release`. ارفع الكود الذي بُني منه الإصدار إلى الفرع الرئيسي وتأكد من نجاح الاختبارات.
5. أنشئ مسوّدة مرتبطة بالتزام البناء نفسه وارفع الملفين فقط. الأوامر التالية مخصّصة لـ PowerShell وGitHub CLI بعد تسجيل الدخول بحساب الناشر.

```powershell
$v = (Get-Content -Raw package.json | ConvertFrom-Json).version
$commit = git rev-parse HEAD
gh release create "v$v" "release-artifacts/Nasaq-Setup-$v.exe" "release-artifacts/update.json" --draft --repo TheLegand/Nasaq --target $commit --title "Nasaq $v" --notes "Nasaq for Windows x64"
Get-FileHash "release-artifacts/Nasaq-Setup-$v.exe","release-artifacts/update.json" -Algorithm SHA256
gh release view "v$v" --repo TheLegand/Nasaq --json assets
```

6. حدّث وصف الإصدار وراجع الأسماء والأحجام والبصمات ثم انشر المسوّدة كأحدث إصدار مستقر. لا تعدّل الملفات بعد النشر. لإصلاح أي مشكلة انشر رقمًا أعلى.
7. بعد النشر، شغّل `node tests/live-update.cjs --download`. يفحص التطبيق المجمّع ونسخة تجريبية برقم أقدم في ملفين منفصلين، وينزّل المثبّت من GitHub ويتحقق منه من دون تشغيله.

## مفتاح التحديث

يتضمن التطبيق المفتاح العام في `desktop/update-public.pem`. يوقّع الناشر بيانات التحديث بمفتاح محمي بـ Windows DPAPI على جهاز البناء. لا تعِد تهيئة المفتاح عند تجهيز إصدار. احتفظ بنسخة احتياطية آمنة قابلة للاستعادة للحساب ومفاتيحه قبل نقل الجهاز. نسخ ملف DPAPI وحده إلى حساب آخر لا يكفي. عند فقدان المفتاح الخاص، لن تقبل النسخ الحالية توقيعًا بمفتاح جديد وستحتاج إلى توزيع مثبّت موثوق يدويًا. توقيع بيانات التحديث مستقل عن شهادة Windows Authenticode.
