// «Как играть» (настройки): правила уровня короткими карточками — сбор, ходы, звёзды, навес, бустеры — и механики,
// которые игрок уже встретил. Тексты общие с обучением: поправил подсказку — поправилась и справка.

import type Phaser from 'phaser';
import { boostersFor } from '../data/boosters';
import { GEM } from '../data/gems';
import { passOn } from '../data/pass';
import type { Mechanic } from '../core/level';
import { t, tk } from '../i18n';
import { SaveService } from '../state/save';
import { ART, artKey, hasArt, type IconName } from './art';
import { openWindow, text } from './farmWindows';
import { addIcon, type Window } from './kit';
import { addExtra, addUnit, drawCrop } from './levelArt';
import { addScrollList } from './scrollList';
import { TYPE } from './typo';
import { currentView } from './viewport';

type Obj = Phaser.GameObjects.GameObject;
type Pic = (scene: Phaser.Scene, size: number) => Obj;

const icon = (name: IconName): Pic => (s, size) => addIcon(s, 0, 0, name, size);
/** Картинка двора; без листа — ближайший значок. */
const yard = (name: Parameters<typeof ART.yard>[0], or: IconName): Pic => (s, size) => {
  if (!hasArt(s, ART.yard(name))) return addIcon(s, 0, 0, or, size);
  const img = s.add.image(0, 0, artKey(ART.yard(name)));
  return img.setScale(size / Math.max(img.width, img.height));
};
const crop: Pic = (s, size) => {
  if (hasArt(s, ART.crop('carrot'))) {
    const img = s.add.image(0, 0, artKey(ART.crop('carrot')));
    return img.setScale(size / Math.max(img.width, img.height));
  }
  const g = s.add.graphics();
  drawCrop(g, 'carrot', 0, 0, size);
  return g;
};

const MECHANICS: Record<Mechanic, Pic> = {
  weed: (s, size) => addExtra(s, 'weed', 0, 0, size) as Obj,
  tarp: yard('tarp', 'lock'),
  pumpkin: (s, size) => addExtra(s, 'pumpkin', 0, 0, size) as Obj,
  multi: (s, size) => addUnit(s, 'tomato', 'trailer', size),
  gate: yard('key', 'lock'),
  hay: (s, size) => addExtra(s, 'haystack', 0, 0, size) as Obj,
  turns: yard('turn_arrow', 'turn'),
  combine: (s, size) => addUnit(s, 'wheat', 'combine', size),
};

/** Что показать: сначала правила, потом бустеры и встреченные механики. */
function topics(): [Pic, string][] {
  const d = SaveService.load();
  const list: [Pic, string][] = [
    [crop, t('coach_edge')],
    [(s, size) => addUnit(s, 'carrot', 'trailer', size), t('coach_slots')],
    [icon('moves'), t('coach_moves')],
    [icon('undo'), `${t('coach_undo')}. ${t('coach_restart')}`],
    [icon('star'), `${t('help_stars')}. ${t('stars_continue')}`],
    [icon('shed_plus'), `${t('coach_shed_what')}. ${t('coach_shed_full')}`],
  ];
  const boosters = { tow: 'tow', shed: 'shed_plus', turn: 'turn' } as const;
  for (const b of boostersFor(d.level)) list.push([icon(boosters[b]), `${tk(`booster_${b}`)}. ${tk(`booster_${b}_note`)}`]);
  if (passOn(d)) list.push([icon('pass_icon'), `${t('coach_pass_row')}. ${t('pass_points_note')}`]);
  if (d.level >= 5) list.push([icon(GEM.icon), `${t(GEM.name)}. ${t('gem_note')}`]);
  for (const m of Object.keys(MECHANICS) as Mechanic[]) if (d.flags[`mech_${m}`]) list.push([MECHANICS[m], tk(`hint_mech_${m}`).replace('\n', ' ')]);
  return list;
}

export function openHelp(scene: Phaser.Scene): Window {
  const h = Math.min(1500, currentView(scene).h - 240);
  const win = openWindow(scene, { w: 960, h, title: t('help_title') }).setName('help') as Window;
  const list = addScrollList(scene, 0, -h / 2 + 76, 900, h - 156);
  win.content.add(list);
  const label = (s: string) => text(scene, -255, 0, s, TYPE.body).setOrigin(0, 0.5).setAlign('left').setWordWrapWidth(660);
  let y = 14;
  for (const [pic, s] of topics()) {
    // Высота карточки — по тексту: он на разных языках разной длины.
    const probe = label(s);
    const row = Math.max(150, probe.height + 48);
    probe.destroy();
    list.item(y, row, () => {
      const g = scene.add.graphics();
      g.fillStyle(0xcfae7c, 1).fillRoundedRect(-430, -row / 2, 860, row, 26).fillStyle(0xfffdf6, 1).fillRoundedRect(-425, -row / 2 + 5, 850, row - 13, 22);
      const at = scene.add.container(-345, 0, [pic(scene, 112)]);
      return scene.add.container(0, 0, [g, at, label(s)]);
    });
    y += row + 14;
  }
  list.finish(y);
  return win;
}
