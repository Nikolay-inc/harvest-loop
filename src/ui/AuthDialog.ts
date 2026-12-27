// Окна аккаунта поверх игры: вход, регистрация, «забыли пароль», новый пароль, управление аккаунтом.
// Это обычные HTML-формы (не Phaser): так работают менеджеры паролей, автозаполнение и клавиатура телефона.
// Перенесено из Tinker Stack, оформление — кремовая карточка и оранжевая кнопка, как в прототипе.

import { Account, AccountError } from '../cloud/account';
import { FEATURES } from '../features';
import { isolateFromGame } from './domIsolation';
import { MODAL, OutsideTap } from './outside';
import { t } from '../i18n';
import { PASSWORD_MIN, validateEmail, validatePassword, validatePasswordPair } from '../cloud/validate';

export type AuthMode = 'login' | 'register' | 'forgot' | 'recovery' | 'change' | 'account';

const STYLE_ID = 'hl-auth-style';
const CSS = `
.hl-auth { position: fixed; inset: 0; z-index: 20; display: flex; align-items: flex-start; justify-content: center;
  padding: max(24px, env(safe-area-inset-top), var(--safe-top, 0px)) 16px 16px; background: rgba(29, 42, 26, .6); overflow-y: auto;
  font-family: Nunito, "Avenir Next", "Segoe UI", system-ui, -apple-system, Roboto, sans-serif; font-weight: 700; }
.hl-auth__card { position: relative; width: 100%; max-width: 380px; margin-top: 4vh; background: #fff8ec; color: #2f2416;
  border-radius: 24px; padding: 22px 20px 20px; box-shadow: 0 10px 30px rgba(0,0,0,.35); }
.hl-auth h2 { margin: 0 0 14px; font-size: 24px; font-weight: 800; text-align: center; }
.hl-auth p { margin: 0 0 12px; font-size: 15px; line-height: 1.4; color: #6b5a42; text-align: center; }
.hl-auth__tabs { display: flex; gap: 6px; margin-bottom: 16px; background: #efe3cc; border-radius: 14px; padding: 4px; }
.hl-auth__tabs button { flex: 1; border: 0; border-radius: 11px; padding: 10px 0; font: inherit; font-size: 16px; font-weight: 800;
  background: transparent; color: #6b5a42; cursor: pointer; }
.hl-auth__tabs button[aria-selected="true"] { background: #2f2416; color: #fff8ec; }
.hl-auth label { display: block; font-size: 14px; color: #6b5a42; margin: 10px 0 6px; }
.hl-auth input { width: 100%; box-sizing: border-box; font: inherit; font-size: 17px; color: #2f2416; background: #fff;
  border: 2px solid #e2d3b5; border-radius: 14px; padding: 12px 14px; outline: none; }
.hl-auth input:focus { border-color: #ff8a1f; }
.hl-auth__pw { position: relative; }
.hl-auth__pw input { padding-right: 92px; }
.hl-auth__show { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); border: 0; background: transparent;
  color: #6b5a42; font: inherit; font-size: 14px; padding: 8px; cursor: pointer; }
.hl-auth__btn { display: block; width: 100%; margin-top: 16px; border: 0; border-radius: 16px; padding: 14px; font: inherit;
  font-size: 18px; font-weight: 800; cursor: pointer; background: #ff8a1f; color: #fff; box-shadow: 0 4px 0 #c96a14; }
.hl-auth__btn:disabled { opacity: .6; cursor: default; }
.hl-auth__btn--ghost { background: #efe3cc; color: #2f2416; box-shadow: 0 4px 0 #c9b896; }
.hl-auth__btn--danger { background: #d9534f; color: #fff; box-shadow: 0 4px 0 #a33a37; }
.hl-auth__link { display: block; margin: 14px auto 0; border: 0; background: transparent; color: #6b5a42; font: inherit;
  font-size: 15px; text-decoration: underline; cursor: pointer; }
.hl-auth__msg { min-height: 20px; margin-top: 12px; font-size: 15px; text-align: center; }
.hl-auth__msg--error { color: #c0392b; }
.hl-auth__msg--ok { color: #2e8b3c; }
.hl-auth__close { position: absolute; right: 10px; top: 8px; border: 0; background: transparent; color: #6b5a42;
  font-size: 28px; line-height: 1; padding: 6px 10px; cursor: pointer; }
.hl-auth__hint { font-size: 13px; color: #8a7558; margin-top: 6px; }
/* Низкий экран (375×667 и ниже): окно помещается без прокрутки — меньше отступов и шрифтов. */
@media (max-height: 700px) {
  .hl-auth { padding-top: max(10px, env(safe-area-inset-top), var(--safe-top, 0px)); }
  .hl-auth__card { margin-top: 0; padding: 14px 16px 12px; }
  .hl-auth h2 { margin-bottom: 8px; font-size: 20px; }
  .hl-auth p { margin-bottom: 8px; font-size: 14px; line-height: 1.3; }
  .hl-auth__tabs { margin-bottom: 8px; }
  .hl-auth__tabs button { padding: 8px 0; }
  .hl-auth label { margin: 6px 0 4px; }
  .hl-auth input { padding: 10px 12px; font-size: 16px; }
  .hl-auth__btn { margin-top: 10px; padding: 11px; font-size: 17px; }
  .hl-auth__link { margin-top: 8px; }
  .hl-auth__msg { min-height: 0; margin-top: 6px; }
  .hl-auth__hint { margin-top: 4px; }
}
`;

