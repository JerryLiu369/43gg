export type Pen = CanvasRenderingContext2D;
const inks: Record<string, string> = {
  x: '#201936',
  k: '#302348',
  b: '#444678',
  l: '#6974a3',
  w: '#fffcef',
  i: '#c3e4fe',
  s: '#8797de',
  r: '#ed3347',
  p: '#ff7353',
  d: '#ad1945',
  y: '#ffb32a',
  a: '#ffe968',
  o: '#e1662b',
  g: '#26c6ed',
  c: '#8cffff',
  t: '#0c689c',
};

export function stamp(c: Pen, rows: string[], x: number, y: number) {
  for (const [j, row] of rows.entries()) {
    for (let i = 0; i < row.length; i++) {
      const color = inks[row[i]];
      if (!color) continue;
      c.fillStyle = color;
      c.fillRect(x + i, y + j, 1, 1);
    }
  }
}

const head = [
  '       xxxx',
  '      xwwaax',
  '     xwwaaayx',
  '     xwaaaayx',
  '      xyyyxx',
  '      xxxxxxxx',
  '    xxppppprrrxx',
  '   xppppprrrrdddx',
  '  xpprprrrdrdrdddx',
  '  xprrrrrrrddddddx',
  ' xxxxxxxxxxxxxxxxxx',
  ' xppprrrrppprrrrdxx',
  ' xrrrddxxxxxxxxxxxxx',
  ' xxxxxxyyyyaaaaayyyx',
  '  xbbxyxxgggcgxxxgyx',
  '  xkkxyxwcccggtgxgtx',
  '  xkkxyxwccggtttxttx',
  '  xxkxyxgggttttxttxx',
  '   xkkxyxxxxxxxxyx',
  '   xkkkxyyyyyyaaaax',
  '    xkkkxiwwwxoyyyox',
  '     xkkiwwwwwxxxxx',
  '      xxxxxwwwwx',
];
const body = [
  '       xxxxxxxxxxx',
  '     xxkkbiiwwwwwix',
  '    xkbbbbiwwwwwwix',
  '   xkbbkkkiwwwwwwwix',
  '  xkkkxxxkiwwwwwwwix',
  ' xkkxxxkkkiwwwwwwwix',
  ' xxx xkkkksiwwwwwiix',
  '    xkkkbbbsiiiiisx',
  '    xxxxxxkkbsssbx',
  '      xyyoxxxxxxxx',
  '     xyaaayoxyaaayx',
  '     xxxxxxxoxxxxxx',
];
const board = [
  '                              xx',
  ' xx                         xxyx',
  ' xxxxxxxxxxxxxxxxxxxxxxxxxxxaayx',
  '  xyaaaarrppppppprrrraaayyyyoxx',
  '   xxoooddddddddddddddoooxxxx',
  '     xxxxxxxxxxxxxxxxxxxx',
];
export function penguin(c: Pen, t: number, squat: boolean, fly: boolean) {
  stamp(c, board, -16, -4);
  stamp(c, body, -13, -13);
  const y = (squat ? 3 : 0) + (fly ? 0 : Math.round(Math.sin(t * 3) * 0.55));
  // 围巾的两条尾带各自沿波形逐列飘动。
  for (let j = 1; j >= 0; j--) {
    const n = j ? 15 : 23;
    for (const border of [true, false]) {
      for (let i = 0; i < n; i++) {
        const dy = Math.round(Math.sin(i * 0.34 - t * 8 + j) * 1.4 + (j ? 0.1 : -0.32) * i);
        const top = -16 + y + dy;
        const x = -5 - i;
        if (border) {
          c.fillStyle = inks.x;
          c.fillRect(x - 1, top - 1, 3, 6);
        } else {
          c.fillStyle = j ? inks.d : inks.r;
          c.fillRect(x, top, 1, 4);
          c.fillStyle = i === n - 4 || i === n - 5 ? inks.a : inks.p;
          c.fillRect(x, top, 1, i === n - 4 || i === n - 5 ? 4 : 1);
        }
      }
    }
  }
  stamp(c, head, -9, -36 + y);
  stamp(c, [' xxxxxxxxxxxxx', 'xppprrrrrrrrddx', 'xrrrdddddrrdddx', ' xxxxxxxxxxxxx'], -8, -16 + y);
  if (fly) stamp(c, [' xx', 'xbbxxx', ' xbbbkxxx', '  xxkkkkkx', '    xxxxx'], -15, -12 + y);
}
const star = [
  '     xx',
  '    xyax',
  '    xyax',
  '   xywwax',
  'xxxywwaaaxxx',
  'xyaawaaayyox',
  ' xyaaaayyox',
  '  xyaayyox',
  '  xyyyyoox',
  ' xyyooxyoox',
  ' xyox  xox',
  ' xxx    xx',
];
export function sparkle(c: Pen, x: number, y: number, r: number, color = '#fffcec') {
  x = Math.round(x);
  y = Math.round(y);
  c.fillStyle = color;
  c.fillRect(x - r, y, r * 2 + 1, 1);
  c.fillRect(x, y - r - 1, 1, r * 2 + 3);
  if (r >= 3) c.fillRect(x - 1, y - 1, 3, 3);
}

export function starSprite() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 12;
  stamp(canvas.getContext('2d')!, star, 0, 0);
  return canvas;
}
export function drawStar(
  c: Pen,
  sprite: HTMLCanvasElement,
  x: number,
  y: number,
  size: number,
  t: number,
) {
  c.save();
  c.translate(Math.round(x), Math.round(y + Math.sin(t * 3 + x * 0.04) * size * 0.55));
  c.scale(size, size);
  c.drawImage(sprite, -6, -6);
  c.restore();
}

export function cabin(c: Pen, x: number, y: number) {
  stamp(
    c,
    [
      '     xxxxx',
      '       x',
      '       x',
      '       x',
      '   xxxxxxxxx',
      '  xwwwwwwwwwx',
      ' xrpppppprrrrx',
      ' xxxxxxxxxxxxx',
      'xiccggxggggttdx',
      'xwccgtxcggtttdx',
      'xicggtxtgttttdx',
      'xggtttxttttttdx',
      'xxxxxxxxxxxxxxx',
      'xppprrrrrrrrddx',
      'xrrrriwwirrrddx',
      ' xrrrriirrrddx',
      '  xdddddddddx',
      '   xxxxxxxxx',
    ],
    x - 7,
    y,
  );
}
