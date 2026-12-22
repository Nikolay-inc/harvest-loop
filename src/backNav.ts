// Кнопка и жест «Назад» на Android (@capacitor/app backButton). Перенесено из Tinker Stack:
// 1) открыто окно — закрыть его (HTML-окно аккаунта, потом окна игры — сверху вниз);
// 2) с уровня — на ферму (как кнопка «назад» на уровне);
// 3) на ферме — свернуть приложение (ферма — главный экран).
// Окна регистрируются сами (pushBack), решение по сценам — чистая функция backAction (тест).

/** Окна, которые закрывает «Назад»: последнее открытое — первым. */
const stack: (() => void)[] = [];

/** Зарегистрировать окно: close вызывается по «Назад». Возвращает функцию снятия (при закрытии окна). */
export function pushBack(close: () => void): () => void {
  stack.push(close);
  return () => {
    const i = stack.lastIndexOf(close);
    if (i >= 0) stack.splice(i, 1);
  };
}

/** Закрыть верхнее окно; false — окон нет. */
export function popBack(): boolean {
  const top = stack[stack.length - 1];
  if (!top) return false;
  top();
  return true;
}

export const openWindows = () => stack.length;

export type BackAction =
  | { kind: 'html' } // HTML-окно поверх игры (аккаунт)
  | { kind: 'window' } // окно игры
  | { kind: 'ignore' } // загрузка — ждём её окончания
  | { kind: 'level' } // уровень → на ферму (LevelScene, APP_BACK)
  | { kind: 'exit' }; // ферма → свернуть приложение

/** Что делать по «Назад»: active — ключи активных сцен, windows — открытых окон, html — открыто HTML-окно. */
export function backAction(active: string[], windows: number, html: boolean): BackAction {
  if (html) return { kind: 'html' };
  if (windows > 0) return { kind: 'window' };
  if (active.includes('Boot') || active.includes('Preload')) return { kind: 'ignore' };
  if (active.includes('Level') || active.includes('Market')) return { kind: 'level' };
  return { kind: 'exit' };
}
