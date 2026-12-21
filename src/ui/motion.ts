// Уменьшение движения: настройка игрока или системная `prefers-reduced-motion`. Тогда анимации кита (juice.ts,
// particles.ts) становятся мгновенными: без отскоков, тряски и частиц, но всё, что меняет состояние, происходит.

import { SaveService } from '../state/save';

/** Чистое правило (тест tests/juice.test.ts). */
export const motionAllowed = (setting: boolean, system: boolean) => !setting && !system;

const systemReduce = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Можно ли анимировать «сочность» (отскоки, тряску, частицы). */
export const motionOn = () => motionAllowed(SaveService.load().settings.reduceMotion, systemReduce());