/** Стили HTML-окон поверх игры (подключаются один раз). */
export function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const s = document.createElement('style');
  s.id = STYLE_ID;
  s.textContent = CSS;
  document.head.appendChild(s);
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & Record<string, unknown> = {}, ...children: (Node | string)[]) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = String(v);
    else if (k.startsWith('aria-') || k === 'autocomplete' || k === 'inputmode' || k === 'role') e.setAttribute(k, String(v));
    else (e as unknown as Record<string, unknown>)[k] = v;
  }
  e.append(...children);
  return e;
}

function passwordField(id: string, label: string, autocomplete: string) {
  const input = el('input', { id, type: 'password', autocomplete: autocomplete as AutoFill, required: true, minLength: PASSWORD_MIN, maxLength: 72 });
  const show = el('button', { type: 'button', class: 'hl-auth__show', textContent: t('pw_show') });
  show.addEventListener('click', () => {
    const hidden = input.type === 'password';
    input.type = hidden ? 'text' : 'password';
    show.textContent = hidden ? t('pw_hide') : t('pw_show');
  });
  return { input, node: el('div', {}, el('label', { htmlFor: id, textContent: label }), el('div', { class: 'hl-auth__pw' }, input, show)) };
}

let current: { close: () => void } | null = null;

/**
 * Phaser слушает нажатия на всём окне и считает клик вне холста нажатием в игре — поэтому окно
 * изолировано от игры (isolateFromGame), а на время показа ввод игры выключается (хуки ставит main.ts).
 */
let gameInput: { pause: () => void; resume: () => void } | null = null;

export function setGameInputHooks(hooks: { pause: () => void; resume: () => void }) {
  gameInput = hooks;
}


/**
 * Открывает окно аккаунта. onClose вызывается при закрытии (после входа/выхода — чтобы экран обновился).
 * Повторный вызов заменяет открытое окно.
 */
export interface AuthDialogOptions {
  onClose?: () => void;
  email?: string;
  message?: { text: string; ok?: boolean };
  /** Заголовок и текст вместо обычных (например, «Сохрани прогресс» после первой победы). */
  intro?: { title: string; text: string };
  /** Показать ссылку «Не сейчас» под формой. */
  later?: boolean;
}

