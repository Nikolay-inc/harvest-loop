import { describe, expect, it } from 'vitest';
import { applyRemote, parseRemote, remoteDefaults } from '../src/analytics/remoteConfig';
import { MODAL, OutsideTap } from '../src/ui/outside';

describe('тап по затемнению', () => {
  it('честный: лёг и поднялся на месте', () => {
    const t = new OutsideTap();
    t.down(1, 10, 10);
    expect(t.up(1, 14, 12)).toBe(true);
    // Одно нажатие — один раз.
    expect(t.up(1, 14, 12)).toBe(false);
  });
  it('палец лёг внутри окна, а поднялся снаружи — нет', () => {
    expect(new OutsideTap().up(1, 10, 10)).toBe(false);
  });
  it('сдвиг от 12 точек — нет, даже если палец вернулся', () => {
    const t = new OutsideTap();
    t.down(1, 10, 10);
    expect(t.up(1, 22, 10)).toBe(false);
    t.down(1, 10, 10);
    t.move(1, 40, 10);
    expect(t.up(1, 10, 10)).toBe(false);
  });
  it('палец уходил с затемнения, поднялся другой палец или список ехал — нет', () => {
    const t = new OutsideTap();
    t.down(1, 10, 10);
    t.cancel();
    expect(t.up(1, 10, 10)).toBe(false);
    t.down(1, 10, 10);
    expect(t.up(2, 10, 10)).toBe(false);
    t.down(1, 10, 10, true);
    expect(t.up(1, 10, 10)).toBe(false);
    t.down(1, 10, 10);
    expect(t.up(1, 10, 10, true)).toBe(false);
  });
  it('закрывает ли тап снаружи — решает сервер, обычно нет', () => {
    expect(MODAL.tapOutside).toBe(false);
    applyRemote(parseRemote({ modal_tap_outside: '1' }));
    expect(MODAL.tapOutside).toBe(true);
    applyRemote(remoteDefaults());
    expect(MODAL.tapOutside).toBe(false);
  });
});
