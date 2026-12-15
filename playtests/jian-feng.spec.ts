import type { Locator, Page } from '@playwright/test';
import { test, expect } from './game';
import { decideBot, type BotView } from './jian-bot';

type EnemyReadout = {
  id: number;
  kind: string;
  x: number;
  y: number;
  tension: number;
  hp: number;
  maxHp: number;
  state: string;
  stoking: boolean;
  anchor: { x: number; y: number };
  wasCrossed: boolean;
  phase: number;
  stagger: number;
  clash: number;
};

type ClashReadout = { enemyId: number; x: number; y: number; gauge: number };

type Readout = {
  screen: string;
  paused: boolean;
  helpOpen: boolean;
  isTouch: boolean;
  meta: { bestScore: number; victories: number; bestEndlessWave: number; muted: boolean };
  world?: { width: number; height: number; skyTop: number; skyBottom: number; anchorY: number };
  time?: number;
  mode?: string;
  status?: string;
  actIndex?: number;
  actTitle?: string;
  wave?: number;
  score?: number;
  combo?: number;
  kitesLeft?: number;
  upgrades?: string[];
  tutorial?: { laneEntered: boolean; pulledHigh: boolean; firstCut: boolean; warnedOverheat: boolean };
  upgradeChoices?: string[];
  remainingEnemies?: number;
  pendingEnemies?: number;
  player?: {
    x: number;
    y: number;
    heading: number;
    speed: number;
    tension: number;
    lineHp: number;
    maxLineHp: number;
    alive: boolean;
    invuln: number;
    inWind: boolean;
  };
  enemies?: EnemyReadout[];
  clashes?: ClashReadout[];
  blades?: Array<{ side: number; y: number; x: number; warn: number; active: boolean }>;
  hot: string | null;
  over: string | null;
  scoreText: string | null;
  hintVisible: boolean;
};

type Game = {
  mobile: boolean;
  press: (target: Locator) => Promise<void>;
  capture: (name: string) => Promise<void>;
  reload: (ready: Locator) => Promise<void>;
};

async function read(page: Page): Promise<Readout> {
  return page.evaluate(() => {
    const hook = window.__JIAN_FENG__;
    const state = hook ? (hook.getState() as Record<string, unknown>) : null;
    const meters = document.querySelector('[data-testid="jf-meters"]');
    const scoreEl = document.querySelector('[data-testid="jf-score"]');
    return {
      ...(state ?? {}),
      hot: meters?.getAttribute('data-hot') ?? null,
      over: meters?.getAttribute('data-over') ?? null,
      scoreText: scoreEl?.textContent?.trim() ?? null,
      hintVisible: !!document.querySelector('[data-testid="jf-hint"]'),
    } as unknown as Readout;
  });
}

function toView(s: Readout): BotView {
  return {
    world: { width: s.world!.width, skyTop: s.world!.skyTop, skyBottom: s.world!.skyBottom },
    time: s.time ?? 0,
    player: {
      x: s.player!.x,
      y: s.player!.y,
      heading: s.player!.heading,
      tension: s.player!.tension,
      alive: s.player!.alive,
    },
    enemies: (s.enemies ?? []).map((e) => ({
      id: e.id,
      kind: e.kind,
      x: e.x,
      y: e.y,
      tension: e.tension,
      hp: e.hp,
      state: e.state,
      stoking: e.stoking,
      anchor: e.anchor,
      wasCrossed: e.wasCrossed,
      stagger: e.stagger,
    })),
    clashes: (s.clashes ?? []).map((c) => ({ enemyId: c.enemyId })),
    blades: (s.blades ?? []).map((b) => ({ side: b.side, y: b.y, x: b.x, warn: b.warn, active: b.active })),
  };
}

function damagedSince(before: Readout, now: Readout): boolean {
  for (const old of before.enemies ?? []) {
    const cur = (now.enemies ?? []).find((e) => e.id === old.id);
    if (!cur || cur.hp <= old.hp - 40) return true;
  }
  return false;
}

class InputDriver {
  private page: Page;
  private mobile: boolean;
  private keys = new Set<string>();
  private padDown = false;
  private padBox: { x: number; y: number; width: number; height: number } | null = null;

