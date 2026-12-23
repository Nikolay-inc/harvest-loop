# Чек-лист релиза Hay Wagon

Что сделать руками, чтобы игра попала в Google Play и App Store. Код, тексты и страницы готовы; ключи и аккаунты — ваши.
Пакет и bundle ID — `com.severgames.harvestloop`. Почта поддержки — `severgamessupport@gmail.com`.

## 1. Сервисы и ключи

| Сервис | Что создать | Что получить | Куда положить |
| --- | --- | --- | --- |
| Supabase | проект; в SQL Editor выполнить `supabase/001_init.sql` и `supabase/002_server_time.sql`; в Authentication → URL Configuration адрес `https://nikolay-inc.github.io/harvest-loop/` | Project URL и publishable key | `.env.local`, `.env.app`; для сайта — переменные репозитория `VITE_SUPABASE_URL` и `VITE_SUPABASE_ANON_KEY` (Settings → Secrets and variables → Actions → Variables) |
| AdMob | два приложения (Android и iOS), в каждом блоки Rewarded и Interstitial; в Privacy & messaging — сообщения GDPR и IDFA | 2 ID приложений (`ca-app-pub-…~…`), 4 ID блоков (`ca-app-pub-…/…`) | прислать мне или `.env.app` |
| RevenueCat | проект, приложения Android и iOS, entitlement `no_ads`, 6 продуктов | публичные ключи `goog_…` и `appl_…` | прислать мне или `.env.app` |
| Firebase | проект с Analytics и Remote Config, приложения Android и iOS | `google-services.json`, `GoogleService-Info.plist` | подключено; файлы лежат в `android/app/` и `ios/App/App/`, в git их нет — на новом компьютере скачать из консоли Firebase |

Публичные ключи и эти файлы присылать можно. Секретные (`service_role`, `.jks`, пароли, ключ App Store Connect) не присылайте: их место на вашем компьютере или в секретах GitHub.

Продукты (одинаковые ID в Google Play и App Store):

| ID | Тип | Цена |
| --- | --- | --- |
| `com.severgames.harvestloop.starter` | навсегда | $3.99 |
| `com.severgames.harvestloop.noads` | навсегда | $4.99 |
| `com.severgames.harvestloop.boosts_s` | расходуемый | $1.99 |
| `com.severgames.harvestloop.boosts_l` | расходуемый | $4.99 |
| `com.severgames.harvestloop.coins_s` (2 500 монет) | расходуемый | $1.99 |
| `com.severgames.harvestloop.coins_l` (8 000 монет) | расходуемый | $4.99 |

Настройки Remote Config — имена и границы в `src/analytics/remoteConfig.ts`. Без них игра работает на числах из кода.

## 2. Страницы сайта

Исходники — `site/`. Прочитайте их: это юридические тексты от имени Sever Games. Они описывают игру вместе с рекламой, покупками и аналитикой.

```bash
npm run legal:sync
```

Затем закоммитьте и запушьте репозиторий `nikolay-inc.github.io`. Адреса: `legal/harvest-loop/privacy.html`, `terms.html`, `delete.html` (её Google просит для удаления аккаунта).

## 3. Android

1. **Ключ подписи** (один раз; потерять нельзя, копию и пароль — в менеджер паролей):

   ```bash
   mkdir -p android/keystore && keytool -genkeypair -v -keystore android/keystore/harvestloop-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
   ```

   Рядом файл `android/keystore.properties`:

   ```text
   storeFile=keystore/harvestloop-upload.jks
   storePassword=<пароль>
   keyAlias=upload
   keyPassword=<пароль>
   ```

2. **Сборка**: `npm run android:bundle` → `artifacts/android/*.aab`. Номер сборки — число коммитов, поэтому сначала коммит. На GitHub — Actions → «Android release (AAB)»; секреты: `ANDROID_KEYSTORE_BASE64` (`base64 -i android/keystore/harvestloop-upload.jks`), `ANDROID_KEYSTORE_PROPERTIES` (текст файла), `APP_ENV` (текст `.env.app`), `GOOGLE_SERVICES_JSON` (текст `android/app/google-services.json`).
3. **Play Console**: создать приложение (игра, бесплатная), Play App Signing включён, тексты — `docs/store/`, скриншоты — `artifacts/store/`.
4. **Содержание приложения**: политика; реклама — да; доступ без ограничений; возраст 13+; IARC — головоломка, покупки есть; удаление аккаунта — `delete.html`. Data safety: почта, прогресс, рекламный ID, события игры, покупки; шифрование — да; удаление — да.
5. **Закрытый тест**: личному аккаунту разработчика, созданному после ноября 2023 года, нужно 12 тестеров 14 дней подряд, потом — заявка на рабочую версию.

## 4. iOS

1. В Apple Developer — App ID `com.severgames.harvestloop` с In-App Purchase; в App Store Connect — приложение «Hay Wagon: Tractor Farm».
2. `npm run cap:ios` — версия, сборка и Xcode. В Signing & Capabilities выбрать команду, затем Product → Archive → Distribute.
3. App Privacy: почта, прогресс, рекламный ID (отслеживание — по запросу ATT), события, покупки.
4. TestFlight: вход, покупка в песочнице, «Восстановить покупки», напоминания, вырез и полоска «домой».
5. Первые покупки отправляются на проверку вместе с версией.

## 5. Картинки для сторов

`npm run store-shots` — 6 скриншотов с подписями для iPhone 6,7" и 6,5", iPad 12,9" и Android. `npm run promo` — ролик. Оба — `artifacts/store/`. После новых картинок из `docs/ART-TODO.md` запустите ещё раз.

## 6. Перед каждой отправкой

`npm test`, `npm run i18n-check`, `npm run verify`, `npm run build` зелёные. На телефоне: запуск, уровень, ферма, «Назад», сворачивание, звук, вход и удаление аккаунта, ролик, покупка.
