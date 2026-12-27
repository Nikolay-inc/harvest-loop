# Чек-лист релиза Hay Wagon

Что сделать руками, чтобы игра попала в Google Play и App Store. Код, тексты и страницы готовы; ключи и аккаунты — ваши.
Пакет и bundle ID — `com.severgames.harvestloop`. Почта поддержки — `severgamessupport@gmail.com`.

## 1. Сервисы и ключи

| Сервис | Состояние | Где лежит |
| --- | --- | --- |
| Supabase | подключён: проект создан, `001_init.sql` и `002_server_time.sql` выполнены, адрес сайта задан, подтверждение почты («Confirm email») отключено | значения — в `.env.example`; у себя скопировать в `.env.local` и `.env.app`, для сайта — Variables репозитория на GitHub (уже заданы) |
| AdMob | подключён: приложения Android и iOS, блоки Rewarded и Interstitial, сообщения GDPR и IDFA опубликованы | `src/monetization/config.ts`; ID приложений — ещё в `AndroidManifest.xml` и `Info.plist` |
| RevenueCat | подключён: Android и iOS, право `no_ads`, 5 продуктов | публичные ключи — `src/monetization/config.ts` |
| Firebase (`harvest-loop-2936d`) | подключён: Analytics и Remote Config | `android/app/google-services.json` и `ios/App/App/GoogleService-Info.plist`; в git их нет, репозиторий открытый |

Файлы Firebase на новом компьютере: консоль Firebase → Project settings → General → Your apps → приложение `com.severgames.harvestloop` → скачать и положить по путям из таблицы.

Публичные ключи (`sb_publishable_…`, `goog_…`, `appl_…`, `ca-app-pub-…`) могут лежать в коде. Секретные (`sb_secret_…`, `service_role`, `sk_…`, `.p8`, `.jks`, JSON сервисного аккаунта, пароли) — только на вашем компьютере, в консолях сервисов или в секретах GitHub.

**Осталось сделать:**

- [x] **Покупки в App Store Connect.** `starter`, `noads`, `gems_s`, `gems_m`, `gems_l`, `offer_s`, `offer_m`, `offer_l` созданы (прежние `boosts_*` и `coins_*` удалены). Цены, английские тексты и снимки для проверки заполнены (27.12.2026). Первую отправку покупок Apple принимает только вместе с версией приложения: добавить все восемь в одну заявку с ней.
- [x] **Подача 1.0.0 в App Store.** Сборка 121 и все восемь покупок отправлены на проверку 27.12.2026. Выпуск автоматический: игра выйдет сама сразу после одобрения. Затем связать приложение с магазином в AdMob (ниже). Материковый Китай исключён из стран продажи (для него нужны Security Assessment и декларация AIGC), остальные 174 страны включены.
- [ ] **Продукты в Google Play.** Завести те же восемь после первой загрузки сборки (раньше раздел закрыт), затем положить JSON сервисного аккаунта в RevenueCat: без него оплата на Android не подтвердится.
- [ ] **Время сервера для гостей** (по желанию): выполнить `supabase/003_guest_time.sql` в SQL Editor и включить `FEATURES.guestClock` (`src/features.ts`). Без этого сезон «Ярмарки» по часам сервера идёт только у вошедших в аккаунт, у остальных — по часам телефона.
- [ ] **Свой SMTP** — когда понадобится восстановление пароля или рассылки; тогда же вернуть `FEATURES.passwordReset` (`src/features.ts`). Для релиза не нужен: подтверждение почты в Supabase отключено, писем игроку не шлём.
- [ ] **Страницы `privacy`, `terms`, `delete`** в репозитории `nikolay-inc.github.io`, адрес `/legal/harvest-loop/` (раздел 2). Ссылки на них есть в игре и нужны обоим магазинам.
- [ ] **Закрытый тест в Google Play**: 12 тестеров, 14 дней подряд (раздел 3).
- [ ] **Перед выпуском в магазин — сборка с боевой рекламой:** `npm run android:bundle -- --store` (файл `…-store.aab`) и `npm run cap:ios:store`. Обычные сборки — для тестировщиков, реклама в них тестовая, в настройках у номера версии стоит «test ads»: такую в рабочую версию не переводить, дохода с неё не будет.
- [ ] **AdMob: проверка приложения — сразу после выхода игры в магазине.** Пока её нет, статус «Требуется проверка» и рекламы в боевой сборке нет совсем (27.12.2026: 360 запросов, 0 ответов). AdMob → Приложения → Hay Wagon → Настройки → «Сведения о магазине приложений» → Добавить; проверка идёт обычно 2–3 дня. Для iOS и Android — отдельно.
- [ ] **Свои телефоны — в AdMob → Settings → Test devices** до установки сборки из магазина: в ней реклама боевая, и свои нажатия по ней грозят блокировкой. Тестировщикам это не нужно.

Продукты (одинаковые ID в Google Play и App Store):

| ID | Тип | Цена |
| --- | --- | --- |
| `com.severgames.harvestloop.starter` | навсегда | $3.99 |
| `com.severgames.harvestloop.noads` | навсегда | $4.99 |
| `com.severgames.harvestloop.gems_s` (60 клевера) | расходуемый | $0.99 |
| `com.severgames.harvestloop.gems_m` (200 клевера) | расходуемый | $2.99 |
| `com.severgames.harvestloop.gems_l` (500 клевера) | расходуемый | $6.99 |
| `com.severgames.harvestloop.offer_s` (персональное предложение) | расходуемый | $0.99 |
| `com.severgames.harvestloop.offer_m` (персональное предложение) | расходуемый | $2.99 |
| `com.severgames.harvestloop.offer_l` (персональное предложение) | расходуемый | $3.99 |