  constructor(page: Page, mobile: boolean) {
    this.page = page;
    this.mobile = mobile;
  }

  private async setKey(code: string, down: boolean) {
    if (down && !this.keys.has(code)) {
      this.keys.add(code);
      await this.page.keyboard.down(code);
    }
    if (!down && this.keys.has(code)) {
      this.keys.delete(code);
      await this.page.keyboard.up(code);
    }
  }

  async apply(steer: number, reel: number) {
    if (!this.mobile) {
      await this.setKey('KeyD', steer > 0.12);
      await this.setKey('KeyA', steer < -0.12);
      await this.setKey('KeyS', reel > 0.12);
      await this.setKey('KeyW', reel < -0.12);
      return;
    }
    if (!this.padBox) {
      const box = await this.page.getByTestId('steer-pad').boundingBox();
      if (!box) return;
      this.padBox = box;
    }
    const cx = this.padBox.x + this.padBox.width / 2;
    const cy = this.padBox.y + this.padBox.height / 2;
    let dx = (Math.abs(steer) > 0.12 ? steer : 0) * 40;
    let dy = (reel > 0.12 ? 1 : reel < -0.12 ? -1 : 0) * 40;
    const len = Math.hypot(dx, dy);
    if (len > 42) {
      dx = (dx / len) * 42;
      dy = (dy / len) * 42;
    }
    const x = cx + dx;
    const y = cy + dy;
    if (!this.padDown) {
      this.padDown = true;
      await this.page.evaluate(
        ({ x, y }) => {
          const el = document.querySelector('[data-testid="steer-pad"]');
          el?.dispatchEvent(
            new PointerEvent('pointerdown', {
              pointerId: 7,
              pointerType: 'touch',
              clientX: x,
              clientY: y,
              bubbles: true,
              cancelable: true,
            }),
          );
        },
        { x, y },
      );
    } else {
      await this.page.evaluate(
        ({ x, y }) => {
          const el = document.querySelector('[data-testid="steer-pad"]');
          el?.dispatchEvent(
            new PointerEvent('pointermove', {
              pointerId: 7,
              pointerType: 'touch',
              clientX: x,
              clientY: y,
              bubbles: true,
              cancelable: true,
            }),
          );
        },
        { x, y },
      );
    }
  }

  async release() {
    for (const code of [...this.keys]) await this.setKey(code, false);
    this.padBox = null;
    if (this.mobile && this.padDown) {
      this.padDown = false;
      await this.page
        .evaluate(() => {
          const el = document.querySelector('[data-testid="steer-pad"]');
          el?.dispatchEvent(
            new PointerEvent('pointerup', {
              pointerId: 7,
              pointerType: 'touch',
              bubbles: true,
              cancelable: true,
            }),
          );
        })
        .catch(() => undefined);
    }
  }
}

async function waitState(
  page: Page,
  predicate: (s: Readout) => boolean,
  timeoutMs: number,
  label: string,
): Promise<Readout> {
  const end = Date.now() + timeoutMs;
  let last: Readout | null = null;
  while (Date.now() < end) {
    last = await read(page);
    if (predicate(last)) return last;
    await page.waitForTimeout(40);
  }
  throw new Error(`等待状态超时：${label}；最后状态=${JSON.stringify({ screen: last?.screen, score: last?.score, tension: last?.player?.tension, lineHp: last?.player?.lineHp })}`);
}

async function startCampaign(page: Page, game: Game) {
  await expect(page.getByTestId('jf-start')).toBeVisible();
  await game.press(page.getByTestId('jf-start'));
  await expect(page.getByTestId('jf-act-go')).toBeVisible();
  const intro = await read(page);
  expect(intro.screen).toBe('intro');
  expect(intro.actIndex).toBe(0);
  await game.press(page.getByTestId('jf-act-go'));
  await expect(page.getByTestId('jf-hud')).toBeVisible();
  await waitState(page, (s) => s.screen === 'playing' && (s.time ?? 0) > 0.2, 5000, '进入第一折');
}

