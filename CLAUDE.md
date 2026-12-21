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

## Сцены и сохранение (этап 1.2)

- Сцены: `Preload` (название, полоса загрузки; `?level=N` — сразу уровень N) → `Farm` (главный экран, вид — этап 1Б.3 ниже) ⇄ `Level` (пока пример уровня без механики; круглая «назад», Escape и «Назад» на Android — на ферму). В `npm run dev` на уровне есть кнопка «DEV: win» — засчитать уровень на 3 звезды с наградой плана, чтобы проверять ферму и сохранение; в сборку она не попадает (`import.meta.env.DEV`).
- Элементы интерфейса — UI-кит `src/ui/kit.ts` (этап 1Б.2, ниже); в `src/ui/draw.ts` осталась заглушка `drawTractor`.
- Сохранение — `src/state/save.ts`: схема плана (`version, harvest, coins, level, stars, boosters{tow,shed,turn}, buildings[{id,type,x,y,lv,t0}], plots, inventory[{type,lv}], cozyClaimed, farmerXp, tractorsOwned, tractorSkin, quests, flags`) плюс `updatedAt` и `settings` (язык, звук — только устройства). `migrate` ведёт старое сохранение шагами `MIGRATIONS[v]` до `SAVE_VERSION`, затем `normalize` чинит каждое поле; мусор — новое сохранение. Сохранение, которое не мигрировать (нет шага), не затирается — игра идёт на чистом в памяти. Новое поле: поднять `SAVE_VERSION`, добавить шаг в `MIGRATIONS`, поле в `normalize` и тест.
- `SaveService`: `load`, `update(fn)` (ставит `updatedAt`), `replace` (не трогает `updatedAt` — для слияния), `subscribe`, `flush`. В браузере — localStorage (`harvest-loop.save`), в приложениях — Preferences (`src/state/preferencesBackend.ts`, запись с задержкой, при первом запуске переносит localStorage).
- Облако — Supabase, как в Tinker Stack: таблица `public.saves` с RLS и функция `delete_my_account` (`supabase/001_init.sql`, выполнить в SQL Editor нового проекта), ключи `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` в `.env.local` (веб) и `.env.app` (приложения), образец — `.env.example`. Без ключей вход показывает «появится, как подключим сервер», игра — только локально.
- Слияние — `src/state/merge.ts` (`mergeSaves`): основа — более новое по `updatedAt` целиком (валюты, бустеры, постройки — чтобы потраченное не «воскресало»), но заслуженное только растёт: `level`, `stars`, `farmerXp`, `cozyClaimed` — максимум, `tractorsOwned` и `flags` — объединение. Настройки в облако не уходят.
- Аккаунт и синхронизация — `src/cloud/` (перенесено из Tinker Stack): `account.ts` (вход, регистрация, сброс и смена пароля, выход — гостевое сохранение с нуля, удаление аккаунта), `sync.ts` (при входе облако → слияние → обратно; дальше изменения уходят одной записью после паузы), окна — `src/ui/AuthDialog.ts` (HTML-формы, стиль прототипа, классы `hl-auth*`).
- Жизненный цикл — `src/lifecycle.ts`: свернули — сохранение и облако дописываются, цикл спит (`APP_PAUSE`/`APP_RESUME`); «Назад» на Android — `src/backNav.ts` (окно → уровень на ферму → на ферме свернуть приложение).
- Тесты: `tests/save.test.ts`, `tests/merge.test.ts`, `tests/cloud.test.ts`.

## Картинки: конвейер (этап 1Б.1)

