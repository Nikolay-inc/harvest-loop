# Картинки для ChatGPT

Все картинки для редизайна — 23 листа: 2 ключевых кадра для выбора стиля и 21 лист спрайтов и фонов. Их генерируем в одном чате ChatGPT, кладём в `art-src/` репозитория, а `npm run art` (этап 1Б) режет листы, убирает фон и раскладывает WebP по папкам `public/art/`. Эта таблица — источник для `art-src/manifest.json`: имена объектов и их порядок на листе должны совпадать.

## Как работать

1. Открой новый чат в ChatGPT и первым сообщением вставь «Бриф стиля» ниже. Все листы делай в этом же чате, чтобы стиль не плыл.
2. Сгенерируй ключевые кадры 1 и 2, при необходимости по 2–3 варианта. Выбери один стиль и пришли кадры мне: проверю, что композиция ложится на раскладку игры.
3. Дальше по одному листу, начиная каждый промпт со слов «Same style as the chosen key art». Если ChatGPT нарисовал не то число объектов, объекты слиплись или фон не прозрачный — попроси переделать, а не исправляй руками.
4. Скачай PNG и сохрани в `art-src/` под именем из колонки «Файл». Когда соберётся пачка, скажи Claude Code: «новые листы в art-src, запусти npm run art и подключи».
5. Проверка: `?art=preview` показывает всё нарезанное; если объектов на листе не столько, сколько в таблице, скрипт покажет разметку в `art-src/_debug/`.

**Правила для всех листов:** настоящий прозрачный фон (PNG с альфа-каналом, а не нарисованная «шахматка»), между объектами много пустого места, один масштаб и один ракурс внутри листа, никакого текста и цифр. Цифры, подписи и счётчики игра рисует сама.

## Бриф стиля

Вставить первым сообщением в чат ChatGPT:

```text
You are the lead artist for a mobile puzzle game "Hay Wagon: Tractor Farm" (portrait 9:16). Use one consistent style for every image in this chat: bright, cozy, hand-painted 2D cartoon game art with the polish of top-grossing casual farm games. Chunky rounded shapes, soft cel shading with gentle gradients, thin warm dark-brown outlines (#4A2E1B), warm late-afternoon light from the top-left, small soft contact shadows, saturated but not neon colors, silhouettes that stay readable at small sizes.
Crop colors are fixed and also used for the vehicles that collect them: carrot orange #FF8A1F, cabbage green #45B844, wheat yellow #F0BF25, tomato red #E8423F, eggplant purple #8A4FD0, blueberry blue #3B78E0.
Never draw text, letters, numbers, logos, watermarks or UI labels.
When I ask for a sprite sheet: a real transparent background (PNG with alpha), every object fully separate with generous empty space around it, all objects at the same scale and viewing angle, arranged in a clean grid in exactly the order I list.
The game must look like a polished top-grossing mobile hit, never like an app or a website: glossy candy-like buttons with bevels, highlights and drop shadows; wooden and cream plaques with real material texture (wood grain, stitching, nails); icons instead of words; chunky toy-like shapes with volume. The world is always one continuous painted scene with depth, soft shadows, little details and atmosphere — never flat tiles, cards, boxes or plain colored squares.
Reply only with the image.
```

## Листы

