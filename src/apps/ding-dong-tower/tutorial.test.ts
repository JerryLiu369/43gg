import test from 'node:test';
import assert from 'node:assert/strict';
import { TUTORIAL_DONE, TUTORIAL_STEPS } from './content.ts';
import { createBotMemory, botStep } from './bot.ts';
import { STEP, createRun, stepRun } from './engine.ts';
import { createTutorialProgress, tutorialFocusFloor, updateTutorial } from './tutorial.ts';

function run(seconds: number, s = createRun('standard', 7, true)) {
  const p = createTutorialProgress();
  const bot = createBotMemory('ace', 3);
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps && p.step < TUTORIAL_DONE; i += 1) {
    updateTutorial(s, p);
    botStep(s, bot);
    stepRun(s, STEP);
    s.events.length = 0;
  }
  return { s, p };
}

test('带教脚本四步走完，每一步都真的摆了客人', () => {
  assert.equal(TUTORIAL_STEPS.length, TUTORIAL_DONE);
  const { s, p } = run(120);
  assert.equal(p.step, TUTORIAL_DONE, '跟着调度应当能走完带教');
  assert.equal(s.phase, 'tutorial', '带教局不进入正式营业');
  assert.equal(s.hearts, 5, '带教局不掉信誉');
  assert.ok(s.totals.delivered >= 5, `应当把摆出来的客人都送走，实际 ${s.totals.delivered}`);
});

test('带教局没人操作就停在第一步，不会自己往下走', () => {
  const s = createRun('standard', 7, true);
  const p = createTutorialProgress();
  for (let i = 0; i < 600; i += 1) {
    updateTutorial(s, p);
    stepRun(s, STEP);
    s.events.length = 0;
  }
  assert.equal(p.step, 0);
  assert.equal(s.passengers.filter((x) => x.state === 'waiting').length, 1);
});

test('带教聚焦楼层跟着步骤走', () => {
  const p = createTutorialProgress();
  assert.equal(tutorialFocusFloor(p), 2);
  p.step = 1;
  assert.equal(tutorialFocusFloor(p), 0);
  p.step = 2;
  assert.equal(tutorialFocusFloor(p), 1);
  p.step = 3;
  assert.equal(tutorialFocusFloor(p), -1);
});