test('赶风会：真实操作、交叉争线前后与第三折乱线', async ({ page, game }) => {
  test.setTimeout(240_000);
  const driver = new InputDriver(page, game.mobile);

  await expect(page.getByTestId('jf-canvas')).toBeVisible();
  await startCampaign(page, game);

  const p0 = (await read(page)).player!;
  await driver.apply(1, 0);
  await page.waitForTimeout(520);
  await driver.release();
  const p1 = (await read(page)).player!;
  expect(Math.abs(p1.x - p0.x), '方向输入应改变纸鸢位置').toBeGreaterThan(18);

  let normalDone = false;
  let beforeSnap: Readout | null = null;
  let afterDone = false;
  let lateSnap: Readout | null = null;
  let lateResult: Readout | null = null;
  let act3Start = 0;
  const deadline = Date.now() + 195_000;

  while (Date.now() < deadline) {
    const s = await read(page);

    if (s.screen === 'intro') {
      await driver.release();
      expect(s.actIndex ?? 0).toBeGreaterThanOrEqual(1);
      await expect(page.getByTestId('jf-act-go')).toBeVisible();
      await game.press(page.getByTestId('jf-act-go'));
      await expect(page.getByTestId('jf-hud')).toBeVisible();
      continue;
    }

    if (s.screen === 'upgrade') {
      await driver.release();
      const choices = s.upgradeChoices ?? [];
      expect(choices.length).toBe(3);
      await expect(page.locator('.jf-card')).toHaveCount(3);
      const insightIndex = choices.indexOf('insight');
      const pick = insightIndex >= 0 ? insightIndex : 0;
      const picked = choices[pick];
      await game.press(page.getByTestId(`jf-upgrade-${pick}`));
      await expect(page.getByTestId('jf-act-go')).toBeVisible();
      const next = await read(page);
      expect(next.upgrades).toContain(picked);
      continue;
    }

    if (s.screen !== 'playing') {
      throw new Error(`流程意外结束：${s.screen}，彩头 ${s.score}，第 ${(s.actIndex ?? 0) + 1} 折`);
    }

    if (s.actIndex === 2 && act3Start === 0) act3Start = Date.now();
    const input = decideBot(toView(s));
    await driver.apply(input.steer, input.reel);

    if (
      !normalDone &&
      s.actIndex === 0 &&
      (s.time ?? 0) >= 5.5 &&
      ((s.enemies?.length ?? 0) > 0 || (s.time ?? 0) >= 9)
    ) {
      expect(s.scoreText).toBe(String(s.score));
      expect(s.player?.alive).toBe(true);
      await game.capture('normal');
      normalDone = true;
    }

    if (!beforeSnap && s.actIndex === 1 && s.hot === '1' && (s.player?.tension ?? 0) >= 70) {
      const enemies = s.enemies ?? [];
      const clash = (s.clashes ?? []).find((c) => {
        const target = enemies.find((e) => e.id === c.enemyId);
        return !!target && target.hp >= 80 && target.tension >= 40 && c.gauge >= 0 && c.gauge <= 0.4;
      });
      if (clash) {
        const target = enemies.find((e) => e.id === clash.enemyId)!;
        expect(target.wasCrossed, '交叉中的敌鸢正在被较力').toBe(true);
        expect(s.scoreText).toBe(String(s.score));
        beforeSnap = s;
        await game.capture('before');
      }
    }

    if (
      beforeSnap &&
      !afterDone &&
      s.actIndex === 1 &&
      (s.clashes?.length ?? 0) === 0 &&
      (s.score ?? 0) > (beforeSnap.score ?? 0) &&
      damagedSince(beforeSnap, s)
    ) {
      expect(s.player?.alive).toBe(true);
      expect(s.kitesLeft).toBe(beforeSnap.kitesLeft);
      expect(s.scoreText).toBe(String(s.score));
      await game.capture('after');
      afterDone = true;
    }

    if (!lateSnap && s.actIndex === 2) {
      const falcon = (s.enemies ?? []).find((e) => e.kind === 'falcon');
      const centipede = (s.enemies ?? []).find((e) => e.kind === 'centipede');
      const both = !!falcon && !!centipede;
      const opening =
        both &&
        (falcon!.state === 'diving' ||
          falcon!.state === 'exhaust' ||
          falcon!.wasCrossed ||
          centipede!.wasCrossed ||
          falcon!.stagger > 0.15 ||
          centipede!.stagger > 0.15);
      const fallback =
        Date.now() - act3Start > 9_000 && (s.enemies?.length ?? 0) > 0 && (s.clashes?.length ?? 0) > 0;
      if (opening || fallback) {
        expect(s.upgrades?.length ?? 0).toBeGreaterThanOrEqual(2);
        expect(s.tutorial?.firstCut).toBe(true);
        expect(s.scoreText).toBe(String(s.score));
        lateSnap = s;
        await game.capture('late');
      }
    }

    if (
      lateSnap &&
      !lateResult &&
      s.actIndex === 2 &&
      (s.score ?? 0) > (lateSnap.score ?? 0) &&
      damagedSince(lateSnap, s)
    ) {
      lateResult = s;
      break;
    }

    await page.waitForTimeout(45);
  }

  await driver.release();

  expect(normalDone, '应记录普通游玩画面').toBe(true);
  expect(beforeSnap, '应记录交叉争线的决策瞬间').not.toBeNull();
  expect(afterDone, '应记录并验证交叉争线的结果').toBe(true);
  expect(lateSnap, '应记录第三折乱线局面').not.toBeNull();
  expect(lateResult, '应验证第三折的真实应对结果').not.toBeNull();
  expect(lateSnap!.actIndex).toBe(2);
  expect(lateResult!.score!).toBeGreaterThan(lateSnap!.score!);
  expect(lateResult!.kitesLeft!).toBeGreaterThanOrEqual(1);
});

