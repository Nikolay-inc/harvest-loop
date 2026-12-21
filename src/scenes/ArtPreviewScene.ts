// Экран проверки картинок (?art=preview, этап 1Б.1): все листы из art-src/manifest.json по порядку — нарезанное на
// шахматке (видно прозрачность), недостающее — красной рамкой; файлы, которых нет в таблице, — отдельным блоком.
// Инструмент разработки: подписи — имена файлов, не тексты игрока (поэтому без i18n). Прокрутка — пальцем или
// колесом; «Назад» и Escape — на ферму.

import Phaser from 'phaser';
import { ART_FILES, artKey, artMode, artName, totalBytes } from '../ui/art';
import { ART_SHEETS, EXPECTED_ART, sheetArtNames, type ArtSheet } from '../ui/artSheets';
import { FONT, W } from '../ui/theme';
import { TYPE } from '../ui/typo';
import { keepFitted, type ViewRect } from '../ui/viewport';
import { APP_BACK } from '../lifecycle';

const COLS = 4;
const PAD = 40;
const CELL = (W - PAD * 2) / COLS;
const HEAD = 230;

/** Секция экрана: строит себя в контейнере с y и возвращает высоту. */
export type PreviewSection = (scene: Phaser.Scene, root: Phaser.GameObjects.Container, y: number) => number;

/** Доп. секции сверху (UI-кит, этап 1Б.2). */
const extraSections: PreviewSection[] = [];
export const addPreviewSection = (s: PreviewSection) => void extraSections.push(s);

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
    for (const s of extraSections) y = s(this, this.content, y) + 40;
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

  /** Файлы в public/art/, которых нет в таблице: опечатка или старьё. */
  private extraFiles(y: number): number {
    const extra = ART_FILES.map((f) => artName(f.p)).filter((n) => !EXPECTED_ART.includes(n));
    if (!extra.length) return y;
    y = this.title(y, 'Not in manifest', `${extra.length} files in public/art/ that the game does not expect`);
    extra.forEach((n, i) => this.cell(n, PAD + (i % COLS) * CELL, y + Math.floor(i / COLS) * (CELL + 50), CELL, CELL + 50));
    return y + Math.ceil(extra.length / COLS) * (CELL + 50);
  }
}
