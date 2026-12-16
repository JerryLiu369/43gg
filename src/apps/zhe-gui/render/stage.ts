import * as T from 'three';
import { bindCapture, softwareGL } from '../../../playtestWebGL.ts';
import { Art } from './art.ts';
import { Branches, Flowers, rand } from './batch.ts';
import * as S from './shaders.ts';

const target = () => new T.WebGLRenderTarget(1, 1, { depthBuffer: false, stencilBuffer: false });
const quad = () => new T.PlaneGeometry(1, 1);
type Uniforms = Record<string, T.IUniform>;
type Print = (x: number, y: number, w: number, h: number, opacity?: number, mirror?: boolean) => void;

export class Stage {
  private renderer: T.WebGLRenderer;
  private art = new Art();
  private scene = new T.Scene();
  private camera = new T.Camera();
  private clock = { value: 0 };
  private screen = { value: new T.Vector2() };
  readonly heart = { value: 1 };
  readonly rabbit = new T.Vector2();
  private moon = { value: new T.Vector4() };
  private page = target();
  private bloomA = target();
  private bloomB = target();
  private layers: Record<string, Print> = {};
  private passes: T.Mesh[] = [];
  private meshes: T.Mesh[] = [];
  private unbind?: () => void;
  readonly branches = new Branches();
  readonly flora = new Flowers();
  readonly air = new Flowers();
  private drift = 0;
  private lift = 0;
  private aimX = 0;
  private aimY = 0;

  constructor(canvas: HTMLCanvasElement) {
    const gl = (this.renderer = new T.WebGLRenderer({
      canvas,
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    }));
    gl.setPixelRatio(softwareGL() ? 0.5 : Math.min(window.devicePixelRatio || 1, 2));
    const paper = { value: this.art.texture('paper') };
    this.mesh(quad(), S.quad, S.sky, { paper, foil: { value: this.art.texture('moon') }, moon: this.moon });
    const prints: [string, string, number, number, number][] = [
      ['range', 'mountains', 0.4, 0.53, 0.74],
      ['peaks', 'mountains', 0.71, 0.8, 0.96],
      ['left', 'cloud', 0.96, 0.87, 0.74],
      ['right', 'cloud', 1, 0.95, 0.86],
      ['hill', 'mound', 1.1, 1.06, 1.04],
      ['up', 'rabbit-up', 0.826, 0.837, 0.864],
      ['down', 'rabbit-down', 0.826, 0.837, 0.864],
    ];
    for (const [key, name, r, g, b] of prints) {
      const tint = new T.Vector4(r, g, b, 1),
        rect = new T.Vector4();
      const mesh = this.mesh(quad(), S.printVertex, S.printFragment, {
        mountain: { value: name === 'mountains' },
        rect: { value: rect },
        tint: { value: tint },
        art: { value: this.art.texture(name) },
      });
      this.layers[key] = (x, y, w, h, opacity = 1, mirror = false) => {
        mesh.visible = opacity > 0.001;
        rect.set(x, y, mirror ? -w : w, h);
        tint.w = opacity;
      };
    }
    this.mesh(this.branches, S.barkVertex, S.barkFragment, {
      wood: { value: this.art.texture('bark') },
      heart: this.heart,
    });
    for (const batch of [this.flora, this.air]) {
      this.mesh(batch, S.floraVertex, S.floraFragment, { atlas: { value: this.art.atlas }, moon: this.moon });
    }
    for (const horizontal of [true, false]) {
      this.passes.push(
        this.mesh(
          quad(),
          S.quad,
          S.blur,
          {
            inputMap: { value: (horizontal ? this.page : this.bloomA).texture },
            stride: { value: new T.Vector2() },
            extract: { value: horizontal },
          },
          true,
        ),
      );
    }
    this.passes.push(
      this.mesh(
        quad(),
        S.quad,
        S.finish,
        {
          imageMap: { value: this.page.texture },
          bloomMap: { value: this.bloomB.texture },
          paper,
        },
        true,
      ),
    );
    if (import.meta.env.DEV) this.unbind = bindCapture(gl, () => this.paint());
  }