| № | Файл | Формат в ChatGPT | Тип | Папка | Объекты по порядку (слева направо, сверху вниз) | Размер в игре, px |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | key\_level.png | 1024×1536 | reference | — | Ключевой кадр уровня | — |
| 2 | key\_farm.png | 1024×1536 | reference | — | Ключевой кадр фермы | — |
| 3 | bg\_level.png | 1024×1536 | single | ui | bg\_level | 1536 |
| 4 | crops.png | 1024×1024 | sprites 3×3 | crops | carrot, cabbage, wheat, tomato, eggplant, blueberry, weed, pumpkin, haystack | 160 |
| 5 | beds.png | 1024×1024 | sprites 2×2 | tiles | bed\_a, bed\_b, bed\_dark\_a, bed\_dark\_b | 160 |
| 6 | tex\_grass.png | 1024×1024 | single | tiles | tex\_grass | 512 |
| 7 | tex\_road.png | 1024×1024 | single | tiles | tex\_road | 512 |
| 8 | tex\_gravel.png | 1024×1024 | single | tiles | tex\_gravel | 512 |
| 9 | tractors.png | 1536×1024 | sprites 3×2 | trains | tractor\_carrot, tractor\_cabbage, tractor\_wheat, tractor\_tomato, tractor\_eggplant, tractor\_blueberry | 220 |
| 10 | trailers.png | 1536×1024 | sprites 3×2 | trains | trailer\_carrot, trailer\_cabbage, trailer\_wheat, trailer\_tomato, trailer\_eggplant, trailer\_blueberry | 200 |
| 11 | piles.png | 1536×1024 | sprites 6×3 | trains | pile\_carrot\_1 … pile\_blueberry\_1 (ряд 1), то же \_2 (ряд 2), то же \_3 (ряд 3) | 160 |
| 12 | yard.png | 1536×1024 | sprites 3×3 | yard | shed\_roof, shed\_post, fence, barrier, key, tarp, combine, turn\_arrow, entry\_arrow | 320 |
| 13 | ui.png | 1536×1024 | sprites 4×4 | ui | btn\_green, btn\_orange, btn\_cream, btn\_round, btn\_close, panel\_wood, window\_cream, ribbon, plaque, bar\_empty, bar\_fill, star\_on, star\_off | 400 |
| 14 | icons.png | 1024×1024 | sprites 4×4 | icons | coin, harvest, heart, star, chest, chest\_open, tow, shed\_plus, turn, moves, lock, gear, shop, garage, quests, back | 128 |
| 15 | dog.png | 1536×1024 | sprites 3×2 | dog | wave, point, happy, sad, think, sleep | 360 |
| 16 | farm\_start.png | 1536×1024 | sprites 3×2 | buildings | house\_1, barn\_1, coop\_1, mill\_1, tree\_apple, flowerbed | 384 |
| 17 | farm\_land.png | 1536×1024 | sprites 3×2 | map | forest\_plot, sign\_wood, bush, rock, fence\_h, fence\_v | 400 |
| 18 | farm\_village.png | 2512×1680 | sprites 3×3 | buildings | cottage\_1, garage\_1, smithy\_1, bakery\_1, dairy\_1, market\_1, workshop\_1, cheese\_1, townhall\_1 | 448 |
| 19 | farm\_animals.png | 2512×1680 | sprites 4×2 | buildings | cowshed\_1, sheepfold\_1, pigsty\_1, apiary\_1, weaving\_1, stall\_1, orders\_1, truck | 448 |
| 20 | animals.png | 2512×1680 | sprites 4×2 | animals | hen, cow, sheep, pig, hen\_eat, cow\_eat, sheep\_eat, pig\_eat | 220 |
| 21 | goods.png | 2048×2048 | sprites 4×4 | goods | egg, milk, wool, bread, honey, truffle, flour, pie, cake, milk\_bottle, butter, cheese, sweater, crate, barn\_full, order\_note | 128 |
| 22 | bridge.png | 1536×2736 | sprites 1×1 | map | bridge | 420 |
| 23 | tex\_water.png | 2048×2048 | single | tiles | tex\_water | 512 |
| 24 | decor\_farm\_1.png | 1536×1024 | sprites 3×2 | decor | scarecrow, lamp, well, bench, hay, beehive | 320 |
| 25 | decor\_farm\_2.png | 1536×1024 | sprites 3×2 | decor | mailbox, woodpile, cart, swing, pond, fountain | 320 |
| 26 | decor\_village\_1.png | 1536×1024 | sprites 3×2 | decor | birch, rooster, arch, pumpkins, cafe, pots | 320 |
| 27 | decor\_village\_2.png | 1536×1024 | sprites 3×2 | decor | vane, birdhouse, picnic, lanterns, gazebo, stage | 320 |
| 28 | decor\_town\_1.png | 1536×1024 | sprites 3×2 | decor | clock, bust, citylamp, citybench, topiary, kiosk | 320 |
| 29 | decor\_town\_2.png | 1536×1024 | sprites 3×2 | decor | column, rosearch, parasol, planter, bigfountain, balloon | 320 |
| 30 | pass\_banner.png | 1248×832 | single | pass | pass\_banner | 1100 |
| 31 | pass\_bg.png | 1248×832 | single | pass | pass\_bg | 1248 |
| 32 | pass\_icon.png | 1248×832 | sprites 1×1 | icons | pass\_icon | 200 |
| 33 | pass\_premium.png | 1248×832 | sprites 1×1 | icons | pass\_premium | 200 |
| 34 | pass\_point.png | 1248×832 | sprites 1×1 | icons | pass\_point | 200 |
| 35 | gem.png | 1248×832 | sprites 1×1 | icons | gem | 200 |
| 36 | gems\_s.png | 1248×832 | sprites 1×1 | icons | gems\_s | 300 |
| 37 | gems\_m.png | 1248×832 | sprites 1×1 | icons | gems\_m | 300 |
| 38 | gems\_l.png | 1248×832 | sprites 1×1 | icons | gems\_l | 300 |
| 39 | chest\_gold.png | 1248×832 | sprites 1×1 | icons | chest\_gold | 400 |
| 40 | chest\_gold\_open.png | 1248×832 | sprites 1×1 | icons | chest\_gold\_open | 400 |
| 41 | deco\_carousel.png | 1248×832 | sprites 1×1 | decor | carousel | 384 |
| 42 | deco\_scarecrow\_gold.png | 1248×832 | sprites 1×1 | decor | scarecrow\_gold | 384 |
| 43 | deco\_fair\_arch.png | 1248×832 | sprites 1×1 | decor | fair\_arch | 384 |
| 44 | icons\_extra.png | 2560×512 | sprites 5×1 | icons | build, check, crate, level, store | 160 |
| 45 | icons\_tools.png | 1248×832 | sprites 4×3 | icons | tool\_sickle, seed\_bag, calendar, gift, video, noads, noroad, undo, restart, cozy, xp | 192 |
| 46 | hand.png | 300×280 | sprites 1×1 | ui | hand | 200 |
| 47 | offer\_bg.png | 1248×832 | single | offer | offer\_bg | 1248 |
| 48 | offer\_header.png | 1248×832 | sprites 1×1 | offer | offer\_header | 820 |
| 49 | offer\_s.png | 1248×832 | sprites 1×1 | icons | offer\_s | 460 |
| 50 | offer\_m.png | 1248×832 | sprites 1×1 | icons | offer\_m | 460 |
| 51 | offer\_l.png | 1248×832 | sprites 1×1 | icons | offer\_l | 460 |
| 52 | offer\_timer.png | 1248×832 | sprites 1×1 | icons | offer\_timer | 180 |
| 53 | offer\_badge.png | 1248×832 | sprites 1×1 | offer | offer\_badge | 260 |
| 54 | farm\_new\_1.png | 1248×832 | sprites 3×3 | buildings | snackbar\_1, duckpond\_1, oilmill\_1, goatshed\_1, jamhouse\_1, rabbitry\_1, juicebar\_1, icecream\_1, fishpond\_1 | 384 |
| 55 | farm\_new\_2.png | 1248×832 | sprites 3×2 | buildings | tailor\_1, restaurant\_1, florist\_1, school\_1, observatory\_1, ferris\_1 | 416 |
| 56 | crops\_new.png | 1248×832 | sprites 3×3 | crops | corn, sunflower, potato, strawberry, grape, pepper, rose, lavender | 160 |
| 57 | goods\_new\_1.png | 1248×832 | sprites 3×3 | goods | feather, goat\_milk, fluff, fish, popcorn, chips, oil, jam, carrot\_juice | 128 |
| 58 | goods\_new\_2.png | 1248×832 | sprites 3×3 | goods | grape\_juice, icecream, pillow, hat, pizza, pumpkin\_soup, fish\_dish, bouquet, perfume | 128 |
| 59 | animals\_new.png | 1248×832 | sprites 3×2 | animals | duck, goat, rabbit, duck\_eat, goat\_eat, rabbit\_eat | 220 |
| 60 | build\_site.png | 1248×420 | sprites 2×1 | buildings | site\_1, site\_2 | 448 |
| 61 | icons\_build.png | 1248×412 | sprites 2×1 | icons | levels, helmet | 192 |
| 62 | farm\_long\_1.png | 1248×832 | sprites 3×2 | buildings | orchard\_1, teahouse\_1, alpacas\_1, candleshop\_1, chocolatery\_1, toyshop\_1 | 416 |
| 63 | farm\_long\_2.png | 1248×832 | sprites 2×2 | buildings | ostriches\_1, museum\_1, theatre\_1, balloons\_1 | 416 |
| 64 | crops\_long.png | 1248×832 | sprites 3×3 | crops | cucumber, tea, cotton, cocoa, watermelon, coffee, pineapple | 160 |
| 65 | goods\_long\_1.png | 1248×832 | sprites 3×3 | goods | apple, alpaca\_wool, big\_egg, apple\_pie, pickles, tea\_cup, honey\_tea, scarf, tshirt | 128 |
| 66 | goods\_long\_2.png | 1248×832 | sprites 3×3 | goods | candle, soap, chocolate, omelette, smoothie, teddy, coffee\_cup, sorbet | 128 |
| 67 | animals\_long.png | 1248×832 | sprites 2×2 | animals | alpaca, ostrich, alpaca\_eat, ostrich\_eat | 220 |
| 68 | decor\_long.png | 1248×832 | sprites 3×3 | decor | birdbath, flowerbike, sundial, hammock, telescope, gramophone, dovecote, treehouse, goldhen | 320 |
| 69 | wild\_log.png | 1248×832 | sprites 1×1 | map | log | 224 |
| 70 | wild\_stump.png | 1248×832 | sprites 1×1 | map | stump | 192 |
| 71 | wild\_mushrooms.png | 1248×832 | sprites 1×1 | map | mushrooms | 160 |
| 72 | wild\_grass\_tall.png | 1248×832 | sprites 1×1 | map | grass\_tall | 176 |
| 73 | wild\_tree\_oak.png | 1248×832 | sprites 1×1 | map | tree\_oak | 320 |
| 74 | wild\_tree\_pine.png | 1248×832 | sprites 1×1 | map | tree\_pine | 320 |
| 75 | wild\_tree\_birch.png | 1248×832 | sprites 1×1 | map | tree\_birch | 320 |
| 76 | crops/grass.png | 1248×832 | sprites 1×1 | crops | grass | 160 |
| 77 | crops/oats.png | 1248×832 | sprites 1×1 | crops | oats | 160 |
| 78 | goods/veg\_stew.png | 1248×832 | sprites 1×1 | goods | veg\_stew | 128 |
| 79 | buildings/truck\_right.png | 1248×1057 | sprites 1×1 | buildings | truck\_right | 400 |
| 80 | buildings/truck\_down.png | 1248×832 | sprites 1×1 | buildings | truck\_down | 320 |
| 81 | buildings/truck\_up.png | 1248×832 | sprites 1×1 | buildings | truck\_up | 320 |
| 82 | dog/dog\_run.png | 1248×832 | sprites 4×1 | dog | run\_1, run\_2, run\_3, run\_4 | 220 |

