import * as THREE from 'three';
import { HEADER } from './glsl.ts';

/** 地形与水面共用：从状态纹理取格点数据 */
const GRID_FETCH = /* glsl */ `
uniform sampler2D tState;
uniform sampler2D tAux;
uniform sampler2D tFlow;
uniform vec2 uGrid;
uniform float uCell;
vec4 ST(vec2 c) { c = clamp(c, vec2(0.0), uGrid - 1.0); return texture2D(tState, (c + 0.5) / uGrid); }
vec4 AX(vec2 c) { c = clamp(c, vec2(0.0), uGrid - 1.0); return texture2D(tAux, (c + 0.5) / uGrid); }
vec4 FL(vec2 c) { c = clamp(c, vec2(0.0), uGrid - 1.0); return texture2D(tFlow, (c + 0.5) / uGrid); }
`;

export const terrainVertex = /* glsl */ `
${HEADER}
${GRID_FETCH}
attribute vec2 cell;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vMoist;
varying float vShadow;
varying float vComp;
varying float vDist;
varying float vRock;
varying float vCurv;
varying float vWet;
void main() {
  vec4 st = ST(cell);
  vec4 ax = AX(cell);
  float b = st.r;
  float bl = ST(cell - vec2(1.0, 0.0)).r;
  float br = ST(cell + vec2(1.0, 0.0)).r;
  float bd = ST(cell - vec2(0.0, 1.0)).r;
  float bu = ST(cell + vec2(0.0, 1.0)).r;
  // 网格边缘用单侧差分，避免边上一圈法线翘起发亮
  float ex = (cell.x < 0.5 || cell.x > uGrid.x - 1.5) ? 2.0 : 1.0;
  float ez = (cell.y < 0.5 || cell.y > uGrid.y - 1.5) ? 2.0 : 1.0;
  vNormal = normalize(vec3((bl - br) * ex, 2.0 * uCell, (bd - bu) * ez));
  vCurv = (bl + br + bd + bu - 4.0 * b) / (uCell * 4.0);
  // 沿太阳方向在高度场里步进，求投影（塔身用 cap 高度）
  vec2 d2 = normalize(uSunDir.xz + vec2(1e-5));
  float rise = uSunDir.y / max(length(uSunDir.xz), 1e-3);
  float sh = 1.0;
  float h0 = b + 0.006;
  float dist = 0.0;
  for (int k = 1; k <= 30; k++) {
    dist += uCell * (0.8 + float(k) * 0.07);
    vec2 c = cell + d2 * dist / uCell;
    if (c.x < 0.0 || c.y < 0.0 || c.x > uGrid.x - 1.0 || c.y > uGrid.y - 1.0) break;
    vec2 f = fract(c);
    vec2 c0 = floor(c);
    float top = mix(mix(AX(c0).r, AX(c0 + vec2(1.0, 0.0)).r, f.x), mix(AX(c0 + vec2(0.0, 1.0)).r, AX(c0 + vec2(1.0, 1.0)).r, f.x), f.y);
    float ray = h0 + dist * rise;
    sh = min(sh, clamp(1.0 - (top - ray) * 32.0, 0.0, 1.0));
  }
  vShadow = sh;
  vMoist = st.b;
  vWet = st.g;
  vComp = ax.g;
  vDist = ax.b;
  vRock = ax.a;
  vec3 pos = vec3(cell.x * uCell, b, cell.y * uCell);
  vWorld = pos;
  gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
}
`;

