// Экран проверки картинок (?art=preview, этап 1Б.1): сверху UI-кит (1Б.2) с переключателем «картинки / код», ниже
// все листы из art-src/manifest.json по порядку — нарезанное на шахматке (видно прозрачность), недостающее — красной
// рамкой; файлы, которых нет в таблице, — отдельным блоком.
// Инструмент разработки: подписи — имена файлов, не тексты игрока (поэтому без i18n). Прокрутка — пальцем или
// колесом; «Назад» и Escape — на ферму.

import Phaser from 'phaser';
import { ALL_ICONS, ART_FILES, artKey, artMode, artName, artOn, setCodeArt, totalBytes } from '../ui/art';
import { ART_SHEETS, EXPECTED_ART, sheetArtNames, type ArtSheet } from '../ui/artSheets';
import { FONT, W } from '../ui/theme';
import { TYPE } from '../ui/typo';
import { keepFitted, type ViewRect } from '../ui/viewport';
import { APP_BACK } from '../lifecycle';
import { addBadge, addButton, addCloseButton, addCounter, addIcon, addPanel, addPlaque, addProgressBar, addRibbon, addRoundButton, addStar, addToast, addWindow, labelStyle } from '../ui/kit';
import { flyTo, shake } from '../ui/juice';
import { confetti, dust, sparkles, splash } from '../ui/particles';

const COLS = 4;
const PAD = 40;
const CELL = (W - PAD * 2) / COLS;
const HEAD = 230;

export class ArtPreviewScene extends Phaser.Scene {
  private content!: Phaser.GameObjects.Container;
  private contentH = 0;
  private view!: ViewRect;

  constructor() {
    super('ArtPreview');
  }

  create() {
    this.view = keepFitted(this, (v) => {
      this.view = v;
      this.scene.restart();
    });
    const v = this.view;
    this.add.graphics().setDepth(-10).fillStyle(0x2f3a2a, 1).fillRect(v.x, v.y, v.w, v.h);
    this.makeChecker();

    this.content = this.add.container(0, v.y + HEAD);
    let y = 0;
    y = this.kitBlock(y) + 40;
    for (const sheet of ART_SHEETS) if (sheet.kind !== 'reference') y = this.sheetBlock(sheet, y) + 30;
    y = this.extraFiles(y);
    this.contentH = y + 80;

    this.header();
    this.scrolling();
    const back = () => this.scene.start('Farm');
    this.game.events.on(APP_BACK, back);
    this.input.keyboard?.on('keydown-ESC', back);
    this.events.once('shutdown', () => this.game.events.off(APP_BACK, back));
  }

  private header() {
    const v = this.view;
    const g = this.add.graphics().setDepth(10);
    g.fillStyle(0x1f2a1c, 0.96).fillRect(v.x, v.y, v.w, HEAD - 20);
    const have = EXPECTED_ART.filter((n) => ART_FILES.some((f) => artName(f.p) === n)).length;
    const mode = artMode();
    const line1 = 'Art preview';
    const line2 = `${have} / ${EXPECTED_ART.length} files · ${Math.round(totalBytes(ART_FILES) / 1024)} KB · mode: ${mode.mode}${mode.reason ? ` (${mode.reason})` : ''}`;
    this.add.text(PAD, v.y + 40, line1, { fontFamily: FONT, fontSize: `${TYPE.title}px`, fontStyle: '800', color: '#fff8ec' }).setDepth(11);
    this.add.text(PAD, v.y + 130, line2, { fontFamily: FONT, fontSize: `${TYPE.caption}px`, fontStyle: '700', color: '#cfe3b8' }).setDepth(11);
    const back = this.add
      .text(W - PAD, v.y + 40, '✕', { fontFamily: FONT, fontSize: `${TYPE.title}px`, fontStyle: '800', color: '#fff8ec' })
      .setOrigin(1, 0)
      .setDepth(11)
      .setPadding(24, 8, 8, 24)
      .setInteractive({ useHandCursor: true });
    back.on('pointerup', () => this.scene.start('Farm'));
  }

