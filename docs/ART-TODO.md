# Картинки, которых ещё нет

Игра уже их использует: пока объект рисуется кодом (или собирается из соседних картинок). Когда картинка будет готова — дописать имя в лист `docs/ART.md` и `art-src/manifest.json` (или сделать новый лист), убрать строку отсюда и из списка `*_TODO` в `src/ui/art.ts`.

Описание — для ChatGPT, в стиле листа, к которому объект относится («Same style as …»).

| Имя | Лист | Размер в игре | Описание для ChatGPT |
| --- | --- | --- | --- |
| `ui/btn_round_green` | ui.png | 400 | the same round icon button as the wooden one, but with a glossy bright green face (#6FD13A) inside the same wooden rim, empty center, no icon |

## Долгая дорога: ферма до 300-го уровня (23.12.2026)

Семь листов. Пока их нет, новинки нарисованы кодом. К каждому промпту приложить `docs/art-ref/key_farm.png`, чтобы совпал стиль. Готовый файл — в `art-src/` под именем из заголовка или прямо в чат, порядок объектов — ровно как в промпте.

**farm_long_1.png** · 1536×1024 · новые постройки, часть 1 (`buildings/`): `orchard_1`, `teahouse_1`, `alpacas_1`, `candleshop_1`, `chocolatery_1`, `toyshop_1`

```text
Same art style as the attached farm game screenshot: polished hand-painted cartoon mobile game art, glossy, warm colors, soft shading and highlights, thick dark brown outline (#4A2E1B). Sprite sheet, exactly 6 separate farm village buildings in a 3×2 grid, all the same size, same 3/4 top-down view as the houses in the screenshot, each one standing on its own small round patch of grass. Plain pure white background, no shadows on the ground, no text, no letters, no numbers, generous empty space between the objects, nothing touching, nothing cut off by the image edges. Row 1: 1) small apple orchard: three round apple trees full of red apples behind a low wooden fence, a crate of apples in front; 2) cozy tea house with a green curved roof, red door, paper lanterns and a big white teapot sign; 3) alpaca pen: low wooden stable with an orange-brown roof, wooden fence, hay and a ball of beige wool on the sign. Row 2: 4) candle shop with a purple roof, a stone chimney, glowing candles in the window and one big candle on the roof; 5) chocolate shop with a dark chocolate-brown roof, a red-and-white awning and a big chocolate bar sign; 6) toy shop with a bright blue roof, yellow walls, a teddy bear on the roof and toys in the window. No animals and no people.
```

**farm_long_2.png** · 1024×1024 · новые постройки, часть 2 (`buildings/`): `ostriches_1`, `museum_1`, `theatre_1`, `balloons_1`

```text
Same art style as the attached farm game screenshot: polished hand-painted cartoon mobile game art, glossy, warm colors, soft shading and highlights, thick dark brown outline (#4A2E1B). Sprite sheet, exactly 4 separate farm village buildings in a 2×2 grid, all the same size, same 3/4 top-down view as the houses in the screenshot, each one standing on its own small round patch of grass. Plain pure white background, no shadows on the ground, no text, no letters, no numbers, generous empty space between the objects, nothing touching, nothing cut off by the image edges. Row 1: 1) ostrich pen: sandy round yard with a low wooden fence, an open shelter with a straw roof and a nest with three big cream eggs; 2) small village museum: light stone building with four white columns, a triangular roof, wide steps and a golden wheat emblem. Row 2: 3) small village theater: cream facade, open red velvet curtains, a round red roof with golden trim and two theater masks on top; 4) balloon park: wooden platform with one big red-and-yellow hot air balloon with a wicker basket and one smaller blue-and-white balloon behind it. No animals and no people.
```

**crops_long.png** · 1024×1024 · новые растения (`crops/`): `cucumber`, `tea`, `cotton`, `cocoa`, `watermelon`, `coffee`, `pineapple`

```text
Same art style as the attached farm game screenshot: polished hand-painted cartoon mobile game art, glossy, warm colors, soft shading and highlights, thick dark brown outline (#4A2E1B). Sprite sheet, exactly 7 separate vegetables, fruits and plants in a 3×3 grid (the last two cells are empty), front view like game harvest icons, all the same size. Plain pure white background, no shadows on the ground, no text, no letters, no numbers, generous empty space between the objects, nothing touching, nothing cut off by the image edges. Row 1: 1) two green cucumbers with a small yellow flower; 2) a fresh sprig of bright green tea leaves; 3) a cotton branch with three fluffy white cotton bolls. Row 2: 4) one brown-orange cocoa pod with a second pod cut open showing the beans; 5) one whole round striped watermelon with a small green leaf; 6) a coffee branch with red coffee berries and dark green leaves. Row 3: 7) one ripe golden pineapple with a green crown. Bold simple silhouettes that stay readable at 40 pixels.
```

**goods_long_1.png** · 1024×1024 · новые товары, часть 1 (`goods/`): `apple`, `alpaca_wool`, `big_egg`, `apple_pie`, `pickles`, `tea_cup`, `honey_tea`, `scarf`, `tshirt`

```text
Same art style as the attached farm game screenshot: polished hand-painted cartoon mobile game art, glossy, warm colors, soft shading and highlights, thick dark brown outline (#4A2E1B). Sprite sheet, exactly 9 separate product icons in a 3×3 grid, front view, all the same size. Plain pure white background, no shadows on the ground, no text, no letters, no numbers, generous empty space between the objects, nothing touching, nothing cut off by the image edges. Row 1: 1) one shiny red apple with a green leaf; 2) a ball of light brown alpaca yarn; 3) one very big cream-colored ostrich egg with small beige spots. Row 2: 4) round apple pie with a lattice crust and a small apple on top; 5) glass jar of pickled cucumbers with a yellow lid; 6) white cup of green tea on a saucer with steam. Row 3: 7) yellow cup of tea with a wooden honey dipper and a drop of honey; 8) folded striped beige-and-brown knitted scarf with tassels; 9) light blue T-shirt with a yellow sun on the chest. Bold simple silhouettes that stay readable at 40 pixels.
```

**goods_long_2.png** · 1024×1024 · новые товары, часть 2 (`goods/`): `candle`, `soap`, `chocolate`, `omelette`, `smoothie`, `teddy`, `coffee_cup`, `sorbet`

```text
Same art style as the attached farm game screenshot: polished hand-painted cartoon mobile game art, glossy, warm colors, soft shading and highlights, thick dark brown outline (#4A2E1B). Sprite sheet, exactly 8 separate product icons in a 3×3 grid (the last cell is empty), front view, all the same size. Plain pure white background, no shadows on the ground, no text, no letters, no numbers, generous empty space between the objects, nothing touching, nothing cut off by the image edges. Row 1: 1) thick lilac candle with a bright flame and a lavender sprig; 2) pink bar of soap with a rose pressed into it and a few bubbles; 3) chocolate bar half wrapped in red paper with a golden stripe. Row 2: 4) yellow omelette with tomatoes and herbs on a white plate; 5) tall glass of red watermelon smoothie with a slice of watermelon and a blue straw; 6) cute brown teddy bear, sitting. Row 3: 7) red mug of coffee with milk foam and steam; 8) glass bowl with three scoops of sorbet: yellow, purple and cream. Bold simple silhouettes that stay readable at 40 pixels.
```

**animals_long.png** · 1024×1024 · новые животные (`animals/`): `alpaca`, `ostrich`, `alpaca_eat`, `ostrich_eat`

```text
Same art style as the attached farm game screenshot: polished hand-painted cartoon mobile game art, glossy, warm colors, soft shading and highlights, thick dark brown outline (#4A2E1B). Sprite sheet, exactly 4 separate cute farm animals in a 2×2 grid, full body, side view slightly from above, all facing right, all the same height. Plain pure white background, no shadows on the ground, no text, no letters, no numbers, generous empty space between the objects, nothing touching, nothing cut off by the image edges. Row 1, standing calmly with the head up: 1) fluffy cream-colored alpaca with a puffy fringe; 2) ostrich with black body feathers, white wing tips, a long pink neck and long legs. Row 2, exactly the same animals eating, the head lowered down to the ground: 3) the same alpaca eating a bit of grass; 4) the same ostrich pecking at corn grains. The poses in row 2 must be clearly different from row 1.
```

**decor_long.png** · 1024×1024 · новые украшения (`decor/`): `birdbath`, `flowerbike`, `sundial`, `hammock`, `telescope`, `gramophone`, `dovecote`, `treehouse`, `goldhen`

```text
Same art style as the attached farm game screenshot: polished hand-painted cartoon mobile game art, glossy, warm colors, soft shading and highlights, thick dark brown outline (#4A2E1B). Sprite sheet, exactly 9 separate garden decorations in a 3×3 grid, all the same size, same 3/4 top-down view as the houses in the screenshot, no grass under them. Plain pure white background, no shadows on the ground, no text, no letters, no numbers, generous empty space between the objects, nothing touching, nothing cut off by the image edges. Row 1: 1) stone birdbath with blue water and a small blue bird on the edge; 2) red vintage bicycle with a wicker basket full of colorful flowers; 3) round stone sundial with a golden pointer. Row 2: 4) teal striped hammock with a pink pillow between two wooden posts; 5) blue-and-golden telescope on a wooden tripod; 6) wooden gramophone with a big golden horn. Row 3: 7) white wooden dovecote on a post with a blue roof and one white dove; 8) small treehouse with a red roof and a ladder on a round green tree; 9) golden hen statue on a stone pedestal.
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