export const terrainFragment = /* glsl */ `
${HEADER}
uniform vec4 uBrush;      // x, z, 半径, 激活
uniform vec3 uBrushColor;
uniform vec4 uZone;       // 教学高亮区域 x0 z0 x1 z1
uniform float uZoneOn;
uniform float uTide;
uniform vec4 uTowerA[8];
uniform vec4 uTowerB[8];
uniform vec4 uFeet[20];
varying vec3 vWorld;
varying vec3 vNormal;
varying float vMoist;
varying float vShadow;
varying float vComp;
varying float vDist;
varying float vRock;
varying float vCurv;
varying float vWet;

// 沙塔的投影：解析的竖直圆柱，边缘平滑
float towerShadow(vec3 p) {
  float s = 1.0;
  vec2 d = uSunDir.xz;
  float dl = max(length(d), 1e-3);
  vec2 dn = d / dl;
  float rise = uSunDir.y / dl;
  for (int k = 0; k < 8; k++) {
    vec4 a = uTowerA[k];
    vec4 b = uTowerB[k];
    if (b.y < 0.5) continue;
    vec2 rel = a.xy - p.xz;
    float t = dot(rel, dn);
    if (t < -a.z) continue;
    float perp = length(rel - dn * t);
    float hAt = p.y + max(t, 0.0) * rise;
    float inside = 1.0 - smoothstep(a.z * 0.82, a.z * 1.04, perp);
    float below = 1.0 - smoothstep(a.w - 0.03, a.w + 0.01, hAt);
    s = min(s, 1.0 - inside * below * b.z);
  }
  return s;
}

void main() {
  vec3 V = normalize(cameraPosition - vWorld);
  vec2 p = vWorld.xz;
  vec3 n = normalize(vNormal);
  float m = vMoist;
  float nat = 1.0 - smoothstep(0.15, 0.6, vDist);

  // 沙纹：只在没被动过、被潮水洗过的低处出现
  float ripZone = nat * (1.0 - smoothstep(uTide - 0.02, uTide + 0.07, vWorld.y));
  float warp = fbm(p * 1.3) * 7.0 + fbm(p * 4.0) * 1.5;
  float ripN = cos(p.y * 30.0 + p.x * 4.0 + warp) * (0.5 + 0.5 * vnoise(p * 2.5));
  n = normalize(n + vec3(0.0, 0.0, ripN * 0.09 * ripZone));

  // 细沙粒与斑驳
  float g = vnoise(p * 160.0);
  float g2 = fbm(p * 5.0 + 3.0);
  // 被挖过的地方有刮痕
  float scrape = (1.0 - nat) * (vnoise(vec2(p.x * 60.0, p.y * 9.0)) - 0.5);
  n = normalize(n + vec3((g - 0.5) * 0.12 + scrape * 0.25, 0.0, (vnoise(p * 150.0 + 7.0) - 0.5) * 0.12));

  vec3 dry = toLinear(vec3(0.90, 0.82, 0.67));
  vec3 damp = toLinear(vec3(0.76, 0.63, 0.45));
  vec3 wet = toLinear(vec3(0.47, 0.38, 0.28));
  vec3 col = mix(dry, damp, smoothstep(0.1, 0.5, m));
  col = mix(col, wet, smoothstep(0.62, 0.97, m));
  col *= 0.9 + 0.16 * g + 0.12 * (g2 - 0.5);
  col *= toLinear(uSandTint);
  // 拍实的沙面更细腻、略深
  col *= 1.0 - 0.06 * vComp * (1.0 - nat);

  // 妹妹走开时留下的一串脚印
  for (int k = 0; k < 20; k++) {
    vec4 f = uFeet[k];
    if (f.w <= 0.0) continue;
    vec2 d = p - f.xy;
    if (dot(d, d) > 0.04) continue;
    float ca = cos(f.z);
    float sa = sin(f.z);
    vec2 q = vec2(ca * d.x + sa * d.y, -sa * d.x + ca * d.y);
    // 脚掌 + 脚跟
    float sole = length(vec2(q.x / 0.026, (q.y - 0.022) / 0.042));
    float heel = length(vec2(q.x / 0.021, (q.y + 0.038) / 0.024));
    float fp = (1.0 - smoothstep(0.7, 1.0, min(sole, heel))) * nat * f.w;
    // 坑底略深、坑沿被踩出一圈亮边
    float rimF = smoothstep(0.85, 1.0, min(sole, heel)) * (1.0 - smoothstep(1.0, 1.25, min(sole, heel))) * nat * f.w;
    col *= 1.0 - 0.1 * fp;
    col *= 1.0 + 0.06 * rimF;
    n = normalize(n + vec3(q.x, 0.0, q.y) * fp * 4.0);
  }

  // 贝壳与碎石：散落在天然沙面上
  vec2 sc = p * 9.0;
  vec2 si = floor(sc);
  vec2 sf = fract(sc) - 0.5;
  float sr = hash12(si);
  if (sr > 0.93 && nat > 0.5) {
    vec2 o = (hash22(si + 3.1) - 0.5) * 0.5;
    float ang = hash12(si + 9.0) * 6.28;
    vec2 q = sf - o;
    q = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * q;
    float shell = 1.0 - smoothstep(0.08, 0.11, length(q * vec2(1.0, 1.6)));
    vec3 sh = sr > 0.975 ? toLinear(vec3(0.95, 0.80, 0.78)) : toLinear(vec3(0.96, 0.95, 0.9));
    if (sr > 0.965 && sr < 0.97) sh = toLinear(vec3(0.42, 0.40, 0.38));
    float ribs = 0.85 + 0.15 * sin(atan(q.y, q.x) * 9.0);
    col = mix(col, sh * ribs, shell * (1.0 - smoothstep(0.85, 1.0, m) * 0.5));
  }

  // 礁石
  if (vRock > 0.5) {
    float rn = fbm(p * 7.0);
    vec3 rc = toLinear(mix(vec3(0.33, 0.30, 0.28), vec3(0.52, 0.48, 0.43), rn));
    // 藤壶与藻
    float barn = smoothstep(0.75, 0.8, vnoise(p * 40.0));
    rc = mix(rc, toLinear(vec3(0.75, 0.72, 0.66)), barn * 0.5);
    float low = 1.0 - smoothstep(uTide + 0.02, uTide + 0.18, vWorld.y);
    rc = mix(rc, toLinear(vec3(0.16, 0.22, 0.14)), low * 0.7 * smoothstep(0.4, 0.7, fbm(p * 11.0)));
    rc *= 1.0 - low * 0.35;
    col = rc;
    n = normalize(n + vec3(fbm(p * 13.0) - 0.5, 0.0, fbm(p * 13.0 + 5.0) - 0.5) * 0.9);
    m = mix(0.3, 1.0, low);
  }

  float shadow = min(vShadow, towerShadow(vWorld));
  float ndl = max(dot(n, uSunDir), 0.0);
  float ao = clamp(1.0 + vCurv * 1.6, 0.55, 1.15);
  vec3 lit = col * (uSunColor * ndl * shadow + ambientLight(n) * 0.5 * ao);

  // 湿沙的光泽：倒映天空和太阳
  float wetness = smoothstep(0.8, 1.0, m) * (1.0 - vRock * 0.5);
  vec3 R = reflect(-V, n);
  float fres = pow(1.0 - max(dot(n, V), 0.0), 4.0);
  vec3 refl = skyColor(R);
  lit = mix(lit, refl * 0.9, wetness * (0.06 + 0.55 * fres));
  float glint = pow(max(dot(R, uSunDir), 0.0), 90.0);
  lit += uSunColor * glint * wetness * 1.4 * shadow;

  // 夜光：湿沙里被扰动的地方会泛蓝光
  if (uNight > 0.5) {
    float spark = step(0.985, hash12(floor(p * 90.0) + floor(uTime * 6.0)));
    lit += vec3(0.1, 0.6, 0.9) * wetness * (spark * 0.6) * (1.0 - nat * 0.7);
  }

  // 教学高亮
  if (uZoneOn > 0.0) {
    vec2 lo = uZone.xy;
    vec2 hi = uZone.zw;
    vec2 dd = max(lo - p, p - hi);
    float edge = max(dd.x, dd.y);
    float inside = 1.0 - smoothstep(-0.02, 0.0, edge);
    float border = 1.0 - smoothstep(0.015, 0.045, abs(edge));
    float dash = step(0.45, fract((p.x + p.y) * 3.0 - uTime * 0.8));
    float pulse = 0.5 + 0.5 * sin(uTime * 3.0);
    lit = mix(lit, lit * 1.35 + vec3(0.07, 0.05, 0.01), inside * uZoneOn * (0.45 + 0.3 * pulse));
    lit = mix(lit, vec3(1.0, 0.93, 0.72) * 1.2, border * mix(0.55, 1.0, dash) * uZoneOn);
  }

  // 笔刷环
  if (uBrush.z > 0.0) {
    float d = length(p - uBrush.xy);
    float ring = 1.0 - smoothstep(0.0, 0.012, abs(d - uBrush.z));
    float fill = (1.0 - smoothstep(uBrush.z * 0.2, uBrush.z, d)) * 0.12 * uBrush.w;
    lit = mix(lit, uBrushColor, ring * (0.55 + 0.35 * uBrush.w) + fill);
  }

  lit = applyFog(lit, vWorld);
  gl_FragColor = vec4(tonemap(lit), 1.0);
}
`;

