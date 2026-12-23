// Аудиосессия iOS. Категорию задаёт нативная часть (GameAudio.category в ios/App/App/AppDelegate.swift), сюда она приходит
// ответом на 'restore' — чтобы менять её в одном месте. В браузере нативной части нет: 'ambient', как у обычных игр.

type SessionType = 'ambient' | 'playback';
interface Bridge {
  webkit?: { messageHandlers?: { hlAudio?: { postMessage(m: string): Promise<SessionType> } } };
}

/** Мост может не ответить — ждём недолго. */
const WAIT_MS = 1000;

const bridge = () => (typeof window === 'undefined' ? undefined : (window as unknown as Bridge).webkit?.messageHandlers?.hlAudio);

function apply(type: SessionType) {
  // Safari 17+: тип сессии самой страницы.
  const s = typeof navigator === 'undefined' ? undefined : (navigator as unknown as { audioSession?: { type: string } }).audioSession;
  try {
    if (s && s.type !== type) s.type = type;
  } catch {
    /* не поддержан — остаётся системный */
  }
}

/** Снова включить нативную сессию: реклама и системные окна могли её забрать. */
export async function restoreSession(): Promise<void> {
  const b = bridge();
  if (!b) return;
  try {
    const type = await Promise.race([b.postMessage('restore'), new Promise<null>((r) => setTimeout(() => r(null), WAIT_MS))]);
    if (type) apply(type);
  } catch {
    /* звук вернёт следующее касание */
  }
}

export function setSessionType() {
  if (bridge()) void restoreSession();
  else apply('ambient');
}
