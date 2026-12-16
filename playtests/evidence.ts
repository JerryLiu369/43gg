import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const stages = ['normal', 'before', 'after', 'late'] as const;
type Stage = typeof stages[number];
type Device = 'desktop' | 'mobile';

export function collectEvidence(root: string, id: string, device: Device, mode: 'quick' | 'full' = 'full') {
  // 每个通过的用例有独立目录。只收本游戏、本设备、由公共工具实际拍到的帧。
  const frames = new Map<Stage, string>();
  let refreshed = false;
  const marker = `${id}.${device}.json`;
  const directories = readdirSync(root, { withFileTypes: true });
  for (const dir of directories) {
    if (!dir.isDirectory()) continue;
    const folder = join(root, dir.name);
    const file = join(folder, marker);
    if (!existsSync(file)) continue;
    const result = JSON.parse(readFileSync(file, 'utf8'));
    refreshed ||= result.refreshed === true;
    const captures: Stage[] = result.captures;
    if (captures.includes('after') && captures.indexOf('after') < captures.indexOf('before')) {
      throw new Error(`${id} ${device} 请先记录 before 再记录 after`);
    }
    for (const stage of captures) {
      if (frames.has(stage)) throw new Error(`${id} ${device} 重复取景 ${stage}，额外截图请换名`);
      frames.set(stage, folder);
    }
  }
  const required: readonly Stage[] = mode === 'full' ? stages : ['normal'];
  const missing: string[] = required.filter(stage => !frames.has(stage));
  if (!refreshed && (mode === 'full' || device === 'desktop')) missing.push('game.reload');
  const label = `${id} ${device}`;
  if (missing.length) throw new Error(`${label} 缺少 ${missing.join('、')}，参见 docs/game-quality.md`);
  const images = required.map(stage => readFileSync(join(frames.get(stage)!, stage + '.png')));
  if (mode === 'quick') return images;
  if (frames.get('before') !== frames.get('after')) {
    throw new Error(`${label} 请在同一用例里记录关键操作前后`);
  }
  if (images[1].equals(images[2])) throw new Error(`${label} 关键操作前后画面完全相同`);
  if (images[0].equals(images[3])) throw new Error(`${label} 普通和后段画面完全相同`);
  return images;
}
