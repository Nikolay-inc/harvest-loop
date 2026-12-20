# Проект: Harvest Loop: Farm Puzzle — ферма-головоломка

Четвёртая игра Sever Games: лёгкая головоломка про тракторы и урожай с фермой, которая растёт на одной карте. Собрана на основе Tinker Stack (`Nikolay-inc/tinker-stack`, локально `../tinker-stack`): тот же стек и общие модули, без механики полок, мастерской и трассы.

- **Уровень.** Поле-картинка сложено слоями из грядок шести культур. На машинном дворе стоят поезда: трактор и 1–3 прицепа, по 3 грядки в каждом. Поезд выезжает по тапу только прямо по стрелке и только если путь свободен. На кольцевой дороге он сам собирает крайние грядки своего цвета и уезжает, когда прицепы полны или его культуры на поле не осталось. Недогруженный поезд встаёт под навес. Каждый выезд стоит ход.
- **Ферма** — главный экран (тропы уровней нет): урожай с уровней тратится на постройки, монеты — на декор и участки. Постройки дают монеты, бустеры и уют, но не меняют правила уровней — все уровни одинаковые для всех, их проверяет решатель.
- 90 уровней в трёх этапах: Хутор (1–30), Деревня (31–60), Городок (61–90), по новой механике каждые 10 уровней.
- Валюты: урожай (только с уровней, на постройки) и монеты (на декор, участки, бустеры).
- Стек: TypeScript, Phaser 3, Vite, Vitest, Capacitor 7 (Android и iOS), Supabase (аккаунты и облако). Реклама (AdMob), покупки (RevenueCat) и аналитика (Firebase) — пока заглушки, подключаются на этапах 9 и 11.
- Вертикальный экран: поле 1080×1920, режим `Scale.EXPAND`, камера ставит раскладку в безопасную зону (вырез, полоска «домой»). Только портрет — и в вебе, и в приложениях.
- Стиль — рисованный мультяшный 2D, яркий и тёплый (раздел «Графика и стиль» плана). Пока графика рисуется кодом в цветах прототипа; шрифт — Nunito (npm-пакет `@fontsource/nunito`, в бандле).
- Отвечай и комментируй на русском. Тексты игрока — только через ключи i18n.

## Документы

- План — [docs/PLAN.md](docs/PLAN.md): этапы 1–12, «Задания для Claude Code» — по заданию на этап.
- Прототип — [docs/prototype/index.html](docs/prototype/index.html): один HTML-файл с рабочей механикой и фермой. Логика уровня — функции `genLayout`, `genLevel`, `Level` и боты (`botPlan`, `botPatient`, `botGreedy`, `botRandom`); ферма — `farmDraw`, `farmTap`, магазин и расстановка. Механику и поведение переносим оттуда.

## Работа по плану

- Этапы и подшаги делаем строго по порядку, по заданию этапа из раздела «Задания для Claude Code» плана.
- Код для переноса берём из Tinker Stack (`../tinker-stack`) и Glowtrail (`../glowtrail`), убирая чужое (полки, мастерская, трасса, енот, Lumo).
- После каждого подшага:
  - `npm test`, `npm run i18n-check`, `npm run build` — зелёные (с этапа 3 — ещё `npm run verify`);
  - в консоли браузера нет ошибок;
  - вёрстка проверена на 375×667 и 430×932;
  - всё новое для игрока — с обучением (этап 7 плана: подсветка, рука-указатель, пауза до верного действия);
  - дописан этот CLAUDE.md;
  - галочка у подшага в разделе «Этапы разработки» `docs/PLAN.md`;
  - отдельный коммит по правилам из раздела «Коммиты».
- Если этап не помещается в одну сессию — останавливаемся после законченного подшага и пишем, с какого продолжить.

## Коммиты

- Сообщения коммитов — только на английском.
- Формат: `<type>: <short summary>`, где type — `feat` (новая возможность) или `fix` (исправление); служебное — `chore`. Примеры: `feat: add farm scene`, `fix: keep save on reload`.
- Заголовок короткий (до ~60 символов), в повелительном наклонении, без точки в конце.