- Задание на длинный прогон — [docs/TASK.md](docs/TASK.md), отчёт по этапам и вопросы — `docs/STATUS.md`.
- Картинки делает пользователь в ChatGPT по [docs/ART.md](docs/ART.md) («Картинки для ChatGPT»): 17 листов — 2 ключевых кадра (выбранные — в `docs/art-ref/`) и 15 листов спрайтов и фонов. Таблица листов — `art-src/manifest.json` (файл, `kind`: `reference`/`single`/`sprites`, `grid`, `folder`, `names` по порядку на листе, `size` — наибольшая сторона в игре). `tests/art.test.ts` сверяет манифест с таблицей `docs/ART.md`: меняешь одно — меняй и другое.
- `npm run art` (`scripts/art.ts`, нарезка — чистые функции `scripts/art/slice.ts`, тест `tests/artSlice.test.ts`): листы из `art-src/` → `public/art/<папка>/<имя>.webp`. Фон: настоящая прозрачность — как есть; залит цветом или нарисована «шахматка» — убирается по цвету краёв с предупреждением. Объекты — связные области (части ближе 1,2 % листа склеиваются, соринки отбрасываются), порядок — по рядам сверху вниз и слева направо, масштаб один на лист. Слиплись соседи (объектов меньше, чем в таблице) — щель уменьшается до 1 px, а отколотые куски (дым, искры, цепь) присоединяются к ближайшему объекту, начиная с самых мелких. Число всё равно не совпало — лист не режется, разметка с номерами — `art-src/_debug/<лист>.png` (не в git). Текстуры `tex_*` с заметным швом на стыке (`seamScore` > 1,6) укладываются зеркально 2×2 (`mirrorTile`). Только некоторые листы: `npm run art -- crops tractors`; разметка для всех — `--debug`; другие папки — `--src`/`--out`. Режет через `sharp` (devDependency).
- Игра: плагин `scripts/artPlugin.ts` даёт `virtual:art-manifest` — список файлов `public/art/` (при `npm run dev` новые файлы подхватываются с перезагрузкой). `src/ui/art.ts` — по образцу Tinker Stack: ключ текстуры `art:<папка>/<имя>`, `hasArt(scene, name)`, `queueArt`/`checkLoaded`; `PreloadScene` грузит весь набор с полосой. Режим `?art=code` — вся графика кодом; картинка не загрузилась — дальше вся игра кодом и событие `art_fallback`. Имена листов — `src/ui/artSheets.ts` (`ART_SHEETS`, `EXPECTED_ART`), имена для кода — `ART`, `CROPS`, `UI_PARTS`, `ICONS` в `art.ts`. Картинки, которых на листах нет, — `UI_TODO`, `ICONS_TODO` и строка в [docs/ART-TODO.md](docs/ART-TODO.md) (имя, лист, размер, описание для ChatGPT; тест `tests/art.test.ts` сверяет): пока они рисуются кодом. Правило: всё новое — на UI-ките и `art.ts`; нет картинки — графика кодом и строка в ART-TODO.
- `?art=preview` — экран `ArtPreviewScene`: все листы по порядку на шахматке с настоящим размером, недостающее — красной рамкой, лишние файлы `public/art/` — отдельно. Подписи — имена файлов (инструмент, без i18n).

## UI-кит (этап 1Б.2)

- `src/ui/kit.ts`: `addButton` (`green` — главное действие, `orange`, `cream`; растёт под подпись), `addRoundButton` (деревянная со значком), `addCloseButton`, `addPanel` (`wood`/`cream`), `addPlaque`, `addCounter` (плашка со значком и числом; x — левый край), `addRibbon`, `addProgressBar`, `addStar`, `addIcon`, `addGrass`, `labelStyle` (светлая подпись Nunito 900 с тёмной обводкой и тенью). x и y — центр элемента.
- Есть картинка (`hasArt`) — рисуется ей: кнопки, плашка, лента и полоса — 3-slice по ширине (высота масштабом), панель и окно — 9-slice, значки — `icons/<имя>`, трава — плитка `tiles/tex_grass`. Нет картинки или `?art=code` — графикой кодом в духе брифа: контур #4A2E1B (`OUTLINE`), нижняя кромка, блик. Значки кодом — `src/ui/icons.ts` (`drawIcon` по всем 20 именам `ICONS`; новое имя без графики кодом не соберётся).
- Ещё в ките: `addRoundButton(..., r, 'wood' | 'green')` с `setEnabled` (зелёной круглой на листе нет — деревянная картинка с зелёным лицом кодом), `addBadge` (кружок с числом или «+»), `addNote` (кремовая подпись), `addToast` (она же, исчезает), `rng` (одинаковая случайность), `drawTuft`/`drawFlower`. `addGrass` кодом — солнечная поляна с пятнами, пучками и цветами.
- Нажатие любой кнопки кита — сжатие до 0,94 и упругий возврат, звук `sfx('tap')` (`src/audio/sfx.ts` — заглушка с именами звуков до этапа звука). `addButton(...).setEnabled(false)` — серая и не нажимается. `addWindow(scene, {w, h, title, onClose})` — затемнение (тап — закрыть), кремовое окно 9-slice, лента, крестик, появление с отскоком; содержимое — в `win.content`, закрыть — `win.close()`. `addCounter(...).setValue(n, true)` — число накручивается, значок подпрыгивает; `iconPoint()` — куда лететь монетам.
- Сочность — `src/ui/juice.ts`: `pop`, `bounce`, `shake`, `pulse`, `flyTo` (по дуге `arcPoint`), `countTo`. Частицы — `src/ui/particles.ts`: `dust`, `splash(color)`, `sparkles`, `confetti` (текстуры частиц рисуются кодом один раз). Всё выключается настройкой `settings.reduceMotion` или системной `prefers-reduced-motion` (`src/ui/motion.ts`, `motionOn`): тогда сразу конечное состояние. Тест — `tests/juice.test.ts`.
- `?art=preview` сверху показывает весь кит, кнопка «Show code / Show art» переключает картинки и код на лету (`setCodeArt`); кнопки Window / Coins / Juice показывают окно, полёт монет в счётчик, тряску, пыль, брызги, звёздочки, конфетти и тост.