  private mesh(
    geometry: T.BufferGeometry,
    vertexShader: string,
    fragmentShader: string,
    uniforms: Uniforms,
    post = false,
  ) {
    const mat = new T.ShaderMaterial({
      uniforms: { screen: this.screen, time: this.clock, ...uniforms },
      vertexShader,
      fragmentShader,
      transparent: !post,
      side: T.DoubleSide,
      depthWrite: false,
      depthTest: false,
    });
    mat.forceSinglePass = true;
    const mesh = new T.Mesh(geometry, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = this.meshes.length;
    this.meshes.push(mesh);
    if (!post) this.scene.add(mesh);
    return mesh;
  }

  aim(x: number, y: number) {
    this.aimX = x;
    this.aimY = y;
  }

  begin(
    w: number,
    h: number,
    time: number,
    dt: number,
    ground: number,
    moon: { x: number; y: number; r: number },
    fill: number,
    beat: number,
    lifetime: number,
    scale: number,
  ) {
    const { layers: l } = this;
    const size = this.screen.value;
    if (size.x !== w || size.y !== h) {
      size.set(w, h);
      this.renderer.setSize(w, h, false);
    }
    this.clock.value = time;
    this.moon.value.set(moon.x, moon.y, moon.r, fill);
    this.drift += (this.aimX - this.drift) * Math.min(1, dt * 2);
    this.lift += (this.aimY - this.lift) * Math.min(1, dt * 2);
    const x = this.drift,
      y = this.lift;
    const landscape = Math.max(w * 1.06, h * 1.53);
    const height = Math.min(h * 0.365, landscape * 0.315);
    l.range(w * 0.5 + x * 3, h * 0.844 + y * 2, landscape * 1.19, height, 0.47, true);
    l.peaks(w * 0.5 + x * 8, h * 0.882 + y * 5, landscape, height);
    const cloudWidth = Math.min(w * 0.31, h * 0.51);
    l.left(
      w * 0.116 + x * 12 + Math.sin(time * 0.092) * 11,
      h * 0.854 + y * 7,
      cloudWidth,
      cloudWidth * 0.34,
      0.405,
    );
    l.right(
      w * 0.877 + x * 12 + Math.cos(time * 0.106) * 14,
      h * 0.764 + y * 7,
      cloudWidth * 0.71,
      cloudWidth * 0.24,
      0.385,
      true,
    );
    const hillW = Math.min(w * 1.95, h * 0.93);
    l.hill(w / 2, ground + h * 0.026, hillW, Math.max(h * 0.225, (h - ground) * 1.32));
    const rabbit = 0.8 * Math.min(h * 0.163, w * 0.195);
    const rx = w / 2 - Math.min(hillW * 0.19, rabbit * 1.39),
      ry = ground - rabbit * 0.226;
    this.rabbit.set(rx, ry);
    const pound = Math.sin(beat) > 0.38;
    l.up(rx, ry, rabbit, rabbit, pound ? 0 : 1);
    l.down(rx, ry, rabbit, rabbit, pound ? 1 : 0);
    for (let i = 0; i < Math.min(280, w * 0.2); i++) {
      const a = 0.19 + 0.55 * (0.5 + 0.5 * Math.sin(time * 0.62 + i * 31));
      const r = 1.05 + rand(i + 2) ** 6 * 3.35;
      this.flora.put(
        rand(i * 7) * w + x * 2,
        rand(i * 23) * h * 0.82,
        r,
        r * 1.51,
        i,
        11,
        1,
        0,
        1,
        0.799,
        0.49,
        a,
      );
    }
    // 月束内的箔屑随光轴转向，独立于花雨的重力。
    const angle = Math.atan2(h * 0.38 - moon.y, w * 0.5 - moon.x);
    const dx = Math.cos(angle),
      dy = Math.sin(angle);
    for (let i = 0; i < 168; i++) {
      const u = (rand(i + 181) + time * 0.014) % 1;
      const along = moon.r + u * Math.hypot(h * 0.38 - moon.y, w * 0.5 - moon.x);
      const offset =
        (moon.r * 0.51 + along * 0.37) * ((rand(i + 791) - 0.5) * 1.38 + Math.sin(i + time * 0.43) * 0.071);
      const size = 0.97 + 1.99 * rand(i + 471) ** 4;
      const opacity = (0.28 + 0.64 * Math.sin(i * 1.24 + time * 0.7) ** 4) * (1 - u);
      this.flora.put(
        moon.x + along * dx + offset * dy,
        moon.y + along * dy - offset * dx,
        size,
        size * 1.37,
        i + time * 0.28,
        11,
        1,
        0,
        1,
        0.837,
        0.46,
        opacity,
      );
    }
    // 脚掌和药臼各有一处落地阴影。
    for (const offset of [-0.14, 0.24]) {
      this.flora.put(
        rx + offset * rabbit,
        ry + rabbit * 0.358,
        rabbit * 0.63,
        rabbit * 0.119,
        0,
        10,
        1,
        0,
        0.011,
        0.018,
        0.031,
        0.86,
      );
    }
    const shadow = Math.min(scale * 234, w * 0.43);
    this.flora.put(w * 0.5, ground + 6, shadow, shadow * 0.22, -0.014, 10, 1, 0, 0.01, 0.017, 0.028, 0.94);
    const n = Math.min(570, 32 + Math.log10(1 + lifetime) * 79);
    for (let i = 0; i < n; i++) {
      const t = (rand(i + 94) - 0.5) * 0.533;
      const size = (5 + rand(i * 5) * 8) * Math.min(1, scale);
      this.flora.put(
        w / 2 + t * hillW,
        ground + h * (t * t * 0.92 + rand(i * 19) * 0.053 - 0.011),
        size,
        size * 0.69,
        rand(i * 4) - 0.5,
        8,
        1,
        0,
        1,
        1,
        1,
        0.56 + rand(i * 37) * 0.34,
      );
    }
  }

  end() {
    this.flora.flush();
    this.air.flush();
    this.branches.flush();
    this.paint();
  }

  private paint() {
    const gl = this.renderer;
    const { width, height } = gl.domElement;
    const bw = Math.ceil(width / 4),
      bh = Math.ceil(height / 4);
    this.page.setSize(width, height);
    this.bloomA.setSize(bw, bh);
    this.bloomB.setSize(bw, bh);
    (this.passes[0].material as T.ShaderMaterial).uniforms.stride.value.set(1.5 / bw, 0);
    (this.passes[1].material as T.ShaderMaterial).uniforms.stride.value.set(0, 1.5 / bh);
    gl.setRenderTarget(this.page);
    gl.render(this.scene, this.camera);
    gl.setRenderTarget(this.bloomA);
    gl.render(this.passes[0], this.camera);
    gl.setRenderTarget(this.bloomB);
    gl.render(this.passes[1], this.camera);
    gl.setRenderTarget(null);
    gl.render(this.passes[2], this.camera);
  }

  dispose() {
    this.unbind?.();
    for (const m of this.meshes) {
      m.geometry.dispose();
      (m.material as T.Material).dispose();
    }
    this.scene.clear();
    this.art.dispose();
    this.page.dispose();
    this.bloomA.dispose();
    this.bloomB.dispose();
    this.renderer.dispose();
  }
}