export function openAuthDialog(mode: AuthMode, opts: AuthDialogOptions = {}) {
  ensureStyle();
  current?.close();
  const root = el('div', { class: 'hl-auth', role: 'dialog', 'aria-modal': 'true' });
  const card = el('div', { class: 'hl-auth__card' });
  root.append(card);
  // Клавиши из формы не должны доходить до игры (Enter в меню запускает уровень).
  root.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') close();
  });
  root.addEventListener('keyup', (e) => e.stopPropagation());
  isolateFromGame(root);
  // По затемнению — как у окон игры (outside.ts): обычно не закрывает, с настройкой — только честный тап. Закрываем
  // на 'click' — последнем событии нажатия. Если закрыть раньше
  // (на pointerdown), остаток того же нажатия (mousedown/click) попадёт уже в игру.
  const tap = new OutsideTap();
  root.addEventListener('pointerdown', (e) => (e.target === root ? tap.down(0, e.clientX, e.clientY) : tap.cancel()));
  root.addEventListener('click', (e) => {
    if (e.target === root && tap.up(0, e.clientX, e.clientY) && MODAL.tapOutside) close();
  });

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    root.remove();
    current = null;
    // Ввод игры — чуть позже: на телефоне после касания ещё приходят эмулированные клики мыши.
    setTimeout(() => {
      if (!current) gameInput?.resume();
    }, 150);
    opts.onClose?.();
  };
  current = { close };

  const render = (m: AuthMode, email = opts.email ?? '', message?: { text: string; ok?: boolean }) => {
    card.replaceChildren();
    card.append(el('button', { type: 'button', class: 'hl-auth__close', 'aria-label': t('close'), textContent: '×', onclick: close }));
    const msg = el('div', { class: 'hl-auth__msg', role: 'status' });
    const say = (text: string, ok = false) => {
      msg.textContent = text;
      msg.className = `hl-auth__msg ${ok ? 'hl-auth__msg--ok' : 'hl-auth__msg--error'}`;
    };
    if (message) say(message.text, message.ok);

    if (!Account.configured) {
      card.append(
        el('h2', { textContent: t('account') }),
        el('p', { textContent: t('auth_no_server') }),
        el('button', { type: 'button', class: 'hl-auth__btn hl-auth__btn--ghost', textContent: t('ok'), onclick: close }),
      );
      return;
    }

    // Обёртка для кнопок отправки: блокируем повторное нажатие, показываем ошибку.
    const run = async (btn: HTMLButtonElement, fn: () => Promise<void>) => {
      btn.disabled = true;
      say('');
      try {
        await fn();
      } catch (e) {
        say(e instanceof AccountError ? e.message : t('e_generic'));
      } finally {
        btn.disabled = false;
      }
    };

    if (m === 'login' || m === 'register') {
      const tabs = el(
        'div',
        { class: 'hl-auth__tabs', role: 'tablist' },
        el('button', { type: 'button', role: 'tab', 'aria-selected': String(m === 'login'), textContent: t('auth_login_tab'), onclick: () => render('login', emailIn.value) }),
        el('button', { type: 'button', role: 'tab', 'aria-selected': String(m === 'register'), textContent: t('auth_register_tab'), onclick: () => render('register', emailIn.value) }),
      );
      const emailIn = el('input', { id: 'hl-email', type: 'email', autocomplete: 'email', inputmode: 'email', required: true, value: email, maxLength: 254 });
      const pw = passwordField('hl-pw', t('auth_password'), m === 'login' ? 'current-password' : 'new-password');
      const pw2 = m === 'register' ? passwordField('hl-pw2', t('auth_password_again'), 'new-password') : null;
      const submit = el('button', { type: 'submit', class: 'hl-auth__btn', textContent: m === 'login' ? t('login') : t('auth_register') });
      const form = el('form', { noValidate: true }, el('label', { htmlFor: 'hl-email', textContent: t('auth_email') }), emailIn, pw.node);
      if (pw2) form.append(pw2.node, el('div', { class: 'hl-auth__hint', textContent: t('auth_pw_min', { n: PASSWORD_MIN }) }));
      form.append(submit, msg);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const err = validateEmail(emailIn.value) ?? (pw2 ? validatePasswordPair(pw.input.value, pw2.input.value) : validatePassword(pw.input.value));
        if (err) return say(err);
        void run(submit, async () => {
          if (m === 'login') {
            await Account.signIn(emailIn.value, pw.input.value);
            close();
          } else {
            const res = await Account.signUp(emailIn.value, pw.input.value);
            if (res === 'signed_in') close();
            else render('login', emailIn.value, { text: t('auth_mail_sent', { email: emailIn.value.trim() }), ok: true });
          }
        });
      });
      if (opts.intro) card.append(el('h2', { textContent: opts.intro.title }), el('p', { textContent: opts.intro.text }));
      else {
        card.append(el('h2', { textContent: m === 'login' ? t('auth_login_tab') : t('auth_register_tab') }), el('p', { textContent: t('auth_why') }));
      }
      card.append(tabs, form);
      if (m === 'login' && FEATURES.passwordReset) card.append(el('button', { type: 'button', class: 'hl-auth__link', textContent: t('auth_forgot'), onclick: () => render('forgot', emailIn.value) }));
      if (opts.later) card.append(el('button', { type: 'button', class: 'hl-auth__link', textContent: t('auth_not_now'), onclick: close }));
      return;
    }

    if (m === 'forgot') {
      const emailIn = el('input', { id: 'hl-email', type: 'email', autocomplete: 'email', inputmode: 'email', required: true, value: email });
      const submit = el('button', { type: 'submit', class: 'hl-auth__btn', textContent: t('auth_send_link') });
      const form = el('form', { noValidate: true }, el('label', { htmlFor: 'hl-email', textContent: t('auth_email') }), emailIn, submit, msg);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const err = validateEmail(emailIn.value);
        if (err) return say(err);
        void run(submit, async () => {
          await Account.requestPasswordReset(emailIn.value);
          say(t('auth_reset_sent'), true);
        });
      });
      card.append(
        el('h2', { textContent: t('auth_new_password') }),
        el('p', { textContent: t('auth_reset_note') }),
        form,
        el('button', { type: 'button', class: 'hl-auth__link', textContent: t('auth_back_login'), onclick: () => render('login', emailIn.value) }),
      );
      return;
    }

    if (m === 'recovery' || m === 'change') {
      const pw = passwordField('hl-pw', t('auth_new_password'), 'new-password');
      const pw2 = passwordField('hl-pw2', t('auth_again'), 'new-password');
      const submit = el('button', { type: 'submit', class: 'hl-auth__btn', textContent: t('auth_save_password') });
      // Скрытое поле email помогает менеджеру паролей понять, к какому аккаунту пароль.
      const hiddenEmail = el('input', { type: 'email', autocomplete: 'username', value: Account.user?.email ?? '', hidden: true });
      const form = el('form', { noValidate: true }, hiddenEmail, pw.node, pw2.node, el('div', { class: 'hl-auth__hint', textContent: t('auth_pw_min', { n: PASSWORD_MIN }) }), submit, msg);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const err = validatePasswordPair(pw.input.value, pw2.input.value);
        if (err) return say(err);
        void run(submit, async () => {
          await Account.updatePassword(pw.input.value);
          render('account', '', { text: t('auth_pw_updated'), ok: true });
        });
      });
      card.append(el('h2', { textContent: m === 'recovery' ? t('auth_set_new_password') : t('auth_change_password') }), form);
      return;
    }

    // m === 'account'
    if (!Account.user) return render('login');
    const status: Record<string, string> = {
      synced: t('sync_synced'),
      syncing: t('sync_syncing'),
      offline: t('sync_offline'),
      off: '',
    };
    const logout = el('button', { type: 'button', class: 'hl-auth__btn hl-auth__btn--ghost', textContent: t('auth_logout') });
    logout.addEventListener('click', () =>
      void run(logout, async () => {
        await Account.signOut();
        close();
      }),
    );
    card.append(
      el('h2', { textContent: t('account') }),
      el('p', { textContent: t('auth_logged_as', { email: Account.user.email ?? t('auth_player') }) }),
      ...(status[Account.syncStatus] ? [el('p', { textContent: status[Account.syncStatus] })] : []),
      el('button', { type: 'button', class: 'hl-auth__btn hl-auth__btn--ghost', textContent: t('auth_change_password'), onclick: () => render('change') }),
      logout,
      el('button', { type: 'button', class: 'hl-auth__link', textContent: t('auth_delete'), onclick: () => renderDelete() }),
      msg,
    );
  };

  const renderDelete = () => {
    card.replaceChildren();
    const msg = el('div', { class: 'hl-auth__msg hl-auth__msg--error', role: 'status' });
    const confirmBtn = el('button', { type: 'button', class: 'hl-auth__btn hl-auth__btn--danger', textContent: t('auth_delete_forever') });
    confirmBtn.addEventListener('click', async () => {
      confirmBtn.disabled = true;
      try {
        await Account.deleteAccount();
        close();
      } catch (e) {
        msg.textContent = e instanceof AccountError ? e.message : t('auth_delete_failed');
        confirmBtn.disabled = false;
      }
    });
    card.append(
      el('button', { type: 'button', class: 'hl-auth__close', 'aria-label': t('close'), textContent: '×', onclick: close }),
      el('h2', { textContent: t('auth_delete_q') }),
      el('p', { textContent: t('auth_delete_text', { email: Account.user?.email ?? '' }) }),
      confirmBtn,
      el('button', { type: 'button', class: 'hl-auth__btn hl-auth__btn--ghost', textContent: t('auth_keep'), onclick: () => render('account') }),
      msg,
    );
  };

  render(mode, opts.email, opts.message);
  document.body.appendChild(root);
  gameInput?.pause();
  return close;
}

export function isAuthDialogOpen() {
  return current !== null;
}
