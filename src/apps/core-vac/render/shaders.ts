/**
 * GLSL for the pixel pipeline. Every intermediate buffer keeps row 0 = top of the world; only the
 * final present pass flips to screen orientation.
 */
import { KIND, M, MATERIALS, MATERIAL_COUNT } from '../sim/materials.ts';

export const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

const defines = Object.entries(M)
  .map(([name, id]) => `#define M_${name} ${id}`)
  .join('\n');

const kinds = `const int KINDS[${MATERIAL_COUNT}] = int[${MATERIAL_COUNT}](${Array.from(KIND).join(',')});`;
const glows = `const float GLOW[${MATERIAL_COUNT}] = float[${MATERIAL_COUNT}](${MATERIALS.map((m) => m.glow.toFixed(3)).join(',')});`;
const alphas = `const float ALPHA[${MATERIAL_COUNT}] = float[${MATERIAL_COUNT}](${MATERIALS.map((m) => m.alpha.toFixed(3)).join(',')});`;

export const WORLD_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
${defines}
${kinds}
${glows}
${alphas}

uniform sampler2D uCells;
uniform sampler2D uPalette;
uniform ivec2 uCam;
uniform ivec2 uSize;
uniform vec2 uWorld;
uniform float uTime;
uniform vec3 uSkyTop;
uniform vec3 uSkyBottom;
uniform vec3 uLip;

layout(location = 0) out vec4 oColor;
layout(location = 1) out vec4 oEmit;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

ivec4 cell(ivec2 p) {
  return ivec4(texelFetch(uCells, clamp(p, ivec2(0), uSize - 1), 0) * 255.0 + 0.5);
}

bool isOpen(int m) {
  int k = KINDS[m];
  return k != 1 && k != 2;
}

vec3 pal(int m, int v) {
  return texelFetch(uPalette, ivec2(v & 3, m), 0).rgb;
}