Листы 18–23 — второе задание, на белом фоне: нарезка убирает его сама (`shadow` и `holes` в манифесте — мягкие тени и просветы). Имена построек и предметов листа 19 (`cowshed_1` … `truck`) выбраны при нарезке. Товары листа 21 — в настоящем порядке картинки. `pig_eat` совпадает с `pig`, а `hen_eat` — почти с `hen`: еду показывает покачивание в коде (`HERDS` в `src/ui/farmWorld.ts`). Животные гуляют по 1–2 у своей постройки в пределах клетки. Культуры в амбаре и заказах — значки из `crops`. Грузовик нарисован вправо, влево — зеркально. Главная дорога — из `tex_road`; `tex_plaza` больше не нужна. `order_note` пока не используется.

Порядок для листа 11 полностью: ряд 1 — pile\_carrot\_1, pile\_cabbage\_1, pile\_wheat\_1, pile\_tomato\_1, pile\_eggplant\_1, pile\_blueberry\_1; ряд 2 — то же с \_2; ряд 3 — то же с \_3. Цифра — сколько из 3 мест в прицепе заполнено.

Листы 24–29 — декор магазина, тоже на белом фоне, по шесть предметов. В манифесте у них есть ещё `hole` (мелкие просветы — между рейками лавки), `ground` и `grounds` (тень бывает только у земли, иначе за неё сошли бы белые цветы и мрамор) и `solid` (белое внутри — краска: плафоны, циферблат, кованая арка).

