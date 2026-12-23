// Частицы (этап 1Б.2): пыль из-под колёс, брызги урожая при сборе, звёздочки, конфетти. Текстуры частиц
// рисуются кодом один раз на игру (generateTexture). При уменьшении движения (motion.ts) частиц нет.

import Phaser from 'phaser';
import { motionOn } from './motion';

const TEX = { dot: 'fx:dot', star: 'fx:star', chip: 'fx:chip' } as const;

function ensureTextures(scene: Phaser.Scene) {
  if (scene.textures.exists(TEX.dot)) return;
  const g = scene.make.graphics({}, false);
  g.fillStyle(0xffffff, 1).fillCircle(16, 16, 16);
  g.generateTexture(TEX.dot, 32, 32);
  g.clear();
  const pts: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 7 : 16;
    pts.push(new Phaser.Math.Vector2(16 + Math.cos(a) * r, 16 + Math.sin(a) * r));
  }
  g.fillStyle(0xffffff, 1).fillPoints(pts, true);
  g.generateTexture(TEX.star, 32, 32);
  g.clear();
  g.fillStyle(0xffffff, 1).fillRect(0, 0, 14, 24);
  g.generateTexture(TEX.chip, 14, 24);
  g.destroy();
}

function burst(scene: Phaser.Scene, x: number, y: number, tex: string, cfg: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig, count: number, depth: number) {
  if (!motionOn()) return null;
  ensureTextures(scene);
  const e = scene.add.particles(x, y, tex, { ...cfg, emitting: false }).setDepth(depth);
  e.explode(count);
  scene.time.delayedCall(((cfg.lifespan as number) ?? 800) + 200, () => e.destroy());
  return e;
}

/** Пыль: серо-бежевые клубы, разлетаются в стороны и тают (выезд трактора, постановка постройки). */
export const dust = (scene: Phaser.Scene, x: number, y: number, depth = 5000) =>
  burst(scene, x, y, TEX.dot, { speed: { min: 60, max: 180 }, angle: { min: 180, max: 360 }, scale: { start: 0.9, end: 1.8 }, alpha: { start: 0.55, end: 0 }, tint: 0xd8c3a0, lifespan: 600, gravityY: -40 }, 10, depth);

/** Брызги урожая цвета культуры (сбор грядки). */
export const splash = (scene: Phaser.Scene, x: number, y: number, color: number, depth = 5000) =>
  burst(scene, x, y, TEX.dot, { speed: { min: 180, max: 420 }, angle: { min: 200, max: 340 }, scale: { start: 0.55, end: 0.1 }, alpha: { start: 1, end: 0.2 }, tint: [color, 0xffffff], lifespan: 650, gravityY: 900 }, 14, depth);

/** Звёздочки: золотые искры вокруг (награда, покупка). */
export const sparkles = (scene: Phaser.Scene, x: number, y: number, depth = 20000) =>
  burst(scene, x, y, TEX.star, { speed: { min: 120, max: 340 }, scale: { start: 1.1, end: 0 }, rotate: { min: 0, max: 360 }, tint: [0xffd23f, 0xfff1a8, 0xffffff], lifespan: 800 }, 16, depth);

/** Искры из щели сундука: несколько мелких звёздочек вверх. */
export const sparks = (scene: Phaser.Scene, x: number, y: number, depth = 20000) =>
  burst(scene, x, y, TEX.star, { speed: { min: 160, max: 380 }, angle: { min: 215, max: 325 }, scale: { start: 0.7, end: 0 }, rotate: { min: 0, max: 360 }, tint: [0xffd23f, 0xfff1a8], lifespan: 480, gravityY: 500 }, 3, depth);

/** Конфетти: сверху экрана (победа); up — хлопком вверх из точки (сундук). */
export const confetti = (scene: Phaser.Scene, x: number, y: number, width: number, depth = 20000, up = false) =>
  burst(
    scene,
    x,
    y,
    TEX.chip,
    {
      x: { min: -width / 2, max: width / 2 },
      speedY: up ? { min: -1150, max: -450 } : { min: 200, max: 520 },
      speedX: up ? { min: -520, max: 520 } : { min: -160, max: 160 },
      rotate: { start: 0, end: 720 },
      scale: { min: 0.8, max: 1.4 },
      tint: [0xff8a1f, 0x45b844, 0xf0bf25, 0xe8423f, 0x8a4fd0, 0x3b78e0],
      lifespan: 1800,
      gravityY: up ? 1300 : 500,
    },
    70,
    depth,
  );