test('刷新、暂停、说明与重玩', async ({ page, game }) => {
  test.setTimeout(150_000);
  const driver = new InputDriver(page, game.mobile);

  await expect(page.getByTestId('jf-start')).toBeVisible();
  await expect(page.getByTestId('jf-endless')).toBeDisabled();
  await expect(page.getByTestId('jf-mute-title')).toHaveAttribute('aria-label', '静音');

  await game.press(page.getByTestId('jf-help'));
  await expect(page.getByTestId('jf-help-close')).toBeVisible();
  await expect(page.locator('.jf-help-card')).toContainText('断线要诀');
  expect((await read(page)).helpOpen).toBe(true);
  await game.capture('help');
  await game.press(page.getByTestId('jf-help-close'));
  await expect(page.getByTestId('jf-help-close')).toHaveCount(0);
  expect((await read(page)).helpOpen).toBe(false);

  await game.press(page.getByTestId('jf-mute-title'));
  await expect(page.getByTestId('jf-mute-title')).toHaveAttribute('aria-label', '开启声音');
  expect((await read(page)).meta.muted).toBe(true);
  await game.press(page.getByTestId('jf-mute-title'));
  await expect(page.getByTestId('jf-mute-title')).toHaveAttribute('aria-label', '静音');
  expect((await read(page)).meta.muted).toBe(false);

  await startCampaign(page, game);

  await game.press(page.getByTestId('jf-pause'));
  await expect(page.getByTestId('jf-resume')).toBeVisible();
  expect((await read(page)).paused).toBe(true);
  const frozen1 = await read(page);
  await page.waitForTimeout(350);
  const frozen2 = await read(page);
  expect(Math.abs((frozen2.time ?? 0) - (frozen1.time ?? 0)), '暂停时模拟时钟应停住').toBeLessThan(0.03);
  await game.capture('pause');
  await game.press(page.getByTestId('jf-resume'));
  await waitState(page, (s) => s.screen === 'playing' && !s.paused && (s.time ?? 0) > (frozen1.time ?? 0) + 0.15, 5000, '继续后时钟恢复');

  await game.press(page.getByTestId('jf-pause'));
  await expect(page.getByTestId('jf-restart')).toBeVisible();
  await game.press(page.getByTestId('jf-restart'));
  await expect(page.getByTestId('jf-act-go')).toBeVisible();
  const restarted = await read(page);
  expect(restarted.screen).toBe('intro');
  expect(restarted.actIndex).toBe(0);
  expect(restarted.score).toBe(0);
  expect(restarted.kitesLeft).toBe(3);
  await game.press(page.getByTestId('jf-act-go'));
  await expect(page.getByTestId('jf-hud')).toBeVisible();
  await waitState(page, (s) => s.screen === 'playing' && (s.time ?? 0) > 0.2, 5000, '重开后进入第一折');

  let scoreEarned = 0;
  const cutDeadline = Date.now() + 45_000;
  while (Date.now() < cutDeadline) {
    const s = await read(page);
    if (s.screen !== 'playing') throw new Error(`第一折意外结束：${s.screen}`);
    if ((s.score ?? 0) > 0) {
      scoreEarned = s.score!;
      break;
    }
    const input = decideBot(toView(s));
    await driver.apply(input.steer, input.reel);
    await page.waitForTimeout(45);
  }
  await driver.release();
  expect(scoreEarned, '真实操作应至少断下一只敌鸢').toBeGreaterThan(0);
  const scored = await read(page);
  expect(scored.scoreText).toBe(String(scoreEarned));

  await game.press(page.getByTestId('jf-pause'));
  await expect(page.getByTestId('jf-to-title')).toBeVisible();
  await game.press(page.getByTestId('jf-to-title'));
  await expect(page.getByTestId('jf-start')).toBeVisible();
  const titled = await read(page);
  expect(titled.screen).toBe('title');
  expect(titled.meta.bestScore).toBe(scoreEarned);
  await expect(page.locator('.jf-title-meta')).toContainText(String(scoreEarned));

  await game.reload(page.getByTestId('jf-start'));
  await expect(page.getByTestId('jf-start')).toBeVisible();
  const reloaded = await read(page);
  expect(reloaded.screen).toBe('title');
  expect(reloaded.meta.bestScore).toBe(scoreEarned);
  expect(reloaded.meta.muted).toBe(false);
  await expect(page.locator('.jf-title-meta')).toContainText('最高彩头');
  await expect(page.getByTestId('jf-endless')).toBeDisabled();

  await game.press(page.getByTestId('jf-start'));
  await expect(page.getByTestId('jf-act-go')).toBeVisible();
  await game.press(page.getByTestId('jf-act-go'));
  await expect(page.getByTestId('jf-hud')).toBeVisible();
  const fresh = await waitState(page, (s) => s.screen === 'playing' && (s.time ?? 0) > 0.15, 5000, '刷新后重新开局');
  expect(fresh.actIndex).toBe(0);
  expect(fresh.score).toBe(0);
  expect(fresh.kitesLeft).toBe(3);
  expect(fresh.upgrades).toEqual([]);
  await game.capture('replay');
});

