// Ошибка Phaser 3.90 (NineSliceWebGLRenderer): если буфер вершин кончается посреди 9-slice, он сбрасывается, но остаток
// рамки пишется со сдвигом на одно число (`vertexOffset = 0` вместо −1). На экране пропадает кусок рамки, а если граница
// пришлась на середину квадрата — остаётся один треугольник. Число вершин меняется от кадра к кадру, поэтому рамка мерцала.
// Лечение: не помещается целиком — сбросить буфер до рамки, а не посреди неё. Проверка — `npm run e2e-farm -- frames`.

import Phaser from 'phaser';

type Render = (renderer: Phaser.Renderer.WebGL.WebGLRenderer, src: Phaser.GameObjects.NineSlice, camera: Phaser.Cameras.Scene2D.Camera, parent?: Phaser.GameObjects.Components.TransformMatrix) => void;

export function fixNineSlice() {
  const proto = Phaser.GameObjects.NineSlice.prototype as unknown as { renderWebGL: Render };
  const draw = proto.renderWebGL;
  proto.renderWebGL = function (renderer, src, camera, parent) {
    const pipe = renderer.pipelines.set(src.pipeline, src);
    if (pipe.shouldFlush(src.vertices.length)) pipe.flush();
    draw.call(this, renderer, src, camera, parent);
  };
}