Листы 30–43 — клевер и пропуск «Ярмарка», по одному предмету на белом листе (Bing прозрачный фон не умеет). Белое вокруг предмета убирает `glow` в манифесте: `keep` — сияние и искры пересчитываются в полупрозрачность, `drop` — убираются совсем (мелкие значки). `pass_banner` и `pass_bg` — картинки целиком.

Листы 79–81 — грузовик по направлениям (влево — отражение `truck_right`). Исходники подправлены до нарезки: `truck_right` был нарисован чуть под углом, он сдвинут по вертикали на 0,18 от ширины, чтобы колёса стояли на одной линии; на `truck_down` с капота убрана надпись. Лист 82 — кадры бега: `frames` в манифесте убирает линии земли и ставит кадры на одну линию лап.

Чего ещё нет — в `docs/ART-TODO.md`.

## Промпты по листам

Копируй по одному. Ключевые кадры — первыми; остальные начинаются с «Same style as the chosen key art», чтобы ChatGPT держался выбранного стиля.

**1 · key\_level.png** (портрет 2:3)

```text
Key art: a portrait (2:3) screenshot mockup of the game's level screen, seen strictly from above. From top to bottom: (1) a thin top bar — a round wooden back button on the left, an empty wooden plaque in the center, a small harvest counter plaque on the right; (2) a square crop field of 7×7 separate tilled soil beds planted in concentric rings: outer ring carrots, next ring cabbages, center wheat; (3) a light-brown dirt ring road around the field, with two short tractor trains driving on it (an orange tractor pulling two orange open trailers half-filled with carrots, a green tractor pulling one green trailer); (4) below the field, a long wooden shed canopy with 7 empty parking slots; (5) a gravel machine yard 6 cells wide and 5 rows tall, densely packed with tractor trains standing in straight lines — each is a small tractor seen from above pulling 1–3 open trailers of the same color, facing up, left, right or down; colors orange, green and yellow; (6) a bottom bar with two round wooden booster buttons. A sunny grass meadow with small flowers fills the remaining space. Plaques and buttons are empty — no text or digits.
```

