// Страница прослушивания (?sounds, только npm run dev): сравнить звуки отправки на телефоне. Инструмент, без i18n.

import { COMBINE_PITCH, initAudio, knock, launchSound, sfx, soundContext, tone } from '../audio/sfx';

/** Прежний звук отправки — для сравнения. */
export function oldLaunch(c: AudioContext) {
  [0, 0.09, 0.16, 0.22].forEach((d, i) => (knock(c, 160 + i * 30, 0.09, 0.5, d, 1.5), tone(c, 80 + i * 14, 0.09, 0.12, d, 'square')));
}

export function openSounds() {
  initAudio();
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;z-index:10;display:flex;flex-direction:column;justify-content:center;gap:16px;padding:24px;background:#f6e7c4';
  const play = (run: (c: AudioContext) => void) => () => {
    const c = soundContext();
    if (c) run(c);
  };
  const list: [string, () => void][] = [
    ['Old launch', play(oldLaunch)],
    ['New launch: tractor', play((c) => launchSound(c))],
    ['New launch: combine', play((c) => launchSound(c, COMBINE_PITCH))],
    ['New launch x4 in a row', () => [0, 120, 240, 360].forEach((ms) => setTimeout(() => sfx('launch'), ms))],
    ['Blocked', () => sfx('blocked')],
    ['Place (for loudness)', () => sfx('place')],
  ];
  for (const [name, run] of list) {
    const b = document.createElement('button');
    b.textContent = name;
    b.style.cssText = 'font:800 20px Nunito,sans-serif;padding:18px;border-radius:18px;border:3px solid #4a2e1b;background:#fffaf0;color:#4a2e1b';
    b.onclick = run;
    box.append(b);
  }
  document.body.append(box);
}
