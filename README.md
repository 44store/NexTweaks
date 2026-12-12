# Nex Tweaks — دليل التشغيل والنشر

موقع ثابت (HTML/CSS/JS) جاهز للرفع. كل الملفات داخل هذا المجلد، ولا يحتاج أي build أو npm.

```
nex-tweaks/
├─ index.html          الصفحة الرئيسية
├─ policies.html       الخصوصية / الشروط / الاسترداد
├─ css/site.css        كل التنسيقات (الثيم الأزرق الداكن)
├─ js/site.js          الفلاتر، الـ WebGL hero، الـ lightbox
├─ img/                الصور (hero-bg.png + صور الشيتات)
├─ favicon.svg
├─ site.webmanifest
├─ robots.txt
├─ sitemap.xml
└─ _headers            هيدرات Cloudflare Pages
```

---

## 1) تشغيل الموقع على جهازك

**لا تفتح `index.html` بالنقر المزدوج.** الموقع يستخدم WebGL وخطوط Google، وبعض المتصفحات
تحجب هذه الأشياء على بروتوكول `file://`. شغّله على سيرفر محلي:

**خيار A — بايثون (الأسهل، مثبت على أغلب الأجهزة):**
```powershell
cd nex-tweaks
python -m http.server 8080
```
ثم افتح: <http://localhost:8080>

**خيار B — Node (بدون تثبيت أي شيء):**
```powershell
cd nex-tweaks
npx serve .
```
يعطيك رابط مثل <http://localhost:3000>.

**خيار C — VS Code:**
ثبّت إضافة **Live Server** → كليك يمين على `index.html` → **Open with Live Server**.

أي تعديل تحفظه في الملفات، اعمل Refresh للمتصفح فقط.

---

## 2) رفع الموقع على GitHub

**أول مرة — إنشاء الريبو:**

1. روح <https://github.com/new>، اختر اسم مثل `nex-tweaks`، خليه **Public** أو **Private**،
   ولا تفعّل أي خيار من (Add README / .gitignore / license) — خليه فاضي.
2. افتح PowerShell داخل مجلد `nex-tweaks` ونفّذ:

```powershell
git init
git add .
git commit -m "Nex Tweaks storefront"
git branch -M main
git remote add origin https://github.com/USERNAME/nex-tweaks.git
git push -u origin main
```

بدّل `USERNAME` باسم حسابك.

**إذا ظهر خطأ authentication:** GitHub ما يقبل كلمة المرور. لازم **Personal Access Token**:

1. <https://github.com/settings/tokens> → **Generate new token (classic)**
2. اختر صلاحية `repo` فقط، مدة 90 يوم، ثم **Generate**.
3. عند طلب كلمة المرور في الـ push، الصق التوكن (يبدأ بـ `ghp_`).

**تحديث الموقع بعد أي تعديل:**
```powershell
git add .
git commit -m "update"
git push
```

---

## 3) ربط الدومين عبر Cloudflare

### أ) رفع الموقع على Cloudflare Pages

1. سجّل في <https://dash.cloudflare.com> (مجاني).
2. من القائمة الجانبية: **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. اختر **GitHub** → اربط حسابك → اختر ريبو `nex-tweaks`.
4. في إعدادات الـ build:
   - **Framework preset:** `None`
   - **Build command:** اتركه فاضي
   - **Build output directory:** `/` (شرطة مائلة فقط)
5. **Save and Deploy**. بعد ~30 ثانية يعطيك رابط
   `https://nex-tweaks.pages.dev` — هذا الموقع شغّال.

> الملف `_headers` يتقرأ تلقائيًا من Cloudflare Pages ويضيف هيدرات الحماية والكاش.

### ب) ربط دومينك الخاص

**الحالة 1 — الدومين عندك على Cloudflare (الأسهل):**

1. **Pages** → مشروعك → **Custom domains** → **Set up a custom domain**.
2. اكتب `nex-tweaks.com` (أو `www.nex-tweaks.com`) → **Continue**.
3. Cloudflare يسوي الـ DNS record تلقائيًا → **Activate domain**.
4. HTTPS يشتغل لحاله داخل دقيقة تقريبًا.

**الحالة 2 — الدومين عند شركة ثانية (Namecheap, GoDaddy...):**

طريقتين، اختر وحدة:

