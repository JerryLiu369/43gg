/** 共用的着色器片段：噪声、天空、光照、色调映射。所有材质共享同一套光，画面才是一个世界。 */

export const COMMON_UNIFORMS = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uDiscDir;
uniform vec3 uSunColor;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uAmbient;
uniform vec3 uBounce;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uCloud;
uniform vec3 uSandTint;
uniform float uCloudCover;
uniform float uGlow;
uniform float uNight;
uniform float uTime;
uniform float uFog;
`;

export const NOISE = /* glsl */ `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return s;
}
// 细胞噪声：白沫的蕾丝纹
float cells(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float d = 1.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = hash22(i + g);
      vec2 r = g + o - f;
      d = min(d, dot(r, r));
    }
  }
  return sqrt(d);
}
`;

export const SKY = /* glsl */ `
vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }
vec3 skyColor(vec3 dir) {
  float e = clamp(dir.y, -1.0, 1.0);
  float up = max(e, 0.0);
  // 地平线亮、天顶深，靠太阳一侧的地平线更暖
  vec3 sunSide = normalize(vec3(uDiscDir.x, 0.0, uDiscDir.z) + vec3(1e-4));
  float toward = max(dot(normalize(vec3(dir.x, 0.0, dir.z) + vec3(1e-4)), sunSide), 0.0);
  vec3 mid = mix(uHorizon, uZenith, 0.55);
  vec3 col = mix(uHorizon, mid, smoothstep(0.0, 0.07, up));
  col = mix(col, uZenith, smoothstep(0.06, 0.6, up));
  col *= 0.82;
  col += uSunColor * 0.05 * uGlow * pow(toward, 4.0) * (1.0 - smoothstep(0.0, 0.2, up));
  float sd = max(dot(dir, uDiscDir), 0.0);
  col += uSunColor * (pow(sd, 24.0) * 0.12 + pow(sd, 300.0) * 0.6) * uGlow;
  if (e < 0.0) col = mix(uHorizon * 0.82, uHorizon * 0.45 + uDeep * 0.35, min(1.0, -e * 3.0));
  return col;
}
`;

export const TONEMAP = /* glsl */ `
vec3 tonemap(vec3 x) {
  // ACES 近似 + 伽马
  x *= 1.05;
  vec3 c = clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  return pow(c, vec3(1.0 / 2.2));
}
vec3 applyFog(vec3 col, vec3 world) {
  float d = length(world - cameraPosition);
  float f = 1.0 - exp(-max(0.0, d - 18.0) * uFog);
  f *= f;
  vec3 dir = normalize(world - cameraPosition);
  return mix(col, skyColor(vec3(dir.x, max(dir.y, 0.02), dir.z)), clamp(f, 0.0, 1.0));
}
`;

export const LIGHT = /* glsl */ `
vec3 ambientLight(vec3 n) {
  return mix(uBounce, uAmbient, n.y * 0.5 + 0.5);
}
`;

export const HEADER = COMMON_UNIFORMS + NOISE + SKY + TONEMAP + LIGHT;
