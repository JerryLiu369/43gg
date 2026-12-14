// 以胸节为轴，只画半幅底绣，再镜像另一半。动丝和针另在上层绘制。
export const points = [
  [116, 217],
  [269, 152],
  [434, 114],
  [110, 364],
  [246, 302],
  [386, 267],
  [163, 509],
  [301, 451],
];
export const at = (n: number) => [550 + points[n % 8][0] * (n >= 8 ? 1 : -1), points[n % 8][1]];

const skins = [
  ['#62e5c2', '#188287', '#164567', '#20193f', '#ffab62'],
  ['#ffa791', '#c13e63', '#6a2359', '#221735', '#ffda77'],
  ['#c2acff', '#6356c4', '#363174', '#151835', '#fea7a9'],
  ['#99e7ff', '#28719e', '#393887', '#160f38', '#ffe59a'],
  ['#ffdd82', '#d37842', '#9c3944', '#331b39', '#9bfff2'],
];
export function paint(canvas: HTMLCanvasElement, skin: number, border = false) {
  const c = canvas.getContext('2d')!;
  const [light, mid, deep, dark, accent] = skins[skin];
  const gold = '#ffcf7e',
    ink = '#100f25';
  let seed = 131 + skin * 19;
  const rnd = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  type Paint = string | CanvasGradient;
  function path(d: string, fill?: Paint, stroke?: Paint, w = 1) {
    const p = new Path2D(d);
    if (fill) {
      c.fillStyle = fill;
      c.fill(p);
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = w;
      c.stroke(p);
    }
  }
  function oval(x: number, y: number, a: number, b: number, fill: Paint, r = 0) {
    c.beginPath();
    c.ellipse(x, y, a, b, r, 0, 7);
    c.fillStyle = fill;
    c.fill();
  }
  function fade(x: number, y: number, xx: number, yy: number, ...colors: string[]) {
    const g = c.createLinearGradient(x, y, xx, yy);
    colors.forEach((co, i) => g.addColorStop(i / (colors.length - 1), co));
    return g;
  }
  function leaf(x: number, y: number, r: number, s: number, co: string) {
    c.save();
    c.translate(x, y);
    c.rotate(r);
    c.scale(s, s);
    path('M0 0 Q-22 -19 0 -60 Q20 -28 0 0', fade(-12, 0, 12, 0, dark, co, dark));
    path('M0 0 Q-2 -25 0 -54', undefined, gold + '72', 0.9);
    c.restore();
  }
  function eye(x: number, y: number, s: number, r: number) {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.rotate(r);
    for (const [i, color] of [dark, gold, deep, mid, ink, accent, ink, light].entries()) {
      oval(0, i * 2, 48 - i * 6, 69 - i * 8, color);
    }
    for (let i = 0; i < 24; i++) {
      const t = (i * Math.PI) / 12;
      oval(54 * Math.cos(t), 75 * Math.sin(t), 2.1, 4, gold, t + 1.57);
    }
    c.restore();
  }
  function borderFlowers() {
    for (let i = 0; i < 23; i++) {
      const x = rnd() * 207,
        y = 505 + x * 0.54 + rnd() * 115;
      leaf(x, y, -1.25 + 2.2 * rnd(), 1 + rnd() * 1.55, i % 3 ? '#287376' : '#48769a');
    }
    for (const [x, y, s] of [
      [40, 551, 1.17],
      [128, 625, 0.72],
      [190, 630, 0.31],
      [56, 462, 0.35],
    ]) {
      c.save();
      c.translate(x, y);
      c.scale(s, s);
      for (let i = 0; i < 16; i++) {
        c.rotate(2.4);
        c.scale(0.954, 0.954);
        path(
          'M0 0 Q-50 -30 -29 -69 Q-10 -65 0 -85 Q47 -70 32 -30 Q23 -10 0 0',
          fade(0, 0, 0, -88, '#461530', '#c44051', '#ff9561', '#ffe3ac'),
          ink,
          2,
        );
        for (let j = -3; j <= 3; j++)
          path('M0 0 Q' + j * 11 + ' -38 ' + j * 8 + ' -62', undefined, gold + '55');
      }
      oval(0, 0, 35, 35, ink);
      for (let i = 0; i < 43; i++) {
        c.rotate(2.4);
        oval(0, Math.sqrt(i) * 5, 3, 4, gold);
      }
      c.restore();
    }
    for (let i = 0; i < 16; i++) leaf(rnd() * 173, -10, 1.8 + rnd() * 1.5, 0.8 + rnd() * 1.2, mid);
  }
  if (border) {
    canvas.width = 1700;
    canvas.height = 1360;
    c.scale(2, 2);
    borderFlowers();
    c.translate(850, 0);
    c.scale(-1, 1);
    borderFlowers();
    return;
  }
  canvas.width = 2200;
  canvas.height = 1360;
  c.scale(2, 2);
  const fore =
    'M542 255 C460 148 172 7 51 33 Q17 44 35 109 Q6 128 49 188 Q30 222 74 254 Q57 291 108 312 Q110 352 179 348 Q188 395 254 372 Q330 421 389 380 Q472 401 550 301Z';
  const hind =
    'M543 282 Q475 217 219 315 Q112 389 170 431 Q156 499 235 501 C191 608 108 503 98 627 C167 573 240 684 306 529 Q322 578 376 551 Q422 595 456 537 Q513 546 514 434 L550 300Z';
  function wing(d: string, back: boolean) {
    c.save();
    c.shadowBlur = 36;
    c.shadowColor = '#050413ca';
    c.shadowOffsetY = 12;
    path(d, ink, ink, 11);
    c.shadowBlur = 0;
    c.shadowOffsetY = 0;
    path(
      d,
      back
        ? fade(400, 275, 330, 615, dark, mid, deep, dark, light)
        : fade(403, 129, 238, 374, light, mid, deep, dark),
      gold,
      2.5,
    );
    c.clip(new Path2D(d));
    c.translate(0, 0);
    const origin = back ? [537, 290] : [530, 278];
    for (let i = 0; i < 18; i++) {
      const angle = back ? 1.48 + i * 0.091 : 2.77 + i * 0.066;
      c.save();
      c.translate(origin[0], origin[1]);
      c.rotate(angle);
      path('M0 0 Q280 75 590 0 Q311 3 0 0', dark + '4c', ink + '73', 2);
      path('M0 2 Q280 80 590 2', undefined, light + '65', 1.8);
      for (let j = 0; j < 24; j++)
        oval(55 + 16 * j, 1 + Math.sin(j * 0.13) * 27, 0.4 + j * 0.19, 0.9, light + '80');
      c.restore();
    }
    // 逐层描出锯齿形翼缘，再顺着轮廓压出金色缝线
    for (const [i, width] of [116, 104, 98, 81, 65, 55, 48, 31, 23, 14, 7].entries()) {
      path(
        d,
        undefined,
        [ink + '55', light, ink, accent, ink, deep, mid, dark, gold, ink, accent][i],
        width,
      );
    }
    c.setLineDash([2, 8]);
    path(d, undefined, gold, 39);
    c.setLineDash([]);
    path(d, undefined, dark, 32);
    if (back) {
      eye(207, 418, 0.64, 0.43);
      eye(419, 508, 0.39, -0.38);
      path('M311 468 C247 656 162 560 98 624 Q184 595 245 591 Q298 583 311 468', light, ink, 3);
      for (let i = 0; i < 6; i++) leaf(284 + i * 8, 532 - i * 12, -1.55 + i * 0.118, 0.7, light);
    } else {
      eye(115, 195, 0.61, -0.38);
      for (let i = 0; i < 8; i++)
        leaf(308 + i * 21, 128 + i * 10, -1.1 + i * 0.1, 0.45 + i * 0.025, deep);
      for (let i = 0; i < 13; i++)
        oval(184 + i * 17, 59 + i * 4 + i * i * 0.28, 5, 10, ink + 'bc', -0.76);
    }
    for (let i = 0; i < 28000; i++) {
      const x = rnd() * 550,
        y = rnd() * 620;
      oval(
        x,
        y,
        rnd() * 3 + 0.2,
        rnd() * 0.83 + 0.16,
        i % 3 ? ink + '40' : '#fffbd44a',
        Math.atan2(y - 270, x - 538),
      );
    }
    c.restore();
  }
  function half() {
    wing(hind, true);
    wing(fore, false);
    // 触角
    for (let i = 0; i < 48; i++) {
      const u = i / 48,
        x = 534 - 30 * u - 86 * u * u,
        y = 228 - 358 * u + 161 * u * u;
      const len = 36 * Math.sin(Math.PI * u);
      path(
        `M${x - len} ${y + len * 0.42} q${len * 0.68} 0 ${len} ${-len * 0.42} l${len * 0.49} ${-len * 1.03}`,
        undefined,
        i % 4 ? accent : gold,
        1.7,
      );
    }
    path('M534 228 Q519 49 418 31', undefined, gold, 3);
    oval(418, 31, 5, 5, gold);
    for (let i = 0; i < 3; i++)
      path(
        `M540 ${317 + i * 15} Q${488 + i * 9} ${360 + i * 10} ${469 + i * 17} ${454 + i * 21}`,
        undefined,
        gold,
        2,
      );
  }
  half();
  c.save();
  c.translate(1100, 0);
  c.scale(-1, 1);
  half();
  c.restore();
  const body = fade(515, 0, 585, 0, ink, mid, deep, ink);
  oval(550, 362, 29, 141, ink);
  for (let i = 9; i >= 0; i--) {
    const w = 31 - i * i * 0.2;
    oval(550, 303 + i * 19, w, 30, gold);
    oval(550, 300 + i * 19, w, 31, body);
    oval(550, 315 + i * 19, 4, 6, accent);
  }
  oval(550, 278, 45, 75, ink);
  for (let i = 0; i < 560; i++) {
    const t = rnd() * 6.28,
      r = Math.sqrt(rnd());
    oval(
      550 + 38 * r * Math.cos(t),
      269 + 63 * r * Math.sin(t),
      1.6,
      10,
      [light, mid, deep, ink, gold][i % 5],
      -0.4 * Math.cos(t),
    );
  }
  for (const x of [528, 572]) {
    oval(x, 224, 16, 23, ink);
    oval(x, 221, 11, 15, accent);
    oval(x, 215, 4, 5, '#fff');
  }
  eye(550, 292, 0.56, 0);
}