vec3 backdrop(ivec2 p) {
  vec2 wp = vec2(p + uCam);
  float depth = clamp(wp.y / uWorld.y, 0.0, 1.0);
  vec3 base = mix(uSkyTop, uSkyBottom, depth);
  vec2 far = floor(vec2(p) + vec2(uCam) * 0.45);
  float a = noise(far / 27.0) * 0.68 + noise(far / 9.0) * 0.32;
  base *= a > 0.56 ? 1.34 : a > 0.47 ? 1.13 : 0.94;
  vec2 mid = floor(vec2(p) + vec2(uCam) * 0.72);
  float b = noise(mid / 15.0 + 41.0) * 0.7 + noise(mid / 5.0) * 0.3;
  if (b > 0.64) base *= 0.72;
  else if (b > 0.615) base *= 1.24;
  float strata = sin(far.y * 0.21 + noise(far / 33.0) * 7.0);
  if (strata > 0.965) base *= 1.2;
  float glint = hash(far + 7.0);
  if (glint > 0.9987) base += vec3(0.34, 0.45, 0.62) * (0.55 + 0.45 * sin(uTime * 2.0 + glint * 900.0));
  return base;
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec4 c4 = cell(p);
  int m = c4.r;
  int shade = c4.g;
  int data = c4.b;
  bool flying = c4.a > 127;
  ivec2 wi = p + uCam;
  vec2 wp = vec2(wi);
  vec3 bg = backdrop(p);

  if (m == M_EMPTY) {
    // Soft contact shadow under ledges gives the cave walls some depth.
    int above = cell(p + ivec2(0, -2)).r;
    int side = cell(p + ivec2(-2, -1)).r;
    float shadow = (KINDS[above] == 1 ? 0.7 : 1.0) * (KINDS[side] == 1 ? 0.84 : 1.0);
    oColor = vec4(bg * shadow, 1.0);
    oEmit = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  int kind = KINDS[m];
  vec3 col = pal(m, shade);
  float glow = GLOW[m];
  float alpha = ALPHA[m];
  int up = cell(p + ivec2(0, -1)).r;

  if (kind == 1) {
    col *= 0.93 + float(shade) / 255.0 * 0.13;
    col *= 0.9 + 0.2 * noise(wp / 8.0);
    if (m == M_DIRT) {
      float pebble = noise(wp / 3.1 + 17.0);
      if (pebble > 0.74) col *= 1.2;
      else if (pebble < 0.2) col *= 0.8;
    } else if (m == M_STONE || m == M_OBSIDIAN || m == M_BEDROCK) {
      float crack = noise(wp / 6.5 + 3.0);
      if (abs(crack - 0.5) < 0.028) col *= 0.66;
      if (abs(noise(wp / 6.5 + vec2(3.0, 2.1)) - 0.5) < 0.02) col *= 1.22;
    } else if (m == M_METAL) {
      if (wi.x % 14 == 0 || wi.y % 7 == 0) col *= 0.68;
      else if (wi.x % 14 == 2 && wi.y % 7 == 2) col *= 1.55;
      else if (wi.x % 14 == 1 || wi.y % 7 == 1) col *= 1.12;
    } else if (m == M_WOOD || m == M_EMBER) {
      if ((wi.x + int(noise(wp / vec2(11.0, 3.0)) * 5.0)) % 4 == 0) col *= 0.78;
    } else if (m == M_ICE) {
      if ((wi.x + wi.y) % 11 < 2 && noise(wp / 9.0) > 0.45) col *= 1.22;
    } else if (m == M_GLASS) {
      if ((wi.x - wi.y + 800) % 9 == 0) col += 0.28;
    }
    bool openUp = isOpen(up);
    if (openUp) {
      col = m == M_DIRT ? uLip * (0.92 + float(shade & 31) / 200.0) : col * 1.42;
    } else if (isOpen(cell(p + ivec2(0, -2)).r)) {
      col = m == M_DIRT ? mix(col, uLip, 0.42) : col * 1.2;
    } else if (isOpen(cell(p + ivec2(-1, 0)).r) || isOpen(cell(p + ivec2(1, 0)).r)) {
      col *= 1.1;
    } else if (isOpen(cell(p + ivec2(0, 1)).r)) {
      col *= 0.68;
    } else {
      bool near = isOpen(cell(p + ivec2(0, -5)).r) || isOpen(cell(p + ivec2(0, 4)).r) || isOpen(cell(p + ivec2(-4, 0)).r) || isOpen(cell(p + ivec2(4, 0)).r);
      if (!near) {
        bool mid = isOpen(cell(p + ivec2(0, -11)).r) || isOpen(cell(p + ivec2(0, 9)).r) || isOpen(cell(p + ivec2(-9, 0)).r) || isOpen(cell(p + ivec2(9, 0)).r);
        col *= mid ? 0.76 : 0.6;
      }
    }
    if (m == M_GOLD) {
      float tw = hash(wp + floor(uTime * 3.0 + float(shade) * 0.07));
      if (tw > 0.955) { col = vec3(1.0, 0.98, 0.82); glow = 0.9; }
    } else if (m == M_CRYSTAL) {
      glow *= 0.78 + 0.22 * sin(uTime * 2.4 + noise(wp / 6.0) * 9.0);
    } else if (m == M_EMBER) {
      float f = noise(wp / 2.5 + vec2(0.0, uTime * 3.5));
      col = mix(vec3(0.28, 0.08, 0.05), vec3(1.0, 0.52, 0.12), smoothstep(0.34, 0.78, f));
      glow = f;
    }
    if (m == M_GLASS || m == M_ICE) col = mix(bg, col, alpha);
  } else if (kind == 2) {
    col *= 0.92 + float(shade) / 255.0 * 0.16;
    if (flying) col *= 1.14;
    else if (up == M_EMPTY) col *= 1.17;
    else if (!isOpen(cell(p + ivec2(0, -4)).r)) col *= 0.88;
    if (m == M_GUNPOWDER && data > 0) { col = vec3(1.0, 0.7, 0.25); glow = 1.0; }
  } else if (kind == 3) {
    bool surface = !flying && (up == M_EMPTY || KINDS[up] == 4);
    if (m == M_LAVA) {
      float n = noise(wp / 5.5 + vec2(uTime * 0.45, -uTime * 0.22)) * 0.7 + noise(wp / 2.4 - vec2(uTime * 0.2, 0.0)) * 0.3;
      col = mix(vec3(0.72, 0.13, 0.05), vec3(1.0, 0.45, 0.07), smoothstep(0.28, 0.58, n));
      col = mix(col, vec3(1.0, 0.82, 0.26), smoothstep(0.62, 0.8, n));
      if (surface) col = vec3(1.0, 0.88, 0.4);
    } else if (m == M_BURNOIL) {
      float n = noise(wp / 2.6 + vec2(0.0, uTime * 7.0));
      col = mix(vec3(0.34, 0.1, 0.18), vec3(1.0, 0.62, 0.12), smoothstep(0.32, 0.72, n));
      glow = n;
    } else {
      float wave = sin(wp.x * 0.31 + uTime * 2.3 + wp.y * 0.77) + sin(wp.x * 0.13 - uTime * 1.4 + wp.y * 0.29);
      col = pal(m, wave > 0.9 ? 2 : wave < -0.9 ? 3 : 0);
      if (!flying && !surface && cell(p + ivec2(0, -6)).r == m) col *= 0.86;
      if (surface) {
        if (m == M_OIL) col = mix(col * 1.7, vec3(0.45, 0.75, 0.72), 0.3 + 0.25 * sin(wp.x * 0.19 + uTime));
        else col = col * 1.34 + 0.12;
      }
      if (m == M_ACID && hash(wp + floor(uTime * 5.0)) > 0.985) { col = vec3(0.92, 1.0, 0.7); glow = 0.9; }
      if (m == M_CRYO && hash(wp + floor(uTime * 8.0)) > 0.97) col = vec3(1.0);
      if (flying) col *= 1.2;
      else col = mix(bg, col, alpha);
    }
  } else if (kind == 5) {
    float life = clamp(float(data) / 30.0, 0.0, 1.0);
    float flicker = hash(wp + floor(uTime * 18.0));
    float heat = clamp(life * 0.85 + flicker * 0.35 - 0.1, 0.0, 1.0);
    col = mix(vec3(0.78, 0.14, 0.07), vec3(1.0, 0.52, 0.1), smoothstep(0.0, 0.45, heat));
    col = mix(col, vec3(1.0, 0.93, 0.5), smoothstep(0.55, 0.95, heat));
    if (flicker > 0.86) col = mix(bg, col, 0.55);
    glow = 1.0;
  } else if (kind == 4) {
    float curl = noise(wp / 4.2 - vec2(uTime * 0.7, -uTime * 1.5));
    float body = m == M_GAS ? alpha * (0.45 + curl) : alpha * (0.55 + curl * 0.8) * clamp(float(data) / 40.0, 0.35, 1.0);
    if (flying) body = max(body, 0.7);
    col = mix(bg, col, clamp(body, 0.0, 0.9));
    glow = 0.0;
  } else if (kind == 6) {
    col *= 0.9 + float(shade) / 255.0 * 0.22;
    if (m == M_FUNGUS) {
      glow *= 0.72 + 0.28 * sin(uTime * 1.7 + noise(wp / 7.0) * 11.0);
      if (shade > 232) col = vec3(0.9, 1.0, 0.96);
    }
  }

  oColor = vec4(col, 1.0);
  oEmit = vec4(col * clamp(glow, 0.0, 1.0), 1.0);
}
`;

export const DOWNSAMPLE_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uA;
uniform sampler2D uB;
uniform vec2 uTexel;
uniform vec2 uTarget;
out vec4 o;
void main() {
  vec2 uv = gl_FragCoord.xy / uTarget;
  vec3 sum = vec3(0.0);
  for (int y = -1; y <= 1; y += 2) {
    for (int x = -1; x <= 1; x += 2) {
      vec2 q = uv + vec2(float(x), float(y)) * uTexel;
      sum += texture(uA, q).rgb;
      vec4 g = texture(uB, q);
      sum += g.rgb * g.a;
    }
  }
  o = vec4(sum * 0.25, 1.0);
}
`;

export const BLUR_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uStep;
uniform vec2 uTarget;
out vec4 o;
void main() {
  vec2 uv = gl_FragCoord.xy / uTarget;
  vec3 c = texture(uTex, uv).rgb * 0.227;
  c += (texture(uTex, uv + uStep * 1.385).rgb + texture(uTex, uv - uStep * 1.385).rgb) * 0.316;
  c += (texture(uTex, uv + uStep * 3.231).rgb + texture(uTex, uv - uStep * 3.231).rgb) * 0.0703;
  o = vec4(c, 1.0);
}
`;

export const MAX_LIGHTS = 24;

export const COMPOSITE_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform sampler2D uEmit;
uniform sampler2D uSprite;
uniform sampler2D uGlow;
uniform sampler2D uNear;
uniform sampler2D uWide;
uniform vec2 uSize;
uniform vec3 uAmbient;
uniform vec4 uLights[${MAX_LIGHTS}];
uniform vec3 uTints[${MAX_LIGHTS}];
uniform int uLightCount;
uniform float uHurt;
uniform float uFlash;
uniform float uDim;
out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec2 uv = gl_FragCoord.xy / uSize;
  vec3 base = texelFetch(uScene, p, 0).rgb;
  vec4 sprite = texelFetch(uSprite, p, 0);
  base = mix(base, sprite.rgb, sprite.a);
  vec3 near = texture(uNear, uv).rgb;
  vec3 wide = texture(uWide, uv).rgb;
  vec3 light = uAmbient + near * 1.9 + wide * 2.4;
  for (int i = 0; i < uLightCount; i++) {
    vec4 l = uLights[i];
    float f = clamp(1.0 - distance(gl_FragCoord.xy, l.xy) / l.z, 0.0, 1.0);
    light += uTints[i] * f * f * l.w;
  }
  vec3 col = base * min(light, vec3(1.62));
  vec3 emit = texelFetch(uEmit, p, 0).rgb * (1.0 - sprite.a);
  col = max(col, emit);
  vec4 glow = texelFetch(uGlow, p, 0);
  col += glow.rgb * glow.a;
  col += near * 0.24 + wide * 0.3;
  // Filmic shoulder keeps stacked glows from clipping to flat white.
  vec3 over = max(col - 0.78, 0.0);
  col = min(col, vec3(0.78)) + (1.0 - exp(-over * 3.2)) * 0.24;
  vec2 d = (uv - 0.5) * vec2(1.05, 1.0);
  float edge = smoothstep(0.28, 0.78, length(d));
  col *= 1.0 - edge * 0.38;
  col = mix(col, vec3(0.85, 0.06, 0.12), uHurt * (0.12 + edge * 0.75));
  col += vec3(1.0, 0.9, 0.7) * uFlash;
  col *= uDim;
  o = vec4(col, 1.0);
}
`;

export const PRESENT_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uTexSize;
uniform vec2 uOffset;
uniform float uScale;
uniform vec2 uCanvas;
out vec4 o;
void main() {
  vec2 pix = vec2(gl_FragCoord.x, uCanvas.y - gl_FragCoord.y);
  vec2 t = pix / uScale + uOffset;
  // Sharp bilinear: crisp cells with one anti-aliased device pixel at their seams.
  vec2 base = floor(t - 0.5);
  vec2 f = clamp((fract(t - 0.5) - 0.5) * uScale + 0.5, 0.0, 1.0);
  o = vec4(texture(uTex, (base + 0.5 + f) / uTexSize).rgb, 1.0);
}
`;
