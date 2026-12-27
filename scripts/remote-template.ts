// npm run remote-template — записать docs/remote-config-hay-wagon.json. Загружает его в консоль Firebase владелец.
import { writeFileSync } from 'node:fs';
import { TEMPLATE_FILE, templateText } from './remoteTemplate';

writeFileSync(TEMPLATE_FILE, templateText());
console.log(`Готово: ${TEMPLATE_FILE}`);