  /** Перетаскивание и колесо двигают контейнер в пределах содержимого. */
  private scrolling() {
    const top = this.view.y + HEAD;
    const minY = Math.min(top, this.view.y + this.view.h - this.contentH);
    const clamp = (y: number) => Phaser.Math.Clamp(y, minY, top);
    let startY = 0;
    let startC = 0;
    let moved = false;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      startY = p.y;
      startC = this.content.y;
      moved = false;
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown) return;
      if (Math.abs(p.y - startY) > 8) moved = true;
      if (moved) this.content.y = clamp(startC + (p.y - startY));
    });
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
      this.content.y = clamp(this.content.y - dy);
    });
  }

  /** Шахматка 32×32 — подложка под картинки. */
  private makeChecker() {
    if (this.textures.exists('preview_checker')) return;
    const g = this.make.graphics({}, false);
    g.fillStyle(0x4a5646, 1).fillRect(0, 0, 32, 32);
    g.fillStyle(0x3d4839, 1).fillRect(0, 0, 16, 16).fillRect(16, 16, 16, 16);
    g.generateTexture('preview_checker', 32, 32);
    g.destroy();
  }

  private title(y: number, text: string, sub: string): number {
    this.content.add(this.add.text(PAD, y, text, { fontFamily: FONT, fontSize: `${TYPE.body + 4}px`, fontStyle: '800', color: '#fff8ec' }));
    this.content.add(this.add.text(PAD, y + 62, sub, { fontFamily: FONT, fontSize: `${TYPE.caption}px`, fontStyle: '700', color: '#a9c08f' }));
    return y + 120;
  }

  private sheetBlock(sheet: ArtSheet, y0: number): number {
    const names = sheetArtNames(sheet);
    const have = names.filter((n) => this.textures.exists(artKey(n))).length;
    let y = this.title(y0, `${sheet.file} → ${sheet.folder}/`, `${have} / ${names.length} · ${sheet.size} px${sheet.grid ? ` · grid ${sheet.grid[0]}×${sheet.grid[1]}` : ''}`);
    // Текстуры и фон — крупно, по одной в ряд.
    const wide = sheet.kind === 'single';
    const cols = wide ? 2 : COLS;
    const cw = (W - PAD * 2) / cols;
    const ch = wide ? cw + 50 : CELL + 50;
    names.forEach((name, i) => this.cell(name, PAD + (i % cols) * cw, y + Math.floor(i / cols) * ch, cw, ch));
    y += Math.ceil(names.length / cols) * ch;
    return y;
  }

  private cell(name: string, x: number, y: number, w: number, _h: number) {
    const box = w - 16;
    const has = this.textures.exists(artKey(name));
    const bg = this.add.tileSprite(x + 8 + box / 2, y + 8 + box / 2, box, box, 'preview_checker');
    this.content.add(bg);
    if (has) {
      const img = this.add.image(bg.x, bg.y, artKey(name));
      const src = img.frame;
      img.setScale(Math.min(1, (box - 16) / Math.max(src.width, src.height)));
      this.content.add(img);
      // Настоящий размер картинки — по нему видно масштаб листа.
      this.content.add(
        this.add.text(x + 14, y + 14, `${src.width}×${src.height}`, { fontFamily: FONT, fontSize: `${TYPE.caption - 8}px`, fontStyle: '700', color: '#fff8ec', backgroundColor: '#00000088' }),
      );
    } else {
      const g = this.add.graphics();
      g.lineStyle(4, 0xff5a4a, 1).strokeRect(x + 8, y + 8, box, box);
      this.content.add(g);
      this.content.add(this.add.text(bg.x, bg.y, 'missing', { fontFamily: FONT, fontSize: `${TYPE.caption}px`, fontStyle: '800', color: '#ff8a7a' }).setOrigin(0.5));
    }
    const short = name.split('/').pop() ?? name;
    this.content.add(
      this.add
        .text(x + w / 2, y + box + 14, short, { fontFamily: FONT, fontSize: `${TYPE.caption - 6}px`, fontStyle: '700', color: has ? '#fff8ec' : '#ff8a7a' })
        .setOrigin(0.5, 0),
    );
  }

  /** UI-кит (1Б.2): каждый элемент в текущем режиме; кнопка переключает картинки и код. */
  private kitBlock(y0: number): number {
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => (this.content.add(o), o);
    const code = !artOn();
    let y = this.title(y0, `UI kit · ${code ? 'code' : 'art'}`, 'src/ui/kit.ts');
    add(
      addButton(this, W - PAD - 150, y0 + 50, code ? 'Show art' : 'Show code', () => {
        setCodeArt(!code);
        this.scene.restart();
      }, { w: 300, h: 96, kind: 'cream', size: TYPE.caption }),
    );
    add(addButton(this, W / 2, y + 70, 'Green', () => undefined, { kind: 'green', w: W - PAD * 2, h: 140, size: TYPE.title }));
    y += 180;
    add(addButton(this, PAD + 230, y + 60, 'Orange', () => undefined, { kind: 'orange', w: 460 }));
    add(addButton(this, W - PAD - 230, y + 60, 'Cream', () => undefined, { kind: 'cream', w: 460 }));
    y += 160;
    (['back', 'shop', 'garage', 'build'] as const).forEach((n, i) => add(addRoundButton(this, PAD + 75 + i * 165, y + 70, n, () => undefined, 64)));
    add(addRoundButton(this, PAD + 75 + 4 * 165, y + 70, 'check', () => undefined, 64, 'green'));
    add(addBadge(this, PAD + 75 + 165 + 48, y + 30, '3', 26));
    add(addCloseButton(this, W - PAD - 50, y + 70, () => undefined));
    y += 170;
    add(addPanel(this, PAD + 225, y + 200, 450, 400, 'wood'));
    add(addPanel(this, W - PAD - 225, y + 200, 450, 400, 'cream'));
    add(this.add.text(W - PAD - 225, y + 200, 'Window', labelStyle(TYPE.title, false)).setOrigin(0.5));
    add(addRibbon(this, W - PAD - 225, y + 10, 420, 'Shop'));
    y += 440;
    const harvest = add(addCounter(this, PAD, y + 50, 'harvest', 1240, 300));
    const coins = add(addCounter(this, PAD + 330, y + 50, 'coin', 560, 300));
    add(addPlaque(this, W - PAD - 150, y + 50, 300, 96));
    y += 130;
    // Сочность: каждая кнопка показывает свой эффект (juice.ts, particles.ts).
    const off = add(addButton(this, W - PAD - 150, y + 60, 'Disabled', () => undefined, { kind: 'green', w: 300, h: 100, size: TYPE.caption }));
    off.setEnabled(false);
    const demo = (x: number, label: string, fn: (b: Phaser.GameObjects.Container) => void) => {
      const b: Phaser.GameObjects.Container = add(addButton(this, x, y + 60, label, () => fn(b), { kind: 'orange', w: 230, h: 100, size: TYPE.caption }));
    };
    demo(PAD + 115, 'Window', () => {
      const win = addWindow(this, { w: 760, h: 620, title: 'Shop' });
      win.content.add(this.add.text(0, 0, 'Window', labelStyle(TYPE.title, false)).setOrigin(0.5));
    });
    demo(PAD + 365, 'Coins', (b) => {
      const p = b.getWorldTransformMatrix();
      for (let i = 0; i < 5; i++) {
        const ic = addIcon(this, p.tx + (i - 2) * 30, p.ty, 'coin', 70).setDepth(20000);
        flyTo(this, ic, coins.iconPoint(), i === 4 ? () => coins.setValue(560 + 50, true) : undefined, i * 70);
      }
      harvest.setValue(1240 + 36, true);
    });
    demo(PAD + 615, 'Juice', (b) => {
      const p = b.getWorldTransformMatrix();
      shake(this, b);
      dust(this, p.tx, p.ty + 40);
      splash(this, p.tx, p.ty, 0xff8a1f);
      sparkles(this, p.tx, p.ty - 60);
      confetti(this, W / 2, this.cameras.main.worldView.y - 20, W);
      addToast(this, W / 2, p.ty - 140, 'Toast!');
    });
    y += 140;
    add(addProgressBar(this, W / 2 - 120, y + 40, W - PAD * 2 - 240, 52, 0.65));
    [true, true, false].forEach((on, i) => add(addStar(this, W - PAD - 190 + i * 75, y + 40, 70, on)));
    y += 110;
    ALL_ICONS.forEach((n, i) => {
      const cx = PAD + (i % 8) * ((W - PAD * 2) / 8) + (W - PAD * 2) / 16;
      const cy = y + Math.floor(i / 8) * 150 + 50;
      add(addIcon(this, cx, cy, n, 84));
      add(this.add.text(cx, cy + 56, n, { fontFamily: FONT, fontSize: `${TYPE.caption - 12}px`, fontStyle: '700', color: '#cfe3b8' }).setOrigin(0.5, 0));
    });
    return y + Math.ceil(ALL_ICONS.length / 8) * 150 + 20;
  }

  /** Файлы в public/art/, которых нет в таблице: опечатка или старьё. */
  private extraFiles(y: number): number {
    const extra = ART_FILES.map((f) => artName(f.p)).filter((n) => !EXPECTED_ART.includes(n));
    if (!extra.length) return y;
    y = this.title(y, 'Not in manifest', `${extra.length} files in public/art/ that the game does not expect`);
    extra.forEach((n, i) => this.cell(n, PAD + (i % COLS) * CELL, y + Math.floor(i / COLS) * (CELL + 50), CELL, CELL + 50));
    return y + Math.ceil(extra.length / COLS) * (CELL + 50);
  }
}
