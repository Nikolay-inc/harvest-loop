// Картинки (этап 1Б.1): art-src/manifest.json совпадает с таблицей docs/ART.md, правила режима art.ts.

import { readFileSync } from 'node:fs';
import { GOODS, isCrop } from '../src/data/goods';
import { describe, expect, it } from 'vitest';
import { def, ITEM_TYPES } from '../src/data/buildings';
import sharp from 'sharp';
import { opaqueBox } from '../scripts/art/slice';
import { ANIMALS, SITE_ART, ART, artBox, CROPS, ICONS, ICONS_TODO, itemArtName, UI_PARTS, UI_TODO, TRUCK, WILD_ART, WILD_TODO, pickMode, totalBytes, wantsPreview } from '../src/ui/art';
import { ART_SHEETS, EXPECTED_ART, sheetArtNames } from '../src/ui/artSheets';

const md = readFileSync(new URL('../docs/ART.md', import.meta.url), 'utf8');
const unescape = (s: string) => s.replace(/\\_/g, '_').trim();

/** Строки таблицы «Листы»: № | Файл | Формат | Тип | Папка | Объекты | Размер. */
const rows = md
  .split('\n')
  .filter((l) => /^\| \d+ \|/.test(l))
  .map((l) => l.split('|').slice(1, -1).map(unescape))
  .map(([n, file, , type, folder, objects, size]) => ({ n: Number(n), file, type, folder, objects, size }));

describe('art-src/manifest.json = docs/ART.md', () => {
  it('те же листы в том же порядке', () => {
    expect(rows.map((r) => r.file)).toEqual(ART_SHEETS.map((s) => s.file));
  });

  for (const r of rows) {
    it(`лист ${r.n}: ${r.file}`, () => {
      const s = ART_SHEETS.find((x) => x.file === r.file)!;
      if (r.type === 'reference') {
        expect(s.kind).toBe('reference');
        return;
      }
      expect(s.folder).toBe(r.folder);
      expect(s.size).toBe(Number(r.size));
      const grid = /sprites (\d+)×(\d+)/.exec(r.type);
      if (grid) {
        expect(s.kind).toBe('sprites');
        expect(s.grid).toEqual([Number(grid[1]), Number(grid[2])]);
        expect(s.names!.length).toBeLessThanOrEqual(s.grid![0] * s.grid![1]);
      } else {
        expect(s.kind).toBe('single');
      }
      // Лист 11 (горки урожая) в таблице сокращён — полный порядок в абзаце под ней.
      if (r.file === 'piles.png') {
        const full = unescape(/Порядок для листа 11 полностью: ряд 1 — ([^;]+);/.exec(md)![1]).split(', ');
        expect(s.names!.slice(0, 6)).toEqual(full);
        expect(s.names!.slice(6, 12)).toEqual(full.map((n) => n.replace(/_1$/, '_2')));
        expect(s.names!.slice(12)).toEqual(full.map((n) => n.replace(/_1$/, '_3')));
      } else {
        expect(s.names).toEqual(r.objects.split(', ').map((x) => x.trim()));
      }
    });
  }

  it('имена картинок не повторяются', () => {
    expect(new Set(EXPECTED_ART).size).toBe(EXPECTED_ART.length);
  });

  it('ключевые кадры не режутся', () => {
    const refs = ART_SHEETS.filter((s) => s.kind === 'reference');
    expect(refs.map((s) => s.file)).toEqual(['key_level.png', 'key_farm.png']);
    expect(refs.flatMap(sheetArtNames)).toEqual([]);
  });

  it('все имена из кода — в таблице', () => {
    const used = [
      ...UI_PARTS.map(ART.ui),
      ...ICONS.map(ART.icon),
      ...CROPS.flatMap((c) => [ART.crop(c), ART.tractor(c), ART.trailer(c), ART.pile(c, 1), ART.pile(c, 2), ART.pile(c, 3)]),
      ...(['weed', 'pumpkin', 'haystack'] as const).map(ART.crop),
      ...(['shed_roof', 'shed_post', 'fence', 'barrier', 'key', 'tarp', 'combine', 'turn_arrow', 'entry_arrow'] as const).map(ART.yard),
      ...[false, true].flatMap((d) => [ART.bed(d, false), ART.bed(d, true)]),
      ART.bgLevel,
      ART.pass('pass_banner'),
      ART.pass('pass_bg'),
      ...(['offer_bg', 'offer_header', 'offer_badge'] as const).map(ART.offer),
      ART.tex('grass'),
      ART.tex('road'),
      ART.tex('gravel'),
      ...(['house_1', 'barn_1', 'coop_1', 'mill_1', 'tree_apple', 'flowerbed'] as const).map(ART.building),
      ...(['forest_plot', 'sign_wood', 'bush', 'rock', 'fence_h', 'fence_v'] as const).map(ART.map),
      ...WILD_ART.map((n) => `map/${n}`),
      ...ANIMALS.flatMap((a) => [ART.animal(a, false), ART.animal(a, true)]),
      ...(['wave', 'point', 'happy', 'sad', 'think', 'sleep'] as const).map(ART.dog),
    ];
    for (const n of used) expect(EXPECTED_ART).toContain(n);
  });

  it('недостающие картинки — в docs/ART-TODO.md и не в таблице', () => {
    const todo = readFileSync(new URL('../docs/ART-TODO.md', import.meta.url), 'utf8');
    for (const n of [...UI_TODO.map(ART.ui), ...ICONS_TODO.map(ART.icon)]) {
      expect(todo).toContain(`\`${n}\``);
      expect(EXPECTED_ART).not.toContain(n);
    }
    for (const n of WILD_TODO) {
      expect(todo).toContain(`\`${n}\``);
      expect(EXPECTED_ART).not.toContain(`map/${n}`);
    }
    for (const n of Object.values(TRUCK)) {
      expect(todo).toContain(`\`${n.split('/')[1]}\``);
      expect(EXPECTED_ART).not.toContain(n);
    }
    // Растения, товары, животные и стройка: картинка есть на листах или имя — в промпте ART-TODO.
    for (const n of [...GOODS.map((g) => (isCrop(g) ? ART.crop(g) : ART.good(g))), ...SITE_ART]) {
      if (!EXPECTED_ART.includes(n)) expect(todo, n).toContain(`\`${n.split('/')[1]}\``);
    }
    // Предметы фермы: картинка есть на листах или имя — в промпте ART-TODO (дорожки и заборы — всегда кодом).
    for (const t of ITEM_TYPES.filter((t) => !['path', 'fence'].includes(def(t).kind))) {
      const name = itemArtName(t);
      if (!EXPECTED_ART.includes(name)) expect(todo, name).toContain(`\`${name.split('/')[1]}\``);
    }
  });
});