**2 · key\_farm.png** (портрет 2:3)

```text
Key art: a portrait (2:3) screenshot mockup of the game's home screen — a small cozy farmstead seen from above at a 3/4 angle on one continuous lush grass meadow. There is NO visible grid, no tiles, no plot borders and no cards: buildings, garden beds, paths and decor stand freely on the grass like in a real farm game. Four small garden beds with growing carrots and cabbages next to the house. In the center: a farmer's house with a red roof and chimney smoke, a red barn, a chicken coop, two apple trees, a flower bed, dirt paths. Around the farmstead the land is covered by dense forest (locked plots) with one small wooden sign. Top bar: three resource plaques with icons (a wheat bundle, a gold coin, a pink heart) and no numbers. Bottom: a big glossy green rounded play button (no text) and, next to it, a friendly cartoon dog in blue farmer overalls and a straw hat, waving. Small round wooden buttons on the sides (a shop basket, a tractor garage, a paper scroll of quests, a hammer for build mode). Warm evening light, soft cloud shadows over the grass. No text anywhere.
```

**2б · key\_farm\_edit.png** (портрет 2:3, отправлять сразу после удачного кадра фермы)

```text
Same farm scene, same style and camera, now in build mode: a thin semi-transparent grid of square tiles is visible over all unlocked land (not over the forest). The player is dragging one building with a finger — it floats slightly above the ground with a soft shadow, and the tiles under it glow green; one neighbouring occupied tile glows red. A bottom bar with glossy round buttons: rotate, store to inventory, undo, and a big green checkmark "done" button. Everything else stays exactly as in the previous image. No text.
```