- **نقل الـ nameservers (الأفضل):** في لوحة Cloudflare → **Add a site** → اكتب الدومين →
  Cloudflare يعطيك نيمسيرفرين (`xxx.ns.cloudflare.com`). روح للوحة الشركة الثانية واستبدل
  الـ nameservers بهذين. ياخذ من ساعة إلى 24 ساعة لين يتفعّل.
- **CNAME بدون نقل:** في لوحة الشركة الثانية أضف record:
  - Type: `CNAME` · Name: `www` · Value: `nex-tweaks.pages.dev`
  - للـ root (`@`) استخدم `ALIAS`/`ANAME` إذا متوفر، وإلا انقل الـ nameservers.

بعدها ارجع لـ **Pages → Custom domains** وأضف الدومين ليصدر له SSL.

### ج) تحديث روابط الموقع للدومين

بعد ما يشتغل الدومين، بدّل `nex-tweaks.pages.dev` بدومينك في هذه الملفات:

| ملف | الأسطر |
|---|---|
| `index.html` | `canonical`, `og:url`, `og:image`, `twitter:image`, وكل `itemid`/`url` داخل JSON-LD |
| `sitemap.xml` | كل `<loc>` |
| `robots.txt` | سطر `Sitemap:` |
| `js/site.js` | كلمة `nex-tweaks.pages.dev` |

بحث سريع في PowerShell:
```powershell
cd nex-tweaks
Select-String -Path *.html,*.xml,*.txt,js\*.js -Pattern 'nex-tweaks\.pages\.dev'
```

---

## 4) الأشياء اللي لازم تبدّلها بنفسك

| المكان | الحالي | ملاحظة |
|---|---|---|
| رابط الديسكورد | `discord.gg/fav95S2Mhv` | موجود في كل الأزرار + JSON-LD. بحث واستبدال في كل الملفات |
| الأسعار | `$4.99 / $12.99 / $24.99 / $59.99` | داخل `<section id="buy">` — عدّل `.plan-price` |
| قنوات الديسكورد | `#buy-ticket`, `#support`, `#announcements` | لازم تكون بنفس الأسماء في سيرفرك |
| طريقة الدفع | `Crypto · PayPal` | عدّلها في `policies.html` وقسم `#office` |
| الدومين | `nex-tweaks.pages.dev` | دومينك الحقيقي |

---

## 5) ملاحظات تقنية

- **الألوان:** الثيم كله متغيّرات في أول `css/site.css`:
  `--bg: #0A1020` (الخلفية) و `--pink: #2E7BFF` (اللون المميز — الاسم بقي من الأصل،
  القيمة تغيّرت). غيّر القيمتين وكل الموقع يتبع.
- **الهيرو المتحرك:** WebGL داخل `<canvas id="gl">`. ألوانه داخل `js/site.js` في
  `const vec3 PINK` و `const vec3 BG`. لو المتصفح ما يدعم WebGL يظهر
  `img/hero-bg.png` كبديل تلقائي.
- **الخطوط:** Anton + Chakra Petch + JetBrains Mono من Google Fonts. لو تبي سرعة أعلى،
  نزّلها على جهازك وضعها في `css/` بدل الـ `<link>`.
- **الصور:** كلها محلية — ما فيه أي طلب لسيرفر خارجي غير الخطوط والديسكورد.
- **سيو:** الصفحة فيها JSON-LD كامل (Product / SoftwareApplication / FAQ / HowTo / Review).
  عدّل الأسعار فيه لو غيّرت الباقات — البحث عن `"price": "4.99"`.

---

## 6) تخصيص سريع

**تغيير سعر باقة** — `index.html`، ابحث عن `plan-price`:
```html
<div class="plan-price">$24.99<small>/ 30 days</small></div>
```

**إضافة باقة** — انسخ أي `<article class="plan-card">` كاملة والصقها قبل `</div>` اللي
يقفل `.plans`، وعدّل الاسم والسعر.

**تغيير اللون المميز** — `css/site.css` السطر الأول:
```css
--pink: #2E7BFF;   /* بدّلها لأي لون */
--accent: #2E7BFF;
--accent-2: #5FA8FF;
```

**رابط الديسكورد** — بحث واستبدال `fav95S2Mhv` في:
```powershell
cd nex-tweaks
Get-ChildItem -Recurse -Include *.html,*.js,*.md | ForEach-Object {
  $c = Get-Content $_.FullName -Raw
  Set-Content -Path $_.FullName -Value ($c -replace 'fav95S2Mhv','NEW_INVITE_CODE') -NoNewline
}
```