## Экраны по ключевым кадрам (этап 1Б.3)

- Кадры — `docs/art-ref/`: `key_level.png` (раскладка уровня), `key_level_vehicles.png` (только проработка техники, раскладка оттуда не берётся), `key_farm.png` и `key_farm_edit.png` (ферма и режим стройки). Палитра `src/ui/theme.ts` — по ним.
- Интерфейс значками вместо слов. Лист значков `icons.png` — 20 штук (добавлены `build`, `store`, `undo`, `check`), на листе `ui.png` — ещё `btn_round_green`; таблица `docs/ART.md` и манифест обновлены.
- Уровень (`LevelScene`): шапка — круглая «назад», плашка «Уровень N» (растёт под подпись), собранный урожай; ниже поле в деревянной рамке, кольцевая дорога, навес, гравийный двор, бустеры «Буксир» и «Навес +2» с кружком запаса. Раскладка — чистая функция `src/ui/levelLayout.ts` (`levelLayout`: один масштаб на все блоки, тест `tests/levelLayout.test.ts`). Рисовалка — `src/ui/levelArt.ts`: `drawCrop` (6 культур), `drawBed`, `addField`, `addRoad`, `addShed`, `addYard`, `drawTractor`/`drawTrailer`/`addTrain` (сверху, нос вверх, поворот контейнера по `dir`); есть картинки листов — рисует ими. Типы поездов без Phaser — `src/level/trains.ts` (`TrainView`, `BACK`, `trainCells`). Пока механики нет, на экране пример `src/data/levelDemo.ts` (поле 7×7 кольцами, двор 6×5, тест `tests/levelDemo.test.ts`) и подсказка «Тракторы уже в пути!»; этап 2 подставит настоящий уровень в ту же раскладку.
- Ферма (`FarmScene`): район 3×4 участка по 3×3 клетки 132 px (портрет, как в прототипе), открытая земля по центру между шапкой и низом, вокруг — лес закрытых участков. Стартовая ферма — `src/data/farmStart.ts` (участки 3, 4, 6, 7; дом, амбар, 2 яблони, клумба; `openPlots`, `cozyOf`, `openCenter`; тест `tests/farmStart.test.ts`) — пока в сохранении нет построек, этап 5.1 положит её в сохранение. Рисовалка — `src/ui/farmArt.ts` (дом с дымом из трубы, амбар, яблоня, клумба, дерево леса, табличка, дорожка, пёс `addDog` с машущей лапой). Глубина мира = y на экране, интерфейс — слой `HUD` над ним.
- Шапка фермы: урожай, монеты, уют. Кнопки: слева магазин и гараж, справа задания, стройка (молоток) и настройки (шестерёнка — пока окно аккаунта). Магазин, гараж, задания и инструменты стройки пока показывают «Скоро появится» (`soon`). Внизу пёс и зелёная кнопка «Уровень N».
- Режим стройки: молоток или Escape/«Назад» (через `pushBack`) — вход и выход; пёс уезжает вниз, сетка клеток и границы участков проступают заметнее, чем на кадре, внизу «повернуть / на склад / отменить» (тусклые без выбора) и зелёная «готово». Тап по постройке — зелёные клетки под ней, белая рамка, постройка приподнимается. Перестановка — этап 5.1.
