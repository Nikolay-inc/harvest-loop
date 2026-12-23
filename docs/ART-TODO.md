# Картинки, которых ещё нет

Игра уже их использует: пока объект рисуется кодом (или собирается из соседних картинок). Когда картинка будет готова — дописать имя в лист `docs/ART.md` и `art-src/manifest.json` (или сделать новый лист), убрать строку отсюда и из списка `*_TODO` в `src/ui/art.ts`.

Описание — для ChatGPT, в стиле листа, к которому объект относится («Same style as …»).

| Имя | Лист | Размер в игре | Описание для ChatGPT |
| --- | --- | --- | --- |
| `ui/btn_round_green` | ui.png | 400 | the same round icon button as the wooden one, but with a glossy bright green face (#6FD13A) inside the same wooden rim, empty center, no icon |
| `ui/hand` | ui.png | 200 | tutorial pointer: a chunky cartoon white glove hand pointing with the index finger up-left (finger tip at the top-left corner of the image), thick dark brown outline, soft shading |
| `icons/undo` | icons.png | 128 | thick curved yellow arrow pointing back (counter-clockwise), like an undo symbol |
| `icons/restart` | icons.png | 128 | thick yellow circular arrow making almost a full clockwise circle, like a restart symbol, same style as the undo arrow |
| `icons/video` | icons.png | 128 | chunky blue rounded video screen with a big white play triangle |
| `icons/noads` | icons.png | 128 | the same blue video screen crossed out by a thick glossy red diagonal bar |
| `icons/calendar` | icons.png | 128 | cream calendar page with a red top and a big golden star |
| `icons/noroad` | icons.png | 128 | round cream badge with a small sandy dirt road going into the distance, crossed out by a thick glossy red diagonal bar |
| `icons/tool_sickle` | icons.png | 192 | farm sickle tool: a big shiny curved steel blade with a short chunky wooden handle at the bottom right, slightly tilted, thick dark brown outline |
| `icons/seed_bag` | icons.png | 192 | small round burlap seed pouch tied with a red ribbon at the top, plain empty front side (a crop icon is drawn over it), thick dark brown outline |
| `icons/cozy` | icons.png | 128 | small cozy cottage front view with a thick red tiled roof, cream walls and one big glossy pink heart on the wall instead of a door, simple bold shape readable at 40 px |
| `icons/xp` | icons.png | 128 | farmer's straw hat with a wide brim and a red ribbon, exactly like the dog helper's hat, slightly tilted, no head under it |
| `icons/gift` | icons.png | 128 | red gift box with a yellow ribbon and a big yellow bow |

## Значки (замечания по «Ярмарке»)

**icons_tools.png** · 1536×1024 · всё, что ещё рисуется кодом, одним листом (`icons/`, рука — `ui/hand`): `tool_sickle`, `seed_bag`, `calendar`, `gift`, `video`, `noads`, `noroad`, `undo`, `restart`, `cozy`, `xp`, `hand`. К промпту приложить `docs/art-ref/key_farm.png`. Молоток, галочка, ящик с овощами, трактор и закрытый ящик уже стоят: `art-src/icons_extra.png` собран из ключевых кадров и листов.

```text
Same art style as the attached farm game screenshot: polished hand-painted cartoon mobile game icons, glossy, soft shading and highlights, thick dark brown outline (#4A2E1B). Sprite sheet, plain pure white background, exactly 12 separate icons in a 4×3 grid, every icon the same size, centered in its cell, generous empty space between them, nothing touching, no shadows on the ground, no text, no letters, no numbers. Row 1: 1) a farm sickle with a big shiny curved steel blade and a short chunky wooden handle at the bottom right; 2) a small round burlap seed pouch tied with a red ribbon at the top, plain empty front side; 3) a cream calendar page with a red top, two metal rings and one big golden star in the middle; 4) a red gift box with a yellow ribbon and a big yellow bow. Row 2: 5) a chunky blue rounded video screen with a big white play triangle; 6) the same blue video screen crossed out by one thick glossy red diagonal bar; 7) a round cream badge with a sandy dirt road going into the distance, crossed out by one thick glossy red diagonal bar; 8) a thick glossy golden-yellow curved arrow pointing back to the left, like an undo symbol. Row 3: 9) a thick glossy golden-yellow circular arrow making almost a full clockwise circle, like a restart symbol; 10) a tiny cozy cottage, front view, thick red tiled roof, cream walls and one big glossy pink heart on the wall instead of a door; 11) a farmer's straw hat with a wide brim and a red ribbon, slightly tilted, no head; 12) a chunky cartoon white glove hand pointing with the index finger to the upper left. Bold simple silhouettes that stay readable at 40 pixels.
```

## Новые листы для фермы (этап 5)

Весь декор магазина уже нарисован. Остались награды события «Рынок». Генерировать в том же чате, где делали декор, — тогда стиль совпадёт. Готовый файл — в `art-src/` под именем из заголовка; порядок объектов — ровно как в промпте. Нарезку и подключение делает Claude.

**decor_event.png** · 1024×1024 · награды «Рынка» (`decor/`): `fairtent`, `garland`, `giantpumpkin`

```text
Same style as the farm buildings you drew. Sprite sheet, transparent background, 2×2 grid (last cell empty) of 3 separate festive farm decorations in the same 3/4 top-down view, generous empty space between them, no ground, no text, each fits inside a square: 1) small blue-and-white striped fair tent with a yellow flag on top, 2) two wooden posts with a string of colorful triangular flags above a crate of vegetables, 3) giant prize pumpkin on a wooden stand with a golden rosette.
```

## Дикая земля (задание 3)

**wild_land.png** · 1536×1024 · закрытые участки (`map/`): `tree_oak`, `tree_pine`, `tree_birch`, `stump`, `grass_tall`, `log`, `mushrooms`, `rocks`

```text
Same style as the farm buildings you drew. Sprite sheet, transparent background, 4×2 grid of 8 separate wild meadow objects in the same 3/4 top-down view, generous empty space between them, no ground, no text, each fits inside a square: 1) one round leafy oak tree, 2) one tall pine tree, 3) one slim white birch tree with light green leaves, 4) old tree stump with rings, 5) clump of tall green grass, 6) fallen mossy log, 7) small group of red mushrooms with white dots, 8) group of three grey rocks.
```

## Грузовик (задание 3)

**truck.png** · 1536×512 · грузовик заказов по направлениям (`buildings/`): `truck_right`, `truck_down`, `truck_up`. Пока листа нет, грузовик ездит только по главной дороге; как придёт — сам начнёт сворачивать на дорожки.

```text
Same style and the same red farm pickup truck with wooden crates in the back that you drew before. Sprite sheet, transparent background, 3×1 grid of the same truck in the same 3/4 top-down view, generous empty space between them, no ground, no grass, no shadow, no text, equal scale: 1) driving to the right, side view, nose on the right, 2) driving toward the camera, front view with headlights and windshield, 3) driving away from the camera, rear view with the crates and tailgate.
```

## Иконка игры

Готова: исходник — `assets/src/app_icon.jpg`, `npm run icons` вырезает из него трактор и собирает иконки браузера, iPhone, Android, заставку и `artifacts/store/icon-512.png` для Google Play. Новая картинка — под тем же именем, на светлом фоне и с тёмным контуром вокруг предмета.