test('过热补救、三鸢尽折与再起一鸢', async ({ page, game }) => {
  test.setTimeout(180_000);
  const driver = new InputDriver(page, game.mobile);

  await startCampaign(page, game);

  await driver.apply(0, 1);
  const hot = await waitState(
    page,
    (s) =>
      s.screen === 'playing' &&
      s.over === '1' &&
      (s.player?.tension ?? 0) >= 99.5 &&
      (s.player?.lineHp ?? 100) <= (s.player?.maxLineHp ?? 100) - 10,
    8000,
    '拉线过绷烧线',
  );
  expect(hot.hot).toBe('1');
  expect(hot.player!.alive).toBe(true);
  expect(hot.kitesLeft).toBe(3);
  expect(hot.scoreText).toBe('0');
  await game.capture('overheat');

  await driver.apply(0, -1);
  const recovered = await waitState(
    page,
    (s) => s.screen === 'playing' && (s.player?.tension ?? 100) <= 45 && s.hot === '0',
    5000,
    '放线卸力',
  );
  expect(recovered.player!.alive, '烧线前及时卸力应保住纸鸢').toBe(true);
  expect(recovered.kitesLeft).toBe(3);
  expect(recovered.over).toBe('0');
  expect(recovered.player!.lineHp).toBeGreaterThan(0);
  expect(recovered.player!.lineHp).toBeLessThan(recovered.player!.maxLineHp);
  expect(recovered.player!.tension).toBeLessThan(hot.player!.tension);

  await driver.release();
  await game.press(page.getByTestId('jf-pause'));
  await expect(page.getByTestId('jf-restart')).toBeVisible();
  await game.press(page.getByTestId('jf-restart'));
  await expect(page.getByTestId('jf-act-go')).toBeVisible();
  await game.press(page.getByTestId('jf-act-go'));
  await expect(page.getByTestId('jf-hud')).toBeVisible();
  await waitState(page, (s) => s.screen === 'playing' && (s.time ?? 0) > 0.1, 5000, '重开后开始耗尽余鸢');

  // 从左转绷线开始：过绷烧线，交锋时卸力，直至三只纸鸢尽折。
  const defeatDeadline = Date.now() + 100_000;
  let defeated: Readout | null = null;
  while (Date.now() < defeatDeadline) {
    const s = await read(page);
    if (s.screen === 'defeat') {
      defeated = s;
      break;
    }
    if (s.screen === 'intro') {
      await driver.release();
      await game.press(page.getByTestId('jf-act-go'));
      await expect(page.getByTestId('jf-hud')).toBeVisible();
      continue;
    }
    if (s.screen === 'upgrade') {
      await driver.release();
      const choices = s.upgradeChoices ?? [];
      let pick = choices.findIndex(
        (id) => !['twin-kite', 'silk-heart', 'silk-max', 'silk-patch'].includes(id),
      );
      if (pick < 0) pick = 0;
      await game.press(page.getByTestId(`jf-upgrade-${pick}`));
      await expect(page.getByTestId('jf-act-go')).toBeVisible();
      continue;
    }
    if (s.screen === 'victory') throw new Error('自毁流程意外通关');
    if (s.screen === 'playing') {
      const slacking = (s.clashes?.length ?? 0) > 0;
      await driver.apply(-1, slacking ? -1 : 1);
    }
    await page.waitForTimeout(45);
  }
  await driver.release();
  expect(defeated, '持续左转绷线应在三只纸鸢尽折后进入失败画面').not.toBeNull();
  expect(defeated!.status).toBe('defeated');
  expect(defeated!.kitesLeft).toBe(0);
  await expect(page.getByTestId('jf-defeat-score')).toBeVisible();
  await expect(page.locator('.jf-result-title')).toHaveText('线断鸢落');
  await game.capture('defeat');

  await game.press(page.getByTestId('jf-defeat-retry'));
  await expect(page.getByTestId('jf-act-go')).toBeVisible();
  const retry = await read(page);
  expect(retry.screen).toBe('intro');
  expect(retry.actIndex).toBe(0);
  expect(retry.score).toBe(0);
  expect(retry.kitesLeft).toBe(3);
  expect(retry.upgrades).toEqual([]);
  await game.press(page.getByTestId('jf-act-go'));
  await expect(page.getByTestId('jf-hud')).toBeVisible();
  const again = await waitState(page, (s) => s.screen === 'playing' && (s.time ?? 0) > 0.15, 5000, '失败后再起一鸢');
  expect(again.actIndex).toBe(0);
  expect(again.score).toBe(0);
  expect(again.kitesLeft).toBe(3);
  expect(again.player!.lineHp).toBe(again.player!.maxLineHp);
});

