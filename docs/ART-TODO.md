# Картинки, которых ещё нет

Игра уже их использует: пока объект рисуется кодом (или собирается из соседних картинок). Когда картинка будет готова — дописать имя в лист `docs/ART.md` и `art-src/manifest.json` (или сделать новый лист), убрать строку отсюда и из списка `*_TODO` в `src/ui/art.ts`.

Описание — для ChatGPT, в стиле листа, к которому объект относится («Same style as …»).

| Имя | Лист | Размер в игре | Описание для ChatGPT |
| --- | --- | --- | --- |
| `ui/btn_round_green` | ui.png | 400 | the same round icon button as the wooden one, but with a glossy bright green face (#6FD13A) inside the same wooden rim, empty center, no icon |
| `ui/hand` | ui.png | 200 | tutorial pointer: a chunky cartoon white glove hand pointing with the index finger up-left (finger tip at the top-left corner of the image), thick dark brown outline, soft shading |
| `icons/build` | icons.png | 128 | wooden mallet / hammer with a chunky wooden handle and a steel head, tilted 45° |
| `icons/store` | icons.png | 128 | small closed wooden storage crate with metal corners |
| `icons/undo` | icons.png | 128 | thick curved yellow arrow pointing back (counter-clockwise), like an undo symbol |
| `icons/check` | icons.png | 128 | bold white check mark with a dark brown outline |
| `icons/video` | icons.png | 128 | chunky blue rounded video screen with a big white play triangle |
| `icons/noads` | icons.png | 128 | the same blue video screen crossed out by a thick glossy red diagonal bar |
| `icons/calendar` | icons.png | 128 | cream calendar page with a red top and a big golden star |
| `icons/crate` | icons.png | 128 | wooden crate full of colorful vegetables |
| `icons/gift` | icons.png | 128 | red gift box with a yellow ribbon and a big yellow bow |

## Новые листы для фермы (этап 5)

Девять построек и декор трёх этапов. Генерировать в том же чате, где делали `farm_start.png`, — тогда стиль совпадёт. Готовые файлы — в `art-src/` под именами из заголовков; порядок объектов на листе — ровно как в промпте (слева направо, сверху вниз). Нарезку и подключение делает Claude. Порядок важности: `farm_village.png` → `decor_farm.png` → `decor_village.png` → `decor_town.png` → `tex_water.png`, `bridge.png`, `tex_plaza.png`.

**farm_village.png** · 1024×1024 · постройки (`buildings/`): `cottage_1`, `garage_1`, `smithy_1`, `bakery_1`, `dairy_1`, `market_1`, `workshop_1`, `cheese_1`, `townhall_1`

```text
Same style as the farm buildings you drew (red-roof house, red barn, coop, mill): same 3/4 top-down view, same thick dark brown outline #4A2E1B, same soft shading and warm light from the top left. Sprite sheet, transparent background, 3×3 grid of 9 separate farm village buildings, generous empty space between them, no ground, no text, each building fits inside a square: 1) small cozy cottage with a blue roof and white walls, 2) tractor garage with a wide striped roll-up door and grey-blue roof, 3) stone smithy with a glowing forge opening, chimney and an anvil in front, 4) bakery with an orange roof, brick chimney and a pretzel sign, 5) wide dairy farm with white and mint walls, a silo and two milk cans, 6) open market with striped red and white awnings and crates of vegetables, 7) workshop with a green roof, big gear sign and tools by the wall, 8) wide cheese dairy with a yellow roof and a big cheese wheel sign, 9) elegant town hall with columns, a clock tower and a small flag.
```

**decor_farm.png** · 1536×1024 · декор Хутора (`decor/`): `scarecrow`, `lamp`, `well`, `bench`, `hay`, `beehive`, `mailbox`, `woodpile`, `cart`, `swing`, `pond`, `fountain`

```text
Same style as the farm buildings you drew. Sprite sheet, transparent background, 4×3 grid of 12 separate farm decorations in the same 3/4 top-down view, generous empty space between them, no ground, no text, each fits inside a square: 1) friendly scarecrow in a blue shirt and straw hat, 2) wooden post with a warm glowing lantern, 3) stone well with a small red roof and bucket, 4) wooden garden bench, 5) two round hay bales, 6) yellow beehive with two bees, 7) red mailbox on a post, 8) neat stack of firewood, 9) small wooden cart full of flowers, 10) rope swing hanging from a wooden frame, 11) small round pond with stones, water lilies and a duck, 12) round stone fountain with splashing water.
```

**decor_village.png** · 1536×1024 · декор Деревни (`decor/`): `birch`, `rooster`, `arch`, `pumpkins`, `cafe`, `pots`, `vane`, `birdhouse`, `picnic`, `lanterns`, `gazebo`, `stage`

```text
Same style as the farm decorations you just drew. Sprite sheet, transparent background, 4×3 grid of 12 separate village decorations in the same 3/4 top-down view, generous empty space between them, no ground, no text, each fits inside a square: 1) white birch tree with light green leaves, 2) wooden rooster statue on a stone base, 3) garden arch covered with pink flowers, 4) pile of three pumpkins, 5) small round cafe table with two chairs, 6) group of three clay flower pots, 7) tall wooden pole with a metal wind vane, 8) colorful birdhouse on a pole with a small blue bird, 9) picnic blanket with a basket, 10) two poles with a string of colorful paper lanterns, 11) white wooden gazebo with a round roof, 12) small wooden music stage with bunting flags.
```

**decor_town.png** · 1536×1024 · декор Городка (`decor/`): `clock`, `bust`, `citylamp`, `citybench`, `topiary`, `kiosk`, `column`, `rosearch`, `parasol`, `planter`, `bigfountain`, `balloon`

```text
Same style as the farm decorations you just drew. Sprite sheet, transparent background, 4×3 grid of 12 separate small-town decorations in the same 3/4 top-down view, generous empty space between them, no ground, no text, each fits inside a square: 1) street clock on a dark green iron post, 2) stone bust of a farmer in a straw hat on a pedestal, 3) elegant black iron street lamp with three glowing globes, 4) iron park bench with wooden seat, 5) green topiary bush trimmed into a ball on a ball, 6) small striped ice cream kiosk, 7) round poster column with a green dome, 8) white iron arch with red roses, 9) cafe table under a yellow parasol, 10) large stone planter with colorful flowers, 11) grand three-tier marble fountain, 12) small striped hot-air balloon tied to the ground with a basket.
```

**tex_water.png** · 1024×1024 · плитка реки (`tiles/tex_water`)

```text
Same style as the grass texture you drew. Seamless tileable square texture of calm clear blue river water seen strictly from above, hand-painted cartoon style, soft light ripples, bright and warm, no shore, no objects, no text. Edges must tile perfectly on all four sides.
```

**bridge.png** · 1024×1024 · мост через реку (`map/bridge`)

```text
Same style as the farm buildings you drew. One single object on a transparent background: a short wooden bridge seen from above in the same 3/4 top-down view, running vertically from the bottom to the top of the image, wide plank deck, chunky log railings on the left and right sides, thick dark brown outline, no water, no ground, no text.
```

**tex_plaza.png** · 1024×1024 · плитка площади (`tiles/tex_plaza`)

```text
Same style as the road texture you drew. Seamless tileable square texture of warm light-beige cobblestone town square seen strictly from above, hand-painted cartoon style, rounded stones with thin darker gaps, no objects, no text. Edges must tile perfectly on all four sides.
```

**decor_event.png** · 1024×1024 · награды «Рынка» (`decor/`): `fairtent`, `garland`, `giantpumpkin`

```text
Same style as the farm buildings you drew. Sprite sheet, transparent background, 2×2 grid (last cell empty) of 3 separate festive farm decorations in the same 3/4 top-down view, generous empty space between them, no ground, no text, each fits inside a square: 1) small blue-and-white striped fair tent with a yellow flag on top, 2) two wooden posts with a string of colorful triangular flags above a crate of vegetables, 3) giant prize pumpkin on a wooden stand with a golden rosette.
```