describe('рамки картинок фермы (src/ui/artBox.json)', () => {
  it('совпадают с файлами: после новой нарезки — npm run art', async () => {
    const names = [...ITEM_TYPES.filter((t) => !['path', 'fence', 'bed'].includes(def(t).kind)).map(itemArtName), ...WILD_ART.map((n) => `map/${n}`), ...SITE_ART];
    await Promise.all(
      names.filter((n) => EXPECTED_ART.includes(n)).map(async (n) => {
        const { data, info } = await sharp(new URL(`../public/art/${n}.webp`, import.meta.url).pathname).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        expect(artBox(n), n).toEqual(opaqueBox({ data: new Uint8Array(data), width: info.width, height: info.height }));
      }),
    );
  }, 30_000);
});

describe('режим графики', () => {
  const files = [{ p: 'ui/btn_green.webp', b: 1000 }];

  it('картинки, если они есть', () => {
    expect(pickMode('', files)).toEqual({ mode: 'art' });
    expect(pickMode('?art=preview', files)).toEqual({ mode: 'art' });
  });

  it('?art=code — графика кодом', () => {
    expect(pickMode('?art=code', files)).toEqual({ mode: 'code', reason: 'flag' });
  });

  it('картинок нет — графика кодом', () => {
    expect(pickMode('', [])).toEqual({ mode: 'code', reason: 'empty' });
  });

  it('?art=preview открывает экран проверки', () => {
    expect(wantsPreview('?art=preview')).toBe(true);
    expect(wantsPreview('?art=code')).toBe(false);
    expect(wantsPreview('')).toBe(false);
  });

  it('вес набора', () => {
    expect(totalBytes([{ p: 'a', b: 10 }, { p: 'b', b: 32 }])).toBe(42);
  });
});
