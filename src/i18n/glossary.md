# Hay Wagon — brief for translators

Casual mobile farm puzzle. Tone: short, warm, playful; address the player informally (du / tu / ty / sen / ти …), except pt-BR "você".
Source: `en.json` (main) and `ru.json` (second reference — use both to understand meaning). One file per language: `src/i18n/<lang>.json`, the same keys in the same order.

## Rules

- Keep every placeholder exactly: `{n}`, `{name}`, `{time}`, `{coins}`… Keep `\n` line breaks where the source has them, and `★`, `×2`, `+2`.
- Plurals are ICU: `{n, plural, one {…} few {…} many {…} other {…}}`. Use ALL categories of `Intl.PluralRules` for the language (including `many` where the language has it, e.g. es/fr/it/pt). `#` is the number.
- Length matters: the text sits on buttons and signs. Stay close to the English length; `coach_*` up to 68 characters. The checker prints what is too long — shorten by rephrasing, never by cutting words with a dot unless that is the normal abbreviation.
- The name "Hay Wagon" is a brand and stays in English (src/brand.ts). `app_subtitle` = its second half, "Tractor Farm" (a farm with tractors), translated.
- No machine-like literal translations; each string is what a good local game would say. No em dash overuse.
- Uzbek — Latin script (oʻ, gʻ with U+02BB), Kazakh and Belarusian — Cyrillic, Azerbaijani — Latin.

## Terms (one word for one thing everywhere)

| EN | meaning |
|---|---|
| train | a tractor pulling 1–3 trailers (NOT a railway train; use "tractor", "convoy" or whatever sounds natural — RU uses «поезд»; if the railway word is odd in your language, say "tractor") |
| trailer | farm trailer, holds 3 crops |
| bed / garden bed | a plot of vegetables (NOT furniture) |
| crop, harvest | what is collected; "harvest" is also a currency spent on buildings |
| coins | second currency |
| shed | open roof where unfinished trains wait |
| road | ring road around the field; "Road 3/9" = how much is taken |
| yard | gravel parking where trains stand |
| move | one launch of a train |
| tow truck / Tow | booster: crane that pulls any train out |
| Shed +2, Turn | boosters |
| plot | piece of land bought for coins |
| coziness | farm beauty score |
| Homestead, Village, Town (`title_*`) | titles of the farm, they grow with coziness; not places on the map |
| level | puzzle level; "Farmer {n}" = player rank |
| chest | reward chest |
| barn | storage for goods, 120 places; NOT the shed for trains |
| stand (item_stall) | roadside farm stand where goods are sold; differs from Market |
| orders | notice board with customers' orders, a truck picks them up |
| feed | what animals eat; "feed" them with one tap |
| garage | (1) window with tractor models, (2) building |
| Market | event with a conveyor belt; dock = loading bay; truck = tractor that takes crates of its color; crate = box of crops |
| clover (gem_*) | premium currency, a four-leaf clover; speeds up work and buys rare decor |
| Fair (pass_*) | 28-day season with tiers of gifts, like a country fair; differs from Market. Free row and golden row |
| Fair (tractor_fair) | adjective: "from the fair", not "honest" |
| item_* | names of farm buildings and decor |
| tractor_* | model names |