export const waterVertex = /* glsl */ `
${HEADER}
${GRID_FETCH}
attribute vec2 cell;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vDepth;
varying float vFoam;
varying float vSed;
varying vec2 vVel;
varying float vDug;
float surf(vec2 c, float fallback) {
  vec4 s = ST(c);
  return s.g > 0.0015 ? s.r + s.g : fallback;
}
void main() {
  vec4 st = ST(cell);
  vec4 fl = FL(cell);
  float h = st.g;
  float H = st.r + h;
  // 干格把水面压到沙下，水线自然地与沙面相交
  float y = h > 0.0015 ? H : st.r - 0.02;
  float l = surf(cell - vec2(1.0, 0.0), H);
  float r = surf(cell + vec2(1.0, 0.0), H);
  float d = surf(cell - vec2(0.0, 1.0), H);
  float u = surf(cell + vec2(0.0, 1.0), H);
  vNormal = normalize(vec3(l - r, 2.0 * uCell, d - u));
  vDepth = h;
  vFoam = st.a;
  vSed = fl.b;
  vVel = fl.rg;
  vDug = fl.a;
  vec3 pos = vec3(cell.x * uCell, y, cell.y * uCell);
  vWorld = pos;
  gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
}
`;

export const WATER_SHADE = /* glsl */ `
vec3 shadeWater(vec3 world, vec3 n, float depth, float foam, float sed, vec2 vel, out float alpha) {
  vec3 V = normalize(cameraPosition - world);
  vec2 p = world.xz;
  float t = uTime;
  // 细碎的水面起伏
  float camD = length(world - cameraPosition);
  float dk = 1.0 / (1.0 + camD * 0.08);
  vec2 q = p * 3.0;
  float a1 = vnoise(q + vec2(t * 0.5, t * 0.35)) + 0.5 * vnoise(q * 2.7 - vec2(t * 0.4, -t * 0.6));
  float a2 = vnoise(q * 1.3 + vec2(-t * 0.3, t * 0.45) + 11.0) + 0.5 * vnoise(q * 3.1 + vec2(t * 0.5, t * 0.2) + 5.0);
  n = normalize(n + vec3(a1 - 0.75, 0.0, a2 - 0.75) * 0.3 * dk);
  float ndv = max(dot(n, V), 0.0);
  float fres = 0.05 + 0.95 * pow(1.0 - ndv, 4.0);
  vec3 refl = skyColor(reflect(-V, n));
  vec3 body = mix(uShallow, uDeep, smoothstep(0.0, 0.3, depth));
  body = mix(body, toLinear(vec3(0.62, 0.52, 0.36)), clamp(sed * 90.0, 0.0, 0.55));
  vec3 lightCol = uSunColor * max(uSunDir.y, 0.1) * 0.6 + uAmbient * 0.45;
  vec3 col = mix(body * lightCol, refl, fres);
  vec3 R = reflect(-V, n);
  float sd = max(dot(R, uSunDir), 0.0);
  col += uSunColor * (pow(sd, 260.0) * 6.0 + pow(sd, 40.0) * 0.25);

  // 白沫的蕾丝
  float lace = 1.0 - cells(p * 7.0 + vec2(t * 0.15, -t * 0.1) + vel * 0.6);
  float lace2 = 1.0 - cells(p * 15.0 - vec2(t * 0.2, t * 0.12));
  float f = clamp(foam, 0.0, 1.4);
  float fm = smoothstep(0.55, 0.9, lace * 0.65 + lace2 * 0.45 + f * 0.55 - 0.25) * smoothstep(0.05, 0.4, f);
  fm = max(fm, smoothstep(0.85, 1.3, f) * 0.85);
  vec3 foamCol = (uSunColor * max(uSunDir.y, 0.25) * 0.9 + uAmbient * 0.7) * mix(1.0, 0.55, uNight);
  col = mix(col, foamCol, fm);

  float thin = smoothstep(0.0012, 0.02, depth);
  alpha = clamp(0.25 + 0.75 * (1.0 - exp(-depth * 7.0)) + fres * 0.3, 0.0, 0.94) * thin;
  alpha = max(alpha, fm * 0.95);

  // 夜光海：被搅动的水发出冷蓝光
  if (uNight > 0.5) {
    float spark = vnoise(p * 30.0 + t * 2.0);
    vec3 glow = vec3(0.15, 0.85, 1.0) * (fm * 2.2 + smoothstep(0.75, 0.95, spark) * f * 1.4);
    col += glow * uNight;
    alpha = max(alpha, clamp(length(glow), 0.0, 0.9));
  }
  return col;
}
`;

