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

## Большое обновление фермы (23.12.2026)

Семь листов. Пока их нет, новинки нарисованы кодом. К каждому промпту приложить `docs/art-ref/key_farm.png`, чтобы совпал стиль. Готовый файл — в `art-src/` под именем из заголовка или прямо в чат, порядок объектов — ровно как в промпте.

**farm_new_1.png** · 1024×1024 · новые постройки, часть 1 (`buildings/`): `snackbar_1`, `duckpond_1`, `oilmill_1`, `goatshed_1`, `jamhouse_1`, `rabbitry_1`, `juicebar_1`, `icecream_1`, `fishpond_1`

```text
Same art style as the attached farm game screenshot: polished hand-painted cartoon mobile game art, glossy, warm colors, soft shading and highlights, thick dark brown outline (#4A2E1B). Sprite sheet, exactly 9 separate farm buildings in a 3×3 grid, all the same size, same 3/4 top-down view as the houses in the screenshot, each one standing on its own small round patch of grass. Plain pure white background, no shadows on the ground, no text, no letters, no numbers, generous empty space between the objects, nothing touching, nothing cut off by the image edges. Row 1: 1) popcorn and snack stand with a yellow-and-white striped roof and a big glass popcorn machine; 2) small blue pond with a tiny wooden duck house, reeds and a little plank; 3) oil mill: stone hut with an orange roof, a wooden press and yellow bottles, sunflowers on the wall. Row 2: 4) goat shed with a teal roof, wooden fence and a small rocky ledge; 5) jam cottage with a pink roof, a big copper pot and rows of red jam jars; 6) rabbit hutch: low wooden house with a light green roof, round doors, carrots and a small fence. Row 3: 7) juice bar: wooden kiosk with a lime green awning, glass juice jugs and a fruit press; 8) ice cream parlor with a mint and pink striped roof and a big ice cream cone on top; 9) fish pond: round stone pool with a small wooden pier, a fishing rod, a net and water lilies. No animals and no people.
```

**farm_new_2.png** · 1024×1024 · новые постройки, часть 2 (`buildings/`): `tailor_1`, `restaurant_1`, `florist_1`, `school_1`, `observatory_1`, `ferris_1`

```text
Same art style as the attached farm game screenshot: polished hand-painted cartoon mobile game art, glossy, warm colors, soft shading and highlights, thick dark brown outline (#4A2E1B). Sprite sheet, exactly 6 separate farm village buildings in a 3×2 grid, all the same size, same 3/4 top-down view as the houses in the screenshot, each one standing on its own small round patch of grass. Plain pure white background, no shadows on the ground, no text, no letters, no numbers, generous empty space between the objects, nothing touching, nothing cut off by the image edges. Row 1: 1) tailor shop with a purple tiled roof, a big sewing machine sign and pillows in the window; 2) cozy restaurant with a dark red roof, a brick oven chimney, a small terrace with a table and string lights; 3) flower shop with a glass greenhouse roof and buckets full of roses and lavender. Row 2: 4) small village school with a yellow facade, a blue roof and a bell tower; 5) round white observatory with an open blue dome and a golden telescope; 6) small colorful Ferris wheel with red, yellow and blue cabins on a wooden base. No people.
```

**crops_new.png** · 1024×1024 · новые растения (`crops/`): `corn`, `sunflower`, `potato`, `strawberry`, `grape`, `pepper`, `rose`, `lavender`

```text
Same art style as the attached farm game screenshot: polished hand-painted cartoon mobile game art, glossy, warm colors, soft shading and highlights, thick dark brown outline (#4A2E1B). Sprite sheet, exactly 8 separate vegetables, fruits and flowers in a 3×3 grid (the last cell is empty), front view like game harvest icons, all the same size. Plain pure white background, no shadows on the ground, no text, no letters, no numbers, generous empty space between the objects, nothing touching, nothing cut off by the image edges. Row 1: 1) one ear of corn with open green leaves; 2) one sunflower head with a short stem and two leaves; 3) two brown potatoes with a small green sprout. Row 2: 4) one big strawberry with a green top; 5) one bunch of purple grapes with a leaf; 6) one shiny red bell pepper with a green stem. Row 3: 7) one pink rose with a short stem and two leaves; 8) a small bunch of purple lavender. Bold simple silhouettes that stay readable at 40 pixels.
```

**goods_new_1.png** · 1024×1024 · новые товары, часть 1 (`goods/`): `feather`, `goat_milk`, `fluff`, `fish`, `popcorn`, `chips`, `oil`, `jam`, `carrot_juice`

