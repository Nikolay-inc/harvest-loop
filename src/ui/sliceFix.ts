// Две заплатки к NineSlice из Phaser 3.90 (плашки, кнопки, окна кита).
//
// WebGL (NineSliceWebGLRenderer): если буфер вершин кончается посреди 9-slice, он сбрасывается, но остаток рамки
// пишется со сдвигом на одно число (`vertexOffset = 0` вместо −1). На экране пропадает кусок рамки, а если граница
// пришлась на середину квадрата — остаётся один треугольник. Число вершин меняется от кадра к кадру, поэтому рамка
// мерцала. Лечение: не помещается целиком — сбросить буфер до рамки. Проверка — `npm run e2e-farm -- frames`.
//
// Canvas (нет WebGL): отрисовки у NineSlice в Phaser нет вовсе — плашки и кнопки пропадали. Рисуем куски картинки сами
// (slicePieces). Проверка — `npm run e2e-farm -- canvas`.

import Phaser from 'phaser';
import { slicePieces } from './slicePieces';

type Slice = Phaser.GameObjects.NineSlice;
type Camera = Phaser.Cameras.Scene2D.Camera;
type Matrix = Phaser.GameObjects.Components.TransformMatrix;
type WebGL = (renderer: Phaser.Renderer.WebGL.WebGLRenderer, src: Slice, camera: Camera, parent?: Matrix) => void;
type Canvas = (renderer: Phaser.Renderer.Canvas.CanvasRenderer, src: Slice, camera: Camera, parent?: Matrix) => void;
type SetTransform = (renderer: Phaser.Renderer.Canvas.CanvasRenderer, ctx: CanvasRenderingContext2D, src: Slice, camera: Camera, parent?: Matrix) => boolean;

export function fixNineSlice() {
  const proto = Phaser.GameObjects.NineSlice.prototype as unknown as { renderWebGL: WebGL; renderCanvas: Canvas };
  const draw = proto.renderWebGL;
  proto.renderWebGL = function (renderer, src, camera, parent) {
    const pipe = renderer.pipelines.set(src.pipeline, src);
    if (pipe.shouldFlush(src.vertices.length)) pipe.flush();
    draw.call(this, renderer, src, camera, parent);
  };
  const setTransform = Phaser.Renderer.Canvas.SetTransform as unknown as SetTransform;
  proto.renderCanvas = (renderer, src, camera, parent) => {
    const ctx = renderer.currentContext;
    if (!setTransform(renderer, ctx, src, camera, parent)) return;
    camera.addToRenderList(src);
    const f = src.frame;
    const [x, y] = [-src.width * src.originX, -src.height * src.originY];
    const sides = { left: src.leftWidth, right: src.rightWidth, top: src.is3Slice ? 0 : src.topHeight, bottom: src.is3Slice ? 0 : src.bottomHeight };
    for (const p of slicePieces(f.cutWidth, f.cutHeight, src.width, src.height, sides)) {
      // Полпикселя внахлёст — чтобы между кусками не было щелей при дробном масштабе.
      ctx.drawImage(f.source.image as CanvasImageSource, f.cutX + p.sx, f.cutY + p.sy, p.sw, p.sh, x + p.dx, y + p.dy, p.dw + 0.5, p.dh + 0.5);
    }
    ctx.restore();
  };
}