export const waterFragment = /* glsl */ `
${HEADER}
${WATER_SHADE}
varying vec3 vWorld;
varying vec3 vNormal;
varying float vDepth;
varying float vFoam;
varying float vSed;
varying vec2 vVel;
varying float vDug;
void main() {
  if (vDepth < 0.0012) discard;
  float alpha;
  vec3 col = shadeWater(vWorld, normalize(vNormal), vDepth, vFoam, vSed, vVel, alpha);
  // 夜里从挖开的沟底渗上来的水带着夜光藻，一闪一闪
  if (uNight > 0.5) {
    float dug = smoothstep(0.01, 0.05, vDug);
    float still = 1.0 - smoothstep(0.08, 0.4, length(vVel));
    float sp = step(0.9, hash12(floor(vWorld.xz * 70.0) + floor(uTime * 5.0)));
    float glow = dug * still * (0.3 + 0.7 * sp) * smoothstep(0.002, 0.02, vDepth);
    col += vec3(0.08, 0.6, 0.8) * glow;
    alpha = max(alpha, glow * 0.8);
  }
  col = applyFog(col, vWorld);
  gl_FragColor = vec4(tonemap(col), alpha);
}
`;

export const WAVE_FN = /* glsl */ `
uniform vec4 uWaves[16];
uniform float uTT;
uniform float uC;
uniform float uTide;
uniform float uIdle;
uniform float uSimT;
uniform float uMidX;
float sech2(float x) { if (abs(x) > 12.0) return 0.0; float c = cosh(x); return 1.0 / (c * c); }
float waveEta(float xm, float dist, out float crest) {
  float e = 0.0;
  crest = 0.0;
  for (int k = 0; k < 16; k++) {
    vec4 w = uWaves[k];
    if (w.y <= 0.0) continue;
    float local = uTT - w.x - xm * sin(w.w) / uC + dist / uC;
    if (abs(local) > 12.0) continue;
    float ph = local / w.z;
    e += w.y * (sech2(ph * 1.15) - 0.22 * sech2((ph - 1.5) * 0.7));
    crest = max(crest, w.y * sech2(ph * 2.6));
  }
  e += 0.006 * sin(uSimT * 2.1 + xm * 1.7) + 0.004 * sin(uSimT * 3.3 - xm * 2.9 + 1.3) + 0.003 * sin(uSimT * 1.3 + xm * 0.6 + 2.1);
  if (uIdle > 0.001) {
    float ph = mod(uSimT + xm * 0.1 + dist / uC, 6.5) / 6.5;
    float s = sin(ph * 3.14159);
    e += 0.03 * uIdle * s * s * s * s;
  }
  return e;
}
`;

