# Картинки, которых ещё нет

Игра уже их использует: пока объект рисуется кодом (или собирается из соседних картинок). Когда картинка будет готова — дописать имя в лист `docs/ART.md` и `art-src/manifest.json` (или сделать новый лист), убрать строку отсюда и из списка `*_TODO` в `src/ui/art.ts`.

Описание — для ChatGPT, в стиле листа, к которому объект относится («Same style as …»).

| Имя | Лист | Размер в игре | Описание для ChatGPT |
| --- | --- | --- | --- |
| `ui/btn_round_green` | ui.png | 400 | the same round icon button as the wooden one, but with a glossy bright green face (#6FD13A) inside the same wooden rim, empty center, no icon |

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

Готова: пёс на тракторе с урожаем — `assets/src/app_icon.jpg` (квадрат 1024×1024). `npm run icons` собирает из неё иконки браузера, iPhone, Android, заставку и `artifacts/store/icon-512.png` для Google Play. Новая картинка — под тем же именем, квадратная, главное — ближе к середине: Android обрезает углы кругом.