## Команды

- `npm run dev` — локальный сервер (http://localhost:5173; `?lang=en|ru|qps` — язык, `qps` — псевдо-язык для проверки вёрстки).
- `npm test` — тесты Vitest (`tests/`).
- `npm run i18n-check` — переводы: все ключи во всех языках, подстановки совпадают, неиспользуемых ключей нет, в коде нет русского текста (комментарии можно). Есть в CI.
- `npm run build` — проверка типов и сборка в `dist/` (base `/harvest-loop/` в `vite.config.ts`). `npm run preview` — собранная версия на http://localhost:4173/harvest-loop/ (как на Pages).
- Приложения: `npm run build:app` — сборка с относительными путями (режим `app`, ключи из `.env.app`), `npm run cap:sync` — сборка и копирование в `android/` и `ios/`, `npm run cap:android` / `npm run cap:ios` — то же и открыть Android Studio / Xcode.
- `npm run icons` — иконка-заглушка и заставка из кода (`scripts/make-icons.ts` → `assets/*.png`), затем `capacitor-assets generate` нарезает их в `android/` и `ios/`.
- Деплой: пуш в `main` → GitHub Actions (`.github/workflows/deploy.yml`: `npm test` → `npm run i18n-check` → `npm run build`) → https://nikolay-inc.github.io/harvest-loop/. На pull request — те же проверки без деплоя.

## Фундамент (этап 1.1)

- Название — «Harvest Loop: Farm Puzzle» (`index.html`, в приложениях — «Harvest Loop»), bundle id `com.severgames.harvestloop` (`capacitor.config.ts`, `android/app/build.gradle`, `ios/App/App.xcodeproj`), версия — `package.json` (0.1.0), номер сборки — число коммитов (`src/version.ts`, `versionLabel`).
- Только портрет: Android — `android:screenOrientation="portrait"` у `MainActivity`; iOS — `UISupportedInterfaceOrientations` (и `~ipad`) только `Portrait`, `UIRequiresFullScreen` (иначе App Store требует все ориентации на iPad); веб — раскладка 1080×1920 по центру экрана.
- iOS-проект — Capacitor через SPM, CocoaPods не нужен. У CLI 7.6.10 ошибка: `cap add ios --packagemanager SPM` всё равно просит CocoaPods (флаг переводится в нижний регистр и не распознаётся), поэтому `ios/` развёрнут из `node_modules/@capacitor/cli/assets/ios-spm-template.tar.gz` и `npx cap sync ios`.
- Иконка и заставка — заглушки из кода: оранжевый трактор на траве над грядками (`scripts/make-icons.ts`, PNG без внешних библиотек). Favicon — `public/favicon.svg`.
- Языки — en (основной) и ru: `src/i18n/` перенесён из Tinker Stack (`t(key, params)`, `tk(dynamicKey)`, шаблоны `{name}` и `{n, plural, one {...} other {...}}`, числа `fmt`, псевдо-язык `qps`). Язык — `?lang=`, иначе язык системы (`systemLang`: ru для ru/be/kk, иначе en). Значки валют в строках — `{coin}`, `{harvest}`, `{star}`.
- Экранная основа из Tinker Stack: `src/ui/viewport.ts` (безопасная зона: `computeView`, `fitView`/`keepFitted`, `stretchLayout`, `edgeRows`, `refreshScaleOnRotate`), `src/ui/typo.ts` (размеры текста и отступов), `src/ui/domIsolation.ts` (HTML-окна не пропускают нажатия в игру). Тема — `src/ui/theme.ts` (цвета прототипа).
- Заглушки: `src/monetization/ads.ts` (`Ads`: ролик за награду, межуровневая; `?ads=fake` в разработке — ролик сразу награждает), `src/monetization/iap.ts` (`Store`, ID продуктов `com.severgames.harvestloop.{starter,noads,boosts_s,boosts_l,coins_s,coins_l}`, entitlement `no_ads`), `src/analytics/index.ts` (`track(name, params)` — пока в памяти и в консоль при разработке).