export const farSeaVertex = /* glsl */ `
${HEADER}
${WAVE_FN}
varying vec3 vWorld;
varying vec3 vNormal;
varying float vCrest;
varying float vDistSea;
float seaH(float xm, float dist, out float crest) {
  float k = 1.0 / (1.0 + dist * 0.05);
  // 画面上把涌浪放大，让玩家远远看见浪组
  float vis = mix(1.0, 2.6, smoothstep(0.5, 6.0, dist)) * mix(0.4, 1.0, k);
  float e = waveEta(xm, dist, crest) * vis;
  crest *= k;
  return e;
}
void main() {
  vec3 pos = position;
  float dist = -pos.z;
  float xm = pos.x - uMidX;
  float crest;
  float c2;
  float eta = seaH(xm, dist, crest);
  float ex = seaH(xm + 0.15, dist, c2);
  float ez = seaH(xm, dist + 0.15, c2);
  // 解析法线：z 方向随 dist 反向
  vNormal = normalize(vec3(-(ex - eta) / 0.15, 1.0, (ez - eta) / 0.15));
  pos.y = uTide + eta;
  vCrest = crest;
  vDistSea = dist;
  vWorld = pos;
  gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
}
`;

export const farSeaFragment = /* glsl */ `
${HEADER}
${WATER_SHADE}
uniform float uSeabed;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vCrest;
varying float vDistSea;
void main() {
  vec3 n = normalize(vNormal);
  float alpha;
  // 大浪浪脊起白头，越近越明显
  float near = smoothstep(14.0, 1.0, vDistSea);
  float foam = smoothstep(0.035, 0.12, vCrest) * (0.35 + 0.9 * near);
  float depth = (vWorld.y - uSeabed) + vDistSea * 0.03;
  vec3 col = shadeWater(vWorld, n, depth, foam, 0.0, vec2(0.0), alpha);
  col = applyFog(col, vWorld);
  // 远处逐渐不透明，近岸透出海床
  alpha = max(alpha, smoothstep(2.0, 14.0, vDistSea));
  gl_FragColor = vec4(tonemap(col), alpha);
}
`;

