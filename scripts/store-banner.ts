// npm run store-banner — картинка для описания в Google Play, 1024×500: artifacts/store/feature-1024x500.png.
// Справа — сцена с иконки, влево она продолжена небом, холмами и травой из игры, поверх — название.
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { GAME_SUBTITLE, GAME_TITLE } from '../src/brand';

const [W, H] = [1024, 500];
const SCENE = 600; // сторона сцены
const TOP = 34; // сколько неба срезать сверху
const X = W - SCENE + 14;
const url = (b: Buffer, type: string) => `data:${type};base64,${b.toString('base64')}`;
const art = (name: string) => url(readFileSync(`public/art/${name}.webp`), 'image/webp');
const font = url(readFileSync('node_modules/@fontsource/nunito/files/nunito-latin-900-normal.woff2'), 'font/woff2');

const src = 'assets/src/app_icon.jpg';
const scene = await sharp(src).resize(SCENE, SCENE).jpeg({ quality: 95 }).toBuffer();
const [name, sub] = [GAME_TITLE, GAME_SUBTITLE];
const html = `<style>
@font-face { font-family: N; src: url(${font}); }
* { margin: 0 } body { width: ${W}px; height: ${H}px; overflow: hidden; position: relative; font-family: N; }
img, div { position: absolute }
.scene { left: ${X}px; top: ${-TOP}px; -webkit-mask-image: linear-gradient(90deg, transparent, #000 80px); }
.t { left: 12px; width: 450px; text-align: center; color: #fff; paint-order: stroke fill; -webkit-text-stroke: 14px #4A2E1B; line-height: 1; white-space: nowrap; filter: drop-shadow(0 6px 0 rgba(74,46,27,.45)); }
</style><body>
<div style="inset:0;background:linear-gradient(#2f9bee,#8fd3fb 46%,#cdeefc 52%)"></div>
<svg style="position:absolute;left:0;top:0" width="${X + 120}" height="${H}">
<defs><pattern id="g" width="256" height="256" patternUnits="userSpaceOnUse"><image href="${art('tiles/tex_grass')}" width="256" height="256"/></pattern></defs>
<g fill="#fff"><g opacity=".95"><ellipse cx="70" cy="66" rx="46" ry="17"/><circle cx="58" cy="52" r="20"/><circle cx="86" cy="50" r="15"/></g></g>
<path d="M0 232Q120 170 260 214T${X + 120} 196V${H}H0Z" fill="#7cc25a"/>
<path d="M0 262Q150 216 330 246T${X + 120} 236V${H}H0Z" fill="#5fae3f"/>
<path d="M0 300Q170 268 340 290T${X + 120} 278V${H}H0Z" fill="url(#g)"/>
<path d="M0 462Q240 446 ${X + 120} 452V${H}H0Z" fill="#a97645"/><path d="M0 462Q240 446 ${X + 120} 452" stroke="#8f5f35" stroke-width="4" fill="none"/>
</svg>
<img class="scene" src="${url(scene, 'image/jpeg')}">
<img src="${art('buildings/mill_1')}" style="left:44px;top:222px;height:206px">
<img src="${art('buildings/house_1')}" style="left:222px;top:246px;height:186px">
<div class="t" style="top:52px;font-size:74px">${name}</div>
<div class="t" style="top:138px;font-size:48px;color:#FFD84A;-webkit-text-stroke-width:11px">${sub}</div>
</body>`;

mkdirSync('artifacts/store', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: W, height: H } });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: 'artifacts/store/feature-1024x500.png' });
await browser.close();
console.log('✓ artifacts/store/feature-1024x500.png');
