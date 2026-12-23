// Название игры — только здесь. Сменить везде разом (приложения, страницы site/, тексты сторов, документы):
// npm run brand -- "Название" "Подзаголовок" (scripts/brand.ts). Подзаголовок игрока переводится — app_subtitle в i18n.
// Не меняются: bundle id com.severgames.harvestloop, ключ сохранения, адрес сайта /harvest-loop/ и имя репозитория.

export const GAME_TITLE = 'Hay Wagon';
export const GAME_SUBTITLE = 'Tractor Farm';
export const GAME_NAME = `${GAME_TITLE}: ${GAME_SUBTITLE}`;
export const GAME_ABOUT = `${GAME_NAME} — send tractors around the field, bring in the harvest and grow your farm.`;
