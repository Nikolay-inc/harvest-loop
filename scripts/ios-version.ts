// npm run ios:version — версия (package.json) и номер сборки (число коммитов) в iOS-проект перед архивом в Xcode.
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const version = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version;
const build = execSync('git rev-list --count HEAD').toString().trim();
const pbx = 'ios/App/App.xcodeproj/project.pbxproj';
writeFileSync(pbx, readFileSync(pbx, 'utf8').replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${version};`).replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${build};`));
console.log(`iOS: версия ${version}, сборка ${build}`);
