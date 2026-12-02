/**
 * Final WebGL2 pass over the painted scene: mip-chain bloom, impact shockwaves, chromatic
 * fringing and vignette. Entirely optional; without WebGL2 the scene is shown unfiltered.
 */

export interface Shock {
  /** Centre in 0..1 screen space, origin top-left */
  x: number;
  y: number;
  /** Radius as a fraction of screen height */
  r: number;
  strength: number;
}

const VERT = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 color;
uniform sampler2D uScene;
uniform vec2 uRes;
uniform vec4 uShock[4];
uniform float uFringe;
uniform float uHurt;
uniform float uBloom;

vec3 bright(vec2 uv, float lod) {
  vec2 px = exp2(lod) / uRes;
  vec3 c = textureLod(uScene, uv + px * vec2(0.55, 0.3), lod).rgb
         + textureLod(uScene, uv + px * vec2(-0.3, 0.55), lod).rgb
         + textureLod(uScene, uv + px * vec2(-0.55, -0.3), lod).rgb
         + textureLod(uScene, uv + px * vec2(0.3, -0.55), lod).rgb;
  c *= 0.25;
  float l = max(c.r, max(c.g, c.b));
  return c * smoothstep(0.7, 1.08, l);
}

void main() {
  float aspect = uRes.x / uRes.y;
  vec2 uv = vUv;
  for (int i = 0; i < 4; i++) {
    vec4 s = uShock[i];
    if (s.w <= 0.0) continue;
    vec2 d = (uv - s.xy) * vec2(aspect, 1.0);
    d.y /= 0.72;
    float dist = length(d);
    float band = 1.0 - smoothstep(0.0, 0.07, abs(dist - s.z));
    uv -= (dist > 0.001 ? d / dist : vec2(0.0)) * vec2(1.0 / aspect, 0.72) * band * s.w * 0.035;
  }
  vec2 off = (uv - 0.5) * (uFringe * 0.0065 + 0.0004);
  vec3 c;
  c.r = textureLod(uScene, uv + off, 0.0).r;
  c.g = textureLod(uScene, uv, 0.0).g;
  c.b = textureLod(uScene, uv - off, 0.0).b;
  vec3 glow = bright(uv, 2.0) * 0.34 + bright(uv, 3.0) * 0.3 + bright(uv, 4.0) * 0.26 + bright(uv, 5.0) * 0.2;
  c += glow * uBloom;
  c = (c - 0.5) * 1.05 + 0.505;
  float v = length((vUv - 0.5) * vec2(1.0, 0.92));
  c *= 1.0 - smoothstep(0.42, 0.86, v) * 0.5;
  c = mix(c, c * vec3(1.25, 0.45, 0.42) + vec3(0.1, 0.0, 0.0), uHurt * smoothstep(0.18, 0.7, v));
  color = vec4(c, 1.0);
}`;

export class PostPass {
  private constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly program: WebGLProgram,
    private readonly texture: WebGLTexture,
    private readonly uniforms: Record<'res' | 'shock' | 'fringe' | 'hurt' | 'bloom', WebGLUniformLocation | null>,
  ) {}

  static create(canvas: HTMLCanvasElement): PostPass | null {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) return null;
    const compile = (type: number, src: string) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
    };
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    const program = gl.createProgram();
    if (!vs || !fs || !program) return null;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return new PostPass(gl, program, texture, {
      res: gl.getUniformLocation(program, 'uRes'),
      shock: gl.getUniformLocation(program, 'uShock'),
      fringe: gl.getUniformLocation(program, 'uFringe'),
      hurt: gl.getUniformLocation(program, 'uHurt'),
      bloom: gl.getUniformLocation(program, 'uBloom'),
    });
  }

  render(scene: HTMLCanvasElement, shocks: Shock[], fringe: number, hurt: number, bloom: number): void {
    const gl = this.gl;
    if (gl.isContextLost()) return;
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.useProgram(this.program);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scene);
    gl.generateMipmap(gl.TEXTURE_2D);
    const data = new Float32Array(16);
    shocks.slice(-4).forEach((s, i) => data.set([s.x, s.y, s.r, s.strength], i * 4));
    gl.uniform2f(this.uniforms.res, scene.width, scene.height);
    gl.uniform4fv(this.uniforms.shock, data);
    gl.uniform1f(this.uniforms.fringe, fringe);
    gl.uniform1f(this.uniforms.hurt, hurt);
    gl.uniform1f(this.uniforms.bloom, bloom);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose(): void {
    this.gl.deleteTexture(this.texture);
    this.gl.deleteProgram(this.program);
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
