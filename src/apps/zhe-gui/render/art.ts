import * as T from 'three';

const files = import.meta.glob('../assets/art/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;
const cell = 384;
const slots = [
  'leaves-1',
  'leaves-2',
  'leaves-3',
  'leaves-4',
  'florets-1',
  'florets-2',
  'florets-3',
  'florets-4',
  'floret',
];

function sheet(size: number) {
  const el = document.createElement('canvas');
  el.width = el.height = size;
  return el.getContext('2d')!;
}

export class Art {
  private page = sheet(cell * 4);
  readonly atlas = new T.CanvasTexture(this.page.canvas);
  private maps = new Map<string, T.Texture>();
  private images: HTMLImageElement[] = [];

  constructor() {
    // 在生成缩小级之前预乘颜色，防止透明边缘本身的黑白底混入花瓣与叶脉。
    this.atlas.premultiplyAlpha = true;
    const g = this.page;
    // 同一张图集还容纳十字箔光、金屑与柔光。
    for (let i = 9; i < 12; i++) {
      g.save();
      g.translate(((i % 4) + 0.5) * cell, (Math.floor(i / 4) + 0.5) * cell);
      g.fillStyle = '#fff';
      if (i === 9) {
        g.beginPath();
        g.moveTo(0, -180);
        for (let j = 0; j < 4; j++) {
          g.quadraticCurveTo(8, -8, 180, 0);
          g.rotate(Math.PI / 2);
        }
        g.fill();
      } else if (i === 10) {
        const glow = g.createRadialGradient(0, 0, 0, 0, 0, 178);
        glow.addColorStop(0, '#fff');
        glow.addColorStop(0.38, '#ffffff66');
        glow.addColorStop(1, '#ffffff00');
        g.fillStyle = glow;
        g.fillRect(-180, -180, 360, 360);
      } else if (i === 11) {
        g.fillRect(-120, -100, 240, 200);
      }
      g.restore();
    }
    for (const [path, url] of Object.entries(files)) {
      const name = path.slice(path.lastIndexOf('/') + 1, -5);
      const image = new Image();
      this.images.push(image);
      image.onload = () => {
        const i = slots.indexOf(name);
        if (i < 0) {
          const map = this.texture(name);
          map.dispose();
          map.image = image;
          map.needsUpdate = true;
        } else {
          const x = (i % 4) * cell,
            y = Math.floor(i / 4) * cell;
          g.clearRect(x, y, cell, cell);
          const scale = (cell - 16) / Math.max(image.width, image.height);
          const w = image.width * scale,
            h = image.height * scale;
          g.drawImage(image, x + (cell - w) / 2, y + (cell - h) / 2, w, h);
          this.atlas.needsUpdate = true;
        }
      };
      image.src = url;
    }
  }

  texture(name: string) {
    let map = this.maps.get(name);
    if (!map) {
      const ctx = sheet(2);
      const color = ({ paper: '#091933', moon: '#e3c67f', bark: '#a09484' } as Record<string, string>)[name];
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 2, 2);
      }
      map = new T.Texture(ctx.canvas);
      map.premultiplyAlpha = true;
      map.needsUpdate = true;
      this.maps.set(name, map);
    }
    return map;
  }

  dispose() {
    for (const image of this.images) image.onload = null;
    for (const map of this.maps.values()) map.dispose();
    this.atlas.dispose();
    this.page.canvas.width = 1;
  }
}