test('四折收风、开启无尽风与阵间选诀', async ({ page, game }) => {
  test.skip(game.mobile, '完整通关在最慢的一局上跑一次；手机端已覆盖前两折、第三折与全部触控操作');
  test.setTimeout(300_000);
  const driver = new InputDriver(page, game.mobile);

  await startCampaign(page, game);

  const deadline = Date.now() + 235_000;
  let victory: Readout | null = null;
  while (Date.now() < deadline) {
    const s = await read(page);
    if (s.screen === 'intro') {
      await driver.release();
      await expect(page.getByTestId('jf-act-go')).toBeVisible();
      await game.press(page.getByTestId('jf-act-go'));
      await expect(page.getByTestId('jf-hud')).toBeVisible();
      continue;
    }
    if (s.screen === 'upgrade') {
      await driver.release();
      const choices = s.upgradeChoices ?? [];
      expect(choices.length).toBe(3);
      const insightIndex = choices.indexOf('insight');
      const pick = insightIndex >= 0 ? insightIndex : 0;
      const picked = choices[pick];
      await game.press(page.getByTestId(`jf-upgrade-${pick}`));
      await expect(page.getByTestId('jf-act-go')).toBeVisible();
      expect((await read(page)).upgrades).toContain(picked);
      continue;
    }
    if (s.screen === 'defeat') throw new Error(`完整通关途中落败：第 ${(s.actIndex ?? 0) + 1} 折，彩头 ${s.score}`);
    if (s.screen === 'victory') {
      await driver.release();
      victory = s;
      break;
    }
    if (s.screen !== 'playing') {
      await page.waitForTimeout(60);
      continue;
    }
    const input = decideBot(toView(s));
    await driver.apply(input.steer, input.reel);
    await page.waitForTimeout(45);
  }
  await driver.release();

  expect(victory, '四折赶风会应能由真实输入完整通关').not.toBeNull();
  expect(victory!.status).toBe('victory');
  expect(victory!.actIndex).toBe(3);
  expect(victory!.score!).toBeGreaterThan(1500);
  expect(victory!.kitesLeft!).toBeGreaterThanOrEqual(1);
  expect(victory!.meta.victories).toBe(1);
  expect(victory!.meta.bestScore).toBeGreaterThanOrEqual(victory!.score!);
  await expect(page.getByTestId('jf-victory-score')).toHaveText(String(victory!.score));
  await expect(page.locator('.jf-result-title')).toHaveText('风止，线收');
  await game.capture('victory');

  await game.press(page.getByTestId('jf-victory-title'));
  await expect(page.getByTestId('jf-start')).toBeVisible();
  const titled = await read(page);
  expect(titled.screen).toBe('title');
  expect(titled.meta.victories).toBe(1);
  await expect(page.getByTestId('jf-endless')).toBeEnabled();
  await expect(page.locator('.jf-title-meta')).toContainText('已收风 1 次');
  await expect(page.locator('.jf-title-meta')).toContainText(String(victory!.score));

  await game.press(page.getByTestId('jf-endless'));
  await expect(page.getByTestId('jf-act-go')).toBeVisible();
  await expect(page.locator('.jf-act-main')).toHaveText('无尽风');
  await game.press(page.getByTestId('jf-act-go'));
  await expect(page.getByTestId('jf-hud')).toBeVisible();
  const endless1 = await waitState(page, (s) => s.screen === 'playing' && (s.time ?? 0) > 0.2, 5000, '进入无尽风第一阵');
  expect(endless1.mode).toBe('endless');
  expect(endless1.wave).toBe(1);

  let cleared: Readout | null = null;
  const waveDeadline = Date.now() + 70_000;
  while (Date.now() < waveDeadline) {
    const s = await read(page);
    if (s.screen === 'upgrade') {
      await driver.release();
      cleared = s;
      break;
    }
    if (s.screen === 'defeat') throw new Error('无尽风第一阵落败');
    if (s.screen !== 'playing') {
      await page.waitForTimeout(60);
      continue;
    }
    const input = decideBot(toView(s));
    await driver.apply(input.steer, input.reel);
    await page.waitForTimeout(45);
  }
  await driver.release();

  expect(cleared, '无尽风第一阵应能清阵').not.toBeNull();
  expect(cleared!.mode).toBe('endless');
  expect(cleared!.wave).toBe(1);
  expect(cleared!.upgradeChoices?.length).toBe(3);
  await expect(page.locator('.jf-upgrade-head')).toContainText('歇风');
  const pickedWave = cleared!.upgradeChoices![0];
  await game.press(page.getByTestId('jf-upgrade-0'));
  const wave2 = await waitState(
    page,
    (s) => s.screen === 'playing' && s.mode === 'endless' && (s.wave ?? 0) >= 2,
    5000,
    '进入无尽风第二阵',
  );
  expect(wave2.wave).toBe(2);
  expect(wave2.upgrades).toContain(pickedWave);
  expect(wave2.kitesLeft!).toBeGreaterThanOrEqual(1);
  await game.capture('endless');

  await game.press(page.getByTestId('jf-pause'));
  await expect(page.getByTestId('jf-to-title')).toBeVisible();
  await game.press(page.getByTestId('jf-to-title'));
  await expect(page.getByTestId('jf-start')).toBeVisible();
  const recorded = await read(page);
  expect(recorded.screen).toBe('title');
  expect(recorded.meta.bestEndlessWave).toBe(1);
  await expect(page.locator('.jf-title-meta')).toContainText('无尽风第 1 阵');
});
