import assert from 'node:assert/strict';
import test from 'node:test';
import { bindCapture, type CaptureCanvas } from './playtestWebGL.ts';

for (const ratio of [0.5, 1, 1.75]) {
  test(`试玩截图保留原始倍率 ${ratio}，低分辨率时临时重绘`, () => {
    const canvas = {} as CaptureCanvas;
    const draws: number[] = [];
    let dpr = ratio;
    const release = bindCapture({
      domElement: canvas,
      getPixelRatio: () => dpr,
      setPixelRatio: value => { dpr = value; },
    }, () => draws.push(dpr));
    canvas.redrawForCapture!(true);
    assert.equal(dpr, Math.max(1, ratio));
    canvas.redrawForCapture!(false);
    assert.equal(dpr, ratio);
    assert.deepEqual(draws, ratio < 1 ? [1, ratio] : []);
    release();
    assert.equal(canvas.redrawForCapture, undefined);
  });
}