```text
Same art style as the attached farm game screenshot: polished hand-painted cartoon mobile game art, glossy, warm colors, soft shading and highlights, thick dark brown outline (#4A2E1B). Sprite sheet, exactly 9 separate product icons in a 3×3 grid, front view, all the same size. Plain pure white background, no shadows on the ground, no text, no letters, no numbers, generous empty space between the objects, nothing touching, nothing cut off by the image edges. Row 1: 1) one fluffy white feather with a light blue tip; 2) small round clay milk jug with a green ribbon and a drop of milk; 3) soft round ball of light beige rabbit fluff. Row 2: 4) one plump blue-and-orange fish; 5) red-and-white striped box full of popcorn; 6) open orange bag of potato chips. Row 3: 7) glass bottle of golden sunflower oil with a cork; 8) glass jar of red strawberry jam with a checkered cloth lid; 9) glass of orange carrot juice with a straw. Bold simple silhouettes that stay readable at 40 pixels.
```

**goods_new_2.png** · 1024×1024 · новые товары, часть 2 (`goods/`): `grape_juice`, `icecream`, `pillow`, `hat`, `pizza`, `pumpkin_soup`, `fish_dish`, `bouquet`, `perfume`

```text
Same art style as the attached farm game screenshot: polished hand-painted cartoon mobile game art, glossy, warm colors, soft shading and highlights, thick dark brown outline (#4A2E1B). Sprite sheet, exactly 9 separate product icons in a 3×3 grid, front view, all the same size. Plain pure white background, no shadows on the ground, no text, no letters, no numbers, generous empty space between the objects, nothing touching, nothing cut off by the image edges. Row 1: 1) bottle of purple grape juice with a grape on the front; 2) waffle cone with pink and white ice cream and a strawberry; 3) soft light blue pillow with golden tassels. Row 2: 4) warm knitted beige winter hat with a big fluffy pompom; 5) round pizza with tomatoes and melted cheese, one slice slightly pulled out; 6) small pumpkin used as a bowl with orange cream soup and steam. Row 3: 7) grilled fish on an oval white plate with potatoes and red pepper; 8) bouquet of pink roses and small sunflowers wrapped in paper with a ribbon; 9) small elegant purple perfume bottle with a golden cap and a lavender sprig. Bold simple silhouettes that stay readable at 40 pixels.
```

**animals_new.png** · 1536×1024 · новые животные (`animals/`): `duck`, `goat`, `rabbit`, `duck_eat`, `goat_eat`, `rabbit_eat`

```text
Same art style as the attached farm game screenshot: polished hand-painted cartoon mobile game art, glossy, warm colors, soft shading and highlights, thick dark brown outline (#4A2E1B). Sprite sheet, exactly 6 separate cute farm animals in a 3×2 grid, full body, side view slightly from above, all facing right, all the same height. Plain pure white background, no shadows on the ground, no text, no letters, no numbers, generous empty space between the objects, nothing touching, nothing cut off by the image edges. Row 1, standing calmly with the head up: 1) white duck with an orange beak and feet; 2) cream-colored goat with small horns and a little beard; 3) light brown fluffy rabbit with long ears. Row 2, exactly the same animals eating, the head lowered down to the ground: 4) the same duck pecking at corn grains; 5) the same goat eating a bit of grass; 6) the same rabbit nibbling a carrot. The poses in row 2 must be clearly different from row 1.
```

**build_misc.png** · 1024×1024 · стройка и кнопка уровней (`buildings/`, `icons/`): `site_1`, `site_2`, `icons/levels`, `icons/helmet`

```text
Same art style as the attached farm game screenshot: polished hand-painted cartoon mobile game art, glossy, warm colors, soft shading and highlights, thick dark brown outline (#4A2E1B). Sprite sheet, exactly 4 separate objects in a 2×2 grid, all the same size. Plain pure white background, no shadows on the ground, no text, no letters, no numbers, generous empty space between the objects, nothing touching, nothing cut off by the image edges. Row 1, in the same 3/4 top-down view as the houses in the screenshot: 1) the very beginning of a house construction: square wooden foundation, a stack of planks, bricks, a bucket and a small striped barrier, on a small round patch of ground; 2) an almost finished house under construction: wooden frame walls, unfinished roof, scaffolding with a ladder, on a small round patch of ground. Row 2, front view like game icons: 3) a folded parchment map with a winding dotted path, three small golden stars along the path and a red flag at the end; 4) a glossy yellow builder's hard hat.
```

## Иконка игры

Готова: исходник — `assets/src/app_icon.jpg`, `npm run icons` вырезает из него трактор и собирает иконки браузера, iPhone, Android, заставку и `artifacts/store/icon-512.png` для Google Play. Новая картинка — под тем же именем, на светлом фоне и с тёмным контуром вокруг предмета.