export const skyVertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`;

export const skyFragment = /* glsl */ `
${HEADER}
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  vec3 col = skyColor(d);
  float sd = dot(d, uDiscDir);
  // 太阳 / 月亮圆盘
  float disc = smoothstep(0.99984, 0.99991, sd);
  col += uSunColor * disc * (uNight > 0.5 ? 1.2 : 3.0) * step(0.0, d.y);
  // 云：画在天穹上的横向条云
  if (d.y > 0.0) {
    vec2 uv = d.xz / (d.y + 0.12);
    float c = fbm(uv * vec2(0.6, 1.6) + vec2(uTime * 0.004, 0.0));
    float cl = smoothstep(1.0 - uCloudCover, 1.0 - uCloudCover + 0.25, c) * smoothstep(0.0, 0.08, d.y);
    vec3 cc = uCloud * (0.55 + 0.6 * pow(max(sd, 0.0), 3.0)) + uZenith * 0.15;
    col = mix(col, cc, cl * 0.85);
    // 夜空的星
    if (uNight > 0.5) {
      vec2 sp = floor(d.xz / (d.y + 0.3) * 260.0);
      float st = step(0.996, hash12(sp));
      col += vec3(0.8, 0.85, 1.0) * st * (0.4 + 0.6 * vnoise(sp + uTime)) * (1.0 - cl);
    }
  }
  gl_FragColor = vec4(tonemap(col), 1.0);
}
`;

export const solidVertex = /* glsl */ `
${HEADER}
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vLocal;
void main() {
  vLocal = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

/** 桶模压出来的沙塔：半湿沙色、桶箍纹、裂纹、贝壳点缀、水线变深 */
export const solidFragment = /* glsl */ `
${HEADER}
uniform float uHp;
uniform float uWetLine;
uniform float uHurt;
uniform float uSeed;
uniform float uHeight;
uniform vec3 uBase;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vLocal;
void main() {
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 n = normalize(vNormal);
  float ang = atan(vLocal.z, vLocal.x);
  vec2 sp = vec2(ang * 0.25, vLocal.y);
  float g = vnoise(vWorld.xz * 150.0 + vWorld.y * 120.0);
  n = normalize(n + (vec3(vnoise(sp * 90.0), 0.0, vnoise(sp * 90.0 + 4.0)) - 0.5) * 0.18);
  vec3 col = toLinear(vec3(0.82, 0.69, 0.49)) * (0.9 + 0.16 * g);
  col *= toLinear(uSandTint);
  float rel = (vWorld.y - uBase.y) / uHeight;
  // 水线以下泡湿
  float wet = 1.0 - smoothstep(uWetLine - 0.01, uWetLine + 0.02, vWorld.y);
  col = mix(col, toLinear(vec3(0.55, 0.43, 0.30)), wet * 0.85);
  // 裂纹：损伤越重越多
  float crack = fbm(sp * vec2(14.0, 9.0) + uSeed);
  float cr = smoothstep(0.02, 0.0, abs(crack - 0.5)) * smoothstep(0.85, 0.2, uHp);
  col *= 1.0 - cr * 0.6;
  // 贝壳装饰（孩子按在塔身上的）
  vec2 cellp = vec2(ang * 3.0, rel * 6.0);
  vec2 ci = floor(cellp);
  float hs = hash12(ci + uSeed);
  if (hs > 0.82 && rel > 0.2 && rel < 0.9) {
    vec2 f = fract(cellp) - 0.5;
    float s = 1.0 - smoothstep(0.16, 0.22, length(f * vec2(1.0, 1.4)));
    col = mix(col, hs > 0.93 ? toLinear(vec3(0.95, 0.78, 0.76)) : toLinear(vec3(0.97, 0.96, 0.92)), s);
  }
  float ndl = max(dot(n, uSunDir), 0.0);
  float ao = mix(0.6, 1.0, smoothstep(0.0, 0.3, rel));
  vec3 lit = col * (uSunColor * ndl + ambientLight(n) * 0.62 * ao);
  // 逆光时塔沿镶一道亮边：黄昏与月夜里塔身不至于糊成剪影
  vec3 Vs = normalize(cameraPosition - vWorld);
  float rimS = pow(1.0 - max(dot(n, Vs), 0.0), 2.5) * max(dot(-Vs, uSunDir), 0.0);
  lit += col * uSunColor * rimS * (0.55 + 0.6 * uNight);
  lit += vec3(0.5, 0.12, 0.05) * uHurt * 0.25;
  lit = applyFog(lit, vWorld);
  gl_FragColor = vec4(tonemap(lit), 1.0);
}
`;

export const outerVertex = /* glsl */ `
${HEADER}
attribute float rocky;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vLocal;
varying float vRocky;
void main() {
  vLocal = position;
  vRocky = rocky;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const boulderVertex = /* glsl */ `
${HEADER}
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vLocal;
varying float vRocky;
void main() {
  vLocal = position;
  vRocky = 1.0;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const rockFragment = /* glsl */ `
${HEADER}
uniform float uTide;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vLocal;
varying float vRocky;
void main() {
  vec3 n = normalize(vNormal);
  vec2 p = vWorld.xz + vWorld.y * 1.7;
  float rn = fbm(p * 2.0);
  n = normalize(n + (vec3(fbm(p * 5.0), fbm(p * 5.0 + 3.0), fbm(p * 5.0 + 7.0)) - 0.5) * 0.45);
  vec3 col = toLinear(mix(vec3(0.36, 0.34, 0.33), vec3(0.60, 0.57, 0.53), rn));
  col *= 0.94 + 0.1 * vnoise(p * 6.0);
  float low = 1.0 - smoothstep(uTide + 0.05, uTide + 0.35, vWorld.y);
  col = mix(col, toLinear(vec3(0.14, 0.19, 0.12)), low * 0.75 * smoothstep(0.35, 0.65, fbm(p * 8.0)));
  col *= 1.0 - low * 0.4;
  float barn = smoothstep(0.86, 0.9, vnoise(p * 16.0)) * (1.0 - low);
  col = mix(col, toLinear(vec3(0.70, 0.68, 0.64)), barn * 0.15);
  // 层理
  float strata = sin(vWorld.y * 26.0 + fbm(p * 1.5) * 4.0);
  col *= 0.9 + 0.1 * strata;
  // 不是岩石的地方是干沙：配色、沙粒与光照都与沙滩网格一致，接缝处看不出断层
  vec2 ps = vWorld.xz;
  float g = vnoise(ps * 160.0);
  float g2 = fbm(ps * 5.0 + 3.0);
  vec3 sandC = toLinear(vec3(0.90, 0.82, 0.67)) * (0.9 + 0.16 * g + 0.12 * (g2 - 0.5));
  vec3 sandN = normalize(normalize(vNormal) + vec3((g - 0.5) * 0.12, 0.0, (vnoise(ps * 150.0 + 7.0) - 0.5) * 0.12));
  float rk = smoothstep(0.35, 0.65, vRocky + (fbm(p * 4.0) - 0.5) * 0.4);
  col = mix(sandC, col, rk);
  n = normalize(mix(sandN, n, rk));
  col *= toLinear(uSandTint);
  float ndl = max(dot(n, uSunDir), 0.0);
  vec3 V = normalize(cameraPosition - vWorld);
  float rim = pow(1.0 - max(dot(n, V), 0.0), 3.0) * max(dot(-V, uSunDir), 0.0) * rk;
  vec3 lit = col * (uSunColor * (ndl + rim * 0.5) + ambientLight(n) * mix(0.5, 0.75, rk));
  lit += uSunColor * pow(max(dot(reflect(-V, n), uSunDir), 0.0), 40.0) * low * 0.5;
  lit = applyFog(lit, vWorld);
  gl_FragColor = vec4(tonemap(lit), 1.0);
}
`;

export const particleVertex = /* glsl */ `
attribute float size;
attribute vec4 color;
uniform float uScale;
varying vec4 vColor;
void main() {
  vColor = color;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = size * uScale / -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

export const particleFragment = /* glsl */ `
varying vec4 vColor;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  if (d > 0.5) discard;
  float a = vColor.a * smoothstep(0.5, 0.2, d);
  gl_FragColor = vec4(vColor.rgb, a);
}
`;

export const flagFragment = /* glsl */ `
${HEADER}
uniform vec3 uFlagColor;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vLocal;
void main() {
  vec3 n = normalize(vNormal);
  vec3 V = normalize(cameraPosition - vWorld);
  if (dot(n, V) < 0.0) n = -n;
  float ndl = abs(dot(n, uSunDir)) * 0.8 + 0.2;
  vec3 col = toLinear(uFlagColor);
  vec3 lit = col * (uSunColor * ndl + ambientLight(n) * 0.5);
  lit = applyFog(lit, vWorld);
  gl_FragColor = vec4(tonemap(lit), 1.0);
}
`;

export const flagVertex = /* glsl */ `
${HEADER}
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vLocal;
void main() {
  vec3 p = position;
  float k = p.x / 0.16;
  p.z += sin(uTime * 7.0 - p.x * 30.0) * 0.012 * k;
  p.y += sin(uTime * 5.0 - p.x * 20.0) * 0.004 * k;
  vLocal = p;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export type Uniforms = Record<string, THREE.IUniform>;

/** 外海海床：延续沙滩坡度，被远海水面半透明地盖住 */
export const seabedVertex = /* glsl */ `
${HEADER}
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const seabedFragment = /* glsl */ `
${HEADER}
varying vec3 vWorld;
void main() {
  vec2 p = vWorld.xz;
  vec3 col = toLinear(vec3(0.47, 0.38, 0.28)) * (0.9 + 0.16 * vnoise(p * 3.0));
  float rip = cos(p.y * 30.0 + p.x * 4.0 + fbm(p * 1.3) * 7.0);
  vec3 n = normalize(vec3(0.0, 1.0, rip * 0.08));
  float ndl = max(dot(n, uSunDir), 0.0);
  vec3 lit = col * toLinear(uSandTint) * (uSunColor * ndl + ambientLight(n) * 0.5);
  lit = applyFog(lit, vWorld);
  gl_FragColor = vec4(tonemap(lit), 1.0);
}
`;

/** 塑料小桶、小铲、人字拖：孩子留在沙滩上的东西 */
export const plasticFragment = /* glsl */ `
${HEADER}
uniform vec3 uColor;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vLocal;
void main() {
  vec3 n = normalize(vNormal);
  vec3 V = normalize(cameraPosition - vWorld);
  if (dot(n, V) < 0.0) n = -n;
  vec3 col = toLinear(uColor);
  float ndl = max(dot(n, uSunDir), 0.0);
  vec3 lit = col * (uSunColor * ndl + ambientLight(n) * 0.55);
  float sp = pow(max(dot(reflect(-V, n), uSunDir), 0.0), 40.0);
  lit += uSunColor * sp * 0.35;
  lit = applyFog(lit, vWorld);
  gl_FragColor = vec4(tonemap(lit), 1.0);
}
`;
