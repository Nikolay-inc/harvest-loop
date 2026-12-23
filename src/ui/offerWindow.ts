// Окно персонального предложения (задание 7): прилавок-шапка, набор, что внутри, насколько выгоднее обычных наборов,
// сколько ещё действует и цена из магазина. Правила — src/monetization/offers.ts, показывает его FarmScene.offerTick.

import type Phaser from 'phaser';
import { farmNow } from '../farm/clock';
import { fmt, t } from '../i18n';
import { Store } from '../monetization/iap';
import { offerDeal, offerLeft, shownReward, type OfferKey } from '../monetization/offers';
import { SaveService } from '../state/save';
import { ART, artKey, hasArt } from './art';
import { button, fitText, itemName, openWindow, text } from './farmWindows';
import { pop, pulse } from './juice';
import { addIcon, addRibbon, type Window } from './kit';
import { addPicture } from './passWindow';
import { addRewardRow, gainsOf } from './rewardRow';
import type { StoreHooks } from './storeWindow';
import { addTimer } from './timer';
import { TYPE } from './typo';

/** Меньше этого хвастаться нечем — плашки нет. */
const MIN_DEAL = 1.2;

export interface OfferHooks extends StoreHooks {
  /** Закрыли без покупки. */
  dismissed(key: OfferKey): void;
  paid(key: OfferKey): void;
}

/** Красная звезда «×2,5». */
function addDeal(scene: Phaser.Scene, x: number, y: number, deal: number): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y).setName('offer_deal');
  const name = ART.offer('offer_badge');
  if (hasArt(scene, name)) c.add(scene.add.image(0, 0, artKey(name)).setDisplaySize(220, 220));
  else c.add(scene.add.graphics().fillStyle(0x4a2e1b, 1).fillCircle(0, 0, 94).fillStyle(0xe8423f, 1).fillCircle(0, 0, 86));
  c.add(fitText(text(scene, 0, -2, `×${fmt(deal)}`, TYPE.title, true), 140));
  return c.setAngle(10);
}

export function openOffer(scene: Phaser.Scene, key: OfferKey, on: OfferHooks): Window {
  const d = SaveService.load();
  const r = shownReward(d, key);
  const deal = offerDeal(key, r);
  const gains = gainsOf(r);
  const lines = gains.length > 3 ? 2 : 1;
  const rowsH = lines * 124 + 36 + (r.item ? 54 : 0);
  const h = 1130 + rowsH;
  let bought = false;
  const win = openWindow(scene, { w: 940, h, onClose: () => !bought && on.dismissed(key) }).setName('offer') as Window;
  const c = win.content;
  // Прилавок выступает над окном: опускаем всё на половину выступа.
  c.parentContainer.y += 90;
  const top = -h / 2;

  addPicture(scene, c, ART.offer('offer_bg'), 0, top + 325, 860, 570);
  const head = ART.offer('offer_header');
  if (hasArt(scene, head)) c.add(scene.add.image(0, top + 175, artKey(head)).setOrigin(0.5, 1).setScale(0.62));
  c.add(addRibbon(scene, 0, top + 195, 760, t(d.offer.segment === 'back' ? 'offer_back' : 'offer_title')));
  const pack = addIcon(scene, 0, top + 432, key, 340);
  c.add(pack);
  if (deal >= MIN_DEAL) {
    const badge = addDeal(scene, 285, top + 385, deal);
    c.add(badge);
    pop(scene, badge, 350);
    c.add(fitText(text(scene, 0, top + 660, t('offer_deal', { n: deal })), 820));
  }

  const mid = top + 705 + rowsH / 2;
  const plate = scene.add.graphics();
  plate.fillStyle(0xcfae7c, 1).fillRoundedRect(-430, mid - rowsH / 2, 860, rowsH, 26).fillStyle(0xfffdf6, 1).fillRoundedRect(-425, mid - rowsH / 2 + 5, 850, rowsH - 13, 22);
  const row = addRewardRow(scene, 0, mid - (r.item ? 29 : 2), gains, { size: 112, max: 800, lines });
  c.add([plate, row]);
  // Украшение без подписи не узнать.
  if (r.item) c.add(fitText(text(scene, 0, mid + rowsH / 2 - 44, itemName(r.item)), 780));

  const y = top + 705 + rowsH;
  const clock = scene.add.graphics();
  clock.fillStyle(0x4a2e1b, 0.88).fillRoundedRect(-330, y + 24, 660, 80, 40);
  c.add([clock, addIcon(scene, -318, y + 62, 'offer_timer', 112)]);
  c.add(addTimer(scene, 30, y + 62, () => offerLeft(SaveService.load(), farmNow()), { size: TYPE.body, light: true, max: 520, clock: true, wrap: (time) => t('offer_left', { time }) }));

  let busy = false;
  const buy = button(scene, 0, y + 198, Store.price(key), () => {
    if (busy) return;
    busy = true;
    void Store.purchase(key).then((res) => {
      busy = false;
      if (res.ok) {
        bought = true;
        if (win.active) win.close();
        on.paid(key);
        on.bought(key, res.reward);
      } else if (res.reason !== 'cancelled') on.say(t(res.reason === 'pending' ? 'buy_pending' : 'buy_failed'));
    });
  }, 560, 'green', 138).setName('iap_offer');
  c.add([buy, button(scene, 0, y + 330, t('later'), () => win.close(), 360, 'cream', 98).setName('offer_later')]);
  pulse(scene, buy, 0.03);
  return win;
}
