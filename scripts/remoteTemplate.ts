// Шаблон Remote Config для Firebase: все ключи игры со значениями из кода (src/analytics/remoteConfig.ts).
import { REMOTE, remoteDefaults } from '../src/analytics/remoteConfig';

export const TEMPLATE_FILE = 'docs/remote-config-hay-wagon.json';

export function templateText(): string {
  const type = (v: unknown) => (typeof v === 'boolean' ? 'BOOLEAN' : typeof v === 'string' ? 'STRING' : 'NUMBER');
  const parameters = Object.fromEntries(
    Object.entries(remoteDefaults()).map(([k, v]) => {
      const spec = REMOTE[k as keyof typeof REMOTE] as unknown;
      return [k, { defaultValue: { value: String(v) }, ...(Array.isArray(spec) ? { description: `${spec[1]}–${spec[2]}` } : {}), valueType: type(v) }];
    }),
  );
  return `${JSON.stringify({ parameters }, null, 2)}\n`;
}