**3 · bg\_level.png** (портрет 2:3)

```text
Same style as the chosen key art. A portrait (2:3) background for the level screen, seen from above: a sunny grass meadow with soft texture, small flowers, tiny pebbles and a few bushes only along the left and right edges and at the very top and bottom. The large central area (about 80% of the width, from 8% to 92% of the height) is plain even grass with no objects, so game elements can sit on top. No text.
```

**4 · crops.png** (квадрат)

```text
Same style as the chosen key art. Sprite sheet, transparent background, 3×3 grid, 9 separate objects seen from directly above, each a single ripe plant ready to harvest, sized to fill a square garden bed, no soil drawn under them: 1) carrot (orange root top with green leaves), 2) cabbage head, 3) bunch of ripe wheat ears, 4) tomato bush with red tomatoes, 5) eggplant plant with purple fruit, 6) blueberry bush with blue berries, 7) a scruffy green weed, 8) a big orange pumpkin (twice as large as the others), 9) a small round golden haystack.
```

**5 · beds.png** (квадрат)

```text
Same style as the chosen key art. Sprite sheet, transparent background, 2×2 grid of 4 square garden beds seen strictly from above, each a separate rounded square of tilled soil with furrows and a slightly raised edge: 1) medium brown bed; 2) the same bed with different furrow details; 3) a slightly darker bed; 4) the darker bed with different details. All four exactly the same size.
```

**6 · tex\_grass.png** (квадрат)

```text
Same style as the chosen key art. A seamless tileable texture seen strictly from above: short lush cartoon grass with subtle color variation and a few tiny flowers. It must tile perfectly on all four edges; no vignette, no shadows, no objects.
```

**7 · tex\_road.png** (квадрат)

```text
Same style as the chosen key art. A seamless tileable texture seen strictly from above: a light-brown packed dirt road with small pebbles and faint wheel tracks running horizontally. It must tile perfectly on all four edges; no vignette, no objects.
```

**8 · tex\_gravel.png** (квадрат)

```text
Same style as the chosen key art. A seamless tileable texture seen strictly from above: light beige gravel for a farm machine yard, small rounded stones, subtle variation. It must tile perfectly on all four edges; no vignette, no objects.
```

**9 · tractors.png** (альбом 3:2)

```text
Same style as the chosen key art. Sprite sheet, transparent background, 3×2 grid of 6 small farm tractors seen strictly from above, all facing up (front at the top), identical model, only the body color differs: 1) orange #FF8A1F, 2) green #45B844, 3) yellow #F0BF25, 4) red #E8423F, 5) purple #8A4FD0, 6) blue #3B78E0. Big black rear wheels, small front wheels, a cabin with a light-blue roof window, a small white round emblem on the hood with the matching crop (carrot, cabbage, wheat, tomato, eggplant, blueberry), a towing hitch at the back. Each tractor fits inside a square.
```

**10 · trailers.png** (альбом 3:2)

```text
Same style as the chosen key art. Sprite sheet, transparent background, 3×2 grid of 6 empty open farm trailers seen strictly from above, all vertical with the tow bar at the top, identical model: an open box with 3 visible compartments and a wooden floor, painted sides: 1) orange #FF8A1F, 2) green #45B844, 3) yellow #F0BF25, 4) red #E8423F, 5) purple #8A4FD0, 6) blue #3B78E0. Two wheels on the sides. Each trailer fits inside a square and matches the size of the tractors.
```