Цену покажет магазин, а количество клевера берётся из игры (`src/data/gems.ts`): меняете одно — проверьте другое. Выгода «×N» в предложениях считается от цен из кода (`PRODUCTS` в `src/monetization/rules.ts`): поменяли цену в магазине — поменяйте и там, иначе число будет неверным.

Настройки Remote Config — имена и границы в `src/analytics/remoteConfig.ts`. Без них игра работает на числах из кода. Готовый шаблон со всеми ключами — `docs/remote-config-hay-wagon.json` (обновляет `npm run remote-template`): консоль Firebase → Remote Config → меню → «Опубликовать из файла». Файл заменяет всё, что там есть: если на сервере уже меняли числа, сначала скачайте текущие.

## 2. Страницы сайта

Исходники — `site/`. Прочитайте их: это юридические тексты от имени Sever Games. Они описывают игру вместе с рекламой, покупками и аналитикой.

```bash
npm run legal:sync
```

Затем закоммитьте и запушьте репозиторий `nikolay-inc.github.io`. Адреса: `legal/harvest-loop/privacy.html`, `terms.html`, `delete.html` (её Google просит для удаления аккаунта).

## 3. Android

1. **Ключ подписи** (один раз; потерять нельзя, копию и пароль — в менеджер паролей):

   ```bash
   mkdir -p android/keystore && /opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home/bin/keytool -genkeypair -v -keystore android/keystore/harvestloop-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
   ```

   Путь к `keytool` полный: отдельной Java в системе нет. Команда спросит пароль и имя; пароль ключа — тот же.

   Рядом файл `android/keystore.properties`:

   ```text
   storeFile=keystore/harvestloop-upload.jks
   storePassword=<пароль>
   keyAlias=upload
   keyPassword=<пароль>
   ```

2. **Сборка**: `npm run android:bundle` → `artifacts/android/*.aab`. Номер сборки — число коммитов, поэтому сначала коммит. На GitHub — Actions → «Android release (AAB)»; секреты: `ANDROID_KEYSTORE_BASE64` (`base64 -i android/keystore/harvestloop-upload.jks`), `ANDROID_KEYSTORE_PROPERTIES` (текст файла), `APP_ENV` (текст `.env.example`), `GOOGLE_SERVICES_JSON` (текст `android/app/google-services.json`).
3. **Play Console**: создать приложение (игра, бесплатная), Play App Signing включён, тексты — `docs/store/`, скриншоты — `artifacts/store/`. Английская карточка заполнена и сохранена черновиком 27.12.2026: тексты, иконка, баннер (`npm run store-banner`), 6 скриншотов.
4. **Содержание приложения** (заполнено 28.12.2026, все изменения ждут отправки в «Обзоре публикации»). Политика; реклама и рекламный ID — да; вход не нужен; возраст 13+; госучреждения, финансы, здоровье — нет; продавец; категория «Головоломки», почта поддержки. IARC — головоломка, покупки и случайные предметы за покупку — да (золотые сундуки «Ярмарки»): почти везде 3+, в Германии 12+, в Австралии M, в Бразилии 18+.
   - **Безопасность данных**: почта, ID аккаунта, прогресс, покупки, события игры, рекламный ID; AdMob сам собирает ещё примерный регион по IP, отчёты о сбоях и диагностику (то же указано в App Store и в `site/privacy.html`).
   - **Страница приложения**: иконка, баннер и скриншоты отмечены как сделанные с помощью ИИ. Новые картинки отмечать так же.
5. **Закрытый тест**: личному аккаунту разработчика, созданному после ноября 2023 года, нужно 12 тестеров 14 дней подряд, потом — заявка на рабочую версию. Страны (все) и список «Closed test» (16 адресов) выбраны 28.12.2026; осталось загрузить AAB в выпуск Alpha и отправить на проверку.

## 4. iOS

1. В Apple Developer — App ID `com.severgames.harvestloop` с In-App Purchase; в App Store Connect — приложение «Hay Wagon: Tractor Farm».
2. `npm run cap:ios` — версия, сборка и Xcode. Команда подписи (R457T4MLSR) уже в проекте: Product → Archive → Distribute App → App Store Connect → Upload. Первая сборка, 1.0.0 (98), отправлена 23.12.2026.
3. App Privacy: почта, прогресс, рекламный ID (отслеживание — по запросу ATT), события, покупки.
4. TestFlight: вход, покупка в песочнице, «Восстановить покупки», напоминания, вырез и полоска «домой».
5. Покупки: восемь черновиков уже созданы; заполнить цены и локализацию и отправить на проверку вместе с первой версией.

## 5. Картинки для сторов

`npm run store-shots` — 6 скриншотов с подписями для iPhone 6,3" (этот размер App Store требует), 6,7" и 6,5", iPad 12,9" и Android. `npm run promo` — ролик. Оба — `artifacts/store/`. После новых картинок из `docs/ART-TODO.md` запустите ещё раз.

## 6. Перед каждой отправкой

`npm test`, `npm run i18n-check`, `npm run verify`, `npm run build` зелёные. На телефоне: запуск, уровень, ферма, «Назад», сворачивание, звук, вход и удаление аккаунта, ролик, покупка.