**11 · piles.png** (альбом 3:2)

```text
Same style as the chosen key art. Sprite sheet, transparent background, 6 columns × 3 rows, 18 separate harvest piles seen from above, each shaped to sit inside the open box of the trailers (a vertical rectangle; do not draw the trailer). Columns in order: carrots, cabbages, wheat, tomatoes, eggplants, blueberries. Row 1: one-third full (a small pile in the top compartment only). Row 2: two-thirds full. Row 3: completely full, heaped.
```

**12 · yard.png** (альбом 3:2)

```text
Same style as the chosen key art. Sprite sheet, transparent background, 3×3 grid, all objects seen from above: 1) a long horizontal wooden shed canopy roof with red-brown planks (about 5:1); 2) a single wooden canopy post; 3) a short horizontal wooden fence segment; 4) a red-and-white striped road barrier, closed, horizontal; 5) a big golden key; 6) a green canvas tarp covering a vehicle, square; 7) a small green combine harvester facing up; 8) a white curved road-marking arrow turning 90° to the right; 9) a white straight road-marking arrow pointing up.
```

**13 · ui.png** (альбом 3:2)

```text
Same style as the chosen key art. Sprite sheet, transparent background, 4 columns, 13 separate mobile-game UI elements, no text on any of them: 1) wide glossy green rounded button (about 3:1); 2) the same button in orange; 3) the same button in cream; 4) round wooden icon button with an empty center; 5) small round red close button with a white cross; 6) square wooden panel with a thick carved frame and a plain flat center (for 9-slice); 7) square cream paper window with a soft brown border and a plain flat center (for 9-slice); 8) an empty red ribbon banner for a window title; 9) an empty horizontal wooden plaque for counters (about 3:1); 10) an empty progress bar track (long, rounded, dark); 11) a progress bar fill (long, rounded, glossy green); 12) a shiny gold star; 13) the same star, empty and grey.
```

**14 · icons.png** (квадрат)

```text
Same style as the chosen key art. Sprite sheet, transparent background, 4×4 grid of 16 game icons, each a bold simple object readable at 48 px: 1) gold coin; 2) bundle of wheat; 3) pink heart; 4) gold star; 5) closed wooden treasure chest; 6) open chest with a glow; 7) tow hook with a chain; 8) small wooden roof with a green plus sign; 9) curved rotating arrow; 10) steering wheel; 11) padlock; 12) gear; 13) wicker shopping basket; 14) small red tractor, front view; 15) paper scroll with a ribbon; 16) arrow pointing left.
```

**15 · dog.png** (альбом 3:2)

```text
Same style as the chosen key art. Sprite sheet, transparent background, 3×2 grid: the game's mascot — a friendly cartoon farm dog (golden-brown fur, floppy ears, blue overalls, red neckerchief, straw hat), waist-up, the same character in 6 poses: 1) waving hello; 2) pointing to the right with a paw; 3) jumping happily, paws up; 4) sad, ears down; 5) thinking, paw on chin; 6) asleep, eyes closed.
```

**16 · farm\_start.png** (альбом 3:2)

```text
Same style as the chosen farm key art. Sprite sheet, transparent background, 3×2 grid of buildings seen from above at a 3/4 angle, each on a small patch of ground with a soft shadow, all at the same scale (a house is twice as wide as a tree): 1) cozy farmer's house with a red roof and chimney; 2) red barn with white trim; 3) small wooden chicken coop with two white hens; 4) windmill with a stone tower and wooden sails; 5) apple tree with red apples; 6) small flower bed with mixed flowers.
```

**17 · farm\_land.png** (альбом 3:2)

```text
Same style as the chosen farm key art, 3/4 view from above. Sprite sheet, transparent background, 3×2 grid: 1) a dense square cluster of forest trees that fully covers a square land plot (shows locked land); 2) a small wooden sign on a post, no text; 3) a round green bush; 4) a grey rock; 5) a horizontal wooden fence segment; 6) a vertical wooden fence segment.
```
